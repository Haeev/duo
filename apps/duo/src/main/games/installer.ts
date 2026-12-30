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
import { createReadStream } from 'node:fs';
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
import { pipeline } from 'node:stream/promises';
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
} from '@duo/paquet';
import {
  forgetPending,
  isAbsent,
  patiently,
  watch,
  withRetries,
  writeFileSafe,
} from '../data/safe-write';
import type { Journal } from '../journal';
import { bridgeCovers, checkManifest } from './manifest';

export const CURRENT_FILE = 'current.json';
const POINTER_PATIENCE_MS = 1000;
/** L'antivirus de Windows examine justement ce qui vient d'être écrit. */
const MOVE_PATIENCE_MS = 5000;
/** Ménage des anciennes versions: ce qui résiste attend l'installation suivante. */
const SWEEP_PATIENCE_MS = 500;

/** Pointeur de la version installée d'un jeu. */
export const CurrentPointerSchema = v.object({
  schema: v.literal(1),
  version: SemverSchema,
  sha256: v.nullable(Sha256Schema),
});
export type CurrentPointer = v.InferOutput<typeof CurrentPointerSchema>;

/** Plus haute version présente à côté du pointeur: dossier ou archive. */
export async function presentVersion(gameDir: string, patienceMs = 0): Promise<string | null> {
  const names = await patiently(`dossier ${gameDir}`, () => readdir(gameDir), patienceMs).catch(
    (): string[] => [],
  );
  const versions = names
    .map((name) =>
      name.endsWith(PACKAGE_EXTENSION) ? name.slice(0, -PACKAGE_EXTENSION.length) : name,
    )
    .filter((name) => v.is(SemverSchema, name))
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
    }
  | {
      readonly ok: false;
      readonly reason: 'unsupported';
      readonly name: string;
      readonly sdk: string;
    }
  | { readonly ok: false; readonly reason: 'io'; readonly detail: string };

