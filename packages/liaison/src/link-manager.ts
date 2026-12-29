import { endpointKey } from './addresses.ts';
import type { Endpoint } from './addresses.ts';
import type { CancelTimer, Clock } from './clock.ts';
import type { NetworkConfig } from './config.ts';
import { duoFingerprint } from './crypto.ts';
import * as v from 'valibot';
import { PairAskSchema, PairOpenSchema, commitTo, pairingCode } from './pairing.ts';
import type { PairingEnd, PairingView } from './pairing.ts';
import { Emitter } from './emitter.ts';
import { runCalleeHandshake, runCallerHandshake } from './handshake.ts';
import type {
  CalleeDecision,
  CallerKeyDecision,
  HandshakeFailure,
  HandshakeResult,
  SelfIdentity,
} from './handshake.ts';
import { Link } from './link.ts';
import type { GamePayload, LinkHealth, PeerInfo, ReliableMessage } from './link.ts';
import type { FrozenEnvelope, Hello, RejectReason, Welcome } from './protocol.ts';
import { fromBase64Url, randomId, toBase64Url } from './random.ts';
import type { RandomSource } from './random.ts';
import type { LinkMemory, PairingRecord } from './store.ts';
import type { Connection, DialFailure, Dialer } from './transport.ts';

/** Politique de formation d'un duo avec une machine inconnue (ADR 0009, point 2: question ouverte). */
export type PairingPolicy = 'any' | 'first-partner-only';

/** Pourquoi une liaison s'est fermée pour de bon. */
export type LinkCloseReason = 'bye' | 'refused' | 'overflow' | 'stopped' | 'reset';

/** Résultat d'une connexion par adresse saisie (M-09, M-10, M-27). */
export type ManualConnectResult =
  | { readonly ok: true; readonly already: boolean }
  | {
      readonly ok: false;
      readonly failure: DialFailure | HandshakeFailure;
      readonly peer?: FrozenEnvelope;
    };

export interface LinkManagerEvents {
  established: { readonly link: Link; readonly resumed: boolean; readonly replaced: Link | null };
  health: { readonly link: Link; readonly health: LinkHealth };
  closed: { readonly link: Link; readonly reason: LinkCloseReason };
  message: { readonly link: Link; readonly message: ReliableMessage };
  game: { readonly link: Link; readonly channel: number; readonly payload: GamePayload };
  activity: { readonly link: Link };
  incompatible: { readonly peer: FrozenEnvelope };
  pairing: { readonly view: PairingView | null; readonly end: PairingEnd | null };
}

/** Clé qu'une poignée de main vient de former, sans preuve d'un duo connu. */
interface FreshKey {
  /** Adresse d'en face. */
  readonly host: string;
  readonly duo: string;
  readonly key: Uint8Array;
}

/** Rattachement en cours: la liaison existe, et vaut « personne » pour tout le reste de Duo. */
interface Confirmation extends FreshKey {
  readonly link: Link;
  readonly host: string;
  readonly kind: PairingView['kind'];
  readonly nonce: string;
  peerCommit: string | null;
  code: string | null;
  accepted: boolean;
  peerAccepted: boolean;
  silent: boolean;
  readonly stopTimer: CancelTimer;
}

/** Sans réponse de l'autre à la demande: son Duo ne la connaît pas. */
const PAIRING_SILENT_MS = 5000;

/** Codes déclarés différents: cette adresse attend. L'identifiant, lui, est peut-être emprunté. */
const REFUSED_MS = 60_000;

/**
 * Demandes finies sans accord: une machine placée entre les deux ordinateurs calcule son code la
 * première, et recommencerait jusqu'à en trouver deux égaux. Les premières ne coûtent rien
 * (Wi-Fi hésitant), les suivantes se font attendre, d'où qu'elles viennent.
 */
const FREE_BREAKS = 3;
const BREAK_DELAY_MS = 5000;
const BREAK_DELAY_MAX_MS = 60_000;

/** Partenaire perdu en plein salon depuis ce temps: qui n'a pas la clé peut demander un code. */
const LOST_YIELD_MS = 30_000;

/** Empreintes de duos annoncées: au-delà, `hello` ne serait plus valide. */
export const MAX_DUOS_TOLD = 8;

export interface LinkManagerOptions {
  readonly config: NetworkConfig;
  readonly clock: Clock;
  readonly random: RandomSource;
  readonly dialer: Dialer;
  /** `machine`: celle à qui l'on parle, dont les duos passent en tête. */
  readonly self: (machine?: string | null) => SelfIdentity;
  /** Un partenaire a existé, même si sa clé est perdue: rien ne vaut plus une première rencontre. */
  readonly partnerExpected: () => boolean;
  /** Une partie est en cours: rien ne prend la place du partenaire perdu de vue. */
  readonly playing: () => boolean;
  readonly memory: () => LinkMemory;
  readonly remember: (update: (memory: LinkMemory) => LinkMemory) => void;
  readonly pairingPolicy: PairingPolicy;
  readonly log: (event: string, data?: Readonly<Record<string, unknown>>) => void;
}

interface Attempt {
  readonly id: number;
  readonly machine: string | null;
  /** Une connexion est ouverte et la poignée de main est en cours. */
  handshaking: boolean;
  readonly cancel: () => void;
}

