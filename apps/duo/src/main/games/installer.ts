// Installation d'un paquet `.duogame` dans le dossier de données (ADR 0010,
// point 5), identique pour un téléchargement et un import:
//   1. vérification complète du paquet;
//   2. règle de version: jamais une version plus ancienne ou égale à celle que
//      Duo fait déjà tourner (ADR 0006), pont suffisant (M-13);
//   3. extraction dans `games/<id>/<version>.tmp/`, chaque fichier contrôlé et forcé sur le
//      disque, avec la liste des fichiers, que la bibliothèque compare au lancement;
//   4. renommage en `games/<id>/<version>/`, puis bascule atomique du pointeur
//      `games/<id>/current.json` (fichier temporaire puis renommage);
//   5. archive gardée en `games/<id>/<version>.duogame` (copie vers l'autre
//      machine), anciennes versions supprimées si rien ne les tient.
// L'appelant garantit qu'aucun salon ni aucune partie n'utilise le jeu.
import { createHash } from 'node:crypto';
import {
  chmod,
  copyFile,
  mkdir,
  open,
  readFile,
  readdir,
  rename,
  rm,
  stat,
} from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';
import {
  FILE_LIST_NAME,
  PACKAGE_EXTENSION,
  SemverSchema,
  Sha256Schema,
  compareVersions,
  verifyPackage,
  type FileList,
  type PackageProblem,
  type TrustedKey,
  type VerifyResult,
} from '@duo/paquet';
import {
  HELD_PATIENCE_MS,
  forgetPending,
  isAbsent,
  patiently,
  readWhole,
  removeFileSafe,
  watch,
  withRetries,
  writeFailureOf,
  writeFileSafe,
  type WriteFailure,
} from '../data/safe-write';
import type { Journal } from '../journal';
import { bridgeCovers, checkManifest } from './manifest';

export const CURRENT_FILE = 'current.json';
const POINTER_PATIENCE_MS = 1000;
/** Archive qui ne rend plus rien: la file des installations ne l'attend pas davantage. */
const STALL_MS = 30_000;
/** Ménage des anciennes versions: ce qui résiste attend l'installation suivante. */
const SWEEP_PATIENCE_MS = 500;

/** Pointeur de la version installée d'un jeu. */
export const CurrentPointerSchema = v.object({
  schema: v.literal(1),
  version: SemverSchema,
  sha256: v.nullable(Sha256Schema),
});
export type CurrentPointer = v.InferOutput<typeof CurrentPointerSchema>;

/** Plus haute version présente à côté du pointeur: dossier ou archive. `except`: ne compte pas. */
export async function presentVersion(
  gameDir: string,
  patienceMs = 0,
  except: string | null = null,
): Promise<string | null> {
  const names = await patiently(`dossier ${gameDir}`, () => readdir(gameDir), patienceMs).catch(
    (): string[] => [],
  );
  const versions = names
    .map((name) =>
      name.endsWith(PACKAGE_EXTENSION) ? name.slice(0, -PACKAGE_EXTENSION.length) : name,
    )
    .filter((name) => v.is(SemverSchema, name) && name !== except)
    .sort(compareVersions);
  return versions.at(-1) ?? null;
}

/** Pointeur présent, et qui ne désigne rien: le jeu est là, abîmé. */
export class InvalidPointer extends Error {}

/**
 * Pointeur d'un jeu installé, `null` s'il est absent. Sans copie de secours: elle désignerait une
 * version déjà supprimée. Fichier tenu au-delà de la patience, ou invalide: l'erreur remonte, car le
 * jeu est là.
 */
export async function readCurrentPointer(
  gameDir: string,
  patienceMs = POINTER_PATIENCE_MS,
): Promise<CurrentPointer | null> {
  let text: string;
  try {
    const file = path.join(gameDir, CURRENT_FILE);
    text = await patiently(`texte ${file}`, () => readFile(file, 'utf8'), patienceMs);
  } catch (error) {
    if (isAbsent(error)) return null;
    throw error;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new InvalidPointer(`${CURRENT_FILE} illisible`);
  }
  const parsed = v.safeParse(CurrentPointerSchema, raw);
  if (!parsed.success) throw new InvalidPointer(`${CURRENT_FILE} invalide`);
  return parsed.output;
}

