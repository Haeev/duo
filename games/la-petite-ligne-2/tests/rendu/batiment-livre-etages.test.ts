// Un bâtiment livré (GLB) dans un lieu en étages (ADR 0028): il se pose à l'altitude de sa porte,
// comme les maisons du plan, avec ses fenêtres, ses cheminées et ce qui le fait s'effacer.
import { BoxGeometry, Mesh, MeshStandardMaterial, Vector4 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { InkKit } from '../../src/rendu/encre/index';
import type { BuildingModel } from '../../src/rendu/lieu/batiments';
import { TiledPlace } from '../../src/rendu/lieu/grand-lieu';
import { loadStoreys } from '../../src/rendu/lieu/porte-etages';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { buildCombe, COMBE, type Combe } from '../aides-combe';

/** L'auberge: sa porte est à 10 m au-dessus du quai. */
const INN = 'g2';

const LOOK = {
  windows: [{ x: 2, sill: 1, z: 5, width: 1, height: 1, nx: 0, nz: 1 }],
  dark: false,
};

function fakeInn(): BuildingModel {
  const geometry = (): BoxGeometry => new BoxGeometry(17, 7, 10).translate(0, 3.5, 0);
  return {
    ...LOOK,
    geometry: geometry(),
    height: 7,
    states: new Map([['clos', { ...LOOK, geometry: geometry() }]]),
    chimneys: [{ x: 1, y: 7.5, z: 0 }],
  };
}

const ink = {
  material: () => new MeshStandardMaterial(),
  houses: new Vector4(),
  facadeMaterial: () => new MeshStandardMaterial(),
  backdrop: new MeshStandardMaterial(),
} as unknown as InkKit;

let combe: Combe;
beforeAll(async () => {
  [combe] = await Promise.all([buildCombe(), loadStoreys()]);
}, 60_000);

describe('bâtiment livré dans un lieu en étages', () => {
  it('monte à l’altitude de sa porte, avec ses fenêtres, sa cheminée et son fondu', () => {
    const { map } = combe.place;
    const inn = map.buildings?.[INN];
    if (inn === undefined || inn.door === null) throw new Error('auberge absente');
    const model = fakeInn();
    const place = new TiledPlace(map, TILE_SETTINGS, ink, [], {
      place: COMBE,
      source: { model: (_, id) => (id === INN ? model : null) },
    });
    const seat = place.heightAt(inn.door.x, inn.door.y + 0.5);
    expect(seat).toBeGreaterThan(9);
    const x = inn.rect.x + inn.rect.w / 2;
    const behind = { x, y: seat, z: inn.rect.y - 1.5 };
    const toCamera = { x: 0, y: Math.sin(0.87), z: Math.cos(0.87) };
    for (let i = 0; i < 40; i++) place.update(1 / 20, x, inn.rect.y, 12, 0, [behind], toCamera);

    const mesh = place.root.getObjectByName(INN);
    if (!(mesh instanceof Mesh)) throw new Error('modèle absent');
    expect(Math.abs(mesh.position.y - seat)).toBeLessThan(0.1);
    // Il s'efface devant qui passe derrière, à son étage.
    expect(place.buildingOpacity(INN)).toBeLessThan(0.5);
    const base = mesh.position.y;
    expect(place.chimneys().find(({ id }) => id === INN)?.y).toBeCloseTo(base + 7.5, 6);
    const sill = (): number | undefined =>
      place.lights(null).windows.find((w) => Math.abs(w.x - (x + 2)) < 1e-6)?.sill;
    expect(sill()).toBeCloseTo(base + 1, 6);
    // Un changement d'état ne le fait pas redescendre.
    place.setBuildingStates(new Map([[INN, 'clos']]));
    expect(sill()).toBeCloseTo(base + 1, 6);
  });
});