interface Target {
  readonly machine: string | null;
  readonly endpoints: readonly Endpoint[];
  readonly staggerMs: number;
  readonly dialTimeoutMs: number;
  readonly onResult: (result: HandshakeResult<Link>, failures: readonly DialFailure[]) => void;
}

const FAILURE_RANK: Record<DialFailure, number> = {
  refused: 4,
  'not-duo': 3,
  unreachable: 2,
  timeout: 1,
  error: 0,
};

/**
 * Tient la liaison avec le partenaire: appels sur les adresses connues, poignées
 * de main entrantes, règle de l'appel croisé, reconnexion anticipée et relance
 * sans fin (reseau.md, sections 5.4, 6 et 8).
 */
export class LinkManager {
  readonly events: Emitter<LinkManagerEvents>;
  private readonly options: LinkManagerOptions;
  private linkValue: Link | null = null;
  private readonly attempts = new Map<number, Attempt>();
  private nextAttemptId = 1;
  private readonly lastDialAt = new Map<string, number>();
  private readonly quarantine = new Map<string, number>();
  private readonly candidates = new Map<string, Endpoint[]>();
  private reconnectTimer: CancelTimer | null = null;
  private reconnectStartedAt = 0;
  private readonly incoming = new Set<() => void>();
  private stopped = false;
  private confirming: Confirmation | null = null;
  /** Clé de la liaison en cours, si elle vient d'être formée: l'autre peut encore demander un accord. */
  private fresh: (FreshKey & { readonly link: Link }) | null = null;
  /** Liaison dont l'adieu est arrivé en pleine partie. */
  private farewell: Link | null = null;
  /** Adresses dont un joueur a dit ici que le code différait, et jusqu'à quand on les écarte. */
  private readonly refused = new Map<string, number>();
  /** Adresses qui ont répondu sans la clé au nom d'un partenaire: appelées après les autres. */
  private readonly doubted = new Map<string, number>();
  private breaks = 0;
  private nextAskAt = -Infinity;

  constructor(options: LinkManagerOptions) {
    this.options = options;
    this.events = new Emitter((error) => {
      options.log('erreur-ecouteur', { error: String(error) });
    });
  }

  /** La liaison avec le partenaire; `null` tant que les joueurs n'ont pas confirmé qui est en face. */
  get link(): Link | null {
    return this.confirming === null ? this.linkValue : null;
  }

  get pairing(): PairingView | null {
    const asking = this.confirming;
    if (asking === null) return null;
    const { kind, code, accepted, peerAccepted, silent } = asking;
    const { machine, pseudo } = asking.link.peer;
    return { kind, machine, pseudo, code, accepted, peerAccepted, silent };
  }

  /** `code`: celui que le joueur a lu. Une autre demande a pu prendre la place entre-temps. */
  acceptPairing(code: string): void {
    const asking = this.confirming;
    if (asking?.accepted !== false || asking.code !== code) return;
    asking.accepted = true;
    // Retenue dès cet accord, à côté de l'ancienne: si le lien se coupe pile entre les deux, la
    // preuve de cette clé dira que les deux joueurs ont accepté.
    this.savePairing(asking.duo, asking.link.peer.machine, asking.key);
    asking.link.sendReliable('pair.accept');
    this.settlePairing(asking);
  }

  refusePairing(): void {
    const asking = this.confirming;
    if (asking === null) return;
    this.refused.set(asking.host, this.options.clock.now() + REFUSED_MS);
    asking.link.sendReliable('pair.refuse');
    this.dropPairing(asking, 'refused', true);
  }

  /** Clés relues après coup: si celle d'en face en est, plus rien n'est à comparer. */
  recalled(): void {
    const asking = this.confirming;
    if (asking === null) return;
    const { machine } = asking.link.peer;
    const { pairings } = this.options.memory();
    if (pairings.some((pairing) => pairing.partner === machine && pairing.pending !== true))
      this.dropPairing(asking, 'gone', true);
  }

  /** Adresses candidates d'une machine (balises, réponses, adresses retenues). */
  setCandidates(machine: string, endpoints: readonly Endpoint[]): void {
    // Les plus récentes en tête; une adresse abandonnée (Wi-Fi changé) finit par sortir.
    this.candidates.set(machine, dedupe(endpoints).slice(0, 8));
  }

  /** Une machine Duo a été vue sur le réseau: on l'appelle si rien ne nous relie encore. */
  noteSighting(machine: string, seen: readonly Endpoint[]): void {
    if (this.stopped) return;
    this.setCandidates(machine, [...seen, ...(this.candidates.get(machine) ?? [])]);
    const link = this.linkValue;
    // Un inconnu à confirmer ne doit pas tenir le vrai partenaire à l'écart.
    const known = this.options.memory().pairings.some((pairing) => pairing.partner === machine);
    const vacant = link !== null && link.peer.machine !== machine && this.isVacant(link);
    if (link !== null && !vacant && (this.confirming === null || !known)) return;
    if (!known && this.isHeldBack()) return;
    // Le même nom a peut-être deux adresses, celle du vrai et celle d'un faux: l'autre s'essaie aussi.
    const endpoints = this.endpointsFor(machine).filter(
      ({ host }) => !this.isRefused(host) && host !== this.confirming?.host,
    );
    if (endpoints.length === 0) return;
    if (!this.mayPairOrKnows(machine)) return;
    // Une seule poignée de main à la fois: deux liaisons établies en parallèle se remplaceraient.
    // La relance d'un partenaire perdu ne s'arrête jamais: elle ne compte pas.
    const others = [...this.attempts.values()].some(
      (attempt) => !vacant || attempt.machine !== link.peer.machine,
    );
    if (others || this.incoming.size > 0) return;
    const now = this.options.clock.now();
    if (now - (this.lastDialAt.get(machine) ?? -Infinity) < this.options.config.dialCooldownMs)
      return;
    this.lastDialAt.set(machine, now);
    this.dialTarget({
      machine,
      endpoints,
      staggerMs: this.options.config.dialStaggerMs,
      dialTimeoutMs: this.options.config.dialTimeoutMs,
      onResult: () => undefined,
    });
  }

