// Recherche et téléchargement des jeux publiés (ADR 0010, points 2 et 4).
// Le catalogue est lu une fois le lanceur affiché, puis toutes les 6 heures;
// un nouveau jeu ou une version plus récente, que cette version de Duo sait
// faire tourner, est téléchargé dans `games/.incoming/` (`.part`), contrôlé
// (taille, SHA-256), puis confié à l'installateur. Jamais pendant un salon ou
// une partie: un téléchargement en cours est interrompu et repris au retour.
// Échec: nouvel essai après 1, 5 puis 15 minutes, puis on attend la recherche
// suivante.
// Patch 0.3.1: le catalogue est lu avec un délai court (UPDATE_CONFIG), l'état
// de chaque mise à jour (progression, installation, échec) est publié à
// l'interface, et le téléchargement continue dans un salon (seule une partie
// l'interrompt) pour que le salon montre la progression.
import { createHash, type Hash } from 'node:crypto';
import { createReadStream, createWriteStream, type WriteStream } from 'node:fs';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';
import {
  MAX_CATALOGUE_BYTES,
  compareVersions,
  packageFileName,
  parseCatalogueText,
  type CatalogueEntry,
} from '@duo/paquet';
import type { GameUpdateView, UpdateCheckView, UpdateFailureReason } from '../../shared/updates';
import {
  HELD_PATIENCE_MS,
  isAbsent,
  noAnswer,
  patiently,
  watch,
  withRetries,
  writeFailureOf,
  type WriteFailure,
} from '../data/safe-write';
import type { Journal } from '../journal';
import type { InstallOutcome, InstallRequest } from './installer';
import { bridgeCovers } from './manifest';
import { UPDATE_CONFIG } from './update-config';

export const CATALOGUE_URL =
  'https://github.com/Haeev/duo/releases/download/catalogue/catalogue.json';

/** État publié à l'interface. */
export interface UpdatesSnapshot {
  readonly check: UpdateCheckView;
  /** Par identifiant de jeu. */
  readonly games: ReadonlyMap<string, GameUpdateView>;
}

/** Sous-ensemble de `fetch` employé: `net.fetch` d'Electron (mandataire du système) ou celui de Node. */
export type FetchLike = (
  url: string,
  init: { readonly signal: AbortSignal; readonly headers?: Readonly<Record<string, string>> },
) => Promise<Response>;

export interface UpdaterDeps {
  readonly catalogueUrl: string;
  readonly fetch: FetchLike;
  /** `games/.incoming`. */
  readonly incomingDir: string;
  readonly install: (request: InstallRequest) => Promise<InstallOutcome>;
  /** Version que Duo fait tourner pour ce jeu, `null` s'il est absent. */
  readonly effectiveVersion: (id: string) => string | null;
  /** Faux pendant une partie (le salon n'interrompt plus le téléchargement). */
  readonly isIdle: () => boolean;
  /** Adresses de paquets admises (https seulement dans les versions publiées). */
  readonly allowUrl: (url: string) => boolean;
  /** Jeu présent mais dont un fichier est tenu: le retélécharger ne servirait à rien. */
  readonly isHeld?: (id: string) => boolean;
  /** Cette version s'est abîmée trop de fois: elle attend que le joueur la redemande. */
  readonly isParked?: (id: string, version: string) => boolean;
  /** Jeu abîmé: la même version le répare. */
  readonly isBroken?: (id: string) => boolean;
  /** L'installateur a trouvé ce jeu déjà là: la bibliothèque ne le montrait peut-être pas. */
  readonly onPresent?: (id: string, version: string) => Promise<void> | void;
  /** Ce qui a empêché d'avoir le paquet: le système, son contenu, ou la connexion. */
  readonly onFailed?: (id: string, cause: DownloadFailure) => void;
  /** Un jeu abîmé, ou sa version récente, n'attend plus qu'Internet: la recherche recommence chaque minute, sans bruit. */
  readonly awaitsNetwork?: () => boolean;
  readonly awaitingMs?: number;
  readonly downloadStallMs?: number;
  readonly onInstalled: (outcome: Extract<InstallOutcome, { ok: true }>) => Promise<void> | void;
  readonly journal: Journal;
  readonly retryDelaysMs?: readonly number[];
  readonly intervalMs?: number;
  readonly catalogueTimeoutMs?: number;
  readonly staleAfterMs?: number;
  readonly doneVisibleMs?: number;
  /** Changement de l'état publié (progression comprise). */
  readonly onStatus?: (snapshot: UpdatesSnapshot) => void;
  readonly now?: () => number;
}

