// Installation d'un paquet `.duogame` dans le dossier de données (ADR 0010,
// point 5), identique pour un téléchargement et un import:
//   1. vérification complète du paquet;
//   2. règle de version: jamais une version plus ancienne ou égale à celle que
//      Duo fait déjà tourner (ADR 0006), pont suffisant (M-13);
//   3. extraction dans `games/<id>/<version>.tmp/`, chaque fichier contrôlé;
//   4. renommage en `games/<id>/<version>/`, puis bascule atomique du pointeur
//      `games/<id>/current.json` (fichier temporaire puis renommage);
//   5. archive gardée en `games/<id>/<version>.duogame` (copie vers l'autre
//      machine), anciennes versions supprimées.
// L'appelant garantit qu'aucun salon ni aucune partie n'utilise le jeu.
import { copyFile, mkdir, open, readFile, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';
import {
  PACKAGE_EXTENSION,
  SemverSchema,
  Sha256Schema,
  compareVersions,
  verifyPackage,
  type PackageProblem,
  type TrustedKey,
} from '@duo/paquet';
import { forgetPending, isAbsent, patiently, writeFileSafe } from '../data/safe-write';
import { bridgeCovers, checkManifest } from './manifest';

export const CURRENT_FILE = 'current.json';
const POINTER_PATIENCE_MS = 1000;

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
}

/** Suffixe des dossiers de passage: `removeOthers` les efface s'il en reste. */
const PASSING = '.tmp';

export interface InstallerDeps {
  /** `<données>/games`. */
  readonly gamesDir: string;
  readonly trustedKeys: readonly TrustedKey[];
  /** Version que Duo fait tourner pour ce jeu (installée ou embarquée), `null` s'il est absent. */
  readonly effectiveVersion: (id: string) => string | null;
  /** Jeu dont les fichiers ne se lisent plus, essai après essai: il peut se remplacer. */
  readonly isBroken?: (id: string) => boolean;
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
    if (previous !== null && (order < 0 || (order === 0 && !broken))) {
      return { ok: false, reason: 'not-newer', id, name: manifest.name, version: previous };
    }

    const gameDir = path.join(this.deps.gamesDir, id);
    const staging = path.join(gameDir, `${version}${PASSING}`);
    const aside = path.join(gameDir, `${version}.ancien${PASSING}`);
    const finalDir = path.join(gameDir, version);
    try {
      await mkdir(gameDir, { recursive: true });
      await rm(staging, { recursive: true, force: true });
      // Seconde lecture: chaque fichier est écrit pendant le contrôle de son empreinte.
      const extracted = await verifyPackage(request.archive, {
        trustedKeys,
        checkManifest: fullManifestCheck,
        extractTo: staging,
      });
      if (!extracted.ok) {
        await rm(staging, { recursive: true, force: true });
        return {
          ok: false,
          reason: 'invalid',
          problem: extracted.problem,
          detail: extracted.detail,
        };
      }
      // Reste d'une installation interrompue, ou dossier abîmé: écarté une fois le neuf complet, et
      // remis si le neuf ne peut pas prendre sa place.
      await rm(aside, { recursive: true, force: true });
      const had = await rename(finalDir, aside).then(
        () => true,
        (error: unknown) => {
          if (isAbsent(error)) return false;
          throw error;
        },
      );
      try {
        await rename(staging, finalDir);
      } catch (error) {
        if (had) await rename(aside, finalDir).catch(() => undefined);
        throw error;
      }
      const kept = path.join(gameDir, `${version}${PACKAGE_EXTENSION}`);
      if (path.resolve(request.archive) !== path.resolve(kept)) {
        if (request.move) await rename(request.archive, kept);
        else await copyFile(request.archive, kept);
      }
      const sha256 =
        request.sha256 !== undefined && v.is(Sha256Schema, request.sha256) ? request.sha256 : null;
      const pointer: CurrentPointer = { schema: 1, version, sha256 };
      await writeFileSafe(
        path.join(gameDir, CURRENT_FILE),
        `${JSON.stringify(pointer, null, 2)}\n`,
        {
          backup: false,
        },
      );
      forgetPending(gameDir);
      await this.removeOthers(gameDir, version);
    } catch (error) {
      await rm(staging, { recursive: true, force: true }).catch(() => undefined);
      return { ok: false, reason: 'io', detail: message(error) };
    }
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
    for (const entry of await readdir(gameDir)) {
      if (keepNames.has(entry) || entry.startsWith(CURRENT_FILE)) continue;
      await rm(path.join(gameDir, entry), { recursive: true, force: true });
    }
  }
}