  /** Sonde une adresse retenue (sans savoir quelle machine y répond). */
  probe(endpoint: Endpoint): void {
    if (this.stopped || this.linkValue !== null) return;
    const key = `sonde:${endpointKey(endpoint)}`;
    const now = this.options.clock.now();
    if (now - (this.lastDialAt.get(key) ?? -Infinity) < this.options.config.dialCooldownMs) return;
    if (this.attempts.size > 0 || this.incoming.size > 0) return;
    this.lastDialAt.set(key, now);
    this.dialTarget({
      machine: null,
      endpoints: [endpoint],
      staggerMs: 0,
      dialTimeoutMs: this.options.config.dialTimeoutMs,
      onResult: () => undefined,
    });
  }

  /** Connexion par adresse saisie: les ports de Duo essayés ensemble. */
  connectManual(host: string): Promise<ManualConnectResult> {
    const link = this.linkValue;
    if (this.confirming?.host === host)
      return Promise.resolve({ ok: false, failure: 'not-paired' });
    // Un inconnu à confirmer ailleurs n'est pas une réponse: le vrai partenaire est peut-être ici.
    if (link?.health === 'connected' && this.confirming === null)
      return Promise.resolve({ ok: true, already: true });
    const { basePort, tcpFallbacks, manualDialTimeoutMs } = this.options.config;
    const endpoints: Endpoint[] = [];
    for (let offset = 0; offset <= tcpFallbacks; offset += 1)
      endpoints.push({ host, port: basePort + offset });
    return new Promise((resolve) => {
      this.dialTarget({
        machine: null,
        endpoints,
        staggerMs: 0,
        dialTimeoutMs: manualDialTimeoutMs,
        onResult: (result, failures) => {
          if (result.ok) {
            resolve(
              this.confirming === null
                ? { ok: true, already: false }
                : { ok: false, failure: 'not-paired' },
            );
            return;
          }
          if (result.failure === 'closed' && failures.length > 0) {
            resolve({ ok: false, failure: worstFailure(failures) });
            return;
          }
          resolve(
            result.peer === undefined
              ? { ok: false, failure: result.failure }
              : { ok: false, failure: result.failure, peer: result.peer },
          );
        },
      });
    });
  }

  /** Une connexion entrante (déjà filtrée par le serveur) commence sa poignée de main. */
  handleIncoming(connection: Connection): void {
    if (this.stopped || this.incoming.size >= this.options.config.maxUnauthenticatedConnections) {
      connection.close(1013, 'busy');
      return;
    }
    const host = connection.remote.host;
    if ((this.quarantine.get(host) ?? -Infinity) > this.options.clock.now()) {
      connection.close(4004, 'quarantine');
      return;
    }
    let abort: () => void = () => undefined;
    abort = runCalleeHandshake({
      connection,
      clock: this.options.clock,
      config: this.options.config,
      random: this.options.random,
      self: this.options.self(),
      decide: (hello) => this.decideIncoming(hello, host),
      onIncompatible: (peer) => {
        this.events.emit('incompatible', { peer });
      },
      onDone: (result) => {
        this.incoming.delete(abort);
        if (!result.ok) {
          if (result.failure === 'bad-proof') this.quarantineHost(host);
          this.options.log('appel-entrant-refuse', { failure: result.failure });
          return;
        }
        // Scellée pendant l'ouverture: celle de l'appel, en clair, ne sert plus.
        const { hello, connection: sealed, link: linkId, resumed, key, duo, newDuo } = result.value;
        // Le vrai partenaire a pu revenir pendant cette poignée de main.
        if (newDuo && (this.isHeldBack() || !this.mayDisplace())) {
          sealed.close(4003, 'not-paired');
          return;
        }
        if (!newDuo) this.proved({ duo, key });
        const peer = peerFromHello(hello);
        const resumeReceived = resumed ? (hello.resume?.received ?? 0) : 0;
        this.install(
          linkId,
          peer,
          resumed,
          sealed,
          'callee',
          resumeReceived,
          null,
          newDuo ? { duo, key, host } : null,
        );
      },
    });
    this.incoming.add(abort);
  }

  /**
   * Adieu reçu par UDP. Si la liaison vit encore, son propre `bye` fait foi; sinon
   * l'autre Duo s'est fermé pendant la coupure: présence retirée aussitôt. Cet adieu n'est pas
   * prouvé: en pleine partie, il ne la finit pas, et la coupure s'affiche comme telle.
   */
  peerQuit(machine: string): void {
    const link = this.linkValue;
    if (link?.peer.machine !== machine) return;
    if (link.hasConnection && link.health === 'connected') return;
    if (this.options.playing()) {
      this.farewell = link;
      return;
    }
    this.closeLink(link, 'bye');
  }

