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
import { CLOCK_FACES, ClockHands, findHands, gameClocks } from '../../src/rendu/lieu/aiguilles';
import { gameLightSheets } from '../../src/rendu/lieu/eclairage';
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

/** Fiches du jeu: la marche de chaque pendule de bâtiment, comme le moteur la donne. */
function announce(): void {
  for (const [id, { clock }] of gameLightSheets('aubrune'))
    if (clock !== null) gameClocks.setPace(`aubrune/${id}`, clock);
}

/** Heure lue sur un cadran, en minutes sur douze heures. */
const timeOn = ([hours = 0, minutes = 0]: number[] = []): number => {
  const minute = Math.round(minutes / 6) % 60;
  return ((Math.round((hours * 2 - minute) / 60) + 12) % 12) * 60 + minute;
};

describe('aiguilles des horloges', () => {
  it('la pendule de la halte tient 5 h 12 tant que l’histoire ne l’a pas réparée', () => {
    announce();
    for (const minutes of [0, 312, 600, 920, 1439]) {
      gameClocks.set(minutes);
      expect(timeOn(read('aubrune/halte')[0]), String(minutes)).toBe(312);
      expect(timeOn(read('aubrune/ecole')[0]), String(minutes)).toBe(minutes % 720);
    }
    // La scène la répare: elle file rattraper l'heure, sans jamais reculer, et la suit ensuite.
    const mended = (key: string): boolean => key === 'aubrune.halte.pendule';
    const seen: number[] = [];
    for (let t = 0; t < 4; t += 0.1) {
      gameClocks.set(604, mended, 0.1);
      seen.push(timeOn(read('aubrune/halte')[0]));
    }
    expect(seen.filter((time) => time > 320 && time < 595).length).toBeGreaterThan(10);
    for (let i = 1; i < seen.length; i++)
      expect(seen[i]).toBeGreaterThanOrEqual((seen[i - 1] ?? 0) - 1);
    expect(seen.at(-1)).toBe(604);
    gameClocks.set(920, mended);
    expect(timeOn(read('aubrune/halte')[0])).toBe(200);
  });

  it('réparée dans la sauvegarde, elle est à l’heure dès la première image', () => {
    const model = 'aubrune/halte';
    const [halt] = shapes.get(model) ?? [];
    const clocks = new ClockHands();
    if (halt === undefined) throw new Error('halte absente');
    clocks.setPace(model, { pace: 'stopped', at: '5:12', until: 'reparee' });
    clocks.add(model, halt);
    clocks.set(604, () => true, 0.016);
    expect(timeOn(read(model)[0])).toBe(604);
  });

  it('une horloge qui hésite avance, revient, et laisse ses sœurs à l’heure', () => {
    const [wall] = shapes.get('wall-clock') ?? [];
    const [face] = CLOCK_FACES['wall-clock'] ?? [];
    if (wall === undefined || face === undefined) throw new Error('horloge murale absente');
    const own = wall.clone();
    gameClocks.add('wall-clock', own, { pace: 'hesitant' });
    const shown = [600, 601, 602, 603, 604, 605].map((minutes) => {
      gameClocks.set(minutes);
      expect(timeOn(read('wall-clock')[0])).toBe(minutes);
      return timeOn(findHands(own, face).map(({ painted }) => degrees(painted)));
    });
    expect(shown).toEqual([600, 601, 600, 603, 604, 603]);
    gameClocks.remove(own);
  });

  it.each(Object.keys(CLOCK_FACES))('%s: tous ses cadrans suivent l’heure', (name) => {
    // La pendule de la halte ne la suit qu'une fois réparée (test plus haut).
    expect(shapes.get(name)?.length).toBeGreaterThan(0);
    for (const [minutes, hour, minute] of [
      [15 * 60 + 20, 100, 120],
      [9 * 60, 270, 0],
      [23 * 60 + 45, 352.5, 270],
      [10, 5, 60],
    ] as const) {
      gameClocks.set(minutes + 0.4, name === 'aubrune/halte' ? () => true : undefined, 60);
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
    const mended = (): boolean => true;
    gameClocks.set(600, mended, 60);
    const before = lengths();
    for (let minutes = 0; minutes < 2880; minutes += 7) gameClocks.set(minutes % 1440, mended);
    gameClocks.set(600, mended);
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
