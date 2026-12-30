// Les bêtes sur place (`rendu/lieu/betes.ts`): la tête broute selon l'heure, la queue se balance.
// Bêtes et modèle factices: la couche ne lit que la fiche et le manifeste.
import { Group } from 'three';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import { PropSchema } from '../src/donnees/schemas/meuble';
import { BEAST_LOOK, BeastLayer, grazes } from '../src/rendu/lieu/betes';
import { DECOR_MANIFEST, type DecorManifest } from '../src/rendu/lieu/decors-manifeste';
import { gameContent } from './aides';

const game = gameContent();
const LOW = (74 * Math.PI) / 180;
const SWING = (35 * Math.PI) / 180;
const IDS = ['a', 'b', 'c', 'd'];

const fiche = (id: string, more: object): object => ({
  schema: 1,
  id,
  name: id,
  model: 'bete-factice',
  size: { w: 1, h: 3 },
  solid: true,
  placeable: false,
  series: null,
  bricks: [],
  ...more,
});

const manifest: DecorManifest = {
  ...DECOR_MANIFEST,
  models: {
    'bete-factice': {
      file: 'factice.glb',
      family: 'mobilier',
      size: { w: 1, d: 3, h: 1.5 },
      nodes: {
        tete: { pivot: [0, 1, 1], axe: 'x', baissee: 74, levee: 0 },
        queue: { pivot: [0, 1, -1], axe: 'z', debattement: 35 },
        oreille: { pivot: [0.1, 1, 1], axe: 'y' },
      },
    },
  },
};

const content: Content = {
  ...game,
  props: {
    bete: v.parse(PropSchema, fiche('bete', { neverFades: true })),
    statue: v.parse(PropSchema, fiche('statue', {})),
  },
};

function meadow(): { layer: BeastLayer; objects: Map<string, Group> } {
  const { aubrune } = game.places;
  if (aubrune === undefined) throw new Error('lieu absent: aubrune');
  const posed = [...IDS.map((id) => [id, 'bete'] as const), ['pierre', 'statue'] as const];
  const objects = posed.map(([id, type], i) => ({ id, type, x: i, y: 0, rotation: 0 as const }));
  const place: PlaceContent = { ...aubrune, map: { ...aubrune.map, objects } };
  const shown = new Map(
    posed.map(([id]) => {
      const object = new Group();
      for (const name of ['tete', 'queue', 'oreille']) {
        const part = new Group();
        part.name = name;
        object.add(part);
      }
      return [id, object] as const;
    }),
  );
  return { layer: new BeastLayer(content, place, manifest), objects: shown };
}

const lookup = (objects: Map<string, Group>): { objectOf(id: string): Group | null } => ({
  objectOf: (id) => objects.get(id) ?? null,
});

describe('bêtes sur place', () => {
  it('n’anime que les êtres vivants', () => {
    const { layer, objects } = meadow();
    expect(layer.size).toBe(IDS.length);
    layer.update(0.1, 600, lookup(objects));
    expect(layer.angleOf('pierre', 'tete')).toBeNull();
  });

  it('à l’entrée du lieu, la tête est déjà où l’heure la veut; puis elle bouge sans saut', () => {
    const { layer, objects } = meadow();
    layer.update(1 / 60, 600, lookup(objects));
    for (const id of IDS)
      expect(layer.angleOf(id, 'tete')).toBeCloseTo(grazes(id, 600) ? LOW : 0, 6);
    let last = layer.angleOf('a', 'tete') ?? 0;
    const step = LOW / BEAST_LOOK.headSeconds / 60;
    let moved = 0;
    for (let minutes = 600; minutes < 900; minutes += 0.008) {
      layer.update(1 / 60, minutes, lookup(objects));
      const angle = layer.angleOf('a', 'tete') ?? 0;
      expect(Math.abs(angle - last)).toBeLessThan(step + 1e-6);
      if (angle !== last) moved++;
      last = angle;
    }
    expect(moved).toBeGreaterThan(0);
    expect(objects.get('a')?.getObjectByName('tete')?.rotation.x).toBeCloseTo(last, 6);
  });

  it('les deux joueurs voient la même tête, quel que soit leur nombre d’images', () => {
    const host = meadow();
    const guest = meadow();
    // On lit une fois le geste fini (quatre secondes, il en dure moins de deux).
    for (let k = 0; k < 40; k++) {
      const minutes = 600 + k * 7;
      for (let i = 0; i < 240; i++) host.layer.update(1 / 60, minutes, lookup(host.objects));
      for (let i = 0; i < 100; i++) guest.layer.update(1 / 25, minutes, lookup(guest.objects));
      for (const id of IDS) {
        expect(host.layer.angleOf(id, 'tete')).not.toBeNull();
        expect(guest.layer.angleOf(id, 'tete')).toBe(host.layer.angleOf(id, 'tete'));
      }
    }
  });

  it('ne touche pas aux oreilles: le geste qui calme la bête les bouge lui-même', () => {
    const { layer, objects } = meadow();
    const ear = objects.get('a')?.getObjectByName('oreille');
    ear?.rotation.set(0, 0.5, 0);
    layer.update(1 / 60, 600, lookup(objects));
    expect(ear?.rotation.y).toBe(0.5);
  });

  it('le troupeau broute surtout, et ne se relève pas d’un bloc', () => {
    let low = 0;
    let mixed = 0;
    const times = Array.from({ length: 300 }, (_, k) => 480 + k * 2);
    for (const minutes of times) {
      const heads = IDS.map((id) => grazes(id, minutes));
      low += heads.filter(Boolean).length;
      if (new Set(heads).size === 2) mixed++;
    }
    expect(low / (times.length * IDS.length)).toBeGreaterThan(0.5);
    expect(mixed / times.length).toBeGreaterThan(0.4);
  });

  it('la queue se balance sans dépasser son débattement, et retrouve une bête refaite', () => {
    const { layer, objects } = meadow();
    const seen: number[] = [];
    for (let i = 0; i < 300; i++) {
      layer.update(1 / 60, 600, lookup(objects));
      seen.push(objects.get('b')?.getObjectByName('queue')?.rotation.z ?? 0);
    }
    expect(Math.max(...seen)).toBeGreaterThan(0.2);
    expect(Math.min(...seen)).toBeLessThan(-0.2);
    expect(Math.max(...seen.map(Math.abs))).toBeLessThanOrEqual(SWING);
    const again = meadow().objects;
    layer.update(1 / 60, 600, lookup(again));
    expect(again.get('b')?.getObjectByName('queue')?.rotation.z).toBe(layer.angleOf('b', 'queue'));
  });
});