  /** Partie finie: l'adieu reçu pendant qu'elle durait vaut maintenant, si l'autre n'est pas revenu. */
  matchOver(): void {
    const link = this.farewell;
    this.farewell = null;
    if (link !== null && link.health !== 'connected') this.closeLink(link, 'bye');
  }

  /** Arrêt: `bye` sur la liaison, tentatives abandonnées. */
  stop(): void {
    if (this.stopped) return;
    this.stopped = true;
    this.stopReconnect();
    for (const attempt of [...this.attempts.values()]) attempt.cancel();
    for (const abort of [...this.incoming]) abort();
    const link = this.linkValue;
    if (link !== null) {
      const visible = this.confirming === null;
      this.linkValue = null;
      link.close('quit', true);
      if (visible) this.events.emit('closed', { link, reason: 'stopped' });
      else this.endPairing('gone');
    }
  }

  private mayPairOrKnows(machine: string): boolean {
    const pairings = this.options.memory().pairings;
    if (pairings.some((pairing) => pairing.partner === machine)) return true;
    return this.options.pairingPolicy === 'any' || pairings.length === 0;
  }

  private attemptFor(machine: string): Attempt | undefined {
    for (const attempt of this.attempts.values()) {
      if (attempt.machine === machine) return attempt;
    }
    return undefined;
  }

  private endpointsFor(machine: string): Endpoint[] {
    const link = this.linkValue;
    const fromLink =
      link !== null && link.peer.machine === machine && link.endpoint !== null
        ? [link.endpoint]
        : [];
    const retained = this.options
      .memory()
      .addresses.filter((address) => address.partner === machine)
      .map((address) => ({ host: address.host, port: address.port }));
    const all = dedupe([...fromLink, ...(this.candidates.get(machine) ?? []), ...retained]);
    const doubt = ({ host }: Endpoint): number => this.doubted.get(host) ?? -Infinity;
    return all.sort((a, b) => (doubt(a) === doubt(b) ? 0 : doubt(a) - doubt(b)));
  }

  private quarantineHost(host: string): void {
    this.quarantine.set(host, this.options.clock.now() + this.options.config.badProofQuarantineMs);
  }

  /** Un duo a déjà servi ici: une machine sans sa clé ne se relie plus d'elle-même. */
  private hasPartner(): boolean {
    return (
      this.options.partnerExpected() ||
      this.options.memory().pairings.some((pairing) => pairing.pending !== true)
    );
  }

  /** Une liaison prouvée ne cède pas sa place à un appel sans preuve, sauf perdue et au repos. */
  private mayDisplace(): boolean {
    const link = this.linkValue;
    if (link === null || link.closed) return true;
    // Une demande en cours non plus: le code changerait sous les yeux du joueur.
    if (this.confirming !== null) return !link.hasConnection || link.health !== 'connected';
    if (!this.hasPartner()) return true;
    // Salon ouvert, on attend le partenaire; mais s'il revient sans sa clé, il ne pourrait jamais
    // se présenter. En pleine partie, non: elle finirait avant tout accord des joueurs.
    return (
      link.health === 'lost' &&
      (!link.isActive() || (!this.options.playing() && link.silenceMs() > LOST_YIELD_MS))
    );
  }

  /** Partenaire perdu de vue, et rien ici ne l'attend: sa place ne se refuse plus à un autre. */
  private isVacant(link: Link): boolean {
    return this.confirming === null && link.health === 'lost' && this.mayDisplace();
  }

  /** Demande aux deux joueurs de comparer leur code; `demoted`: la liaison passait déjà pour sûre. */
  private askPairing(link: Link, { duo, key, host }: FreshKey, demoted: boolean): void {
    const { clock, random } = this.options;
    const { machine } = link.peer;
    const known = this.options
      .memory()
      .pairings.some((pairing) => pairing.partner === machine && pairing.pending !== true);
    if (known) this.doubted.set(host, clock.now());
    const nonce = toBase64Url(random.bytes(32));
    const asking: Confirmation = {
      link,
      host,
      duo,
      key,
      kind: known ? 'known' : this.hasPartner() ? 'unknown' : 'asked',
      nonce,
      peerCommit: null,
      code: null,
      accepted: false,
      peerAccepted: false,
      silent: false,
      stopTimer: clock.setTimeout(() => {
        if (this.confirming !== asking || asking.peerCommit !== null) return;
        asking.silent = true;
        this.sayPairing(null);
      }, PAIRING_SILENT_MS),
    };
    this.confirming = asking;
    this.fresh = null;
    this.options.log('rattachement-demande', { kind: asking.kind });
    if (demoted) this.events.emit('closed', { link, reason: 'reset' });
    link.sendReliable('pair.ask', { commit: commitTo(nonce) });
    this.sayPairing(null);
  }

  private sayPairing(end: PairingEnd | null): void {
    this.events.emit('pairing', { view: this.pairing, end });
  }