export type DownloadFailure = WriteFailure | 'refused' | 'download';

export type CheckResult =
  | { readonly kind: 'done'; readonly installed: number }
  | { readonly kind: 'deferred' }
  | {
      readonly kind: 'failed';
      readonly step: 'catalogue' | 'download' | 'install';
      readonly detail: string;
    };

class Busy extends Error {}

/** Plus rien ne venait: ce qui est reçu reste, et le téléchargement reprendra là. */
class Stalled extends Error {}

/** Ce que le serveur donne n'est pas ce paquet: rien n'en vaut la peine. */
class WrongContent extends Error {}

/** « Jouer quand même » vaut jusqu'à l'installation, d'un essai automatique à l'autre. */
function isAccepted(status: GameUpdateView): boolean {
  return status.kind !== 'installing' && status.kind !== 'done' && status.playAnyway === true;
}

/** Archive reçue dont l'empreinte SHA-256 diffère de celle du catalogue: jamais installée. */
/** Le catalogue a répondu, mais mal: Internet n'y est pour rien. */
class BadAnswer extends Error {}

class IntegrityError extends Error {}

/** Paquet reçu entier, que le système n'a pas laissé ranger: il resservira. */
class NotPlaced extends Error {
  readonly failure: WriteFailure;

  constructor(error: unknown) {
    super(describe(error));
    // Reçu à l'instant, et déjà plus là: un autre programme l'a retiré.
    this.failure = isAbsent(error) ? 'locked' : writeFailureOf(error);
  }
}

/** Disque plein ou fichier tenu: la connexion n'y est pour rien. */
function failureOf(error: unknown): DownloadFailure {
  if (error instanceof IntegrityError) return 'refused';
  if (error instanceof NotPlaced) return error.failure;
  const failure = writeFailureOf(error);
  return failure === 'other' ? 'download' : failure;
}

