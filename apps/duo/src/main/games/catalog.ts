// Jeux disponibles sur cette machine. Pour le prototype: jeux embarqués dans les
// ressources de l'application, jeux installés dans le dossier de données
// (ADR 0010, lot L11), et en développement `games/<jeu>/dist` du dépôt.
// Un manifeste invalide rend le jeu illisible sans toucher aux autres (M-12).
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import * as v from 'valibot';
import {
  FILE_LIST_NAME,
  FileListSchema,
  PACKAGE_EXTENSION,
  compareVersions,
  isSafePackagePath,
  readPackageList,
  type FileList,
  type TrustedKey,
} from '@duo/paquet';
import { isAbsent, patiently, sharedPatience, writeFileSafe } from '../data/safe-write';
import { InvalidPointer, presentVersion, readCurrentPointer } from './installer';
import { bridgeCovers, checkManifest, type GameManifest } from './manifest';

export type GameSource = 'extra' | 'dev' | 'installed' | 'bundled';

/**
 * Dossier qui contient un sous-dossier par jeu, nommé par son identifiant: paquet
 * installé (`<id>/duo-game.json` et le site à côté) ou paquet du dépôt
 * (`<id>/duo-game.json` à la racine du paquet, site construit dans `<id>/dist/`).
 */
export interface GameRoot {
  readonly source: GameSource;
  readonly dir: string;
}

export interface GameEntry {
  readonly manifest: GameManifest;
  /** Dossier servi par `duo-game://<id>/`. */
  readonly root: string;
  readonly source: GameSource;
  /** Faux si le jeu exige une version du pont que l'application n'a pas (M-13). */
  readonly compatible: boolean;
}

export interface CatalogProblem {
  readonly folder: string;
  readonly problems: readonly string[];
  /** Nom du jeu, quand son manifeste se lit encore. */
  readonly name?: string;
}

export interface Catalog {
  readonly games: readonly GameEntry[];
  readonly problems: readonly CatalogProblem[];
  /** Jeux présents dont un fichier est tenu par un autre programme, à relire; `*`: on ne sait lesquels. */
  readonly held: readonly string[];
  /** Parmi eux, ceux dont la version installée est plus récente que celle qui se lit, fournie avec Duo. */
  readonly heldNewer?: readonly string[];
  /** Jeux installés dont les fichiers se lisent, et ne valent rien: à réinstaller. */
  readonly broken?: readonly string[];
  /** Leurs noms, quand ils se lisent encore. */
  readonly names?: ReadonlyMap<string, string>;
}

/** Patience devant un fichier tenu au lancement, commune à tous les jeux. */
const SCAN_PATIENCE_MS = 5000;

type Patience = () => number;

/** Présent et non vide: une coupure de courant laisse volontiers un fichier de zéro octet. */
async function isFile(file: string, patience: Patience): Promise<boolean> {
  try {
    const about = await patiently(`stat ${file}`, () => stat(file), patience());
    return about.isFile() && about.size > 0;
  } catch (error) {
    if (isAbsent(error)) return false;
    throw error;
  }
}

async function listFolders(dir: string, patience: Patience): Promise<string[]> {
  try {
    const entries = await patiently(
      `entrées ${dir}`,
      () => readdir(dir, { withFileTypes: true }),
      patience(),
    );
    return entries
      .filter(
        (entry) =>
          entry.isDirectory() && !entry.name.startsWith('_') && !entry.name.startsWith('.'),
      )
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if (isAbsent(error)) return [];
    throw error;
  }
}

async function isDirectory(dir: string): Promise<boolean> {
  try {
    return (await stat(dir)).isDirectory();
  } catch {
    return false;
  }
}

async function locate(
  root: GameRoot,
  folder: string,
  patience: Patience,
): Promise<{ manifestFile: string; served: string } | null> {
  if (root.source === 'installed') {
    // Paquet installé (ADR 0010, point 5): `<id>/current.json` désigne `<id>/<version>/`.
    const pointer = await readCurrentPointer(path.join(root.dir, folder), patience());
    if (pointer === null) return null;
    const served = path.join(root.dir, folder, pointer.version);
    const manifestFile = path.join(served, 'duo-game.json');
    // Le pointeur le dit installé: sans son manifeste, il est abîmé, et non absent.
    if (!(await isFile(manifestFile, patience)))
      throw new InvalidPointer('duo-game.json absent ou vide');
    return { manifestFile, served };
  }
  const base = path.join(root.dir, folder);
  const dist = path.join(base, 'dist');
  const distManifest = path.join(dist, 'duo-game.json');
  if (await isFile(distManifest, patience)) return { manifestFile: distManifest, served: dist };
  const manifestFile = path.join(base, 'duo-game.json');
  if (!(await isFile(manifestFile, patience))) return null;
  return { manifestFile, served: (await isDirectory(dist)) ? dist : base };
}