  /** `here`: le joueur d'ici a dit non, ou Duo a retrouvé la clé: l'autre n'y est pour rien. */
  private endPairing(end: PairingEnd, here = false): void {
    if (this.confirming === null) return;
    this.confirming.stopTimer();
    // Sans son engagement, celui d'en face n'a rien pu apprendre: Duo 0.4, ou lien coupé trop tôt.
    // Sinon toute fin sans accord compte, code affiché ou non: il peut le montrer puis se retirer.
    if (end === 'done') this.breaks = 0;
    else if (!here && this.confirming.peerCommit !== null) this.noteBreak();
    this.confirming = null;
    this.options.log('rattachement-fini', { end });
    this.sayPairing(end);
  }

  private noteBreak(): void {
    this.breaks += 1;
    if (this.breaks <= FREE_BREAKS) return;
    const delay = BREAK_DELAY_MS * 2 ** Math.min(10, this.breaks - FREE_BREAKS - 1);
    this.nextAskAt = this.options.clock.now() + Math.min(BREAK_DELAY_MAX_MS, delay);
  }

  /** Trop de demandes interrompues: qui n'a pas de clé attend. */
  private isHeldBack(): boolean {
    return this.hasPartner() && this.options.clock.now() < this.nextAskAt;
  }

  private dropPairing(asking: Confirmation, end: PairingEnd, here = false): void {
    if (this.linkValue === asking.link) this.linkValue = null;
    this.stopReconnect();
    asking.link.close('reset', true);
    if (end === 'refused') this.forget(asking);
    this.endPairing(end, here);
  }

  private settlePairing(asking: Confirmation): void {
    if (!asking.accepted || !asking.peerAccepted) {
      this.sayPairing(null);
      return;
    }
    const { link } = asking;
    this.proved(asking);
    this.endPairing('done');
    this.events.emit('established', { link, resumed: false, replaced: null });
  }

  private onPairMessage(link: Link, message: ReliableMessage): void {
    if (message.type === 'pair.ask' && this.confirming === null) {
      // Seulement sur une clé toute neuve: un partenaire qui a prouvé la sienne ne le demande jamais.
      const fresh = this.fresh;
      if (fresh?.link !== link) return;
      this.forget(fresh);
      this.askPairing(link, fresh, true);
    }
    const asking = this.confirming;
    if (asking?.link !== link) return;
    if (message.type === 'pair.ask') {
      const ask = v.safeParse(PairAskSchema, message.body);
      if (!ask.success || asking.peerCommit !== null) return;
      asking.peerCommit = ask.output.commit;
      asking.silent = false;
      link.sendReliable('pair.open', { nonce: asking.nonce });
    } else if (message.type === 'pair.open') {
      const open = v.safeParse(PairOpenSchema, message.body);
      if (!open.success || asking.code !== null) return;
      if (commitTo(open.output.nonce) !== asking.peerCommit) {
        this.dropPairing(asking, 'refused');
        return;
      }
      const ours = this.options.self().machine < link.peer.machine;
      asking.code = pairingCode(
        asking.key,
        ours ? asking.nonce : open.output.nonce,
        ours ? open.output.nonce : asking.nonce,
      );
      this.sayPairing(null);
    } else if (message.type === 'pair.accept') {
      asking.peerAccepted = true;
      this.settlePairing(asking);
    } else if (message.type === 'pair.refuse') {
      // Pas retenu ici: un imposteur écarterait ainsi le vrai partenaire.
      this.dropPairing(asking, 'refused');
    }
  }

  /** L'autre a installé la liaison: il a donc retenu la clé, lui aussi. */
  private confirmFresh(link: Link): void {
    if (this.fresh?.link === link) this.proved(this.fresh);
  }

  /** L'autre a cette clé: elle n'est plus provisoire, et remplace toutes les autres de cette machine. */
  private proved(proof: Pick<FreshKey, 'duo' | 'key'>): void {
    const { pairings } = this.options.memory();
    const record = pairings.find((pairing) => isKey(pairing, proof));
    if (record === undefined) return;
    const { duo, partner, key, createdAt } = record;
    const others = pairings.filter((pairing) => pairing.partner !== partner);
    // Déjà en tête, seule et sûre: rien à réécrire à chaque connexion.
    if (record.pending !== true && pairings[0] === record && others.length === pairings.length - 1)
      return;
    this.options.remember((memory) => ({
      ...memory,
      pairings: [{ duo, partner, key, createdAt }, ...others],
    }));
  }

  /** Cette clé, et elle seule: l'identifiant du duo a circulé en clair, un autre peut le citer. */
  private forget(dropped: Pick<FreshKey, 'duo' | 'key'>): void {
    this.options.remember((memory) => ({
      ...memory,
      pairings: memory.pairings.filter((pairing) => !isKey(pairing, dropped)),
    }));
  }

  private isRefused(host: string): boolean {
    return (this.refused.get(host) ?? -Infinity) > this.options.clock.now();
  }

  private savePairing(duo: string, partner: string, key: Uint8Array): void {
    const record: PairingRecord = {
      duo,
      partner,
      key: toBase64Url(key),
      createdAt: new Date().toISOString(),
      pending: true,
    };
    this.options.remember((memory) => ({
      ...memory,
      pairings: [
        record,
        ...memory.pairings.filter((entry) => entry.partner !== partner || entry.pending !== true),
      ].slice(0, 16),
    }));
    this.options.log('duo-forme', { duo: duo.slice(0, 8) });
  }

