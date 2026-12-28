// Tient la même partie sur les deux machines (ADR 0009, points 6 et 7; ADR 0030). À chaque
// connexion, chacune demande à l'autre ses têtes; après chaque écriture, l'hôte envoie la sienne.
// Celle à qui il manque une révision la demande morceau par morceau. Une révision n'est rangée
// qu'entière et vérifiée, et la tête ne change qu'ensuite: une coupure en plein transfert laisse
// les deux copies telles qu'elles étaient, et la connexion suivante recommence.
import { gunzip, gzip } from 'node:zlib';
import { promisify } from 'node:util';
import type { Journal } from '../journal';
import { PLATFORM_MAX_SAVE_BYTES, type LocalSaves } from './local-saves';
import { writeFailureOf, type WriteFailure } from './safe-write';
import {
  HEAD_LIMITS,
  contentOf,
  mergeHeads,
  nextHead,
  sameHead,
  type SaveBackup,
  type SaveHead,
} from './save-head';
import { PART_BYTES, type SaveMessage } from './save-wire';

const zip = promisify(gzip);
const unzip = promisify(gunzip);

/** Sans réponse à `compare`, l'autre Duo ne sait pas recopier les sauvegardes (0.4 et avant). */
const COMPARE_TIMEOUT_MS = 4000;
const PART_TIMEOUT_MS = 4000;
const PART_TRIES = 3;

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
  /** Les deux copies avaient divergé: `kept` est gardée, `other` mise de côté. */
  readonly onConflict: (gameId: string, kept: SaveHead, other: SaveHead) => void;
  /** Cette machine n'a pas pu écrire la copie reçue. */
  readonly onCopyFailure: (gameId: string, error: unknown) => void;
  /** Une sauvegarde de Duo 0.4 vient de dire à qui elle est: ses séances sont aux mêmes joueurs. */
  readonly onClaim: (gameId: string, members: readonly string[]) => Promise<void>;
  /** Des copies mises de côté sont arrivées ici. */
  readonly onCopies: (gameId: string) => void;
  /** Avancement de l'échange (salon à republier). */
  readonly onProgress: () => void;
  readonly journal: Journal;
  readonly compareTimeoutMs?: number;
  readonly partTimeoutMs?: number;
}

/**
 * `off`: pas d'autre machine; `comparing`: comparaison en cours; `ready`: comparé;
 * `unsupported`: l'autre Duo ne répond pas, chaque machine garde sa copie.
 */
export type SyncPhase = 'off' | 'comparing' | 'ready' | 'unsupported';

/** Copie de la partie chez l'autre: à jour, en route, ou absente (échec, Duo trop ancien). */
export type PeerCopy = 'up-to-date' | 'pending' | 'failed' | 'unsupported' | 'unknown';

/** Partie plus avancée chez l'autre, que cette machine n'a pas pu recevoir (HR01). */
export interface Unreceived {
  /** `null`: l'autre machine n'arrive pas à lire la sienne, on ne sait pas ce qu'elle contient. */
  readonly head: SaveHead | null;
  readonly cause: WriteFailure | 'transfer' | 'too-large' | 'unread' | 'damaged';
}