/**
 * Liste des fichiers écrite à l'installation; `null` si elle manque (jeu installé par un Duo plus
 * ancien): rien ne permet alors de le juger. Illisible, elle a souffert avec le reste.
 */
async function installedFiles(served: string, patience: Patience): Promise<FileList | null> {
  const file = path.join(served, FILE_LIST_NAME);
  let text: string;
  try {
    text = await patiently(`texte ${file}`, () => readFile(file, 'utf8'), patience());
  } catch (error) {
    if (isAbsent(error)) return null;
    throw error;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new InvalidPointer(`${FILE_LIST_NAME} illisible`);
  }
  const parsed = v.safeParse(FileListSchema, raw);
  if (!parsed.success || !parsed.output.files.every((record) => isSafePackagePath(record.path)))
    throw new InvalidPointer(`${FILE_LIST_NAME} invalide`);
  return parsed.output;
}

/**
 * Jeu installé par Duo 0.4.0, sans liste: celle, signée, de l'archive gardée à côté en tient lieu.
 * `null` sans archive valable: rien ne permet de le juger.
 */
async function archivedFiles(
  served: string,
  trustedKeys: readonly TrustedKey[],
  patience: Patience,
): Promise<FileList | null> {
  const archive = `${served}${PACKAGE_EXTENSION}`;
  const read = await patiently(
    `liste ${archive}`,
    async () => {
      const list = await readPackageList(archive, trustedKeys);
      // Tenue: une erreur, pour que l'attente recommence.
      if (!list.ok && list.problem === 'io')
        throw Object.assign(new Error(list.detail), { code: list.code });
      return list;
    },
    patience(),
  ).catch(() => null);
  return read?.ok === true && read.list.version === path.basename(served) ? read.list : null;
}

/** Premier fichier absent, vidé ou tronqué. L'un après l'autre: un seul fil du disque à la fois. */
async function firstDamaged(served: string, files: FileList['files']): Promise<string | null> {
  for (const record of files) {
    try {
      const about = await stat(path.join(served, ...record.path.split('/')));
      if (!about.isFile() || about.size !== record.size) return record.path;
    } catch (error) {
      if (isAbsent(error)) return record.path;
      throw error;
    }
  }
  return null;
}

/** Chemin relatif au paquet, sans sortie du dossier servi. */
function insidePackage(relative: string): boolean {
  const segments = relative.split('/');
  return (
    !relative.startsWith('/') &&
    !relative.includes('\\') &&
    !segments.includes('..') &&
    !/^[A-Za-z]:/.test(relative)
  );
}

async function readEntry(
  root: GameRoot,
  folder: string,
  patience: Patience,
  trustedKeys: readonly TrustedKey[],
): Promise<GameEntry | CatalogProblem | null> {
  const located = await locate(root, folder, patience);
  if (located === null) return null;
  const label = path.join(root.dir, folder);
  const file = located.manifestFile;
  const text = await patiently(`texte ${file}`, () => readFile(file, 'utf8'), patience());
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { folder: label, problems: ['duo-game.json illisible (JSON invalide)'] };
  }
  const check = checkManifest(raw);
  if (!check.ok) return { folder: label, problems: check.problems };
  const { manifest } = check;
  if (manifest.id !== folder) {
    return {
      folder: label,
      problems: [`id « ${manifest.id} » différent du dossier « ${folder} »`],
    };
  }
  if (!insidePackage(manifest.entry) || !insidePackage(manifest.thumbnail)) {
    return {
      folder: label,
      problems: ['entry et thumbnail: chemins relatifs au paquet, sans « .. »'],
    };
  }
  if (!(await isFile(path.join(located.served, ...manifest.entry.split('/')), patience))) {
    return {
      folder: label,
      problems: [`page d'entrée absente: ${manifest.entry} (jeu construit ?)`],
      name: manifest.name,
    };
  }
  if (root.source === 'installed') {
    const { served } = located;
    const own = await installedFiles(served, patience);
    const list = own ?? (await archivedFiles(served, trustedKeys, patience));
    const damaged =
      list === null
        ? null
        : await patiently(`fichiers ${served}`, () => firstDamaged(served, list.files), patience());
    if (damaged !== null)
      return { folder: label, problems: [`fichier abîmé: ${damaged}`], name: manifest.name };
    // Une fois suffit: les lancements suivants ne rouvrent plus l'archive.
    if (own === null && list !== null)
      await writeFileSafe(path.join(served, FILE_LIST_NAME), JSON.stringify(list), {
        backup: false,
      }).catch(() => undefined);
  }
  return {
    manifest,
    root: located.served,
    source: root.source,
    compatible: bridgeCovers(manifest.sdk),
  };
}