  private knownKey(
    machine: string,
    fingerprints: readonly string[],
  ): { key: Uint8Array; duo: string } | null {
    for (const pairing of this.options.memory().pairings) {
      if (pairing.partner === machine && fingerprints.includes(duoFingerprint(pairing.duo))) {
        return { key: fromBase64Url(pairing.key), duo: pairing.duo };
      }
    }
    return null;
  }

  /** Règles de l'appelé: soi-même, occupé, appel croisé, reprise, clé (reseau.md, sections 5.4 et 8.3). */
  private decideIncoming(hello: Hello, host: string): CalleeDecision {
    const self = this.options.self();
    const link = this.linkValue;
    const known = this.knownKey(hello.machine, hello.duos);
    // Qui prouve sa clé passe devant un inconnu que les joueurs n'ont pas confirmé.
    const proven = known !== null && this.confirming !== null;
    if (link !== null && link.peer.machine !== hello.machine && !proven && !this.isVacant(link)) {
      return { kind: 'reject', reason: 'busy' };
    }
    if (known === null && (this.isRefused(host) || this.isHeldBack() || !this.mayDisplace())) {
      return { kind: 'reject', reason: 'not-paired' };
    }
    const ours = this.attemptFor(hello.machine);
    if (ours !== undefined) {
      if (ours.handshaking && self.machine < hello.machine) {
        // Appel croisé: on garde l'appel de la machine au plus petit identifiant, le nôtre.
        return { kind: 'reject', reason: 'duplicate' };
      }
      ours.cancel();
    }
    const sameInstance = link?.peer.instance === hello.instance;
    // Reprendre une liaison demande la preuve de sa clé: son identifiant circule en clair.
    const sameSession =
      known !== null && this.confirming === null && sameInstance && hello.resume?.link === link.id;
    if (
      sameInstance &&
      this.confirming === null &&
      hello.resume === undefined &&
      link.connectionRole === 'caller' &&
      link.health === 'connected' &&
      self.machine < hello.machine
    ) {
      // Appel croisé arrivé après coup: notre liaison, établie par l'appelant au plus petit identifiant, reste.
      return { kind: 'reject', reason: 'duplicate' };
    }
    let key: Extract<CalleeDecision, { kind: 'accept' }>['key'];
    if (known !== null) {
      key = { kind: 'existing', key: known.key, duo: known.duo };
    } else if (this.mayPairOrKnows(hello.machine)) {
      key = { kind: 'new-duo', duo: randomId(this.options.random) };
    } else {
      return { kind: 'reject', reason: 'not-paired' };
    }
    if (sameSession) {
      return { kind: 'accept', link: link.id, resumed: true, received: link.received, key };
    }
    return {
      kind: 'accept',
      link: randomId(this.options.random),
      resumed: false,
      received: 0,
      key,
    };
  }

  private decideKeyAsCaller(welcome: Welcome, host: string): CallerKeyDecision {
    const known = this.knownKey(welcome.machine, welcome.duos);
    if (welcome.pairing === undefined) {
      return known === null
        ? { kind: 'refuse', reason: 'not-paired' }
        : { kind: 'existing', ...known };
    }
    const { duo } = welcome.pairing;
    // L'appelé tire toujours un identifiant neuf: le nôtre, ici, a été relevé sur le réseau.
    if (this.options.memory().pairings.some((pairing) => pairing.duo === duo))
      return { kind: 'refuse', reason: 'malformed' };
    if (this.isRefused(host) || this.isHeldBack() || !this.mayDisplace())
      return { kind: 'refuse', reason: 'not-paired' };
    if (known !== null || this.mayPairOrKnows(welcome.machine)) return { kind: 'new-duo-allowed' };
    return { kind: 'refuse', reason: 'not-paired' };
  }

  /** Appelle une cible: une tentative par adresse, décalées; la première connexion ouverte l'emporte. */
  private dialTarget(target: Target): void {
    const id = this.nextAttemptId++;
    const { clock } = this.options;
    const cancels: CancelTimer[] = [];
    const failures: DialFailure[] = [];
    let opened = false;
    let finished = false;
    let abortHandshake: () => void = () => undefined;

    const finish = (result: HandshakeResult<Link>): void => {
      if (finished) return;
      finished = true;
      this.attempts.delete(id);
      for (const cancel of cancels) cancel();
      target.onResult(result, failures);
    };

    const attempt: Attempt = {
      id,
      machine: target.machine,
      handshaking: false,
      cancel: () => {
        abortHandshake();
        finish({ ok: false, failure: 'closed' });
      },
    };
    this.attempts.set(id, attempt);

    if (target.endpoints.length === 0) {
      finish({ ok: false, failure: 'timeout' });
      return;
    }

    target.endpoints.forEach((endpoint, index) => {
      cancels.push(
        clock.setTimeout(() => {
          if (opened || finished) return;
          cancels.push(
            this.options.dialer.dial(endpoint, target.dialTimeoutMs, {
              onFail: (failure) => {
                failures.push(failure);
                if (!opened && failures.length === target.endpoints.length) {
                  finish({ ok: false, failure: 'closed' });
                }
              },
              onOpen: (connection) => {
                if (opened || finished || this.stopped) {
                  connection.close(1000, 'unneeded');
                  return;
                }
                opened = true;
                attempt.handshaking = true;
                this.runOutgoing(
                  connection,
                  endpoint,
                  target.machine,
                  (result) => {
                    finish(result);
                  },
                  (abort) => {
                    abortHandshake = abort;
                  },
                );
              },
            }),
          );
        }, index * target.staggerMs),
      );
    });
  }

