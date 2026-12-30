/**
 * Lampe de porte des maisons provisoires (volumes sans modèle livré). Allumée partout où le lieu ne
 * dit rien; un lieu sans habitants les déclare éteintes (`doorLamps` de sa carte), et un bâtiment
 * fait exception dans un sens ou dans l'autre (`doorLamp`). Un bâtiment livré n'est pas concerné:
 * ses lumières suivent sa fiche (`eclairage.ts`).
 */
import type { MapDef } from '../../donnees/schemas/lieu';
import type { BoxItem, BuildingShape } from './terrain-rendu';
import { TILE_SETTINGS } from './reglages-tuiles';

/** Le volume tel que le lieu l'éclaire: le même objet s'il garde sa lampe. */
export function withDoorLamps(
  shape: BuildingShape,
  map: Pick<MapDef, 'doorLamps' | 'buildings'>,
): BuildingShape {
  if (map.buildings?.[shape.id]?.doorLamp ?? map.doorLamps ?? true) return shape;
  const glass: BoxItem[] = [];
  const walls = [...shape.walls];
  for (const box of shape.glass) {
    if (box.glow !== 'flame') {
      glass.push(box);
      continue;
    }
    // Le globe éteint reste au mur, en verre terni: rangé avec les vitres, il luirait encore.
    const dead: BoxItem = {
      ...box,
      color: TILE_SETTINGS.building.lamp.deadColor,
      layer: 'plain',
    };
    delete dead.glow;
    walls.push(dead);
  }
  return { ...shape, walls, glass, lamps: [] };
}
