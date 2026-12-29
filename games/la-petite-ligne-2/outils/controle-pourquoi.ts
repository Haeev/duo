/**
 * Contrôle « cohérence du monde » (CLAUDE.md): liste les éléments posés sans note de placement
 * (`pourquoi`): le lieu lui-même, chaque meuble de la carte, chaque objet au sol, chaque
 * intérieur. Il informe et ne bloque pas (code de sortie 0; 1 si le lieu demandé n'a pas
 * été contrôlé: absent, pas monté, mal nommé, copie du studio absente ou périmée); le moteur ignore ces notes.
 *   pnpm pourquoi            -> tous les lieux
 *   pnpm pourquoi essai-gare -> un seul lieu
 * Lancé par Node tel quel (types effacés).
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { entiersDuPaquet, type Entiers } from './lieu/entiers.ts';

type Files = Readonly<Record<string, unknown>>;

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function hasReason(value: unknown): boolean {
  const reason = asRecord(value).pourquoi;
  return typeof reason === 'string' && reason.trim() !== '';
}

function idOf(value: unknown): string {
  const id = asRecord(value).id;
  return typeof id === 'string' ? id : '?';
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? (value as unknown[]) : [];
}

/**
 * Les éléments sans `pourquoi`, en phrases lisibles, dans l'ordre des lieux. `files` est la table
 * des fichiers de données par chemin relatif à `donnees/` (celle de `loadContent`).
 */
export function missingReasons(
  files: Files,
  only: string | null = null,
  /** Lieux à passer: leurs notes ne sont pas lisibles ici. */
  skip: readonly string[] = [],
): string[] {
  const out: string[] = [];
  const places = Object.keys(files)
    .map((path) => /^lieux\/([^/]+)\/lieu\.json$/.exec(path)?.[1])
    .filter((id): id is string => id !== undefined)
    .sort();
  for (const place of places) {
    if ((only !== null && place !== only) || skip.includes(place)) continue;
    const base = `lieux/${place}`;
    if (!hasReason(files[`${base}/lieu.json`])) out.push(`lieu ${place}: le lieu lui-même`);
    const maps: { where: string; map: unknown }[] = [
      { where: '', map: files[`${base}/carte.json`] },
    ];
    for (const path of Object.keys(files).sort()) {
      if (!path.startsWith(`${base}/interieurs/`)) continue;
      const room = files[path];
      if (!hasReason(room)) out.push(`lieu ${place}, intérieur ${idOf(room)}: la pièce`);
      maps.push({ where: `intérieur ${idOf(room)}, `, map: room });
    }
    for (const { where, map } of maps) {
      for (const object of listOf(asRecord(map).objects))
        if (!hasReason(object)) out.push(`lieu ${place}, ${where}meuble ${idOf(object)}`);
      for (const ground of listOf(asRecord(map).groundItems))
        if (!hasReason(ground)) out.push(`lieu ${place}, ${where}objet au sol ${idOf(ground)}`);
    }
  }
  return out;
}

function readData(dir: string, prefix = ''): Record<string, unknown> {
  const files: Record<string, unknown> = {};
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('_')) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) Object.assign(files, readData(path, `${prefix}${entry.name}/`));
    else if (entry.name.endsWith('.json'))
      files[`${prefix}${entry.name}`] = JSON.parse(readFileSync(path, 'utf8')) as unknown;
  }
  return files;
}

/** Les données du paquet; d'un lieu à lots, monté sans ses notes, les textes entiers du studio. */
export function studioData(
  root: string,
  { fichiers }: Pick<Entiers, 'fichiers'> = entiersDuPaquet(root),
): Record<string, unknown> {
  return { ...readData(join(root, 'donnees')), ...fichiers };
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Le lieu demandé n'a rien à lire: pourquoi, ou `null` s'il est là. */
function introuvable(root: string, place: string): string | null {
  const present = (...parts: string[]): boolean => existsSync(join(root, ...parts));
  if (present('donnees', 'lieux', place, 'carte.json')) return null;
  if (present('donnees-src', 'lieux', place))
    return `lieu ${place}: pas monté; lance « pnpm lieu ${place} »`;
  const known = ['donnees', 'donnees-src'].flatMap((base) =>
    present(base, 'lieux')
      ? readdirSync(join(root, base, 'lieux'), { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'))
          .map((entry) => entry.name)
      : [],
  );
  return `lieu inconnu: « ${place} ». Connus: ${[...new Set(known)].sort().join(', ')}`;
}

/** Rend le code de sortie: 0, ou 1 si le lieu demandé n'a pas pu être lu. */
export function main(args: readonly string[], root: string = ROOT): number {
  if (!existsSync(join(root, 'donnees'))) throw new Error('dossier donnees/ introuvable');
  const only = args[0] ?? null;
  const refusal = only === null ? null : introuvable(root, only);
  if (refusal !== null) {
    process.stdout.write(`${refusal}\n`);
    return 1;
  }
  // Une copie absente ou périmée ne dit rien de ce lieu: on le passe, en disant quoi lancer.
  const entiers = entiersDuPaquet(root);
  const { manques } = entiers;
  const unknown = Object.keys(manques).filter((place) => only === null || place === only);
  for (const place of unknown) process.stdout.write(`${manques[place] ?? ''}\n`);
  const missing = missingReasons(studioData(root, entiers), only, unknown);
  if (missing.length === 0) {
    // Rien n'a été contrôlé: ne pas laisser croire le contraire.
    if (only !== null && unknown.includes(only)) return 1;
    process.stdout.write(
      `${unknown.length > 0 ? 'Ailleurs, tous' : 'Tous'} les éléments posés ont leur « pourquoi ».\n`,
    );
    return 0;
  }
  process.stdout.write(`${String(missing.length)} élément(s) sans « pourquoi »:\n`);
  for (const line of missing) process.stdout.write(`- ${line}\n`);
  return 0;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
