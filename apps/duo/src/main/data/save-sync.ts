// Tient la même partie sur les deux machines (ADR 0009, points 6 et 7; ADR 0030). À chaque
// connexion, chacune demande à l'autre ses têtes; après chaque écriture, l'hôte envoie la sienne.
// Celle à qui il manque une révision la demande morceau par morceau. Une révision n'est rangée
// qu'entière et vérifiée, et la tête ne change qu'ensuite: une coupure en plein transfert laisse
// les deux copies telles qu'elles étaient, et la connexion suivante recommence.
import { gunzip, gzip } from 'node:zlib';
import { promisify } from 'node:util';
import type { Journal } from '../journal';
import { PLATFORM_MAX_SAVE_BYTES, type LocalSaves } from './local-saves';
import { noAnswer, within, writeFailureOf, type WriteFailure } from './safe-write';
import {
  HEAD_LIMITS,
  agreed,
  chosenHead,
  contentOf,
  mergeHeads,
  needsChoice,
  nextHead,
  sureDateOf,
  sameHead,
  type SaveBackup,
  type SaveHead,
} from './save-head';
import { PART_BYTES, type MissCause, type SaveMessage, type SlotState } from './save-wire';

const zip = promisify(gzip);
const unzip = promisify(gunzip);

/**
 * Silence au bout duquel la comparaison n'aboutit pas. Large: un premier rangement ou un antivirus
 * prennent leur temps, et l'autre Duo dit pendant ce temps qu'il travaille.
 */
const COMPARE_TIMEOUT_MS = 20_000;
/** Un travail long se dit à cette période, et pas indéfiniment: un disque peut ne jamais répondre. */
const BUSY_MS = 2000;
const BUSY_MAX_MS = 60_000;
const PART_TIMEOUT_MS = 4000;
const PART_TRIES = 3;
/** Une réception qui n'avance plus depuis ce temps: le disque ne répond pas. */
const STALL_MS = 30_000;

export interface SaveSyncDeps {
  readonly saves: LocalSaves;
  readonly selfId: string;
  /** Jeux installés ici qui ont des sauvegardes. */
  readonly games: () => readonly string[];
  /** Plus grosse sauvegarde que ce jeu admet (`saves.maxBytes` de son manifeste). */
  readonly maxBytes: (gameId: string) => number;
  /** Rend `false` sans liaison. */
  readonly send: (message: SaveMessage) => boolean;
  /** Une partie de ce jeu, hébergée ici, a déjà lu sa sauvegarde: la tête ne change plus. */
  readonly frozen: (gameId: string) => boolean;
  /** La sauvegarde de ce jeu a changé ici, venue de l'autre machine. */
  readonly onChange: (gameId: string) => Promise<void>;
  /**
   * Deux parties différentes: `kept` continue, `other` est mise de côté. `here`: elle est aussi sur
   * ce disque; sinon elle n'existe que chez l'autre.
   */
  readonly onConflict: (gameId: string, kept: SaveHead, other: SaveHead, here: boolean) => void;
  /** Invité: l'hôte joue sans la partie d'ici, ou y renonce. */
  readonly onWithout?: (gameId: string, on: boolean) => void;
  /** Invité: la partie en cours ne s'enregistre plus chez l'hôte (`cause`), ou de nouveau. */
  readonly onHostTrouble?: (match: string, trouble: HostTrouble) => void;
  /** Invité: ce qu'est devenue la sauvegarde de sortie de l'hôte. */
  readonly onExit?: (match: string, ok: boolean, trouble: HostTrouble) => void;
  /** Cette machine n'a pas pu écrire la copie reçue. */
  readonly onCopyFailure: (gameId: string, error: unknown) => void;
  /** Une sauvegarde de Duo 0.4 vient de dire à qui elle est: ses séances sont aux mêmes joueurs. */
  readonly onClaim: (gameId: string, members: readonly string[]) => Promise<void>;
  /** Des copies mises de côté sont arrivées ici. */
  readonly onCopies: (gameId: string) => void;
  /** Partie commune restée en face, mise de côté: à retenir après la fermeture de Duo, ou à oublier. */
  readonly onStranded?: (key: string, stranded: Stranded | null) => void;
  /** Ce que l'autre salon doit dire de l'emplacement d'ici. */
  readonly slotState?: (gameId: string) => SlotState;
  /** L'autre machine vient de le dire du sien. */
  readonly onSlotState?: (gameId: string) => void;
  /** Avancement de l'échange (salon à republier). */
  readonly onProgress: () => void;
  readonly journal: Journal;
  readonly compareTimeoutMs?: number;
  readonly partTimeoutMs?: number;
  readonly busyMs?: number;
  readonly stallMs?: number;
}

/**
 * `off`: pas d'autre machine; `comparing`: comparaison en cours; `ready`: comparé;
 * `unsupported`: l'autre Duo est trop ancien, chaque machine garde sa copie; `silent`: il devrait
 * répondre et ne le fait pas.
 */
export type SyncPhase = 'off' | 'comparing' | 'ready' | 'unsupported' | 'silent';

/** Copie de la partie chez l'autre: à jour, en route, ou absente (échec, Duo trop ancien). */
export type PeerCopy = 'up-to-date' | 'pending' | 'failed' | 'unsupported' | 'unknown';

/** Partie plus avancée chez l'autre, que cette machine n'a pas pu recevoir (HR01). */
export interface Unreceived {
  /** `null` (`unread`, `silent`): on ne sait pas ce que l'autre machine a. */
  readonly head: SaveHead | null;
  readonly cause: MissCause | 'unread' | 'silent' | 'set-aside';
  /** Une autre partie, et non la suite de celle d'ici. */
  readonly other: boolean;
  /** Arrivée, mais illisible pour ce Duo. */
  readonly refused?: boolean;
}

export interface Stranded {
  readonly head: SaveHead;
  readonly other: boolean;
}

/** Tête d'ici, vue de la paire présente. */
interface Own {
  readonly head: SaveHead | null;
  /** Une partie est là, mais faite avec un autre ordinateur. */
  readonly foreign: boolean;
  /** Rangement d'une partie de Duo 0.4, encore en route. */
  readonly settled: Promise<void>;
}

/** `agoMs`: temps écoulé depuis la dernière sauvegarde réussie, `null` s'il n'y en a pas. */
export interface HostTrouble {
  readonly cause: WriteFailure | 'too-large' | null;
  readonly agoMs: number | null;
  readonly sudden?: boolean | undefined;
}

/** Résultat de la recherche d'une révision, ici puis en face. */
type Ensured = 'here' | 'transfer' | 'too-large' | 'damaged';

interface Fetch {
  readonly gameId: string;
  readonly sha: string;
  readonly size: number;
  readonly result: Promise<Uint8Array | null>;
  finish(data: Uint8Array | null): void;
  parts: Buffer[];
  received: number;
  total: number | null;
  tries: number;
  timer: ReturnType<typeof setTimeout> | null;
}

const NOTHING_TO_SAY: SlotState = { stuck: false, found: null, left: null };