export type InstallOutcome =
  | {
      readonly ok: true;
      readonly id: string;
      readonly name: string;
      readonly version: string;
      /** Version que Duo faisait tourner avant (`null`: nouveau jeu). */
      readonly previous: string | null;
    }
  | {
      readonly ok: false;
      readonly reason: 'invalid';
      readonly problem: PackageProblem | 'mismatch';
      readonly detail: string;
    }
  | {
      readonly ok: false;
      readonly reason: 'not-newer';
      readonly id: string;
      readonly name: string;
      readonly version: string;
      /** Version du paquet refusé. */
      readonly offered?: string;
    }
  | {
      readonly ok: false;
      readonly reason: 'unsupported';
      readonly name: string;
      readonly sdk: string;
    }
  | {
      readonly ok: false;
      readonly reason: 'io';
      readonly detail: string;
      readonly cause?: WriteFailure;
    }
  /** Une partie se joue ou commence, ou Duo se ferme: rien n'a été touché. */
  | { readonly ok: false; readonly reason: 'busy' };

export interface InstallRequest {
  readonly archive: string;
  /** Vrai: l'archive (dans `games/.incoming/`) est déplacée; faux: copiée (import d'un fichier). */
  readonly move: boolean;
  /** Jeu attendu (téléchargement d'après le catalogue): un autre paquet est refusé. */
  readonly expected?: { readonly id: string; readonly version: string };
  readonly sha256?: string;
  /** Demandé par le joueur: la même version répare un jeu dont les fichiers ne sont plus ceux du paquet. */
  readonly again?: boolean;
  /** Accepté par le joueur: une version plus ancienne remplace un jeu abîmé. */
  readonly older?: boolean;
}

/** Suffixe des dossiers de passage: `removeOthers` les efface s'il en reste. */
const PASSING = '.tmp';
const MAX_PASSING = 5;

export interface InstallerDeps {
  /** `<données>/games`. */
  readonly gamesDir: string;
  readonly trustedKeys: readonly TrustedKey[];
  /** Version que Duo fait tourner pour ce jeu (installée ou embarquée), `null` s'il est absent. */
  readonly effectiveVersion: (id: string) => string | null;
  /** Jeu dont les fichiers ne se lisent plus, essai après essai: il peut se remplacer. */
  readonly isBroken?: (id: string) => boolean;
  /** Version récente que le joueur a remplacée par une plus ancienne: son archive n'est qu'en réserve. */
  readonly aside?: (id: string) => string | null;
  readonly journal?: Journal;
  /** Faux pendant une partie ou son décompte: les fichiers du jeu ne bougent pas sous elle. */
  readonly mayReplace?: () => boolean;
  /** Ce jeu s'installe, ou a fini: aucune partie ne démarre entre les deux. */
  readonly onWork?: (id: string, version: string, working: boolean) => void;
  /** Vrai: l'ancienne version reste jusqu'à `sweep`, une fois la neuve relue saine. */
  readonly keepsOld?: boolean;
  /** Silence toléré d'une archive (essais). */
  readonly stallMs?: number;
  /** Jeu installé, sans copie de secours: il ne se réparera qu'en ligne. */
  readonly onNoArchive?: (name: string) => void;
}

const VANISHED: Extract<InstallOutcome, { reason: 'io' }> = {
  ok: false,
  reason: 'io',
  detail: 'paquet retiré par un autre programme',
  cause: 'locked',
};

