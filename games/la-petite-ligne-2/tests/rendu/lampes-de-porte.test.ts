// Lampes de porte des maisons provisoires: allumées partout où rien n'est dit, éteintes (flaque et
// globe) dans un lieu qui le déclare, avec l'exception d'un bâtiment habité.
import { MeshStandardMaterial, Vector4 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { InkKit } from '../../src/rendu/encre/index';
import { TiledPlace } from '../../src/rendu/lieu/grand-lieu';
import { withDoorLamps } from '../../src/rendu/lieu/lampes-de-porte';
import { loadStoreys } from '../../src/rendu/lieu/porte-etages';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { buildingsByTile, type BuildingShape } from '../../src/rendu/lieu/terrain-rendu';
import type { MapDef } from '../../src/donnees/schemas/lieu';
import { fabriquer } from '../../outils/lieu/chaine';
import { chargerContexte, dossierPlan, lirePlan } from '../../outils/lieu/source';
import { gameContent } from '../aides';
import { buildCombe, COMBE, type Combe } from '../aides-combe';

const ink = {
  material: () => new MeshStandardMaterial(),
  houses: new Vector4(),
  facadeMaterial: () => new MeshStandardMaterial(),
  backdrop: new MeshStandardMaterial(),
} as unknown as InkKit;

const shapesOf = (map: MapDef): BuildingShape[] => [...buildingsByTile(map).values()].flat();
const globes = (shapes: readonly BuildingShape[]): number =>
  shapes.flatMap((s) => s.glass).filter((box) => box.glow === 'flame').length;
const pools = (map: MapDef): number =>
  new TiledPlace(map, TILE_SETTINGS, ink, [], null).lights(null).lamps.length;

let combe: Combe;
beforeAll(async () => {
  [combe] = await Promise.all([buildCombe(), loadStoreys()]);
}, 60_000);

/** La carte de Combe, sans ce que son plan dit des lampes de porte. */
function silent(): MapDef {
  const map = { ...combe.place.map };
  delete map.doorLamps;
  return map;
}

describe('lampes de porte', () => {
  it('un lieu qui ne dit rien garde ses lampes: mêmes volumes, au même objet près', () => {
    const map = gameContent().places.aubrune?.map;
    if (map === undefined) throw new Error('Aubrune absente');
    expect(map.doorLamps).toBeUndefined();
    const shapes = shapesOf(map);
    expect(globes(shapes)).toBeGreaterThan(0);
    for (const shape of shapes) expect(withDoorLamps(shape, map)).toBe(shape);
  });

  it('Combe les déclare éteintes: ni flaque ni globe allumé, et le globe reste sur le mur', () => {
    const { map } = combe.place;
    expect(map.doorLamps).toBe(false);
    const before = shapesOf(map);
    const after = before.map((shape) => withDoorLamps(shape, map));
    expect(globes(before)).toBeGreaterThan(15);
    expect(globes(after)).toBe(0);
    expect(after.every((shape) => shape.lamps.length === 0)).toBe(true);
    const boxes = (list: readonly BuildingShape[]): number =>
      list.reduce((sum, s) => sum + s.walls.length + s.glass.length, 0);
    expect(boxes(after)).toBe(boxes(before));
    // Dans le vrai lieu: plus aucune flaque; sans la déclaration, une par porte.
    expect(pools(map)).toBe(0);
    expect(pools(silent())).toBe(globes(before));
  });

  it('une maison habitée fait exception, dans les deux sens', () => {
    const { map } = combe.place;
    const inn = map.buildings?.g2;
    if (inn === undefined) throw new Error('auberge absente');
    const lived = { ...map, buildings: { ...map.buildings, g2: { ...inn, doorLamp: true } } };
    expect(pools(lived)).toBe(1);
    const empty = silent();
    const dark = { ...empty, buildings: { ...empty.buildings, g2: { ...inn, doorLamp: false } } };
    expect(pools(dark)).toBe(pools(empty) - 1);
  });

  it('gabarit: le plan suffit à les déclarer, pour le lieu et pour un bâtiment', async () => {
    const plan = lirePlan(dossierPlan(COMBE));
    const batiments = plan.batiments.batiments.map((b) =>
      b.id === 'G2'
        ? { ...b, lampe_de_porte: { allumee: true, pourquoi: 'essai: quelqu’un y habite' } }
        : b,
    );
    const made = await fabriquer(
      { ...plan, batiments: { ...plan.batiments, batiments } },
      chargerContexte(COMBE),
    );
    const map = JSON.parse(made.fichiers.get('carte.json') ?? '{}') as MapDef;
    expect(map.doorLamps).toBe(false);
    expect(map.buildings?.g2?.doorLamp).toBe(true);
    expect(map.buildings?.g3).not.toHaveProperty('doorLamp');
  }, 30_000);
});
