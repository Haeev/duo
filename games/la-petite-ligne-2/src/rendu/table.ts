/**
 * La table: le grand plan qui prolonge le sol hors des tuiles, et l'ordre de dessin des sols.
 *
 * Three.js range les volumes opaques par matériau avant de les ranger par profondeur. La table et le
 * sol des tuiles, dont le matériau naît le premier, passaient donc avant tout ce qui les cache, et
 * leur nuanceur (une douzaine de lectures de texture par point) était payé sur presque tout l'écran
 * pour rien. Dessinés après les volumes, le sol d'abord et la table ensuite, ils n'y coûtent plus
 * que les points où ils se voient. L'image est la même: le test de profondeur tranche.
 */
import { type Material, Mesh, PlaneGeometry } from 'three';
import { inkTag } from './encre/conversion';
import { KIND, LAYER } from './encre/couches';
import { INK_SETTINGS } from './encre/reglages';
import { RENDER_SETTINGS } from './reglages';

/** `renderOrder` des sols; les volumes sont à 0, les calques mêlés (grille, signes) à 2 et plus. */
export const GROUND_ORDER = { tiles: 0.5, table: 1 } as const;

/** `ink`: rendu encré, où la table prolonge le sol du lieu (même carte du sol, même herbe). */
export function createTable(material: Material, ink: boolean): Mesh {
  const half = RENDER_SETTINGS.ground.tableHalfSize;
  const geometry = new PlaneGeometry(half * 2, half * 2).rotateX(-Math.PI / 2);
  if (ink) inkTag(geometry, { layer: LAYER.grass, kind: KIND.ground });
  const table = new Mesh(geometry, material);
  // En encre la table est le sol hors des tuiles (plancher des pièces compris): à fleur du sol.
  table.position.y = ink ? -INK_SETTINGS.ground.tableDrop : -RENDER_SETTINGS.ground.thickness;
  table.receiveShadow = true;
  table.renderOrder = GROUND_ORDER.table;
  return table;
}