  private runOutgoing(
    connection: Connection,
    endpoint: Endpoint,
    /** Machine attendue: ses duos s'annoncent les premiers. */
    machine: string | null,
    onResult: (result: HandshakeResult<Link>) => void,
    setAbort: (abort: () => void) => void,
  ): void {
    const current = this.linkValue;
    const resume =
      current === null || current.closed || this.confirming !== null
        ? undefined
        : { link: current.id, received: current.received };
    const abort = runCallerHandshake({
      connection,
      clock: this.options.clock,
      config: this.options.config,
      random: this.options.random,
      self: this.options.self(machine),
      ...(resume === undefined ? {} : { resume }),
      decideKey: (welcome) => this.decideKeyAsCaller(welcome, endpoint.host),
      onDone: (result) => {
        if (!result.ok) {
          if (result.failure === 'bad-proof') this.quarantineHost(endpoint.host);
          if (result.failure === 'protocol' && result.peer !== undefined) {
            this.events.emit('incompatible', { peer: result.peer });
          }
          this.options.log('appel-sortant-echoue', { failure: result.failure });
          onResult(result);
          return;
        }
        if (this.stopped) {
          result.value.connection.close(1001, 'stopped');
          onResult({ ok: false, failure: 'closed' });
          return;
        }
        const { welcome, connection: sealed, key, duo, newDuo } = result.value;
        if (newDuo && (this.isHeldBack() || !this.mayDisplace())) {
          sealed.close(4003, 'not-paired');
          onResult({ ok: false, failure: 'not-paired' });
          return;
        }
        if (!newDuo) this.proved({ duo, key });
        this.options.remember((memory) => ({
          ...memory,
          addresses: [
            {
              host: endpoint.host,
              port: endpoint.port,
              partner: welcome.machine,
              lastSuccessAt: new Date().toISOString(),
            },
            ...memory.addresses.filter(
              (entry) => !(entry.host === endpoint.host && entry.port === endpoint.port),
            ),
          ].slice(0, 8),
        }));
        const link = this.install(
          welcome.link,
          peerFromWelcome(welcome),
          // Sur une clé neuve, rien ne se reprend: le `welcome` d'un faux partenaire dirait l'inverse.
          welcome.resumed && !newDuo,
          sealed,
          'caller',
          welcome.received,
          endpoint,
          newDuo ? { duo, key, host: endpoint.host } : null,
        );
        onResult({ ok: true, value: link });
      },
    });
    setAbort(abort);
  }

  /** Établissement ou reprise: la liaison prend la nouvelle connexion. */
  private install(
    linkId: string,
    peer: PeerInfo,
    resumed: boolean,
    connection: Connection,
    role: 'caller' | 'callee',
    peerReceived: number,
    endpoint: Endpoint | null,
    fresh: FreshKey | null,
  ): Link {
    const current = this.linkValue;
    if (resumed && current?.id === linkId && !current.closed) {
      current.peer = peer;
      current.attach(connection, role, peerReceived, endpoint);
      this.stopReconnect();
      this.options.log('liaison-reprise', { link: linkId, role });
      this.events.emit('established', { link: current, resumed: true, replaced: null });
      return current;
    }
    let replaced: Link | null = null;
    if (current !== null) {
      const visible = this.confirming === null;
      this.linkValue = null;
      current.close('reset', false);
      if (visible) {
        replaced = current;
        this.events.emit('closed', { link: current, reason: 'reset' });
      } else {
        // Il prouve la clé que ce joueur a acceptée: l'autre l'a donc acceptée aussi.
        const agreed = fresh === null && this.confirming?.accepted === true;
        this.endPairing(agreed && current.peer.machine === peer.machine ? 'done' : 'gone');
      }
    }
    this.stopReconnect();
    const link = this.createLink(linkId, peer);
    this.linkValue = link;
    this.options.log('liaison-etablie', { link: linkId, role });
    // Avant la première trame: la liaison ne doit pas passer un instant pour celle du partenaire.
    const asks = fresh !== null && this.hasPartner();
    if (asks) this.askPairing(link, fresh, false);
    else if (fresh !== null) {
      this.savePairing(fresh.duo, peer.machine, fresh.key);
      this.fresh = { ...fresh, link };
    }
    link.attach(connection, role, peerReceived, endpoint);
    if (asks) return link;
    this.events.emit('established', { link, resumed: false, replaced });
    return link;
  }

  private createLink(id: string, peer: PeerInfo): Link {
    const link: Link = new Link({
      id,
      peer,
      config: this.options.config,
      clock: this.options.clock,
      callbacks: {
        onMessage: (message) => {
          if (message.type.startsWith('pair.')) {
            this.onPairMessage(link, message);
            return;
          }
          if (this.confirming !== null || this.linkValue !== link) return;
          this.events.emit('message', { link, message });
        },
        onGame: (channel, payload) => {
          if (this.confirming === null) this.events.emit('game', { link, channel, payload });
        },
        onHealth: (health) => {
          if (this.confirming === null) this.events.emit('health', { link, health });
          // Plus personne en face: un code affiché ne se comparerait plus. Un accord déjà donné reste.
          else if (health === 'lost') this.closeLink(link, 'reset');
        },
        onConnectionTrouble: (kind) => {
          this.onTrouble(link, kind);
        },
        onHeard: () => {
          this.confirmFresh(link);
        },
        onBye: (reason) => {
          this.closeLink(link, reason === 'quit' ? 'bye' : 'reset');
        },
        onOverflow: () => {
          this.closeLink(link, 'overflow');
        },
        onActivityChange: () => {
          if (this.confirming === null) this.events.emit('activity', { link });
        },
        log: this.options.log,
      },
    });
    return link;
  }

