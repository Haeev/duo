/**
 * Marcher dans un escalier du dehors (ADR 0028, règle 6). La simulation reste en plan: elle ne lit
 * que la nature de la case (`escalier` dans la légende du terrain), jamais une altitude. L'hôte et
 * la prédiction de l'invité lisent la même carte et trouvent la même vitesse.
 */
import type { MapDef } from '../../donnees/schemas/lieu';
import { decodeTerrain } from '../../donnees/carte';

export const STAIRS = {
  /** Nature de sol des marches. */
  nature: 'escalier',
  /** Part du pas de marche le long de la pente (question 3 de l'ADR): raide, sans être lent. */
  pace: 0.8,
  /**
   * Un mètre de pente vaut tant en plan, pour des marches à taille humaine et leurs paliers
   * (17 m en plan pour 18,8 m de marches): le corps avance en plan, il en fait d'autant moins.
   */
  plan: 0.905,
  /** On ne court pas dans les marches. */
  run: false,
} as const;

type StairMap = Pick<MapDef, 'terrain' | 'width' | 'height'>;

const cache = new WeakMap<StairMap, Uint8Array | null>();

/** Cases d'escalier d'une carte (1), `null` si elle n'en a pas. */
function stairCells(map: StairMap): Uint8Array | null {
  const known = cache.get(map);
  if (known !== undefined) return known;
  const code = map.terrain?.legend.indexOf(STAIRS.nature) ?? -1;
  const cells = code < 0 ? null : decodeTerrain(map);
  const found = cells === null ? null : cells.map((cell) => (cell === code ? 1 : 0));
  cache.set(map, found);
  return found;
}

/** Le corps en (x, y) est-il sur des marches ? */
export function onStairs(map: StairMap, x: number, y: number): boolean {
  const cells = stairCells(map);
  if (cells === null || x < 0 || y < 0 || x >= map.width || y >= map.height) return false;
  return cells[Math.floor(y) * map.width + Math.floor(x)] === 1;
}

/** Facteur de vitesse en plan de la case: 1 hors des marches. */
export function stairFactor(map: StairMap, x: number, y: number): number {
  return onStairs(map, x, y) ? STAIRS.pace * STAIRS.plan : 1;
}