export class SaveSync {
  private phaseValue: SyncPhase = 'off';
  private peerId: string | null = null;
  /** Change à chaque connexion ou départ: un travail commencé avant s'arrête de lui-même. */
  private epoch = 0;
  private compareTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly fetches = new Map<string, Fetch>();
  private readonly queues = new Map<string, Promise<void>>();
  /** Travaux qui doivent finir avant de proposer la sauvegarde d'un jeu. */
  private readonly busy = new Map<string, number>();
  private readonly peerHeads = new Map<
    string,
    { sha: string | null; revision: number; ok: boolean; cause?: MissCause | undefined }
  >();
  private readonly missed = new Map<string, Unreceived>();
  private readonly headsThere = new Map<string, SaveHead>();
  /**
   * Partie commune qui n'est pas arrivée, et que l'autre machine a mise de côté depuis pour celle d'un
   * autre duo: une nouvelle comparaison n'en parlerait plus, et elle manque toujours ici.
   */
  private readonly stranded = new Map<string, Stranded>();
  /** Jeux dont la sauvegarde d'ici n'a pas pu se lire à la dernière comparaison. */
  private readonly unreadHere = new Set<string>();
  private outgoing: { sha: string; data: Buffer } | null = null;
  private waiters: (() => void)[] = [];
  /** Une tête reçue pendant une partie hébergée ici n'a pas été suivie. */
  private skipped = false;
  /** L'autre machine attend une réponse à `compare`. */
  private answerDue = false;
  /** Numéro de la comparaison en cours: une réponse à une autre ne la clôt pas. */
  private comparison = 0;
  /** Numéro de la dernière comparaison demandée par l'autre machine. */
  private asked = 0;
  /** Lancement de Duo en face: un simple hoquet du lien ne le change pas. */
  private instance = '';
  /** Dernier signe d'avancement d'une réception. */
  private progressAt = 0;
  /** Rangements de parties de Duo 0.4 en cours: les joueurs de leurs séances en dépendent. */
  private settling = 0;
  /** Parties laissées en face en connaissance de cause, tant que le même manque dure. */
  private readonly accepted = new Map<string, string>();
  /** Parties d'en face que rien ne départage de celle d'ici: les joueurs choisissent. */
  private readonly choices = new Map<string, SaveHead>();
  /** Révisions que l'autre machine cite et ne peut plus lire. */
  private readonly damagedThere = new Set<string>();
  private readonly foreignHere = new Set<string>();
  private readonly foreignThere = new Map<string, 'current' | 'kept' | 'aside'>();
  /** Invité: jeux que l'hôte joue sans la partie d'ici. */
  private readonly without = new Set<string>();
  private readonly slotsThere = new Map<string, SlotState>();
  private readonly slotsTold = new Map<string, string>();
  /** Parties dont l'hôte a dit ce qu'est devenue la sauvegarde de sortie. */
  private exits: readonly string[] = [];

  constructor(private readonly deps: SaveSyncDeps) {}

  get phase(): SyncPhase {
    return this.phaseValue;
  }

  /**
   * Les deux machines se voient (nouvelle liaison), ou la comparaison est à refaire. `shares`: la
   * version de l'autre Duo sait partager les sauvegardes.
   */
  connect(peerId: string, shares = true, instance = ''): void {
    const due = this.answerDue;
    // Le même Duo après un hoquet du lien: l'accord tient, et se recontrôle contre le même manque.
    if (this.peerId !== peerId || this.instance !== instance) {
      this.dropAccepted();
      this.without.clear();
    }
    this.instance = instance;
    this.reset();
    this.peerId = peerId;
    this.shares = shares;
    this.capable = shares;
    if (shares) this.startComparing();
    else {
      this.phaseValue = 'unsupported';
      this.deps.journal.write('info', 'saves', 'sync-unsupported');
      this.deps.send({ k: 'compare', n: this.comparison });
    }
    // La réponse que l'autre attendait s'est arrêtée avec la comparaison précédente.
    if (due) void this.answerCompare();
    this.changed();
  }

  private shares = true;
  /** L'autre Duo a une version qui sait partager les sauvegardes. */
  private capable = true;

  private startComparing(): void {
    this.phaseValue = 'comparing';
    this.comparison += 1;
    this.armCompare();
    this.deps.send({ k: 'compare', n: this.comparison });
  }

  private armCompare(): void {
    if (this.compareTimer !== null) clearTimeout(this.compareTimer);
    this.compareTimer = setTimeout(() => {
      this.compareTimer = null;
      if (this.phaseValue !== 'comparing') return;
      this.phaseValue = 'silent';
      this.deps.journal.write('warn', 'saves', 'sync-silent');
      this.changed();
    }, this.deps.compareTimeoutMs ?? COMPARE_TIMEOUT_MS);
  }

  /** Un message est arrivé: l'autre Duo sait partager les sauvegardes, et il est là. */
  private heard(): void {
    if (this.phaseValue === 'comparing') this.armCompare();
    else if (this.phaseValue === 'silent' || this.phaseValue === 'unsupported') {
      this.shares = true;
      // L'accord portait sur un silence, et l'autre vient de parler.
      this.dropAccepted();
      this.startComparing();
      this.changed();
    }
  }