function reasonOf(failure: WriteFailure): UpdateFailureReason {
  return failure === 'locked' ? 'held' : failure;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export class GameUpdater {
  private interval: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  private running: Promise<CheckResult> | null = null;
  private pending = false;
  private abort: AbortController | null = null;
  private stopped = false;
  private checkView: UpdateCheckView = { kind: 'never' };
  private readonly statuses = new Map<string, GameUpdateView>();
  private readonly doneTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private lastCheckAt: number | null = null;
  /** Paquets qui ont déjà servi à réparer leur jeu, ou n'ont pas pu: pas deux fois sans qu'on le demande. */
  private readonly useless = new Set<string>();
  /** Parmi eux, ceux dont le jeu s'est relu sain. */
  private readonly proven = new Set<string>();
  /** Dernier catalogue lu. */
  private catalogue: readonly CatalogueEntry[] | null = null;
  private reached = false;
  /** Une recherche par minute est en cours, faute d'Internet. */
  private awaiting = false;
  /** La prochaine recherche ne se montre pas: personne ne l'a demandée. */
  private quiet = false;

  constructor(private readonly deps: UpdaterDeps) {}

  snapshot(): UpdatesSnapshot {
    return { check: this.checkView, games: new Map(this.statuses) };
  }

  private emit(): void {
    this.deps.onStatus?.(this.snapshot());
  }

  private setStatus(id: string, status: GameUpdateView | null): void {
    const timer = this.doneTimers.get(id);
    if (timer !== undefined) clearTimeout(timer);
    this.doneTimers.delete(id);
    if (status === null) this.statuses.delete(id);
    else this.statuses.set(id, status);
    if (status?.kind === 'done') {
      this.doneTimers.set(
        id,
        setTimeout(() => {
          this.doneTimers.delete(id);
          if (this.statuses.get(id)?.kind === 'done') {
            this.statuses.delete(id);
            this.emit();
          }
        }, this.deps.doneVisibleMs ?? UPDATE_CONFIG.doneVisibleMs),
      );
    }
    this.emit();
  }

  private now(): number {
    return (this.deps.now ?? Date.now)();
  }

  /** Bibliothèque ou salon ouvert: contrôle rapide si le dernier date de plus de quelques minutes. */
  checkIfStale(): void {
    if (this.stopped || this.running !== null) return;
    const after = this.deps.staleAfterMs ?? UPDATE_CONFIG.staleAfterMs;
    if (this.lastCheckAt !== null && this.now() - this.lastCheckAt < after) return;
    void this.check();
  }

  /** Bouton « Réessayer »: nouvelle recherche tout de suite. */
  retry(): Promise<CheckResult> {
    this.failures = 0;
    this.useless.clear();
    return this.check();
  }

  /** Recherche qui tient compte de ce qui vient de changer: celle en cours l'ignorait peut-être. */
  async checkAnew(): Promise<CheckResult> {
    await this.running?.catch(() => undefined);
    return this.check();
  }

  /** Ce que le dernier catalogue lu propose pour ce jeu; `null`: aucun n'a encore pu se lire. */
  offer(id: string): {
    readonly name: string | null;
    readonly version: string | null;
    readonly usable: boolean;
  } | null {
    if (this.catalogue === null) return null;
    const entry = this.catalogue.find((known) => known.id === id);
    return entry === undefined
      ? { name: null, version: null, usable: false }
      : {
          name: entry.manifeste.nom,
          version: entry.version,
          usable: bridgeCovers(entry.manifeste.sdk),
        };
  }

  /** Une plus ancienne la remplace: si son paquet avait bien réparé le jeu, il peut resservir. */
  owes(id: string, version: string): void {
    const known = `${id}@${version}`;
    if (this.proven.delete(known)) this.useless.delete(known);
  }

  /** La dernière recherche finie a lu le catalogue. */
  isOnline(): boolean {
    return this.reached;
  }

  /** Remis en place sans passer par ici: l'échec d'une version qu'il a déjà ne le bloque plus. */
  settled(id: string, version: string): void {
    const status = this.statuses.get(id);
    if (status?.kind === 'failed' && compareVersions(status.version, version) <= 0)
      this.setStatus(id, null);
  }

  /** Bouton « Jouer quand même » après un échec: la version installée reste jouable. */
  playAnyway(id: string): void {
    const status = this.statuses.get(id);
    if (status?.kind !== 'failed') return;
    this.setStatus(id, { ...status, playAnyway: true });
  }

  /** Première recherche tout de suite (le lanceur est affiché), puis toutes les 6 heures. */
  start(): void {
    this.stopped = false;
    this.interval = setInterval(() => {
      this.failures = 0;
      void this.check();
    }, this.deps.intervalMs ?? UPDATE_CONFIG.intervalMs);
    void this.check();
  }

  stop(): void {
    this.stopped = true;
    if (this.interval !== null) clearInterval(this.interval);
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.interval = null;
    this.retryTimer = null;
    for (const timer of this.doneTimers.values()) clearTimeout(timer);
    this.doneTimers.clear();
    this.abort?.abort();
  }

  /** Relu après chaque attente: Duo a pu se fermer entre-temps. */
  private isStopped(): boolean {
    return this.stopped;
  }

  /** Salon ouvert ou partie lancée: le téléchargement en cours s'interrompt. */
  suspend(): void {
    this.abort?.abort();
  }

  /** Retour au salon ou à la bibliothèque: une recherche reportée reprend. */
  resume(): void {
    if (this.pending && this.running === null && !this.stopped) void this.check();
  }

  /** Une recherche à la fois; reportée si Duo n'est pas au repos. */
  check(): Promise<CheckResult> {
    if (this.running !== null) return this.running;
    if (this.stopped) return Promise.resolve({ kind: 'deferred' });
    const run = this.runCheck().finally(() => {
      this.running = null;
    });
    this.running = run;
    return run;
  }

  private async runCheck(): Promise<CheckResult> {
    if (!this.deps.isIdle()) {
      this.pending = true;
      return { kind: 'deferred' };
    }
    this.pending = false;
    const result = await this.attempt();
    if (result.kind === 'failed' && result.step === 'catalogue' && this.awaitsNetwork()) {
      if (!this.awaiting) {
        this.awaiting = true;
        this.deps.journal.write('warn', 'games', 'awaiting-network', { detail: result.detail });
      }
      this.failures = 0;
      this.again(this.deps.awaitingMs ?? UPDATE_CONFIG.awaitingMs);
      return result;
    }
    this.endWait();
    if (result.kind === 'deferred') this.pending = true;
    if (result.kind === 'failed') {
      this.failures += 1;
      const delays = this.deps.retryDelaysMs ?? UPDATE_CONFIG.retryDelaysMs;
      const delay = delays[this.failures - 1];
      this.deps.journal.write('warn', 'games', 'update-failed', {
        step: result.step,
        detail: result.detail,
        failures: this.failures,
        retryInMs: delay ?? null,
      });
      if (delay !== undefined) this.again(delay);
    } else if (result.kind === 'done') {
      this.failures = 0;
    }
    return result;
  }

  private awaitsNetwork(): boolean {
    return !this.stopped && this.deps.awaitsNetwork?.() === true;
  }

  private endWait(): void {
    if (!this.awaiting) return;
    this.awaiting = false;
    this.deps.journal.write('info', 'games', 'awaiting-network-over', {});
  }

  /** Une seule recherche prévue à la fois. */
  private again(delayMs: number): void {
    if (this.retryTimer !== null) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (this.stopped) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      // Remis entre-temps: la recherche reprend son rythme ordinaire.
      if (this.awaiting && !this.awaitsNetwork()) this.endWait();
      else {
        this.quiet = this.awaiting;
        void this.check();
      }
    }, delayMs);
  }

  private async attempt(): Promise<CheckResult> {
    let entries: readonly CatalogueEntry[];
    // Chaque minute, la bibliothèque n'a pas à dire qu'elle vérifie.
    const { quiet } = this;
    this.quiet = false;
    if (!quiet) {
      this.checkView = { kind: 'checking' };
      this.emit();
    }
    try {
      entries = await this.readCatalogue();
    } catch (error) {
      this.lastCheckAt = this.now();
      // Hors ligne ou délai dépassé: rien n'est bloqué; une mise à jour seulement annoncée est oubliée.
      this.checkView = {
        kind: 'unreachable',
        ...(error instanceof BadAnswer ? { answered: true as const } : {}),
      };
      this.reached = false;
      for (const [id, status] of this.statuses) {
        // Un accord donné vaut jusqu'à l'installation, catalogue lu ou non.
        if (status.kind === 'available' && !isAccepted(status)) this.statuses.delete(id);
      }
      this.emit();
      return { kind: 'failed', step: 'catalogue', detail: describe(error) };
    }
    this.lastCheckAt = this.now();
    this.catalogue = entries;
    this.reached = true;
    const wanted = entries.filter((entry) => {
      const current = this.deps.effectiveVersion(entry.id);
      const order = current === null ? 1 : compareVersions(entry.version, current);
      const mends = order === 0 && this.deps.isBroken?.(entry.id) === true;
      const newer = (order > 0 || mends) && !this.useless.has(`${entry.id}@${entry.version}`);
      // Version que cette application ne sait pas faire tourner: indisponible (M-13), pas téléchargée.
      if (this.deps.isHeld?.(entry.id) === true) return false;
      if (order > 0 && this.deps.isParked?.(entry.id, entry.version) === true) return false;
      return newer && bridgeCovers(entry.manifeste.sdk) && this.deps.allowUrl(entry.url);
    });
    if (this.isStopped()) return { kind: 'deferred' };
    // Tenu ou en réparation locale, un jeu aura peut-être encore besoin de son paquet.
    await this.sweepIncoming(
      entries.filter((entry) => wanted.includes(entry) || this.deps.isHeld?.(entry.id) === true),
    );
    for (const [id, status] of this.statuses) {
      // Paquet écarté après un essai: l'échec, et « Réessayer », restent affichés.
      const stays =
        status.kind === 'done' ||
        (status.kind === 'failed' && this.useless.has(`${id}@${status.version}`));
      if (!stays && !wanted.some((entry) => entry.id === id)) {
        this.statuses.delete(id);
      }
    }
    for (const entry of wanted) {
      const known = this.statuses.get(entry.id);
      // Un échec déjà accepté par « Jouer quand même » le reste jusqu'au succès.
      const accepted = known?.version === entry.version && isAccepted(known);
      if (!accepted) this.statuses.set(entry.id, { kind: 'available', version: entry.version });
    }
    this.checkView = { kind: 'ok' };
    this.emit();
    let installed = 0;
    let failure: CheckResult | null = null;
    for (const entry of wanted) {
      if (this.isStopped() || !this.deps.isIdle()) return { kind: 'deferred' };
      const known = this.statuses.get(entry.id);
      const playAnyway = known !== undefined && isAccepted(known);
      const accepted = playAnyway ? { playAnyway } : {};
      this.setStatus(entry.id, {
        kind: 'downloading',
        version: entry.version,
        progress: 0,
        ...accepted,
      });
      let archive: string;
      try {
        archive = await this.download(entry, playAnyway);
      } catch (error) {
        if (error instanceof Busy) {
          this.setStatus(entry.id, { kind: 'available', version: entry.version, ...accepted });
          return { kind: 'deferred' };
        }
        // Les autres jeux continuent: un échec ne laisse pas leurs mises à jour en attente.
        // La version installée n'est pas touchée: elle reste jouable (« Jouer quand même »).
        const placing = error instanceof NotPlaced;
        const reason = failureOf(error);
        const cause =
          reason === 'refused' ? 'integrity' : reason === 'download' ? 'download' : 'install';
        this.deps.onFailed?.(entry.id, reason);
        this.setStatus(entry.id, {
          kind: 'failed',
          version: entry.version,
          playAnyway,
          cause,
          ...(error instanceof Stalled ? { why: 'slow' as const } : {}),
          ...(reason === 'refused' || reason === 'download' ? {} : { why: reasonOf(reason) }),
        });
        failure ??= {
          kind: 'failed',
          step: placing ? 'install' : 'download',
          detail: `${entry.id}@${entry.version}: ${describe(error)}`,
        };
        continue;
      }
      if (this.isStopped() || !this.deps.isIdle()) {
        // L'archive contrôlée reste dans `.incoming`, pour la recherche suivante.
        this.setStatus(entry.id, { kind: 'available', version: entry.version, ...accepted });
        return { kind: 'deferred' };
      }
      this.setStatus(entry.id, { kind: 'installing', version: entry.version });
      const mends = this.deps.isBroken?.(entry.id) === true;
      const outcome = await this.deps.install({
        archive,
        move: true,
        expected: { id: entry.id, version: entry.version },
        ...(entry.sha256 === undefined ? {} : { sha256: entry.sha256 }),
      });
      if (!outcome.ok && outcome.reason === 'busy') {
        this.setStatus(entry.id, { kind: 'available', version: entry.version, ...accepted });
        return { kind: 'deferred' };
      }
      // Fichier tenu ou disque plein un instant: le paquet, bon, resservira au prochain essai.
      const passing = !outcome.ok && outcome.reason === 'io';
      if (!passing) await this.discard(archive);
      // Un antivirus peut reprendre le même fichier après chaque pose: une fois suffit.
      // Refusé une fois, le même contenu le sera toujours, jeu abîmé ou non.
      const refused =
        !outcome.ok && (outcome.reason === 'invalid' || outcome.reason === 'unsupported');
      if ((mends && !passing) || refused) this.useless.add(`${entry.id}@${entry.version}`);
      if (outcome.ok) {
        installed += 1;
        this.deps.journal.write('info', 'games', 'game-installed', {
          id: outcome.id,
          version: outcome.version,
          previous: outcome.previous,
        });
        await this.deps.onInstalled(outcome);
        if (this.deps.isBroken?.(entry.id) !== true && this.deps.isHeld?.(entry.id) !== true)
          this.proven.add(`${entry.id}@${entry.version}`);
        if (this.deps.isBroken?.(entry.id) === true)
          this.setStatus(entry.id, {
            kind: 'failed',
            version: entry.version,
            playAnyway,
            cause: 'install',
          });
        // Tenu juste après sa pose: rien ne se dit à jour avant d'être montré.
        else
          this.setStatus(
            entry.id,
            this.deps.isHeld?.(entry.id) === true ? null : { kind: 'done', version: entry.version },
          );
      } else if (outcome.reason === 'not-newer') {
        await this.deps.onPresent?.(entry.id, outcome.version);
        this.setStatus(entry.id, null);
      } else {
        this.setStatus(entry.id, {
          kind: 'failed',
          version: entry.version,
          playAnyway,
          cause: 'install',
          why:
            outcome.reason === 'invalid'
              ? 'refused'
              : outcome.reason === 'unsupported'
                ? 'unsupported'
                : reasonOf(outcome.cause ?? 'other'),
        });
        failure ??= {
          kind: 'failed',
          step: 'install',
          detail: `${entry.id}@${entry.version}: ${JSON.stringify(outcome)}`,
        };
      }
    }
    return failure ?? { kind: 'done', installed };
  }

  private async readCatalogue(): Promise<readonly CatalogueEntry[]> {
    const signal = AbortSignal.timeout(
      this.deps.catalogueTimeoutMs ?? UPDATE_CONFIG.catalogueTimeoutMs,
    );
    const response = await this.deps.fetch(this.deps.catalogueUrl, { signal });
    if (!response.ok) throw new BadAnswer(`catalogue: HTTP ${response.status}`);
    const text = await response.text();
    if (text.length > MAX_CATALOGUE_BYTES) throw new BadAnswer('catalogue trop gros');
    const parsed = parseCatalogueText(text);
    if (!parsed.ok) throw new BadAnswer(`catalogue écarté: ${parsed.reason}`);
    if (parsed.skipped > 0) {
      this.deps.journal.write('warn', 'games', 'catalogue-entries-skipped', {
        count: parsed.skipped,
      });
    }
    return parsed.entries;
  }

  /** Paquets gardés pour un essai de plus, et dont plus personne ne veut. */
  private async sweepIncoming(wanted: readonly CatalogueEntry[]): Promise<void> {
    const keep = new Set(wanted.map((entry) => packageFileName(entry.id, entry.version)));
    const dir = this.deps.incomingDir;
    const names = await patiently(`dossier ${dir}`, () => readdir(dir), 0).catch(
      (): string[] => [],
    );
    for (const name of names) {
      if (!keep.has(name.replace(/\.part$/, ''))) await this.discard(path.join(dir, name));
    }
  }

  /** Tenu, ou disque muet, il s'effacera une autre fois: rien n'attend après lui. */
  private async discard(file: string): Promise<void> {
    await patiently(`ménage ${file}`, () => rm(file, { force: true }), 0).catch(() => undefined);
  }

  /** Taille du fichier; `null` s'il n'est pas là. */
  private async sizeOf(file: string): Promise<number | null> {
    try {
      return (await patiently(`taille ${file}`, () => stat(file), HELD_PATIENCE_MS)).size;
    } catch (error) {
      if (writeFailureOf(error) === 'stuck') throw new NotPlaced(error);
      return null;
    }
  }

  /** Relit `file` en entier. Une lecture muette ne finit pas d'elle-même; lente, elle a tout son temps. */
  private async reread(file: string, take: (chunk: Buffer) => void): Promise<void> {
    const stream = createReadStream(file);
    const stuck = Promise.withResolvers<never>();
    const timer = setTimeout(() => {
      stuck.reject(noAnswer());
      stream.destroy();
    }, this.deps.downloadStallMs ?? UPDATE_CONFIG.downloadStallMs);
    const read = async (): Promise<void> => {
      for await (const chunk of stream) {
        timer.refresh();
        take(chunk as Buffer);
      }
    };
    try {
      await Promise.race([stuck.promise, watch(read())]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** Déjà reçu, entier, et resté là faute d'avoir pu s'installer. */
  private async received(entry: CatalogueEntry, file: string): Promise<boolean> {
    if (entry.sha256 === undefined) return false;
    if ((await this.sizeOf(file)) !== entry.taille) return false;
    const read = async (): Promise<boolean> => {
      const hash = createHash('sha256');
      await this.reread(file, (chunk) => hash.update(chunk));
      return hash.digest('hex') === entry.sha256;
    };
    try {
      return await withRetries(read, HELD_PATIENCE_MS);
    } catch (error) {
      // Tenu par un autre programme, il est peut-être bon: le retélécharger ne servirait à rien.
      const failure = writeFailureOf(error);
      if (failure === 'stuck' || (!isAbsent(error) && failure === 'locked'))
        throw new NotPlaced(error);
      return false;
    }
  }

  /** Le contenu vient d'être jugé bon: une panne d'ici là n'accuse ni lui, ni Internet. */
  private async place(partial: string, target: string): Promise<string> {
    try {
      await patiently(`pose ${target}`, () => rename(partial, target), HELD_PATIENCE_MS);
      return target;
    } catch (error) {
      throw new NotPlaced(error);
    }
  }

  /** Octets déjà reçus d'un téléchargement coupé, comptés dans `hash`; 0: tout est à prendre. */
  private async resumable(entry: CatalogueEntry, partial: string, hash: Hash): Promise<number> {
    if (entry.sha256 === undefined) return 0;
    try {
      const size = (await this.sizeOf(partial)) ?? 0;
      if (size === 0 || size >= entry.taille) return 0;
      let read = 0;
      await this.reread(partial, (chunk) => {
        read += chunk.length;
        hash.update(chunk);
      });
      return read === size ? size : 0;
    } catch (error) {
      if (error instanceof NotPlaced) throw error;
      if (writeFailureOf(error) === 'stuck') throw new NotPlaced(error);
      return 0;
    }
  }

  /** Télécharge un paquet dans `.incoming`, contrôle sa taille et son empreinte. */
  private async download(entry: CatalogueEntry, playAnyway: boolean): Promise<string> {
    const dir = this.deps.incomingDir;
    await patiently(`création ${dir}`, () => mkdir(dir, { recursive: true }), HELD_PATIENCE_MS);
    const target = path.join(this.deps.incomingDir, packageFileName(entry.id, entry.version));
    if (await watch(this.received(entry, target))) return target;
    const partial = `${target}.part`;
    if (await watch(this.received(entry, partial))) return this.place(partial, target);
    const hash = createHash('sha256');
    const kept = await this.resumable(entry, partial, hash);
    // Duo a pu se fermer, ou une partie commencer, pendant ces relectures.
    if (this.isStopped() || !this.deps.isIdle()) throw new Busy('Duo se ferme, ou une partie');
    const controller = new AbortController();
    this.abort = controller;
    // Une connexion muette ne finit pas d'elle-même: le jeu attendrait sans fin.
    const stall = new Stalled('téléchargement figé: plus rien ne vient');
    let sink: WriteStream | null = null;
    const stuck = Promise.withResolvers<never>();
    stuck.promise.catch(() => undefined);
    const timer = setTimeout(() => {
      // Des octets reçus attendent encore le disque: la connexion n'y est pour rien. Interrompu, le flux
      // attendrait lui aussi sa réponse: on n'attend plus le flux.
      const reason = (sink?.writableLength ?? 0) > 0 ? noAnswer() : stall;
      controller.abort(reason);
      if (reason !== stall) stuck.reject(reason);
    }, this.deps.downloadStallMs ?? UPDATE_CONFIG.downloadStallMs);
    try {
      const response = await this.deps.fetch(entry.url, {
        signal: controller.signal,
        ...(kept === 0 ? {} : { headers: { Range: `bytes=${kept}-` } }),
      });
      // Panne passagère du serveur: ce qui est déjà reçu resservira.
      if (response.status >= 500 || response.status === 429 || response.status === 408)
        throw new Error(`HTTP ${response.status}`);
      if (!response.ok || response.body === null) throw new WrongContent(`HTTP ${response.status}`);
      const resumed =
        kept > 0 &&
        response.status === 206 &&
        response.headers.get('content-range')?.startsWith(`bytes ${kept}-`) === true;
      if (response.status === 206 && !resumed) throw new WrongContent('reprise ailleurs que prévu');
      const start = resumed ? kept : 0;
      const declared = Number(response.headers.get('content-length') ?? Number.NaN);
      if (Number.isFinite(declared) && declared !== entry.taille - start) {
        throw new WrongContent(`taille annoncée ${declared}, ${entry.taille - start} attendus`);
      }
      // Le serveur reprend du début: ce que l'on gardait ne sert plus.
      const digestOf = resumed ? hash : createHash('sha256');
      let received = start;
      let shown = 0;
      const progress = (fraction: number): void => {
        // Une publication par point de pourcentage, pas une par paquet réseau.
        const step = Math.floor(fraction * 100);
        if (step === shown) return;
        shown = step;
        this.setStatus(entry.id, {
          kind: 'downloading',
          version: entry.version,
          progress: Math.min(1, fraction),
          ...(playAnyway ? { playAnyway } : {}),
        });
      };
      const meter = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          received += chunk.length;
          timer.refresh();
          progress(received / entry.taille);
          if (received > entry.taille) {
            callback(new WrongContent(`plus de ${entry.taille} octets reçus`));
            return;
          }
          digestOf.update(chunk);
          callback(null, chunk);
        },
      });
      sink = createWriteStream(partial, { flags: resumed ? 'a' : 'w' });
      await Promise.race([
        stuck.promise,
        watch(
          pipeline(Readable.fromWeb(response.body as WebReadableStream<Uint8Array>), meter, sink, {
            signal: controller.signal,
          }),
        ),
      ]);
      if (received !== entry.taille)
        throw new Error(`${received} octets reçus, ${entry.taille} attendus`);
      // Fichier abîmé ou remplacé: supprimé, la recherche suivante recommence (UX 7.3).
      // Catalogue ancien sans empreinte: seule la signature du paquet, contrôlée à l'installation, protège.
      const digest = digestOf.digest('hex');
      if (entry.sha256 === undefined) {
        this.deps.journal.write('warn', 'games', 'catalogue-entry-without-sha256', {
          id: entry.id,
          version: entry.version,
        });
      } else if (digest !== entry.sha256) {
        throw new IntegrityError(`empreinte SHA-256 ${digest}, ${entry.sha256} attendue`);
      }
      return await this.place(partial, target);
    } catch (error) {
      if (error instanceof NotPlaced) throw error;
      // Coupé en route, il reprendra où il en est; son empreinte entière jugera le tout.
      const cut =
        controller.signal.aborted ||
        (failureOf(error) === 'download' && !(error instanceof WrongContent));
      if (!cut || entry.sha256 === undefined) await this.discard(partial);
      const { reason } = controller.signal as { reason: unknown };
      if (reason === stall || writeFailureOf(reason) === 'stuck') throw reason;
      if (controller.signal.aborted) throw new Busy('téléchargement interrompu');
      throw error;
    } finally {
      clearTimeout(timer);
      if (this.abort === controller) this.abort = null;
    }
  }
}