/** Résultat de la recherche d'une révision, ici puis en face. */
type Ensured = 'here' | 'transfer' | 'too-large';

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
    { sha: string | null; revision: number; ok: boolean }
  >();
  private readonly receivedHeads = new Map<string, number>();
  private readonly missed = new Map<string, Unreceived>();
  /** Jeux dont la sauvegarde d'ici n'a pas pu se lire à la dernière comparaison. */
  private readonly unreadHere = new Set<string>();
  private outgoing: { sha: string; data: Buffer } | null = null;
  private waiters: (() => void)[] = [];
  /** Une tête reçue pendant une partie hébergée ici n'a pas été suivie. */
  private skipped = false;

  constructor(private readonly deps: SaveSyncDeps) {}

  get phase(): SyncPhase {
    return this.phaseValue;
  }

  /** Les deux machines se voient (nouvelle liaison), ou la comparaison est à refaire. */
  connect(peerId: string): void {
    this.reset();
    this.peerId = peerId;
    this.phaseValue = 'comparing';
    this.compareTimer = setTimeout(() => {
      this.compareTimer = null;
      if (this.phaseValue !== 'comparing') return;
      this.phaseValue = 'unsupported';
      this.deps.journal.write('info', 'saves', 'sync-unsupported');
      this.changed();
    }, this.deps.compareTimeoutMs ?? COMPARE_TIMEOUT_MS);
    this.deps.send({ k: 'compare' });
    this.changed();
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
    if (this.phaseValue === 'off') return;
    this.reset();
    this.changed();
  }

  private reset(): void {
    this.epoch += 1;
    this.peerId = null;
    this.phaseValue = 'off';
    if (this.compareTimer !== null) clearTimeout(this.compareTimer);
    this.compareTimer = null;
    this.peerHeads.clear();
    this.missed.clear();
    this.unreadHere.clear();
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
    await this.waitFor(() => this.phaseValue !== 'comparing' && this.busy.size === 0, timeoutMs);
  }

  /** Ce que l'autre a de plus avancé et qui n'est pas arrivé ici. */
  unreceived(gameId: string): Unreceived | null {
    return this.missed.get(gameId) ?? null;
  }

  /** L'autre machine n'a pas pu recevoir la partie d'ici, ou celle-ci n'a pas pu se lire. */
  undelivered(gameId: string): boolean {
    return this.unreadHere.has(gameId) || this.peerHeads.get(gameId)?.ok === false;
  }

  /** Recommence l'échange dans les deux sens (bouton « Réessayer », de l'une ou l'autre place). */
  retry(): void {
    if (this.peerId === null) return;
    this.connect(this.peerId);
    void this.answerCompare();
  }

  peerRevision(gameId: string): number {
    return this.peerHeads.get(gameId)?.revision ?? 0;
  }

  /** `sha256`: révision en vigueur ici, `null` si cet ordinateur n'a pas de sauvegarde. */
  peerCopy(gameId: string, sha256: string | null): PeerCopy {
    if (this.phaseValue === 'off') return 'unknown';
    if (this.phaseValue === 'unsupported') return 'unsupported';
    if (sha256 === null) return 'unknown';
    const known = this.peerHeads.get(gameId);
    if (known !== undefined && !known.ok) return 'failed';
    return known?.sha === sha256 ? 'up-to-date' : 'pending';
  }

  /** Têtes reçues de l'autre machine pour ce jeu depuis le lancement de Duo. */
  received(gameId: string): number {
    return this.receivedHeads.get(gameId) ?? 0;
  }

  /** Attend que ce jeu soit comparé, `timeoutMs` au plus. */
  async settled(gameId: string, timeoutMs: number): Promise<void> {
    await this.waitFor(() => !this.isBusy(gameId), timeoutMs);
  }

  /** Attend que l'autre machine ait `head`, ou plus récent, `timeoutMs` au plus (fermeture). */
  async delivered(gameId: string, head: SaveHead, timeoutMs: number): Promise<void> {
    await this.waitFor(
      () =>
        this.peerCopy(gameId, head.sha256) !== 'pending' ||
        this.peerRevision(gameId) > head.revision,
      timeoutMs,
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
    const head = await this.ownHead(gameId, peerId);
    if (head !== null && this.epoch === epoch) this.announce(gameId, head);
  }

  announce(gameId: string, head: SaveHead): void {
    if (this.peerId === null || !shared(head, this.peerId)) return;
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

  receive(message: SaveMessage): void {
    switch (message.k) {
      case 'compare':
        void this.answerCompare();
        return;
      case 'compared':
        if (this.phaseValue !== 'comparing' && this.phaseValue !== 'unsupported') return;
        if (this.compareTimer !== null) clearTimeout(this.compareTimer);
        this.compareTimer = null;
        this.phaseValue = 'ready';
        this.changed();
        return;
      case 'head':
        this.onHead(message.game, message.head);
        return;
      case 'unread':
        if (this.deps.games().includes(message.game)) {
          this.missed.set(message.game, { head: null, cause: 'unread' });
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
        this.fetches.get(message.sha)?.finish(null);
        return;
      case 'have': {
        const known = this.peerHeads.get(message.game);
        this.peerHeads.set(message.game, {
          sha: message.sha,
          revision: known?.revision ?? 0,
          ok: message.ok,
        });
        this.noteRevision(message.game, message.revision ?? 0, 0);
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
    for (const gameId of this.deps.games()) {
      try {
        const head = await this.ownHead(gameId, peerId);
        if (this.epoch !== epoch) return;
        if (this.unreadHere.delete(gameId)) this.changed();
        if (head !== null) this.sendHead(gameId, head);
      } catch (error) {
        this.log('sync-read-failed', gameId, error);
        if (this.epoch !== epoch) return;
        this.unreadHere.add(gameId);
        this.deps.send({ k: 'unread', game: gameId });
      }
    }
    if (this.epoch === epoch) this.deps.send({ k: 'compared' });
  }

  /** Tête de ce jeu, si la partie est bien celle des deux joueurs présents. */
  private async ownHead(gameId: string, peerId: string): Promise<SaveHead | null> {
    const { saves, selfId } = this.deps;
    const head = await saves.head(gameId);
    if (head === null) return null;
    if (head.members !== null) {
      await this.claim(gameId, head.members);
      return shared(head, peerId) ? head : null;
    }
    const members = await saves.membersOf(gameId, head, selfId, peerId);
    if (members === null) return head;
    // Retenu dans la tête: la prochaine comparaison n'a plus à relire la révision.
    const claimed = await saves.updateHead(gameId, (current) =>
      current?.sha256 === head.sha256 && current.members === null
        ? // Les copies de Duo 0.4 gardent leurs joueurs inconnus: il empilait aussi les parties
          // d'un autre duo. Celle qu'on reprend passe ici à son tour.
          { ...current, members: [...members] }
        : null,
    );
    if (claimed?.sha256 === head.sha256) await this.claim(gameId, members);
    return claimed !== null && shared(claimed, peerId) ? claimed : null;
  }

  /**
   * Donne aux séances de Duo 0.4 les joueurs de la partie. Sans effet une fois fait; en échec, la
   * comparaison suivante recommence, et la sauvegarde n'en souffre pas.
   */
  private async claim(gameId: string, members: readonly string[]): Promise<void> {
    try {
      await this.deps.onClaim(gameId, members);
    } catch (error) {
      this.log('history-claim-failed', gameId, error);
    }
  }

  /** Avant d'héberger: reconnaît les joueurs d'une partie 0.4, que la première écriture changerait. */
  async recognize(gameId: string): Promise<void> {
    if (this.peerId !== null) await this.ownHead(gameId, this.peerId);
  }

  private onHead(gameId: string, head: SaveHead): void {
    const { peerId, epoch } = this;
    if (peerId === null || !this.deps.games().includes(gameId)) return;
    this.peerHeads.set(gameId, {
      sha: head.sha256,
      revision: this.peerRevision(gameId),
      ok: true,
    });
    this.receivedHeads.set(gameId, this.received(gameId) + 1);
    this.busy.set(gameId, (this.busy.get(gameId) ?? 0) + 1);
    this.changed();
    const previous = this.queues.get(gameId) ?? Promise.resolve();
    const next = previous
      .then(() => (this.epoch === epoch ? this.absorb(gameId, head, peerId, epoch) : undefined))
      .catch(async (error: unknown) => {
        this.log('sync-failed', gameId, error);
        const own = await this.deps.saves.head(gameId).catch(() => null);
        if (this.epoch !== epoch) return;
        this.noteRevision(gameId, head.revision, own?.revision ?? 0);
        // Leur partie est en retard sur celle d'ici: rien d'important ne manque.
        if (own !== null && shared(own, peerId) && mergeHeads(own, head).head.sha256 === own.sha256)
          return;
        this.missed.set(gameId, { head, cause: writeFailureOf(error) });
        this.deps.onCopyFailure(gameId, error);
        this.deps.send({ k: 'have', game: gameId, sha: null, ok: false });
      })
      .finally(() => {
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
    const mine = stored === null ? null : await this.ownHead(gameId, peerId);
    if (mine === null && stored !== null) {
      // Ici, une partie jouée avec quelqu'un d'autre: la leur la remplace, la nôtre reste de côté.
      await this.adoptOver(gameId, theirs, 'replaced', epoch);
      return;
    }
    const merge = mine === null ? null : mergeHeads(mine, theirs);
    const goal = merge?.head ?? theirs;

    // Tout ce que la nouvelle tête désigne doit être là avant qu'elle ne change.
    const found = await this.ensure(gameId, goal.sha256, goal.size, epoch);
    if (found !== 'here') {
      if (this.epoch !== epoch) return;
      // La copie d'ici est abîmée et l'autre n'a pas la même: la sienne vaut mieux que rien.
      // Sauf si une copie d'ici, lisible, est plus récente: le salon la propose déjà, et le dit.
      if (goal.sha256 === mine?.sha256) {
        const ours = (await saves.backups(gameId)).find((copy) => copy.reason === 'previous');
        if (ours === undefined || ours.revision <= theirs.revision)
          await this.adoptOver(gameId, theirs, 'previous', epoch);
      } else this.notReceived(gameId, theirs, found, mine);
      return;
    }
    if (merge?.relation === 'diverged' && mine !== null) {
      const other = await this.ensure(gameId, theirs.sha256, theirs.size, epoch);
      if (this.epoch !== epoch) return;
      if (other !== 'here') {
        // La nôtre l'emporte et l'autre n'est pas arrivée: elle reste en copie chez lui. Les deux
        // savent qu'elle existe; la prochaine comparaison ira la chercher.
        this.sayConflict(gameId, mine, theirs);
        this.sendHave(gameId, mine);
        return;
      }
    }
    if (this.epoch !== epoch) return;

    const progress = { skipped: false };
    const written = await saves.updateHead(gameId, (current) => {
      const next =
        current === null
          ? theirs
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
    this.missed.delete(gameId);
    if (this.epoch !== epoch) return;
    this.sendHave(gameId, written);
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
      this.sayConflict(gameId, kept, other);
    }
    void this.fetchSetAside(gameId, written.backups, epoch);
  }

  private sayConflict(gameId: string, kept: SaveHead, other: SaveHead): void {
    this.deps.journal.write('warn', 'saves', 'sync-conflict', {
      game: gameId,
      kept: kept.revision,
      other: other.revision,
    });
    this.deps.onConflict(gameId, kept, other);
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
    cause: Unreceived['cause'],
    mine: SaveHead | null,
  ): void {
    this.missed.set(gameId, { head: theirs, cause });
    this.deps.send({ k: 'have', game: gameId, sha: mine?.sha256 ?? null, ok: false });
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
  ): Promise<void> {
    const found = await this.ensure(gameId, theirs.sha256, theirs.size, epoch);
    if (found !== 'here') {
      if (this.epoch === epoch) this.notReceived(gameId, theirs, found, null);
      return;
    }
    const content = contentOf(theirs);
    const written = await this.deps.saves.updateHead(gameId, (current) =>
      // Relu ici, dans la file de l'emplacement: la partie a pu se charger pendant le transfert.
      this.isFrozen(gameId) ? null : nextHead(current, content, { reason, floor: theirs.revision }),
    );
    if (written?.sha256 !== theirs.sha256 || this.epoch !== epoch) return;
    this.missed.delete(gameId);
    this.sendHead(gameId, written);
    this.sendHave(gameId, written);
    await this.deps.onChange(gameId);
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
      return 'transfer';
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
    if (fetch.timer !== null) clearTimeout(fetch.timer);
    fetch.timer = setTimeout(() => {
      fetch.tries += 1;
      if (fetch.tries >= PART_TRIES) fetch.finish(null);
      else this.ask(fetch);
    }, this.deps.partTimeoutMs ?? PART_TIMEOUT_MS);
    this.deps.send({ k: 'want', game: fetch.gameId, sha: fetch.sha, offset: fetch.received });
  }

  private onPart(message: Extract<SaveMessage, { k: 'part' }>): void {
    const fetch = this.fetches.get(message.sha);
    // Morceau en double (demande répétée après un silence): déjà reçu.
    if (fetch?.received !== message.offset) return;
    if (fetch.total !== null && fetch.total !== message.total) {
      fetch.finish(null);
      return;
    }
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
        const allowed = await this.mayGive(gameId, sha, peerId);
        const data = allowed ? await this.deps.saves.revision(gameId, sha) : null;
        if (this.epoch !== epoch) return;
        if (data === null) {
          this.deps.send({ k: 'missing', game: gameId, sha });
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