  /** Dit à l'autre, tant que `work` dure, de ne pas prendre ce silence pour une panne. */
  private async working<T>(work: Promise<T>): Promise<T> {
    const since = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - since > BUSY_MAX_MS) clearInterval(timer);
      else this.deps.send({ k: 'busy' });
    }, this.deps.busyMs ?? BUSY_MS);
    try {
      return await work;
    } finally {
      clearInterval(timer);
    }
  }

  private isFrozen(gameId: string): boolean {
    if (!this.deps.frozen(gameId)) return false;
    this.skipped = true;
    return true;
  }

  /** Fin de la partie: ce qui n'a pas été suivi pendant qu'elle durait se compare à nouveau. */
  resume(): void {
    if (this.skipped || this.missed.size > 0) this.retry();
  }

  disconnect(): void {
    this.answerDue = false;
    this.without.clear();
    this.dropAccepted();
    if (this.phaseValue === 'off') return;
    this.reset();
    this.changed();
  }

  /** Une comparaison recommence: ce que l'hôte avait accepté de laisser se redemande. */
  private dropAccepted(): void {
    for (const gameId of [...this.accepted.keys()]) this.withdraw(gameId);
  }

  private reset(): void {
    this.epoch += 1;
    this.peerId = null;
    this.phaseValue = 'off';
    if (this.compareTimer !== null) clearTimeout(this.compareTimer);
    this.compareTimer = null;
    this.peerHeads.clear();
    this.headsThere.clear();
    this.missed.clear();
    this.unreadHere.clear();
    this.choices.clear();
    this.damagedThere.clear();
    this.foreignHere.clear();
    this.foreignThere.clear();
    this.slotsThere.clear();
    this.slotsTold.clear();
    // Un travail bloqué par le disque ne doit pas retenir la comparaison suivante.
    this.busy.clear();
    this.queues.clear();
    this.outgoing = null;
    this.skipped = false;
    for (const fetch of [...this.fetches.values()]) fetch.finish(null);
  }

  /** Vrai tant que la sauvegarde de ce jeu peut encore changer (salon: on attend). */
  isBusy(gameId: string): boolean {
    return this.phaseValue === 'comparing' || (this.busy.get(gameId) ?? 0) > 0;
  }

  /** Attend que toutes les sauvegardes soient comparées, `timeoutMs` au plus. */
  async allSettled(timeoutMs: number): Promise<void> {
    await this.waitFor(
      () => this.phaseValue !== 'comparing' && this.busy.size === 0 && this.settling === 0,
      timeoutMs,
    );
  }

  /** L'autre ordinateur en est à la partie d'un autre duo; `aside`: il l'a laissée pour la commune. */
  private isForeignThere(gameId: string): boolean {
    const there = this.foreignThere.get(gameId);
    return there === 'current' || there === 'kept';
  }

  /** Manques retenus avant la dernière fermeture de Duo. */
  recall(entries: Readonly<Record<string, Stranded>>): void {
    for (const [key, entry] of Object.entries(entries)) this.stranded.set(key, entry);
  }

  /** Un manque par ordinateur d'en face: la tête d'un tiers n'efface pas celui des deux joueurs. */
  private strandedKey(gameId: string): string {
    return `${gameId}/${this.peerId ?? ''}`;
  }

  private forgetStranded(gameId: string): void {
    const key = this.strandedKey(gameId);
    if (this.stranded.delete(key)) this.deps.onStranded?.(key, null);
  }

  /**
   * Noté dès que l'on sait qu'elle existe, avant même la copie: si l'un des deux Duo s'arrête en
   * route, et que l'autre passe à la partie d'un autre duo, plus personne ne le redirait.
   */
  private expect(gameId: string, head: SaveHead, other: boolean): void {
    if (this.peerId === null) return;
    // Sans sa lignée ni ses copies: il n'en reste que de quoi la nommer.
    const stranded = { head: { ...head, ancestors: [], backups: [] }, other };
    const key = this.strandedKey(gameId);
    if (this.stranded.get(key)?.head.sha256 === head.sha256) return;
    this.stranded.set(key, stranded);
    this.deps.onStranded?.(key, stranded);
  }

  /** Ce que l'autre a de plus avancé et qui n'est pas arrivé ici. */
  unreceived(gameId: string): Unreceived | null {
    const stranded = this.isForeignThere(gameId)
      ? this.stranded.get(this.strandedKey(gameId))
      : undefined;
    // Réessayer n'y changera rien tant que l'autre garde celle de l'autre duo.
    if (stranded !== undefined)
      return { head: stranded.head, cause: 'set-aside', other: stranded.other };
    const missed = this.missed.get(gameId);
    if (missed !== undefined) return missed;
    // Il devrait répondre: sa partie est peut-être plus récente que celle d'ici.
    return this.phaseValue === 'silent' ? { head: null, cause: 'silent', other: false } : null;
  }

  /** Pourquoi l'autre machine n'a pas la partie d'ici; `null`: rien à signaler. */
  undelivered(gameId: string): MissCause | 'unread' | null {
    if (this.unreadHere.has(gameId)) return 'unread';
    const known = this.peerHeads.get(gameId);
    return known?.ok === false ? (known.cause ?? 'transfer') : null;
  }

  /** L'hôte joue sans la partie d'en face, en connaissance de cause; dit aussi à l'autre. */
  accept(gameId: string): boolean {
    const missed = this.unreceived(gameId);
    if (missed === null) return false;
    this.accepted.set(gameId, acceptanceKey(missed));
    this.deps.send({ k: 'without', game: gameId, on: true });
    // Ce que l'on ne disait pas tant que la partie d'en face pouvait arriver: une retrouvée d'ici.
    this.saySlot(gameId);
    return true;
  }

  /** Fin de l'accord: retiré par l'hôte, ou consommé par un lancement. */
  withdraw(gameId: string): void {
    if (!this.accepted.delete(gameId)) return;
    this.deps.send({ k: 'without', game: gameId, on: false });
    this.saySlot(gameId);
  }

  /** Retenu pour le salon; si l'hôte l'avait déjà accepté, l'autre le réapprend. */
  private miss(gameId: string, missed: Unreceived): void {
    this.missed.set(gameId, missed);
    if (missed.head !== null) this.expect(gameId, missed.head, missed.other);
    if (this.accepted.has(gameId) && !this.isAccepted(gameId)) this.withdraw(gameId);
    if (this.isAccepted(gameId)) this.deps.send({ k: 'without', game: gameId, on: true });
  }

  /** Plus rien ne manque: l'accord donné pour ce manque tombe avec lui. */
  private arrived(gameId: string): void {
    this.missed.delete(gameId);
    this.forgetStranded(gameId);
    this.withdraw(gameId);
  }

  /** L'accord vaut pour ce manque-là, pas pour une autre panne survenue depuis. */
  isAccepted(gameId: string): boolean {
    const missed = this.unreceived(gameId);
    return missed !== null && this.accepted.get(gameId) === acceptanceKey(missed);
  }

  /** Invité: l'hôte joue sans la partie d'ici. */
  playsWithout(gameId: string): boolean {
    return this.without.has(gameId);
  }

  /** Partie d'en face que rien ne départage de celle d'ici. */
  choice(gameId: string): SaveHead | null {
    return this.choices.get(gameId) ?? null;
  }

  /** Les joueurs ont choisi laquelle continue: l'autre est mise de côté, sur les deux machines. */
  async choose(gameId: string, keep: 'here' | 'there'): Promise<SaveHead | null> {
    const theirs = this.choices.get(gameId);
    const { epoch } = this;
    if (theirs === undefined) return null;
    const written = await this.deps.saves.updateHead(gameId, (current) =>
      current === null
        ? null
        : keep === 'here'
          ? chosenHead(current, theirs)
          : chosenHead(theirs, current),
    );
    if (written === null || this.epoch !== epoch) return written;
    this.choices.delete(gameId);
    this.sendHead(gameId, written);
    this.changed();
    return written;
  }

  /** Partie faite avec un autre ordinateur, ici ou en face. */
  elsewhere(gameId: string): 'here' | 'there' | 'there-kept' | 'there-aside' | null {
    if (this.foreignHere.has(gameId)) return 'here';
    const there = this.foreignThere.get(gameId);
    if (there === undefined) return null;
    return there === 'current' ? 'there' : `there-${there}`;
  }

  /** Sauvegarde retrouvée, ou disque muet, sur l'autre ordinateur. */
  slotThere(gameId: string): SlotState {
    return this.slotsThere.get(gameId) ?? NOTHING_TO_SAY;
  }

  /** Le dit à l'autre machine, si c'est neuf depuis cette connexion. */
  saySlot(gameId: string): void {
    if (this.peerId === null) return;
    const state = this.deps.slotState?.(gameId) ?? NOTHING_TO_SAY;
    const text = JSON.stringify(state);
    if (text === (this.slotsTold.get(gameId) ?? JSON.stringify(NOTHING_TO_SAY))) return;
    if (this.deps.send({ k: 'slot', game: gameId, ...state })) this.slotsTold.set(gameId, text);
  }

  /** Une partie commence: ce que le salon disait de la précédente est lu. */
  forgetSetAside(gameId: string): void {
    if (this.foreignThere.get(gameId) === 'aside') this.foreignThere.delete(gameId);
  }

  /** Hôte, partie finie: ce qu'est devenue la sauvegarde de sortie, après l'envoi de sa tête. */
  sayExit(matchId: string, ok: boolean, trouble: HostTrouble): void {
    if (this.peerId !== null) this.deps.send({ k: 'exit', match: matchId, ok, ...trouble });
  }

  /** Hôte: la partie en cours ne s'enregistre plus, ou de nouveau (`cause` nulle). */
  sayTrouble(matchId: string, trouble: HostTrouble): void {
    if (this.peerId !== null) this.deps.send({ k: 'trouble', match: matchId, ...trouble });
  }

  exitTold(matchId: string): boolean {
    return this.exits.includes(matchId);
  }

  /** Recommence l'échange dans les deux sens (bouton « Réessayer », de l'une ou l'autre place). */
  retry(): void {
    if (this.peerId === null) return;
    this.answerDue = true;
    this.dropAccepted();
    this.connect(this.peerId, this.shares, this.instance);
  }

  peerRevision(gameId: string): number {
    return this.peerHeads.get(gameId)?.revision ?? 0;
  }

  /** Dernière tête dite par l'autre machine, avec sa lignée. */
  peerHead(gameId: string): SaveHead | null {
    return this.headsThere.get(gameId) ?? null;
  }

  /** Révision en vigueur en face, `null` si elle n'en a pas dit. */
  peerSha(gameId: string): string | null {
    return this.peerHeads.get(gameId)?.sha ?? null;
  }

  /** `sha256`: révision en vigueur ici, `null` si cet ordinateur n'a pas de sauvegarde. */
  peerCopy(gameId: string, sha256: string | null): PeerCopy {
    if (this.phaseValue === 'off') return 'unknown';
    if (this.phaseValue === 'unsupported') return 'unsupported';
    if (sha256 === null || this.phaseValue === 'silent') return 'unknown';
    // Elle n'a pas pu se lire pour partir: rien n'est en route.
    if (this.unreadHere.has(gameId)) return 'failed';
    const known = this.peerHeads.get(gameId);
    if (known !== undefined && !known.ok) return 'failed';
    return known?.sha === sha256 ? 'up-to-date' : 'pending';
  }

  /** Attend que ce jeu soit comparé, `timeoutMs` au plus. */
  async settled(gameId: string, timeoutMs: number): Promise<void> {
    await this.waitFor(() => !this.isBusy(gameId), timeoutMs);
  }

  /** Attend que l'autre machine ait `head`, ou plus récent, `timeoutMs` au plus (fermeture). */
  async delivered(gameId: string, head: SaveHead, timeoutMs: number): Promise<void> {
    await this.waitFor(() => this.isDelivered(gameId, head), timeoutMs);
  }

  /** L'autre machine a `head`, ou plus récent; vrai aussi quand elle ne l'aura pas. */
  isDelivered(gameId: string, head: SaveHead): boolean {
    return (
      // Faite avec un autre ordinateur: elle ne sort pas d'ici.
      (this.peerId !== null && !shared(head, this.peerId)) ||
      this.peerCopy(gameId, head.sha256) !== 'pending' ||
      this.peerRevision(gameId) > head.revision
    );
  }

  private async waitFor(check: () => boolean, timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (!check()) {
      const left = deadline - Date.now();
      if (left <= 0) return;
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.waiters.push(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
  }

  private changed(): void {
    for (const wake of this.waiters.splice(0)) wake();
    this.deps.onProgress();
  }

  /** Une écriture ou une reprise vient d'avoir lieu ici: l'autre machine la reçoit aussitôt. */
  async announceStored(gameId: string): Promise<void> {
    const { peerId, epoch } = this;
    if (peerId === null) return;
    const { head, foreign, settled } = await this.ownHead(gameId, peerId);
    if (this.epoch !== epoch) return;
    if (head !== null) this.announce(gameId, head);
    if (foreign) this.keepForeign(gameId);
    await settled;
  }

  /** Partie faite avec un autre ordinateur, reprise ici exprès: elle garde sa place. */
  private keepForeign(gameId: string): void {
    this.foreignHere.add(gameId);
    this.deps.send({ k: 'elsewhere', game: gameId, aside: false, kept: true });
    this.changed();
  }

  announce(gameId: string, head: SaveHead): void {
    if (this.peerId === null || !shared(head, this.peerId)) return;
    this.foreignHere.delete(gameId);
    this.sendHead(gameId, head);
    this.changed();
  }

  private sendHead(gameId: string, head: SaveHead): void {
    const peer = this.peerId;
    if (peer === null) return;
    // Les copies d'une partie jouée avec quelqu'un d'autre ne sortent pas de cette machine.
    const backups = head.backups.filter((copy) => mayLeave(copy, head, peer));
    this.deps.send({ k: 'head', game: gameId, head: { ...head, backups } });
  }

  /** `refused`: une tête est arrivée, et n'a pas passé la validation d'ici. */
  receive(message: SaveMessage, refused = false): void {
    // Arrivé avant que la liaison ne soit annoncée ici: `connect` répondra.
    if (message.k === 'compare') {
      this.answerDue = true;
      this.asked = message.n;
    }
    if (this.peerId === null) return;
    // Un Duo trop ancien n'en envoie jamais: ce message, sur une liaison en clair, n'est pas de lui.
    if (!this.capable) return;
    this.heard();
    switch (message.k) {
      case 'compare':
        void this.answerCompare();
        return;
      case 'trouble':
        this.deps.onHostTrouble?.(message.match, message);
        return;
      case 'busy':
        this.progressAt = Date.now();
        for (const fetch of this.fetches.values()) {
          fetch.tries = 0;
          this.armFetch(fetch);
        }
        return;
      case 'elsewhere':
        // La réponse à la comparaison peut suivre l'avis de reprise, sans en savoir autant.
        if (
          !message.aside &&
          message.kept !== true &&
          this.foreignThere.get(message.game) === 'kept'
        )
          return;
        this.foreignThere.set(
          message.game,
          message.aside ? 'aside' : message.kept === true ? 'kept' : 'current',
        );
        this.changed();
        return;
      case 'slot':
        this.slotsThere.set(message.game, {
          stuck: message.stuck,
          found: message.found,
          left: message.left,
          ...(message.choosing === true ? { choosing: true } : {}),
        });
        this.deps.onSlotState?.(message.game);
        this.changed();
        return;
      case 'without':
        // Redit après un hoquet du lien: l'invité le savait déjà, et a peut-être redit oui.
        if (this.without.has(message.game) === message.on) return;
        if (message.on) this.without.add(message.game);
        else this.without.delete(message.game);
        this.deps.onWithout?.(message.game, message.on);
        this.changed();
        return;
      case 'broken':
      case 'clock':
        // Lue par la plateforme, qui date les sauvegardes.
        return;
      case 'exit':
        this.exits = [...this.exits, message.match].slice(-8);
        this.deps.onExit?.(message.match, message.ok, message);
        this.changed();
        return;
      case 'compared':
        if (this.phaseValue !== 'comparing' || message.n !== this.comparison) return;
        if (this.compareTimer !== null) clearTimeout(this.compareTimer);
        this.compareTimer = null;
        this.phaseValue = 'ready';
        // L'autre a tout dit: un accord sans manque en face n'a plus d'objet.
        for (const gameId of [...this.accepted.keys()])
          if (this.unreceived(gameId) === null && !this.isBusy(gameId)) this.withdraw(gameId);
        this.changed();
        return;
      case 'head':
        // Une tête ne part que si la partie est aux deux joueurs présents: l'autre n'y est plus.
        if (this.foreignThere.get(message.game) !== 'aside') this.foreignThere.delete(message.game);
        this.onHead(message.game, message.head);
        return;
      case 'unread':
        if (this.deps.games().includes(message.game)) {
          this.miss(message.game, { head: null, cause: 'unread', other: false, refused });
          this.deps.send({ k: 'have', game: message.game, sha: null, ok: false, cause: 'other' });
          this.changed();
        }
        return;
      case 'want':
        void this.onWant(message.game, message.sha, message.offset);
        return;
      case 'part':
        this.onPart(message);
        return;
      case 'missing':
        if (message.damaged === true) this.damagedThere.add(message.sha);
        this.fetches.get(message.sha)?.finish(null);
        return;
      case 'have': {
        const known = this.peerHeads.get(message.game);
        this.peerHeads.set(message.game, {
          sha: message.sha,
          revision: known?.revision ?? 0,
          ok: message.ok,
          cause: message.cause,
        });
        this.noteRevision(message.game, message.revision ?? 0, 0);
        // Elle se lit de nouveau là-bas: on demande ce qu'elle contient.
        if (message.ok && this.missed.get(message.game)?.cause === 'unread')
          this.deps.send({ k: 'compare', n: this.comparison });
        this.changed();
        return;
      }
    }
  }

  /**
   * Retient le numéro de la partie d'en face, même quand elle n'arrive pas: ce qu'on joue ici doit
   * le dépasser. Un saut démesuré sur `base` (notre numéro) n'est pas suivi.
   */
  private noteRevision(gameId: string, revision: number, base: number): void {
    const known = this.peerHeads.get(gameId);
    if (known === undefined || revision > Math.max(base, known.revision) + HEAD_LIMITS.jump) return;
    known.revision = Math.max(known.revision, revision);
  }

  private async answerCompare(): Promise<void> {
    const { epoch, peerId } = this;
    if (peerId === null) return;
    await this.working(this.answer(epoch, peerId, this.asked));
  }

  /** Têtes d'abord, rangement ensuite: l'autre salon attend la réponse. */
  private async answer(epoch: number, peerId: string, asked: number): Promise<void> {
    const settling: Promise<void>[] = [];
    for (const gameId of this.deps.games()) {
      // L'autre repart de zéro: redit même sans changement, et avant une lecture qui peut tarder.
      this.slotsTold.delete(gameId);
      this.saySlot(gameId);
      try {
        const { head, foreign, settled } = await within(this.ownHead(gameId, peerId), this.stallMs);
        if (this.epoch !== epoch) return;
        if (head === null && !foreign && (await this.deps.saves.unreadable(gameId)))
          throw new Error('tête illisible');
        if (this.epoch !== epoch) return;
        settling.push(settled);
        if (this.unreadHere.delete(gameId)) this.changed();
        // Arrivée depuis par un autre chemin: elle ne manque plus.
        const missing = this.stranded.get(this.strandedKey(gameId))?.head.sha256;
        if (
          missing !== undefined &&
          (head?.sha256 === missing || head?.ancestors.includes(missing))
        )
          this.forgetStranded(gameId);
        if (head !== null) this.sendHead(gameId, head);
        if (foreign) {
          this.foreignHere.add(gameId);
          this.deps.send({ k: 'elsewhere', game: gameId, aside: false });
          this.changed();
        }
      } catch (error) {
        this.log('sync-read-failed', gameId, error);
        if (this.epoch !== epoch) return;
        this.unreadHere.add(gameId);
        this.deps.send({ k: 'unread', game: gameId });
      }
    }
    if (this.epoch !== epoch) return;
    if (this.asked === asked) this.answerDue = false;
    this.deps.send({ k: 'compared', n: asked });
    await Promise.all(settling);
  }

  /** Tête de ce jeu, si la partie est bien celle des deux joueurs présents. */
  private async ownHead(gameId: string, peerId: string): Promise<Own> {
    const { saves, selfId } = this.deps;
    const own = (head: SaveHead, settled = Promise.resolve()): Own => {
      const ours = shared(head, peerId);
      return { head: ours ? head : null, foreign: !ours, settled };
    };
    const head = await saves.head(gameId);
    if (head === null) return { head: null, foreign: false, settled: Promise.resolve() };
    if (head.members !== null) return own(head, this.claim(gameId, head.members));
    const members = await saves.membersOf(gameId, head, selfId, peerId);
    if (members === null) return own(head);
    return own({ ...head, members: [...members] }, this.retain(gameId, head, members));
  }

  /** Retient dans la tête les joueurs lus dans une sauvegarde de Duo 0.4, qui se range alors. */
  private async retain(gameId: string, head: SaveHead, members: readonly string[]): Promise<void> {
    this.settling += 1;
    try {
      const claimed = await this.deps.saves.updateHead(gameId, (current) =>
        current?.sha256 === head.sha256 && current.members === null
          ? // Les copies de Duo 0.4 gardent leurs joueurs inconnus: il empilait aussi les parties
            // d'un autre duo. Celle qu'on reprend passe ici à son tour.
            { ...current, members: [...members] }
          : null,
      );
      if (claimed?.sha256 === head.sha256) {
        await this.claim(gameId, members);
        // Une sauvegarde retrouvée se dit en face maintenant que l'on sait à qui est la partie.
        this.deps.onCopies(gameId);
      }
    } catch (error) {
      this.log('sync-retain-failed', gameId, error);
    } finally {
      this.settling -= 1;
      this.changed();
    }
  }

  /**
   * Donne aux séances de Duo 0.4 les joueurs de la partie. Sans effet une fois fait; en échec, la
   * comparaison suivante recommence, et la sauvegarde n'en souffre pas.
   */
  private async claim(gameId: string, members: readonly string[]): Promise<void> {
    this.settling += 1;
    try {
      await this.deps.onClaim(gameId, members);
    } catch (error) {
      this.log('history-claim-failed', gameId, error);
    } finally {
      this.settling -= 1;
      this.changed();
    }
  }

  /** Avant d'héberger: reconnaît les joueurs d'une partie 0.4, que la première écriture changerait. */
  async recognize(gameId: string): Promise<void> {
    if (this.peerId !== null) await (await this.ownHead(gameId, this.peerId)).settled;
  }

  private get stallMs(): number {
    return this.deps.stallMs ?? STALL_MS;
  }

  /** Échoue quand `work` n'avance plus: aucun morceau reçu, aucun signe de l'autre, aucune fin. */
  private advancing(work: Promise<void>): Promise<void> {
    this.progressAt = Date.now();
    return new Promise((resolve, reject) => {
      const timer = setInterval(
        () => {
          if (Date.now() - this.progressAt >= this.stallMs) reject(noAnswer());
        },
        Math.max(20, this.stallMs / 4),
      );
      work.then(resolve, reject).finally(() => {
        clearInterval(timer);
      });
    });
  }

  /** Un rangement d'ici avance sans qu'aucun message ne le dise: il compte, une minute au plus. */
  private async ticking(work: Promise<void>): Promise<void> {
    const since = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - since > BUSY_MAX_MS) clearInterval(timer);
      else this.progressAt = Date.now();
    }, BUSY_MS);
    await work.finally(() => {
      clearInterval(timer);
    });
  }

  private onHead(gameId: string, head: SaveHead): void {
    const { peerId, epoch } = this;
    if (peerId === null || !this.deps.games().includes(gameId)) return;
    this.headsThere.set(gameId, head);
    this.peerHeads.set(gameId, {
      sha: head.sha256,
      revision: this.peerRevision(gameId),
      ok: true,
    });
    this.busy.set(gameId, (this.busy.get(gameId) ?? 0) + 1);
    this.changed();
    const previous = this.queues.get(gameId) ?? Promise.resolve();
    const next = previous
      .then(() =>
        this.epoch === epoch ? this.advancing(this.absorb(gameId, head, peerId, epoch)) : undefined,
      )
      .catch(async (error: unknown) => {
        this.log('sync-failed', gameId, error);
        const own = await within(this.deps.saves.head(gameId), this.stallMs).catch(() => null);
        if (this.epoch !== epoch) return;
        this.noteRevision(gameId, head.revision, own?.revision ?? 0);
        const merge = own !== null && shared(own, peerId) ? mergeHeads(own, head) : null;
        if (own !== null && merge?.head.sha256 === own.sha256 && !needsChoice(own, head)) {
          // La nôtre continue. Leur partie était en retard, ou une autre, qui reste alors chez eux.
          if (merge.relation === 'diverged') this.sayConflict(gameId, own, head, false);
          this.forgetStranded(gameId);
          return;
        }
        this.deps.onCopyFailure(gameId, error);
        this.notReceived(gameId, head, writeFailureOf(error), own);
      })
      .finally(() => {
        if (this.epoch !== epoch) return;
        const left = (this.busy.get(gameId) ?? 1) - 1;
        if (left <= 0) this.busy.delete(gameId);
        else this.busy.set(gameId, left);
        this.changed();
      });
    this.queues.set(gameId, next);
  }

  /** Remet la copie d'ici d'accord avec la tête reçue. */
  private async absorb(
    gameId: string,
    received: SaveHead,
    peerId: string,
    epoch: number,
  ): Promise<void> {
    const { saves } = this.deps;
    const stored = await saves.head(gameId);
    let theirs = received;
    if (received.revision > (stored?.revision ?? 0) + HEAD_LIMITS.jump) {
      this.log('sync-revision-refused', gameId, String(received.revision));
      if (stored === null || !related(stored, received)) {
        this.notReceived(gameId, received, 'damaged', stored);
        return;
      }
      // Même partie, seul son numéro est faux: la lignée suffit, avec un numéro d'ici.
      theirs = {
        ...received,
        revision: stored.revision + (stored.sha256 === received.sha256 ? 0 : 1),
      };
    }
    this.peerHeads.set(gameId, { sha: theirs.sha256, revision: theirs.revision, ok: true });
    const own = await this.ownHead(gameId, peerId);
    await this.ticking(own.settled);
    let mine = own.head;
    if (own.foreign) {
      if (stored?.ancestors.includes(theirs.sha256) === true) {
        this.sendHave(gameId, theirs);
        this.keepForeign(gameId);
        return;
      }
      // Ici, une partie jouée avec quelqu'un d'autre: la leur la remplace, la nôtre reste de côté.
      await this.adoptOver(gameId, theirs, 'replaced', epoch, stored?.sha256);
      return;
    }
    if (mine !== null && mergeHeads(mine, theirs).relation === 'diverged') {
      const ours = await this.ensure(gameId, mine.sha256, mine.size, epoch);
      if (this.epoch !== epoch) return;
      if (ours !== 'here') {
        // Abîmée ici: sa précédente continue. L'autre partie n'en est pas la suite, elle ne la
        // remplace que si plus rien ne se lit.
        if (this.isFrozen(gameId)) return;
        mine = await saves.fallBack(gameId);
        if (mine === null) {
          await this.adoptOver(gameId, theirs, 'previous', epoch, stored?.sha256);
          return;
        }
        this.sendHead(gameId, mine);
        await this.deps.onChange(gameId);
      }
    }
    if (mine !== null && needsChoice(mine, theirs)) {
      await this.offerChoice(gameId, mine, theirs, epoch);
      return;
    }
    const merge = mine === null ? null : mergeHeads(mine, theirs);
    // La tête d'ici ne se lisait plus: une sauvegarde plus récente a pu se perdre.
    const lost = stored === null && (await saves.unreadable(gameId));
    const goal = merge?.head ?? {
      ...agreed(theirs),
      ...(lost ? { rescued: true as const } : {}),
    };

    // Tout ce que la nouvelle tête désigne doit être là avant qu'elle ne change.
    if (this.epoch !== epoch) return;
    if (goal.sha256 === theirs.sha256 && goal.sha256 !== stored?.sha256)
      this.expect(gameId, theirs, merge?.relation === 'diverged');
    const found = await this.ensure(gameId, goal.sha256, goal.size, epoch);
    if (found !== 'here') {
      if (this.epoch !== epoch) return;
      // La copie d'ici est abîmée et l'autre n'a pas la même: la sienne vaut mieux que rien.
      // Sauf si une copie d'ici, lisible, est plus récente: le salon la propose déjà, et le dit.
      if (goal.sha256 === mine?.sha256) {
        const ours = (await saves.backups(gameId)).find(
          (copy) => copy.place === 'cited' && copy.reason === 'previous',
        );
        if (ours !== undefined && ours.revision > theirs.revision) {
          // Plus récente que celle de l'autre: elle devient la courante, et l'autre la reçoit.
          if (this.isFrozen(gameId)) return;
          const healed = await saves.fallBack(gameId);
          if (healed === null || this.epoch !== epoch) return;
          this.arrived(gameId);
          this.sendHead(gameId, healed);
          await this.deps.onChange(gameId);
        } else await this.adoptOver(gameId, theirs, 'previous', epoch, stored?.sha256);
      } else this.notReceived(gameId, theirs, found, mine);
      return;
    }
    if (merge?.relation === 'diverged' && mine !== null) {
      this.expect(gameId, theirs, true);
      const other = await this.ensure(gameId, theirs.sha256, theirs.size, epoch);
      if (this.epoch !== epoch) return;
      if (other !== 'here') {
        // La nôtre l'emporte et l'autre n'est pas arrivée: elle reste en copie chez lui. Les deux
        // savent qu'elle existe; la prochaine comparaison ira la chercher.
        this.sayConflict(gameId, mine, theirs, false);
        this.sendHave(gameId, mine);
        return;
      }
    }
    if (this.epoch !== epoch) return;

    const progress = { skipped: false };
    const written = await saves.updateHead(gameId, (current) => {
      const next =
        current === null
          ? goal
          : mine === null || !sameHead(current, mine)
            ? mergeHeads(current, theirs).head
            : goal;
      // Relu ici, dans la file de l'emplacement: la partie a pu se charger pendant le transfert.
      if (next.sha256 !== current?.sha256 && this.isFrozen(gameId)) {
        progress.skipped = true;
        return null;
      }
      return next;
    });
    if (written === null || progress.skipped) return;
    if (this.epoch !== epoch) return;
    this.arrived(gameId);
    this.choices.delete(gameId);
    this.sendHave(gameId, written);
    // L'autre salon doit le dire aussi: sa tête cite alors la même partie écartée.
    if (merge?.relation === 'diverged' || lost) this.sendHead(gameId, written);
    if (written.sha256 !== mine?.sha256) {
      this.deps.journal.write('info', 'saves', 'sync-applied', {
        game: gameId,
        revision: written.revision,
        relation: merge?.relation ?? 'new',
      });
    }
    await this.deps.onChange(gameId);
    if (merge?.relation === 'diverged' && mine !== null) {
      const [kept, other] = merge.winner === 'first' ? [mine, theirs] : [theirs, mine];
      this.sayConflict(gameId, kept, other, true);
    }
    void this.fetchSetAside(gameId, written.backups, epoch);
  }

  /** Deux parties sans lien, aux numéros sans valeur l'un pour l'autre: rien ne change sans choix. */
  private async offerChoice(
    gameId: string,
    mine: SaveHead,
    theirs: SaveHead,
    epoch: number,
  ): Promise<void> {
    this.expect(gameId, theirs, true);
    const found = await this.ensure(gameId, theirs.sha256, theirs.size, epoch);
    if (this.epoch !== epoch) return;
    if (found !== 'here') {
      this.notReceived(gameId, theirs, found, mine);
      return;
    }
    if (this.isFrozen(gameId)) return;
    this.arrived(gameId);
    this.choices.set(gameId, theirs);
    this.deps.journal.write('info', 'saves', 'sync-choice', { game: gameId });
    this.sendHave(gameId, mine);
    this.changed();
  }

  private sayConflict(gameId: string, kept: SaveHead, other: SaveHead, here: boolean): void {
    this.deps.journal.write('warn', 'saves', 'sync-conflict', {
      game: gameId,
      kept: kept.revision,
      other: other.revision,
      here,
    });
    this.deps.onConflict(gameId, kept, other, here);
    this.changed();
  }

  private sendHave(gameId: string, head: SaveHead): void {
    this.deps.send({
      k: 'have',
      game: gameId,
      sha: head.sha256,
      ok: true,
      revision: head.revision,
    });
  }

  /** La partie de l'autre n'est pas arrivée: retenu ici pour le salon, et dit en face. */
  private notReceived(
    gameId: string,
    theirs: SaveHead,
    cause: MissCause,
    mine: SaveHead | null,
  ): void {
    const other = mine !== null && mergeHeads(mine, theirs).relation === 'diverged';
    this.miss(gameId, { head: theirs, cause, other });
    this.deps.send({ k: 'have', game: gameId, sha: mine?.sha256 ?? null, ok: false, cause });
  }

  /**
   * Reprend le contenu de `theirs` par-dessus la tête d'ici: une révision de plus, l'ancienne
   * courante en copie de secours. L'autre machine a déjà ce contenu.
   */
  private async adoptOver(
    gameId: string,
    theirs: SaveHead,
    reason: 'previous' | 'replaced',
    epoch: number,
    /** Courante lue au début de la réception. */
    expected: string | undefined,
  ): Promise<void> {
    this.expect(gameId, theirs, true);
    const found = await this.ensure(gameId, theirs.sha256, theirs.size, epoch);
    if (found !== 'here') {
      if (this.epoch === epoch) this.notReceived(gameId, theirs, found, null);
      return;
    }
    const content = contentOf(theirs);
    const read = await this.deps.saves.head(gameId);
    const before = reason === 'replaced' ? read : null;
    const written = await this.deps.saves.updateHead(gameId, (current) =>
      // Relu ici, dans la file de l'emplacement: la partie a pu se charger pendant le transfert.
      // Un travail longtemps bloqué ne touche pas à ce qui s'est joué depuis.
      this.isFrozen(gameId) || this.epoch !== epoch || current?.sha256 !== expected
        ? null
        : nextHead(current, content, {
            reason,
            floor: theirs.revision,
            alone: false,
            rescued: reason === 'previous',
            clock: theirs.clock === true,
            sureAt: sureDateOf(theirs),
            checkedAt: theirs.checkedAt,
          }),
    );
    if (written?.sha256 !== theirs.sha256 || this.epoch !== epoch) return;
    this.arrived(gameId);
    this.sendHead(gameId, written);
    this.sendHave(gameId, written);
    await this.deps.onChange(gameId);
    if (before === null || this.epoch !== epoch) return;
    // Les deux salons disent qu'une partie faite avec un autre ordinateur a laissé sa place.
    this.foreignHere.delete(gameId);
    this.deps.send({ k: 'elsewhere', game: gameId, aside: true });
    this.sayConflict(gameId, written, before, true);
  }

  /** Copies mises de côté qui manquent ici: recopiées sans presser, pour qu'elles vivent aux deux endroits. */
  private async fetchSetAside(
    gameId: string,
    copies: readonly SaveBackup[],
    epoch: number,
  ): Promise<void> {
    for (const copy of copies) {
      if (copy.reason === 'previous' || copy.size === null || this.epoch !== epoch) continue;
      try {
        await this.ensure(gameId, copy.sha256, copy.size, epoch);
      } catch (error) {
        this.log('sync-backup-failed', gameId, error);
        return;
      }
    }
    if (this.epoch === epoch) this.deps.onCopies(gameId);
  }

  // Transfert d'une révision ----------------------------------------------------

  /** La révision est-elle ici, entière, au besoin après l'avoir demandée à l'autre ? */
  private async ensure(gameId: string, sha: string, size: number, epoch: number): Promise<Ensured> {
    if ((await this.deps.saves.revision(gameId, sha)) !== null) return 'here';
    if (this.epoch !== epoch) return 'transfer';
    if (size > Math.min(PLATFORM_MAX_SAVE_BYTES, this.deps.maxBytes(gameId))) {
      this.deps.journal.write('warn', 'saves', 'sync-too-large', { game: gameId, size });
      return 'too-large';
    }
    const data = await this.fetch(gameId, sha, size);
    if (data === null) {
      this.deps.journal.write('warn', 'saves', 'sync-fetch-failed', { game: gameId });
      return this.damagedThere.has(sha) ? 'damaged' : 'transfer';
    }
    await this.deps.saves.storeRevision(gameId, sha, data);
    return 'here';
  }

  private fetch(gameId: string, sha: string, size: number): Promise<Uint8Array | null> {
    const running = this.fetches.get(sha);
    if (running !== undefined) return running.result;
    let resolve: (data: Uint8Array | null) => void = () => undefined;
    const result = new Promise<Uint8Array | null>((done) => {
      resolve = done;
    });
    const fetch: Fetch = {
      gameId,
      sha,
      size,
      result,
      finish: (data) => {
        if (fetch.timer !== null) clearTimeout(fetch.timer);
        fetch.timer = null;
        // Une demande plus récente de la même révision a pu prendre sa place (reconnexion).
        if (this.fetches.get(sha) === fetch) this.fetches.delete(sha);
        resolve(data);
      },
      parts: [],
      received: 0,
      total: null,
      tries: 0,
      timer: null,
    };
    this.fetches.set(sha, fetch);
    this.ask(fetch);
    return result;
  }

  private ask(fetch: Fetch): void {
    this.armFetch(fetch);
    this.deps.send({ k: 'want', game: fetch.gameId, sha: fetch.sha, offset: fetch.received });
  }

  private armFetch(fetch: Fetch): void {
    if (fetch.timer !== null) clearTimeout(fetch.timer);
    fetch.timer = setTimeout(() => {
      fetch.tries += 1;
      if (fetch.tries >= PART_TRIES) fetch.finish(null);
      else this.ask(fetch);
    }, this.deps.partTimeoutMs ?? PART_TIMEOUT_MS);
  }

  private onPart(message: Extract<SaveMessage, { k: 'part' }>): void {
    const fetch = this.fetches.get(message.sha);
    // Morceau en double (demande répétée après un silence): déjà reçu.
    if (fetch?.received !== message.offset) return;
    if (fetch.total !== null && fetch.total !== message.total) {
      fetch.finish(null);
      return;
    }
    this.progressAt = Date.now();
    const data = Buffer.from(message.data, 'base64');
    fetch.total = message.total;
    fetch.received += data.byteLength;
    fetch.tries = 0;
    // Compressée, une révision ne dépasse pas sa taille de plus que l'en-tête de gzip.
    if (
      data.byteLength === 0 ||
      fetch.received > message.total ||
      message.total > fetch.size + 65_536
    ) {
      fetch.finish(null);
      return;
    }
    fetch.parts.push(data);
    if (fetch.received < message.total) {
      this.ask(fetch);
      return;
    }
    if (fetch.timer !== null) clearTimeout(fetch.timer);
    unzip(Buffer.concat(fetch.parts), { maxOutputLength: Math.max(1, fetch.size) }).then(
      (whole) => {
        fetch.finish(new Uint8Array(whole));
      },
      () => {
        fetch.finish(null);
      },
    );
  }

  private async onWant(gameId: string, sha: string, offset: number): Promise<void> {
    const { epoch, peerId } = this;
    if (peerId === null || !this.deps.games().includes(gameId)) return;
    let outgoing = this.outgoing;
    try {
      if (outgoing?.sha !== sha) {
        const data = await this.working(this.give(gameId, sha, peerId));
        if (this.epoch !== epoch) return;
        if (data === null) {
          const damaged =
            (await this.mayGive(gameId, sha, peerId)) &&
            (await this.deps.saves.isDamaged(gameId, sha));
          if (this.epoch === epoch)
            this.deps.send({ k: 'missing', game: gameId, sha, ...(damaged ? { damaged } : {}) });
          return;
        }
        outgoing = { sha, data: await zip(data, { level: 1 }) };
        if (this.epoch !== epoch) return;
        this.outgoing = outgoing;
      }
    } catch (error) {
      this.log('sync-read-failed', gameId, error);
      if (this.epoch === epoch) this.deps.send({ k: 'missing', game: gameId, sha });
      return;
    }
    if (offset >= outgoing.data.byteLength) return;
    const end = Math.min(outgoing.data.byteLength, offset + PART_BYTES);
    this.deps.send({
      k: 'part',
      game: gameId,
      sha,
      offset,
      total: outgoing.data.byteLength,
      data: outgoing.data.subarray(offset, end).toString('base64'),
    });
    if (end === outgoing.data.byteLength) this.outgoing = null;
  }

  private async give(gameId: string, sha: string, peerId: string): Promise<Uint8Array | null> {
    const allowed = await this.mayGive(gameId, sha, peerId);
    return allowed ? this.deps.saves.revision(gameId, sha) : null;
  }

  /** Seules les révisions d'une partie commune, citées par la tête, sortent de cette machine. */
  private async mayGive(gameId: string, sha: string, peerId: string): Promise<boolean> {
    const head = await this.deps.saves.head(gameId);
    if (head === null) return false;
    if (head.sha256 === sha) return shared(head, peerId);
    return (
      shared(head, peerId) &&
      head.backups.some((copy) => copy.sha256 === sha && mayLeave(copy, head, peerId))
    );
  }

  private log(event: string, gameId: string, error: unknown): void {
    this.deps.journal.write('warn', 'saves', event, {
      game: gameId,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

/**
 * Une copie sort si elle est à ces deux joueurs. Joueurs inconnus: seulement si la partie en cours
 * ne les dit pas non plus (un jeu qui ne les enregistre jamais); sinon c'est une copie de Duo 0.4,
 * peut-être celle d'un autre duo.
 */
function mayLeave(copy: SaveBackup, head: SaveHead, peerId: string): boolean {
  return copy.members === null ? head.members === null : copy.members.includes(peerId);
}

/** Même contenu, ou l'une descend de l'autre. */
function related(a: SaveHead, b: SaveHead): boolean {
  return a.sha256 === b.sha256 || a.ancestors.includes(b.sha256) || b.ancestors.includes(a.sha256);
}

function sharedWith(members: readonly string[] | null, peerId: string): boolean {
  return members === null || members.includes(peerId);
}

function shared(head: SaveHead, peerId: string): boolean {
  return sharedWith(head.members, peerId);
}

/** Ce que l'hôte accepte de laisser de côté: cette partie-là, ou celle qu'on ne connaît pas. */
function acceptanceKey(missed: Unreceived): string {
  return missed.head?.sha256 ?? missed.cause;
}
