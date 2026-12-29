// Les horloges livrées disent l'heure du monde: à 15 h 20, l'angle des deux aiguilles de chaque
// cadran est le bon, vu de qui le lit (demande du 2026-12-29: elles marquaient toutes 10 h 10).
import {
  type BufferAttribute,
  type BufferGeometry,
  type Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CLOCK_FACES, findHands, gameClocks } from '../../src/rendu/lieu/aiguilles';
import { fusableShape } from '../../src/rendu/lieu/meubles-fusionnes';
import { gameContent } from '../aides';
import { buildPlace, deliveredBuildings } from './tuiles-aubrune';

let shapes: Map<string, BufferGeometry[]>;
let standing: Mesh;

beforeAll(async () => {
  const { models } = await buildPlace(gameContent(), 'aubrune');
  const buildings = await deliveredBuildings();
  shapes = new Map();
  for (const name of Object.keys(CLOCK_FACES)) {
    const list: BufferGeometry[] = [];
    if (name.includes('/')) {
      const [place = '', id = ''] = name.split('/');
      const model = buildings.model(place, id);
      if (model !== null)
        list.push(model.geometry, ...[...model.states.values()].map((state) => state.geometry));
    } else
      models.instantiate(name)?.traverse((object: Object3D) => {
        if ((object as Partial<Mesh>).isMesh !== true) return;
        list.push((object as Mesh).geometry);
        if (name === 'standing-clock') standing = object as Mesh;
      });
    shapes.set(name, list);
  }
}, 20_000);

const degrees = (angle: number): number => ((((angle * 180) / Math.PI) % 360) + 360) % 360;

/** Angles lus sur chaque cadran, en degrés depuis midi: heures, minutes. */
function read(name: string): number[][] {
  return (shapes.get(name) ?? []).flatMap((geometry) =>
    (CLOCK_FACES[name] ?? []).map((face) =>
      findHands(geometry, face).map(({ painted }) => degrees(painted)),
    ),
  );
}

describe('aiguilles des horloges', () => {
  it.each(Object.keys(CLOCK_FACES))('%s: tous ses cadrans suivent l’heure', (name) => {
    expect(shapes.get(name)?.length).toBeGreaterThan(0);
    for (const [minutes, hour, minute] of [
      [15 * 60 + 20, 100, 120],
      [9 * 60, 270, 0],
      [23 * 60 + 45, 352.5, 270],
      [10, 5, 60],
    ] as const) {
      gameClocks.set(minutes + 0.4);
      for (const hands of read(name)) {
        expect(hands).toHaveLength(2);
        const off = (a = 0, b = 0): number => Math.abs(((a - b + 540) % 360) - 180);
        // Les bâtiments ont leurs sommets arrondis à 4 mm: deux degrés au bout d'une aiguille.
        expect(off(hands[0], hour), `heures à ${String(minutes)}`).toBeLessThan(2);
        expect(off(hands[1], minute), `minutes à ${String(minutes)}`).toBeLessThan(2);
      }
    }
  });

  it('une aiguille garde sa taille après deux jours, et seule elle repart au processeur graphique', () => {
    const [face] = CLOCK_FACES['aubrune/halte'] ?? [];
    const [halt] = shapes.get('aubrune/halte') ?? [];
    if (face === undefined || halt === undefined) throw new Error('halte absente');
    const lengths = (): number[] =>
      findHands(halt, face).map(({ positions }) =>
        Math.max(...positions.map((at) => at.distanceTo(new Vector3(...face.at)))),
      );
    gameClocks.set(600);
    const before = lengths();
    for (let minutes = 0; minutes < 2880; minutes += 7) gameClocks.set(minutes % 1440);
    gameClocks.set(600);
    lengths().forEach((length, i) => {
      expect(length).toBeCloseTo(before[i] ?? 0, 4);
    });
    const { updateRanges, count } = halt.getAttribute('position') as BufferAttribute;
    expect(updateRanges).toHaveLength(2);
    for (const range of updateRanges) expect(range.count).toBeLessThan(count / 10);
  });

  it('une horloge posée dehors n’est pas recopiée dans un carré de meubles', () => {
    const material = new MeshStandardMaterial();
    const copy = standing.clone();
    copy.material = material;
    copy.castShadow = true;
    copy.receiveShadow = true;
    expect(fusableShape(copy, material)).toBeNull();
    const still = copy.clone();
    still.geometry = copy.geometry.clone();
    still.geometry.userData = {};
    expect(fusableShape(still, material)).not.toBeNull();
  });
});
