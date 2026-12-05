/** Outils communs des tests de critères (`tests/criteres/ca-XX-*.test.ts`): parcours de données brutes. */
import { gameDataFiles } from '../aides';

export type Json = Record<string, unknown>;

export interface Visit {
  readonly path: string;
  readonly node: unknown;
}

/** Tous les nœuds d'une valeur JSON, avec leur chemin (`/a/0/b`). */
export function* nodes(value: unknown, path = ''): Generator<Visit> {
  yield { path, node: value };
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) yield* nodes(item, `${path}/${String(index)}`);
  } else if (typeof value === 'object' && value !== null) {
    for (const [key, item] of Object.entries(value)) yield* nodes(item, `${path}/${key}`);
  }
}

/** Les fichiers de `donnees/` dont le chemin relatif satisfait le filtre, lus sur le disque. */
export function dataWhere(filter: (path: string) => boolean): [string, unknown][] {
  return Object.entries(gameDataFiles()).filter(([path]) => filter(path));
}

/** Les nœuds objets dont le champ `type` vaut l'un des types donnés (conditions et effets de données). */
export function typed(value: unknown, types: readonly string[]): Visit[] {
  const found: Visit[] = [];
  for (const visit of nodes(value)) {
    const node = visit.node;
    if (typeof node === 'object' && node !== null && !Array.isArray(node)) {
      const type = (node as Json).type;
      if (typeof type === 'string' && types.includes(type)) found.push(visit);
    }
  }
  return found;
}
