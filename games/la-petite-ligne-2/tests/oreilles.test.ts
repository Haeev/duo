// Les oreilles d'une bête (`rendu/lieu/oreilles.ts`): dans le maillage de la tête, donc aucun appel
// de dessin de plus, et tournées par leurs sommets autour de leur racine.
import {
  BoxGeometry,
  type BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import type { SceneVolume } from '../src/rendu/lieu/description';
import { mergeNamed } from '../src/rendu/lieu/decors';
import { type ModelSource, PlaceScene } from '../src/rendu/lieu/lieu';
import { earRig, writeEars } from '../src/rendu/lieu/oreilles';

const plain = new MeshStandardMaterial();
const cloth = new MeshBasicMaterial({ name: 'etoffe' });

/** Une boîte aux attributs d'un décor livré. */
function box(w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry {
  const made = new BoxGeometry(w, h, d).translate(x, y, z);
  made.deleteAttribute('uv');
  const white = new Float32Array(made.getAttribute('position').count * 3).fill(1);
  made.setAttribute('color', new Float32BufferAttribute(white, 3));
  return made;
}

/** Oreilles plates de 27 cm: leur racine entre d'un centimètre et demi dans le crâne. */
const SKULL = 0.15;
const ear = (side: number): BufferGeometry => box(0.27, 0.02, 0.1, side * 0.27, 0.2, 0);
/** Crâne, cornes (elles s'arrêtent avant le bout des oreilles) et oreilles. */
const headParts = (): BufferGeometry[] => [
  box(SKULL * 2, 0.3, 0.2, 0, 0.15, 0.05),
  box(0.03, 0.2, 0.03, 0.2, 0.4, 0),
  box(0.03, 0.2, 0.03, -0.2, 0.4, 0),
  ear(1),
  ear(-1),
];

function headPose(angle: number): { rest: Float32Array; posed: Float32Array; moving: Set<number> } {
  const head = mergeGeometries(headParts());
  const positions = Float32Array.from(head.getAttribute('position').array);
  const normals = Float32Array.from(head.getAttribute('normal').array);
  const rig = earRig(head);
  const posed = positions.slice();
  writeEars({ positions, normals }, rig, angle, posed, normals.slice());
  return { rest: positions, posed, moving: new Set(rig.moving) };
}

describe('oreilles dans la tête', () => {
  it('une vache fait six appels de dessin, l’ombre comprise; dix si ses oreilles étaient à part', () => {
    const calls = (nodes: readonly string[]): number => {
      const cow = new Group();
      cow.name = 'vache';
      const named = (name: string, shape: BufferGeometry): Group => {
        const node = new Group();
        node.name = name;
        node.add(new Mesh(shape, cloth));
        return node;
      };
      const head = named('tete', headParts()[0] ?? box(1, 1, 1, 0, 0, 0));
      head.add(named('oreille-g', ear(1)), named('oreille-d', ear(-1)));
      cow.add(
        new Mesh(box(1, 1, 2, 0, 1, 0), cloth),
        head,
        named('queue', box(0.1, 1, 0.1, 0, 1, -1)),
      );
      const models: ModelSource = {
        instantiate: (): Object3D | null =>
          mergeNamed(cow, 1, { etoffe: { layer: 'plain' } }, nodes),
      };
      const volume: SceneVolume = {
        id: 'v',
        model: 'vache',
        x: 2,
        y: 2,
        w: 1,
        h: 3,
        rotation: 0,
        base: 0,
        height: 1.5,
        shape: 'box',
        occludes: false,
        aimable: true,
      };
      const scene = new PlaceScene(
        { id: 'pre', width: 8, height: 8, volumes: [volume] },
        { ground: plain, standIn: plain },
        models,
        false,
      );
      let count = 0;
      scene.root.getObjectByName('v')?.traverse((object) => {
        if (object instanceof Mesh) count += object.castShadow ? 2 : 1;
      });
      scene.dispose();
      return count;
    };
    expect(calls(['tete', 'queue'])).toBe(6);
    expect(calls(['tete', 'queue', 'oreille-g', 'oreille-d'])).toBe(10);
  });

  it('elles se couchent en arrière sans se détacher, et rien d’autre ne bouge', () => {
    const { rest, posed, moving } = headPose(0.9);
    expect(moving.size).toBe(48);
    let tip = 0;
    for (let i = 0; i < rest.length / 3; i++) {
      const at = i * 3;
      if (!moving.has(i)) {
        expect([...posed.slice(at, at + 3)]).toEqual([...rest.slice(at, at + 3)]);
        continue;
      }
      const side = Math.sign(rest[at] ?? 0);
      // La racine reste dans le crâne; le bout recule des deux côtés, à la même hauteur.
      if (Math.abs(rest[at] ?? 0) < SKULL) expect(Math.abs(posed[at] ?? 0)).toBeLessThan(0.23);
      else {
        expect(posed[at + 2] ?? 0).toBeLessThan((rest[at + 2] ?? 0) - 0.1);
        expect(Math.sign(posed[at] ?? 0)).toBe(side);
        tip++;
      }
      expect(posed[at + 1]).toBe(rest[at + 1]);
    }
    expect(tip).toBe(24);
  });

  it('la racine tourne sur place et la longueur de l’oreille ne change pas', () => {
    for (const angle of [-0.4, 0.3, 0.96]) {
      const { rest, posed, moving } = headPose(angle);
      const own = [...moving].filter((i) => (rest[i * 3] ?? 0) > 0);
      const root = own.reduce((a, b) => ((rest[b * 3] ?? 0) < (rest[a * 3] ?? 0) ? b : a));
      const from = (all: Float32Array, i: number): number =>
        Math.hypot(
          (all[i * 3] ?? 0) - (all[root * 3] ?? 0),
          (all[i * 3 + 2] ?? 0) - (all[root * 3 + 2] ?? 0),
        );
      expect(posed[root * 3]).toBeCloseTo(rest[root * 3] ?? Number.NaN, 6);
      expect(posed[root * 3 + 2]).toBeCloseTo(rest[root * 3 + 2] ?? Number.NaN, 6);
      for (const i of own) expect(from(posed, i)).toBeCloseTo(from(rest, i), 5);
    }
  });

  it('une tête sans oreilles n’a rien à tourner', () => {
    expect(earRig(headParts()[0] ?? box(1, 1, 1, 0, 0, 0)).moving).toHaveLength(0);
  });
});