  private closeLink(link: Link, reason: LinkCloseReason): void {
    if (this.linkValue !== link) return;
    this.linkValue = null;
    this.stopReconnect();
    link.close(reason === 'bye' ? 'quit' : 'reset', false);
    this.options.log('liaison-fermee', { link: link.id, reason });
    if (this.confirming === null) this.events.emit('closed', { link, reason });
    else this.endPairing('gone');
  }

  private onTrouble(link: Link, kind: 'closed' | 'silent'): void {
    if (this.stopped || this.linkValue !== link) return;
    this.options.log('liaison-trouble', { link: link.id, kind });
    if (kind === 'closed' && this.confirming?.code === null) {
      this.closeLink(link, 'reset');
      return;
    }
    if (this.reconnectTimer !== null) return;
    const delay = link.connectionRole === 'caller' ? 0 : this.options.config.calleeRedialDelayMs;
    this.reconnectStartedAt = this.options.clock.now();
    this.reconnectTimer = this.options.clock.setTimeout(() => {
      this.reconnectTick(link);
    }, delay);
  }

  /** Relance: toutes les 250 ms pendant 10 s, puis chaque seconde, sans fin (reseau.md, section 8.2). */
  private reconnectTick(link: Link): void {
    this.reconnectTimer = null;
    if (this.stopped || this.linkValue !== link || link.closed) return;
    const { config, clock } = this.options;
    const healthy = link.hasConnection && link.silenceMs() < config.earlyReconnectMs;
    if (healthy) return;
    const machine = link.peer.machine;
    if (this.attemptFor(machine) === undefined) {
      this.dialTarget({
        machine,
        endpoints: this.endpointsFor(machine),
        staggerMs: config.dialStaggerMs,
        dialTimeoutMs: config.dialTimeoutMs,
        onResult: (result, failures) => {
          if (result.ok || this.linkValue !== link) return;
          const refused = failures.length > 0 && failures.every((failure) => failure === 'refused');
          if (refused && !link.isActive() && !link.hasConnection) {
            // Au repos, un refus net veut dire que Duo est fermé de l'autre côté: présence retirée aussitôt.
            this.closeLink(link, 'refused');
          }
        },
      });
    }
    const elapsed = clock.now() - this.reconnectStartedAt;
    const period =
      elapsed < config.redialFastDurationMs ? config.redialFastMs : config.redialSlowMs;
    this.reconnectTimer = clock.setTimeout(() => {
      this.reconnectTick(link);
    }, period);
  }

  private stopReconnect(): void {
    if (this.reconnectTimer !== null) {
      this.reconnectTimer();
      this.reconnectTimer = null;
    }
  }
}

function dedupe(endpoints: readonly Endpoint[]): Endpoint[] {
  const seen = new Set<string>();
  const out: Endpoint[] = [];
  for (const endpoint of endpoints) {
    const key = endpointKey(endpoint);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(endpoint);
  }
  return out;
}

function worstFailure(failures: readonly DialFailure[]): DialFailure {
  let best: DialFailure = 'timeout';
  for (const failure of failures) {
    if (FAILURE_RANK[failure] > FAILURE_RANK[best]) best = failure;
  }
  return best;
}

function optionalFields(source: Hello | Welcome): Partial<PeerInfo> {
  const fields: {
    bridge?: readonly string[];
    electron?: string;
    dataFormat?: number;
    os?: string;
    arch?: string;
  } = {};
  if (source.bridge !== undefined) fields.bridge = source.bridge;
  if (source.electron !== undefined) fields.electron = source.electron;
  if (source.dataFormat !== undefined) fields.dataFormat = source.dataFormat;
  if (source.os !== undefined) fields.os = source.os;
  if (source.arch !== undefined) fields.arch = source.arch;
  return fields;
}

function peerFromHello(hello: Hello): PeerInfo {
  return {
    machine: hello.machine,
    instance: hello.instance,
    appVersion: hello.appVersion,
    protocol: hello.protocol,
    pseudo: hello.profile.pseudo,
    color: hello.profile.color,
    computer: hello.computer,
    games: hello.games,
    ...optionalFields(hello),
  };
}

function peerFromWelcome(welcome: Welcome): PeerInfo {
  return {
    machine: welcome.machine,
    instance: welcome.instance,
    appVersion: welcome.appVersion,
    protocol: welcome.protocol,
    pseudo: welcome.profile.pseudo,
    color: welcome.profile.color,
    computer: welcome.computer,
    games: welcome.games,
    ...optionalFields(welcome),
  };
}

export type { RejectReason };

function isKey(pairing: PairingRecord, { duo, key }: Pick<FreshKey, 'duo' | 'key'>): boolean {
  return pairing.duo === duo && pairing.key === toBase64Url(key);
}