/** Version la plus haute que ce dossier connaît: ses fichiers, son archive, ou son pointeur. */
async function newestThere(gameDir: string): Promise<string | null> {
  const pointer = await readCurrentPointer(gameDir, 0).catch(() => null);
  return highest(await presentVersion(gameDir), pointer?.version ?? null);
}

function highest(a: string | null, b: string | null): string | null {
  if (a === null || b === null) return a ?? b;
  return compareVersions(a, b) >= 0 ? a : b;
}

/**
 * Un jeu par identifiant. Les dossiers de développement (`extra`, `dev`)
 * l'emportent dans l'ordre donné; sinon la version la plus récente entre
 * l'installée et l'embarquée (ADR 0010, point 8), l'installée à égalité.
 */
export async function scanGames(
  roots: readonly GameRoot[],
  patienceMs = SCAN_PATIENCE_MS,
  trustedKeys: readonly TrustedKey[] = [],
  /** Jeux installés dont les empreintes sont fausses: une version fournie avec Duo peut les remplacer. */
  condemned: ReadonlySet<string> = new Set(),
): Promise<Catalog> {
  const patience = sharedPatience(patienceMs);
  const held: string[] = [];
  const broken: string[] = [];
  const names = new Map<string, string>();
  const games = new Map<string, GameEntry>();
  const problems: CatalogProblem[] = [];
  for (const root of roots) {
    const folders = await listFolders(root.dir, patience).catch(() => {
      // Le dossier entier: rien ne dit quels jeux il contient.
      held.push('*');
      return [];
    });
    for (const folder of folders) {
      const known = games.get(folder);
      if (known !== undefined && (known.source === 'extra' || known.source === 'dev')) continue;
      const entry = await readEntry(root, folder, patience, trustedKeys).catch(
        (error: unknown): CatalogProblem | null => {
          if (error instanceof InvalidPointer)
            return { folder: path.join(root.dir, folder), problems: [error.message] };
          held.push(folder);
          return null;
        },
      );
      if (entry === null) continue;
      if (root.source === 'installed' && condemned.has(folder) && 'manifest' in entry) {
        broken.push(folder);
        names.set(folder, entry.manifest.name);
        continue;
      }
      if (!('manifest' in entry)) {
        problems.push(entry);
        if (root.source === 'installed') broken.push(folder);
        if (entry.name !== undefined) names.set(folder, entry.name);
        continue;
      }
      if (
        known === undefined ||
        compareVersions(entry.manifest.version, known.manifest.version) > 0
      ) {
        games.set(folder, entry);
      }
    }
  }
  const installedDir = roots.find((root) => root.source === 'installed')?.dir ?? '';
  const heldNewer: string[] = [];
  for (const folder of new Set(held)) {
    const served = games.get(folder);
    if (served?.source !== 'bundled') continue;
    const there = await newestThere(path.join(installedDir, folder));
    if (there !== null && compareVersions(served.manifest.version, there) < 0)
      heldNewer.push(folder);
  }
  const missing: string[] = [];
  for (const folder of broken) {
    // Une autre source sert ce jeu, aussi récent: rien ne manque aux joueurs.
    const served = games.get(folder);
    // Le pointeur compte aussi: son dossier a pu disparaître en entier.
    const present =
      served === undefined ? null : await newestThere(path.join(installedDir, folder));
    if (
      served === undefined ||
      (present !== null && compareVersions(served.manifest.version, present) < 0)
    )
      missing.push(folder);
  }
  return {
    games: [...games.values()],
    problems,
    held,
    ...(heldNewer.length > 0 ? { heldNewer } : {}),
    ...(missing.length > 0 ? { broken: missing, names } : {}),
  };
}
