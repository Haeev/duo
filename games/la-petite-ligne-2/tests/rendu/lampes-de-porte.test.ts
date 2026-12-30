// Lampes de porte des maisons provisoires: allumées partout où rien n'est dit, éteintes (flaque et
// globe) dans un lieu qui le déclare, avec l'exception d'un bâtiment habité.
import path from 'node:path';
import { MeshStandardMaterial, Vector4 } from 'three';
import * as v from 'valibot';
import { beforeAll, describe, expect, it } from 'vitest';
import type { InkKit } from '../../src/rendu/encre/index';
import { TiledPlace } from '../../src/rendu/lieu/grand-lieu';
import { withDoorLamps } from '../../src/rendu/lieu/lampes-de-porte';
import { loadStoreys } from '../../src/rendu/lieu/porte-etages';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { buildingsByTile, type BuildingShape } from '../../src/rendu/lieu/terrain-rendu';
import { MapSchema, type MapDef } from '../../src/donnees/schemas/lieu';
import { fabriquer } from '../../outils/lieu/chaine';
import { chargerContexte, dossierPlan, lirePlan, PAQUET } from '../../outils/lieu/source';
import { validerPlan } from '../../outils/lieu/valider';
import { gameContent } from '../aides';
import { buildCombe, type Combe } from '../aides-combe';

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

  it('gabarit: un lieu factice les déclare éteintes, une maison y fait exception, sans autre changement', async () => {
    const template = lirePlan(path.join(PAQUET, 'donnees-src', '_gabarits', 'plan'));
    const house = (id: string, x: number): (typeof template.batiments.batiments)[number] => ({
      id,
      nom: `maison ${id}`,
      rect: [x, 14, 8, 8],
      porte: [x + 4, 22],
      noeud: 'quai',
      qui: 'essai',
      raison: 'essai: une maison sans modèle livré',
      acte: 1,
      ancien: null,
      interieur: null,
      sur_rail: null,
      gabarit: { base: 'maison' },
    });
    const make = async (lamps: boolean, lived: boolean): Promise<MapDef> => {
      const pourquoi = 'essai: personne, ou quelqu’un, y habite';
      const lit = house('B', 34);
      const made = await fabriquer(
        {
          ...template,
          lieu: {
            ...template.lieu,
            ...(lamps ? {} : { lampes_de_porte: { allumees: false, pourquoi } }),
          },
          batiments: {
            ...template.batiments,
            batiments: [
              house('A', 20),
              lived ? { ...lit, lampe_de_porte: { allumee: true, pourquoi } } : lit,
            ],
          },
        },
        chargerContexte(template.lieu.id),
      );
      expect(made.rapport.erreurs).toEqual([]);
      return v.parse(MapSchema, JSON.parse(made.fichiers.get('carte.json') ?? '{}'));
    };
    const [said, lived, silent] = [
      await make(false, false),
      await make(false, true),
      await make(true, false),
    ];
    expect([pools(silent), pools(said), pools(lived)]).toEqual([2, 0, 1]);
    // Rien d'autre ne bouge dans la carte fabriquée.
    delete said.doorLamps;
    expect(said).toEqual(silent);
  }, 30_000);

  it('refusée sur un bâtiment à fiche: le message dit où régler ses lumières', () => {
    const plan = lirePlan(dossierPlan('aubrune'));
    const batiments = plan.batiments.batiments.map((b, i) =>
      i === plan.batiments.batiments.findIndex((x) => x.gabarit.base === 'fiche')
        ? { ...b, lampe_de_porte: { allumee: false, pourquoi: 'essai: un bâtiment livré' } }
        : b,
    );
    expect(() => {
      validerPlan(
        { ...plan, batiments: { ...plan.batiments, batiments } },
        chargerContexte('aubrune'),
      );
    }).toThrow(/lampe de porte: un bâtiment à fiche s'éclaire par elle \(« eclairage »/);
    expect(() => {
      validerPlan(plan, chargerContexte('aubrune'));
    }).not.toThrow();
  });
});