function io(error: unknown): Extract<InstallOutcome, { reason: 'io' }> {
  return { ok: false, reason: 'io', detail: message(error), cause: writeFailureOf(error) };
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function firstByte(file: string): Promise<void> {
  const handle = await open(file, 'r');
  try {
    await handle.read(Buffer.alloc(1), 0, 1, 0);
  } finally {
    await handle.close();
  }
}

/** Copié ou déplacé, `file` est sur le disque avant que le pointeur ne le désigne. */
async function flush(file: string): Promise<void> {
  const handle = await withRetries(() => open(file, 'r+'), HELD_PATIENCE_MS);
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

const move = (from: string, to: string): Promise<void> =>
  withRetries(() => rename(from, to), HELD_PATIENCE_MS);

/** Place libre pour un dossier de passage: un reste que l'antivirus tient encore n'arrête rien. */
async function passingPlace(gameDir: string, name: string): Promise<string> {
  for (let rank = 1; ; rank += 1) {
    const place = path.join(gameDir, `${name}${rank === 1 ? '' : `-${String(rank)}`}${PASSING}`);
    await watch(rm(place, { recursive: true, force: true })).catch(() => undefined);
    const free = await watch(stat(place)).then(() => false, isAbsent);
    if (free) return place;
    if (rank >= MAX_PASSING) throw new Error(`${name}: dossiers de passage tenus`);
  }
}

const ListedFile = v.object({ path: v.string(), sha256: Sha256Schema });

/** Fichiers installés comparés à ceux du paquet. `unknown`: l'un d'eux ne se laisse pas lire. */
export type Content = 'same' | 'altered' | 'unknown';

async function sameContent(
  dir: string,
  files: readonly { readonly path: string; readonly sha256: string }[],
  stallMs: number,
): Promise<Content> {
  try {
    for (const file of files) {
      const digest = await withRetries(async () => {
        const hash = createHash('sha256');
        await readWhole(path.join(dir, ...file.path.split('/')), stallMs, (chunk) =>
          hash.update(chunk),
        );
        return hash.digest('hex');
      }, HELD_PATIENCE_MS);
      if (digest !== file.sha256) return 'altered';
    }
    return 'same';
  } catch (error) {
    return isAbsent(error) ? 'altered' : 'unknown';
  }
}

const fullManifestCheck = (
  raw: unknown,
): { ok: true } | { ok: false; problems: readonly string[] } => {
  const check = checkManifest(raw);
  return check.ok ? { ok: true } : { ok: false, problems: check.problems };
};

export class GameInstaller {
  private queue: Promise<unknown> = Promise.resolve();
  private closed = false;
  /** Version que `current.json` désigne depuis la dernière pose: rien d'autre ici ne l'écrit. */
  private readonly pointed = new Map<string, string>();

  constructor(private readonly deps: InstallerDeps) {}

  /** Duo se ferme: plus rien ne commence. */
  close(): void {
    this.closed = true;
  }

  private aside(id: string): string | null {
    return this.deps.aside?.(id) ?? null;
  }

  private get stallMs(): number {
    return this.deps.stallMs ?? STALL_MS;
  }

  private mayStart(): boolean {
    return !this.closed && this.deps.mayReplace?.() !== false;
  }

  /** Contrôle, et extraction dans `extractTo`. Un fichier tenu un instant ne condamne pas le paquet. */
  private verify(archive: string, extractTo?: string): Promise<VerifyResult> {
    const once = async (): Promise<VerifyResult> => {
      const result = await verifyPackage(archive, {
        trustedKeys: this.deps.trustedKeys,
        checkManifest: fullManifestCheck,
        // Par fichier: compté du début, un gros jeu l'épuiserait avant le premier fichier tenu.
        patienceMs: HELD_PATIENCE_MS,
        stallMs: this.stallMs,
        ...(extractTo === undefined ? {} : { extractTo }),
      });
      if (!result.ok && result.problem === 'io')
        throw Object.assign(new Error(result.detail), { code: result.code });
      return result;
    };
    return watch(once());
  }

  /** Une installation à la fois. */
  install(request: InstallRequest): Promise<InstallOutcome> {
    const run = this.queue.then(() => this.run(request));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async run(request: InstallRequest): Promise<InstallOutcome> {
    if (!this.mayStart()) return { ok: false, reason: 'busy' };
    let checked: VerifyResult;
    try {
      checked = await this.verify(request.archive);
    } catch (error) {
      return io(error);
    }
    if (!checked.ok) {
      if (await this.vanished(request)) return VANISHED;
      return { ok: false, reason: 'invalid', problem: checked.problem, detail: checked.detail };
    }
    const { id, version, manifest } = checked;
    const expected = request.expected;
    if (expected !== undefined && (expected.id !== id || expected.version !== version)) {
      return {
        ok: false,
        reason: 'invalid',
        problem: 'mismatch',
        detail: `paquet ${id}@${version}, catalogue ${expected.id}@${expected.version}`,
      };
    }
    if (!bridgeCovers(manifest.sdk)) {
      return { ok: false, reason: 'unsupported', name: manifest.name, sdk: manifest.sdk };
    }
    // Abîmé, il se remplace par la même version; jamais par une plus ancienne.
    let broken = this.deps.isBroken?.(id) === true;
    let installed: string | null;
    try {
      installed = (await readCurrentPointer(path.join(this.deps.gamesDir, id)))?.version ?? null;
    } catch (error) {
      // Tenu, il désigne peut-être une version plus récente: rien ne s'écrit par-dessus. Illisible
      // depuis plusieurs essais, le jeu ne reviendra qu'en se réinstallant.
      if (!(error instanceof InvalidPointer) && !broken) return io(error);
      broken = true;
      installed = await presentVersion(path.join(this.deps.gamesDir, id), 0, this.aside(id));
    }
    const known = this.deps.effectiveVersion(id);
    const previous =
      installed === null
        ? known
        : known === null || compareVersions(installed, known) > 0
          ? installed
          : known;
    const order = previous === null ? 1 : compareVersions(version, previous);
    // Réimporté exprès: seul un jeu dont les fichiers ont changé se réinstalle.
    const damaged = async (): Promise<boolean> =>
      request.again === true &&
      installed === version &&
      (await watch(
        sameContent(path.join(this.deps.gamesDir, id, version), checked.files, this.stallMs),
      )) !== 'same';
    const accepted = order < 0 && broken && request.older === true;
    if (
      previous !== null &&
      !accepted &&
      (order < 0 || (order === 0 && !broken && !(await damaged())))
    ) {
      return {
        ok: false,
        reason: 'not-newer',
        id,
        name: manifest.name,
        version: previous,
        offered: version,
      };
    }

    // Le contrôle a pris du temps: une partie a pu commencer.
    if (!this.mayStart()) return { ok: false, reason: 'busy' };
    this.deps.onWork?.(id, version, true);
    try {
      const failed = await this.place(request, checked);
      if (failed !== null) return failed;
      const gameDir = path.join(this.deps.gamesDir, id);
      if (this.deps.keepsOld !== true) await this.removeOthers(gameDir, version);
    } finally {
      this.deps.onWork?.(id, version, false);
    }
    return { ok: true, id, name: manifest.name, version, previous };
  }

  /** Paquet reçu et contrôlé, qui n'est plus là: un autre programme l'a retiré, il n'est pas mauvais. */
  private vanished(request: InstallRequest): Promise<boolean> {
    return request.move
      ? watch(stat(request.archive)).then(() => false, isAbsent)
      : Promise.resolve(false);
  }

  /** Extrait, pose et désigne la version; `null` si tout y est. */
  private async place(
    request: InstallRequest,
    { id, version, manifest: { name } }: Extract<VerifyResult, { ok: true }>,
  ): Promise<InstallOutcome | null> {
    const gameDir = path.join(this.deps.gamesDir, id);
    const finalDir = path.join(gameDir, version);
    const kept = path.join(gameDir, `${version}${PACKAGE_EXTENSION}`);
    let staging: string | null = null;
    try {
      await mkdir(gameDir, { recursive: true });
      await this.removePassing(gameDir);
      staging = await passingPlace(gameDir, version);
      const aside = await passingPlace(gameDir, `${version}.ancien`);
      // Seconde lecture: chaque fichier est écrit pendant le contrôle de son empreinte.
      const extracted = await this.verify(request.archive, staging);
      if (!extracted.ok) {
        await rm(staging, { recursive: true, force: true }).catch(() => undefined);
        if (await this.vanished(request)) return VANISHED;
        return {
          ok: false,
          reason: 'invalid',
          problem: extracted.problem,
          detail: extracted.detail,
        };
      }
      const list: FileList = { schema: 1, id, version, files: extracted.files };
      await writeFileSafe(path.join(staging, FILE_LIST_NAME), JSON.stringify(list), {
        backup: false,
      });
      // Reste d'une installation interrompue, ou dossier abîmé: écarté une fois le neuf complet, et
      // remis si le neuf ne peut pas prendre sa place.
      const had = await move(finalDir, aside).then(
        () => true,
        (error: unknown) => {
          if (isAbsent(error)) return false;
          throw error;
        },
      );
      try {
        await move(staging, finalDir);
      } catch (error) {
        if (had) await move(aside, finalDir).catch(() => undefined);
        throw error;
      }
      if (path.resolve(request.archive) !== path.resolve(kept))
        await this.keepArchive(request, kept).catch((error: unknown) => {
          // Le jeu est posé et contrôlé: sans archive, il ne se réparera qu'en ligne.
          this.deps.journal?.write('warn', 'games', 'archive-not-kept', {
            id,
            version,
            message: message(error),
          });
          this.deps.onNoArchive?.(name);
        });
      const sha256 =
        request.sha256 !== undefined && v.is(Sha256Schema, request.sha256) ? request.sha256 : null;
      const pointer: CurrentPointer = { schema: 1, version, sha256 };
      await withRetries(
        () =>
          writeFileSafe(path.join(gameDir, CURRENT_FILE), `${JSON.stringify(pointer, null, 2)}\n`, {
            backup: false,
          }),
        HELD_PATIENCE_MS,
      ).catch(async (error: unknown) => {
        // Rendu à qui l'a téléchargé, pour l'essai suivant.
        const given = await stat(request.archive).then(() => false, isAbsent);
        if (request.move && given) await move(kept, request.archive).catch(() => undefined);
        throw error;
      });
      this.pointed.set(id, version);
      forgetPending(gameDir);
    } catch (error) {
      if (staging !== null)
        await rm(staging, { recursive: true, force: true }).catch(() => undefined);
      return io(error);
    }
    return null;
  }

  /** Garde le paquet à côté du jeu, sans jamais toucher au bon tant que le neuf n'est pas entier. */
  private async keepArchive(request: InstallRequest, kept: string): Promise<void> {
    if (request.move) await move(request.archive, kept);
    else {
      const copy = `${kept}${PASSING}`;
      await watch(withRetries(() => copyFile(request.archive, copy), HELD_PATIENCE_MS));
      // La copie garde les droits du fichier importé, parfois en lecture seule.
      await chmod(copy, 0o644);
      await move(copy, kept);
    }
    await watch(flush(kept));
  }

  /**
   * Les fichiers de la version installée sont-ils encore ceux du paquet ? Sans leur liste: on ne sait
   * pas. À son tour dans la file: une réparation en cours les change sous la lecture.
   */
  contentOf(id: string): Promise<Content> {
    const run = this.queue.then(() => this.compare(id));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async compare(id: string): Promise<Content> {
    const gameDir = path.join(this.deps.gamesDir, id);
    try {
      const pointer = await readCurrentPointer(gameDir);
      if (pointer === null) return 'unknown';
      const dir = path.join(gameDir, pointer.version);
      const file = path.join(dir, FILE_LIST_NAME);
      const raw: unknown = JSON.parse(
        await patiently(`texte ${file}`, () => readFile(file, 'utf8'), HELD_PATIENCE_MS),
      );
      const list = v.safeParse(v.looseObject({ files: v.array(ListedFile) }), raw);
      if (!list.success) return 'unknown';
      const from = performance.now();
      const result = await sameContent(dir, list.output.files, this.stallMs);
      // Une lecture entière du jeu: le studio doit savoir ce qu'elle coûte sur les vraies machines.
      this.deps.journal?.write('info', 'games', 'game-files-checked', {
        id,
        version: pointer.version,
        result,
        ms: Math.round(performance.now() - from),
      });
      return result;
    } catch {
      // Tenu ou déjà absent: la lecture ordinaire le dira.
      return 'unknown';
    }
  }

  /** Au lancement: la version que le pointeur désigne, telle que la bibliothèque vient de la lire. */
  adopt(id: string, version: string): void {
    if (!this.pointed.has(id)) this.pointed.set(id, version);
  }

  /** La bibliothèque a relu `version` saine: l'ancienne peut partir. */
  sweep(id: string, version: string): Promise<void> {
    const run = this.queue.then(async () => {
      if (!this.mayStart()) return;
      const gameDir = path.join(this.deps.gamesDir, id);
      // Dernier garde-fou: rien ne s'efface autour d'une version qui n'est pas celle désignée.
      const current = this.pointed.get(id);
      if (current === version) await this.removeOthers(gameDir, version);
      else this.deps.journal?.write('warn', 'games', 'sweep-skipped', { id, version, current });
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  /**
   * Copie installée reconnue fausse, que rien ici ne répare, et dont Duo fournit une version au moins aussi
   * récente (`served`): son pointeur s'efface, sinon elle serait resservie au lancement suivant. Faux: pas
   * maintenant.
   */
  retire(id: string, served: string): Promise<boolean> {
    const run = this.queue.then(async () => {
      if (!this.mayStart()) return false;
      const gameDir = path.join(this.deps.gamesDir, id);
      const pointer = await readCurrentPointer(gameDir);
      if (pointer === null || compareVersions(pointer.version, served) > 0) return true;
      await removeFileSafe(path.join(gameDir, CURRENT_FILE));
      this.pointed.delete(id);
      const old = path.join(gameDir, pointer.version);
      await patiently(
        `ménage ${old}`,
        () => rm(old, { recursive: true, force: true }),
        SWEEP_PATIENCE_MS,
      ).catch(() => undefined);
      return true;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  /**
   * Jeu abîmé: le réinstalle depuis l'archive gardée à côté de lui, contrôlée comme à l'arrivée, sans
   * réseau. `null` si elle manque ou ne vaut pas mieux.
   */
  async repair(id: string): Promise<InstallOutcome | null> {
    const outcome = await this.tryRepair(id);
    return outcome?.ok === true ? outcome : null;
  }

  /**
   * Comme `repair`, et dit pourquoi: `io` ou `busy`, une nouvelle tentative peut aboutir. `above`: seules
   * comptent les archives plus récentes que cette version. `final`: aucune autre tentative ne suivra.
   */
  async tryRepair(id: string, above?: string, final = false): Promise<InstallOutcome | null> {
    const gameDir = path.join(this.deps.gamesDir, id);
    const names = await patiently(
      `dossier ${gameDir}`,
      () => readdir(gameDir),
      POINTER_PATIENCE_MS,
    ).catch((): string[] => []);
    const versions = names
      .filter((name) => name.endsWith(PACKAGE_EXTENSION))
      .map((name) => name.slice(0, -PACKAGE_EXTENSION.length))
      .filter((version) => v.is(SemverSchema, version))
      .filter((version) => above === undefined || compareVersions(version, above) > 0)
      .sort(compareVersions)
      .reverse();
    // Mise de côté par le joueur: en dernier recours seulement, quand rien d'autre ne se répare.
    const aside = this.aside(id);
    if (aside !== null && versions.includes(aside))
      versions.push(...versions.splice(versions.indexOf(aside), 1));
    let last: InstallOutcome | null = null;
    for (const version of versions) {
      // L'ancienne a peut-être seulement été tenue: une autre tentative vaut mieux que de la remplacer.
      // Sans autre tentative, une version qui marche vaut mieux qu'aucune.
      if (version === aside && last !== null && !final) return last;
      const archive = path.join(gameDir, `${version}${PACKAGE_EXTENSION}`);
      // Muette, elle bloquerait la file des installations.
      const refused = await patiently(
        `archive ${archive}`,
        () => firstByte(archive),
        HELD_PATIENCE_MS,
      ).then(() => null, io);
      if (refused !== null) {
        last ??= refused;
        continue;
      }
      const outcome = await this.install({
        archive,
        move: false,
        expected: { id, version },
      });
      if (outcome.ok) return outcome;
      if (outcome.reason === 'io' || outcome.reason === 'busy') last ??= outcome;
    }
    return last;
  }

  /** Dossiers de passage d'une installation interrompue: sur un disque presque plein, leur place compte. */
  private async removePassing(gameDir: string): Promise<void> {
    for (const entry of await readdir(gameDir).catch((): string[] => [])) {
      if (!entry.endsWith(PASSING)) continue;
      const rest = path.join(gameDir, entry);
      await patiently(
        `ménage ${rest}`,
        () => rm(rest, { recursive: true, force: true }),
        SWEEP_PATIENCE_MS,
      ).catch(() => undefined);
    }
  }

  /** Anciennes versions: aucune partie ne les utilise, puisqu'on n'installe jamais pendant une partie. */
  private async removeOthers(gameDir: string, keep: string): Promise<void> {
    const keepNames = new Set([keep, `${keep}${PACKAGE_EXTENSION}`, CURRENT_FILE]);
    const kept: string[] = [];
    for (const entry of await readdir(gameDir).catch((): string[] => [])) {
      if (keepNames.has(entry) || entry.startsWith(CURRENT_FILE)) continue;
      // Une plus ancienne remplace un jeu abîmé: l'archive de la récente la ramènera, même sans Internet.
      const archived = entry.endsWith(PACKAGE_EXTENSION)
        ? entry.slice(0, -PACKAGE_EXTENSION.length)
        : null;
      if (v.is(SemverSchema, archived) && compareVersions(archived, keep) > 0) continue;
      const old = path.join(gameDir, entry);
      await patiently(
        `ménage ${old}`,
        () => rm(old, { recursive: true, force: true }),
        SWEEP_PATIENCE_MS,
      ).catch(() => {
        kept.push(entry);
      });
    }
    if (kept.length > 0)
      this.deps.journal?.write('warn', 'games', 'old-files-kept', {
        id: path.basename(gameDir),
        files: kept,
      });
  }
}
