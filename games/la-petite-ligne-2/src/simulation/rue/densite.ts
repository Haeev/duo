/**
 * Ce qu'un meuble compte dans la mesure de densité d'un cadre (12-densite.md 1.5, point 2):
 * valeur déduite de ses briques, pour la mesure à venir (`pnpm coherence`, CA-H20 et CA-H22).
 * `shop`, `harvest`, `gather`, `perform`, `skittles`, `repair`, `relieve` donnent FAIRE et
 * INTERAGIR; `sit`, `open`, `store` donnent INTERAGIR; les cinq briques de la rue donnent
 * INTERAGIR et VOIR; un meuble sans brique compte 0.
 */
import type { BrickId } from '../../donnees/schemas/briques';

export interface Density {
  readonly voir: 0 | 1;
  readonly faire: 0 | 1;
  readonly interagir: 0 | 1;
}

const DOING: readonly BrickId[] = [
  'shop',
  'harvest',
  'gather',
  'perform',
  'skittles',
  'apron',
  'repair',
  'relieve',
];
const USING: readonly BrickId[] = ['sit', 'open', 'store'];
/** Les briques de la rue: une cible qui se voit (affiche, vitrine, pigeons, banc d'abri). */
export const STREET_BRICK_IDS: readonly BrickId[] = ['read', 'listen', 'feed', 'wait', 'browse'];

export function densityOf(bricks: readonly { readonly brick: BrickId }[]): Density {
  let voir: 0 | 1 = 0;
  let faire: 0 | 1 = 0;
  let interagir: 0 | 1 = 0;
  for (const { brick } of bricks) {
    if (DOING.includes(brick)) {
      faire = 1;
      interagir = 1;
    } else if (USING.includes(brick)) interagir = 1;
    else if (STREET_BRICK_IDS.includes(brick)) {
      voir = 1;
      interagir = 1;
    }
  }
  return { voir, faire, interagir };
}