export interface InstallRequest {
  readonly archive: string;
  /** Vrai: l'archive (dans `games/.incoming/`) est déplacée; faux: copiée (import d'un fichier). */
  readonly move: boolean;
  /** Jeu attendu (téléchargement d'après le catalogue): un autre paquet est refusé. */
  readonly expected?: { readonly id: string; readonly version: string };
  readonly sha256?: string;
  /** Demandé par le joueur: la même version répare un jeu dont les fichiers ne sont plus ceux du paquet. */
  readonly again?: boolean;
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
  readonly journal?: Journal;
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
  const handle = await withRetries(() => open(file, 'r+'), MOVE_PATIENCE_MS);
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

const move = (from: string, to: string): Promise<void> =>
  withRetries(() => rename(from, to), MOVE_PATIENCE_MS);

/** Place libre pour un dossier de passage: un reste que l'antivirus tient encore n'arrête rien. */
async function passingPlace(gameDir: string, name: string): Promise<string> {
  for (let rank = 1; ; rank += 1) {
    const place = path.join(gameDir, `${name}${rank === 1 ? '' : `-${String(rank)}`}${PASSING}`);
    await rm(place, { recursive: true, force: true }).catch(() => undefined);
    const free = await stat(place).then(() => false, isAbsent);
    if (free) return place;
    if (rank >= MAX_PASSING) throw new Error(`${name}: dossiers de passage tenus`);
  }
}

/** Les fichiers installés sont-ils encore, octet pour octet, ceux du paquet ? */
async function sameContent(dir: string, files: FileList['files']): Promise<boolean> {
  try {
    for (const file of files) {
      const hash = createHash('sha256');
      await pipeline(createReadStream(path.join(dir, ...file.path.split('/'))), hash);
      if (hash.digest('hex') !== file.sha256) return false;
    }
    return true;
  } catch {
    return false;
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

  constructor(private readonly deps: InstallerDeps) {}

  /** Une installation à la fois. */
  install(request: InstallRequest): Promise<InstallOutcome> {
    const run = this.queue.then(() => this.run(request));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async run(request: InstallRequest): Promise<InstallOutcome> {
    const { trustedKeys } = this.deps;
    const checked = await verifyPackage(request.archive, {
      trustedKeys,
      checkManifest: fullManifestCheck,
    });
    if (!checked.ok)
      return { ok: false, reason: 'invalid', problem: checked.problem, detail: checked.detail };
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
      if (!(error instanceof InvalidPointer) && !broken)
        return { ok: false, reason: 'io', detail: message(error) };
      broken = true;
      installed = await presentVersion(path.join(this.deps.gamesDir, id));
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
      !(await watch(sameContent(path.join(this.deps.gamesDir, id, version), checked.files)));
    if (previous !== null && (order < 0 || (order === 0 && !broken && !(await damaged())))) {
      return { ok: false, reason: 'not-newer', id, name: manifest.name, version: previous };
    }

    const gameDir = path.join(this.deps.gamesDir, id);
    const finalDir = path.join(gameDir, version);
    let staging: string | null = null;
    try {
      await mkdir(gameDir, { recursive: true });
      staging = await passingPlace(gameDir, version);
      const aside = await passingPlace(gameDir, `${version}.ancien`);
      // Seconde lecture: chaque fichier est écrit pendant le contrôle de son empreinte.
      const extracted = await watch(
        verifyPackage(request.archive, {
          trustedKeys,
          checkManifest: fullManifestCheck,
          extractTo: staging,
        }),
      );
      if (!extracted.ok) {
        await rm(staging, { recursive: true, force: true }).catch(() => undefined);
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
      const kept = path.join(gameDir, `${version}${PACKAGE_EXTENSION}`);
      if (path.resolve(request.archive) !== path.resolve(kept)) {
        if (request.move) await move(request.archive, kept);
        else {
          await withRetries(() => copyFile(request.archive, kept), MOVE_PATIENCE_MS);
          // La copie garde les droits du fichier importé, parfois en lecture seule.
          await chmod(kept, 0o644);
        }
        await flush(kept);
      }
      const sha256 =
        request.sha256 !== undefined && v.is(Sha256Schema, request.sha256) ? request.sha256 : null;
      const pointer: CurrentPointer = { schema: 1, version, sha256 };
      await withRetries(
        () =>
          writeFileSafe(path.join(gameDir, CURRENT_FILE), `${JSON.stringify(pointer, null, 2)}\n`, {
            backup: false,
          }),
        MOVE_PATIENCE_MS,
      ).catch(async (error: unknown) => {
        // Rendu à qui l'a téléchargé, pour l'essai suivant.
        if (request.move) await move(kept, request.archive).catch(() => undefined);
        throw error;
      });
      forgetPending(gameDir);
    } catch (error) {
      if (staging !== null)
        await rm(staging, { recursive: true, force: true }).catch(() => undefined);
      return { ok: false, reason: 'io', detail: message(error) };
    }
    // Le pointeur est écrit: le jeu est installé, quoi que devienne le ménage.
    await this.removeOthers(gameDir, version);
    return { ok: true, id, name: manifest.name, version, previous };
  }

  /**
   * Jeu abîmé: le réinstalle depuis l'archive gardée à côté de lui, contrôlée comme à l'arrivée, sans
   * réseau. Faux si elle manque, ou ne vaut pas mieux.
   */
  async repair(id: string): Promise<InstallOutcome | null> {
    const gameDir = path.join(this.deps.gamesDir, id);
    const names = await patiently(`dossier ${gameDir}`, () => readdir(gameDir), 0).catch(
      (): string[] => [],
    );
    const versions = names
      .filter((name) => name.endsWith(PACKAGE_EXTENSION))
      .map((name) => name.slice(0, -PACKAGE_EXTENSION.length))
      .filter((version) => v.is(SemverSchema, version))
      .sort(compareVersions)
      .reverse();
    for (const version of versions) {
      const archive = path.join(gameDir, `${version}${PACKAGE_EXTENSION}`);
      // Muette, elle bloquerait la file des installations.
      const answers = await patiently(`archive ${archive}`, () => firstByte(archive), 0).then(
        () => true,
        () => false,
      );
      if (!answers) continue;
      const outcome = await this.install({
        archive,
        move: false,
        expected: { id, version },
      });
      if (outcome.ok) return outcome;
    }
    return null;
  }

  /** Anciennes versions: aucune partie ne les utilise, puisqu'on n'installe jamais pendant une partie. */
  private async removeOthers(gameDir: string, keep: string): Promise<void> {
    const keepNames = new Set([keep, `${keep}${PACKAGE_EXTENSION}`, CURRENT_FILE]);
    const kept: string[] = [];
    for (const entry of await readdir(gameDir).catch((): string[] => [])) {
      if (keepNames.has(entry) || entry.startsWith(CURRENT_FILE)) continue;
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
