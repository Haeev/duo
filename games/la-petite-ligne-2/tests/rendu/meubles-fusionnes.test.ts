// Meubles fixes du dehors réunis par carré (audit du 2026-12-28, C71): un meuble est toujours
// montré une fois et une seule, par son carré ou par son objet, quoi qu'il lui arrive.
import {
  BoxGeometry,
  type BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from 'three';
import { describe, expect, it } from 'vitest';
import { inkTag } from '../../src/rendu/encre/conversion';
import type { PlaceDescription, SceneVolume } from '../../src/rendu/lieu/description';
import { type ModelSource, PlaceScene } from '../../src/rendu/lieu/lieu';
import { HARVEST_LOOK } from '../../src/rendu/lieu/reglages-recoltes';
import { gameContent } from '../aides';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';
import { buildAubruneView } from './vue-aubrune';

const ink = new MeshStandardMaterial();

function crate(): BufferGeometry {
  const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  box.deleteAttribute('uv');
  const white = new Float32Array(box.getAttribute('position').count * 3).fill(1);
  box.setAttribute('color', new Float32BufferAttribute(white, 3));
  return inkTag(box);
}

const shared = crate();

/** `caisse`: un maillage; `porte`: un corps et une partie mobile. */
const source: ModelSource = {
  instantiate(model): Object3D {
    const body = new Mesh(shared, ink);
    if (model !== 'porte') return body;
    const group = new Group();
    group.add(body, new Mesh(shared, ink));
    return group;
  },
};

function volume(id: string, x: number, y: number, more: Partial<SceneVolume> = {}): SceneVolume {
  return {
    id,
    model: 'caisse',
    x,
    y,
    w: 1,
    h: 1,
    rotation: 1,
    base: 0,
    height: 1,
    shape: 'box',
    occludes: true,
    aimable: true,
    ...more,
  };
}

/** Quatre meubles dans un carré du dehors, un cinquième dans une pièce (x au-delà de 100). */
function scene(): PlaceScene {
  const description: PlaceDescription = {
    id: 'essai',
    width: 128,
    height: 32,
    volumes: [
      volume('a', 2, 2),
      volume('b', 4, 2, { scale: 3 }),
      volume('c', 6, 2),
      volume('mobile', 8, 2, { model: 'porte' }),
      volume('dedans', 104, 2),
    ],
  };
  const made = new PlaceScene(description, { ground: ink, standIn: ink, ink }, source, false);
  made.groupFixed({ camera: null }, outdoor);
  made.showWhere(outdoor);
  while (made.regroup());
  return made;
}

const outdoor = (v: SceneVolume): boolean => v.x < 100;
const square = (s: PlaceScene): Mesh | undefined =>
  s.root.children.find((o): o is Mesh => o.name === 'meubles-0:0');

/** Combien de fois ce meuble est montré: par son objet, et par son exemplaire du carré. */
function shown(s: PlaceScene, id: string, x: number): { object: boolean; square: boolean } {
  const object = s.root.children.find((o) => o.name === id);
  const mesh = square(s);
  let inSquare = false;
  if (mesh?.visible === true) {
    const pose = mesh.geometry.getAttribute('aPose');
    const scale = mesh.geometry.getAttribute('aPoseScale');
    for (let i = 0; i < pose.count; i++)
      if (Math.abs(pose.getX(i) - x) < 1e-3 && scale.getX(i) > 0) inSquare = true;
  }
  return { object: object?.visible === true, square: inSquare };
}

const APART = { object: true, square: false };
const JOINED = { object: false, square: true };
const HIDDEN = { object: false, square: false };

describe('meubles fixes réunis par carré', () => {
  it('réunit les meubles d’un carré, laisse à part les parties mobiles et les pièces', () => {
    const s = scene();
    for (const [id, x] of [
      ['a', 2],
      ['b', 4],
      ['c', 6],
    ] as const)
      expect(shown(s, id, x), id).toEqual(JOINED);
    expect(shown(s, 'mobile', 8)).toEqual(APART);
    expect(shown(s, 'dedans', 104)).toEqual(HIDDEN);
  });

  it('pose chaque exemplaire là où son objet se dessinerait', () => {
    const s = scene();
    const mesh = square(s);
    const object = s.root.children.find((o) => o.name === 'b') as Mesh;
    object.updateMatrixWorld();
    const own = shared.getAttribute('position');
    const fused = mesh?.geometry.getAttribute('position');
    const corner = object.position.clone();
    for (let i = 0; i < own.count; i++) {
      corner.fromBufferAttribute(own, i).applyMatrix4(object.matrixWorld);
      expect(fused?.getX(own.count + i)).toBeCloseTo(corner.x, 5);
      expect(fused?.getY(own.count + i)).toBeCloseTo(corner.y, 5);
      expect(fused?.getZ(own.count + i)).toBeCloseTo(corner.z, 5);
    }
  });

  it('ressort un meuble visé ou effacé, et le rend à son carré ensuite', () => {
    const s = scene();
    s.aimable('a')?.setGlow(0.1);
    expect(shown(s, 'a', 2)).toEqual(APART);
    expect(shown(s, 'b', 4)).toEqual(JOINED);
    s.aimable('a')?.setGlow(0);
    expect(shown(s, 'a', 2)).toEqual(JOINED);
    // Un personnage derrière « b », la caméra au sud: il s'efface, puis revient.
    const behind = [{ x: 4, y: 0, z: 1 }];
    const south = { x: 0, y: 0.3, z: 0.95 };
    for (let i = 0; i < 5; i++) s.applyOcclusion(s.occlusion.update(1, behind, south));
    expect(shown(s, 'b', 4)).toEqual(APART);
    for (let i = 0; i < 5; i++) s.applyOcclusion(s.occlusion.update(1, [], south));
    expect(shown(s, 'b', 4)).toEqual(JOINED);
  });

  it('garde à part un meuble qu’une couche tient, même après un passage de porte', () => {
    const s = scene();
    expect(s.objectOf('c')?.visible).toBe(true);
    s.showWhere((v) => !outdoor(v));
    for (const [id, x] of [
      ['a', 2],
      ['b', 4],
      ['c', 6],
    ] as const)
      expect(shown(s, id, x), id).toEqual(HIDDEN);
    expect(shown(s, 'dedans', 104)).toEqual(APART);
    s.showWhere(outdoor);
    expect(shown(s, 'c', 6)).toEqual(APART);
    expect(shown(s, 'a', 2)).toEqual(JOINED);
  });

  it('reprend un meuble prêté à un geste dès qu’on ne le demande plus', () => {
    const s = scene();
    for (let i = 0; i < 3; i++) {
      expect(s.lend('c')?.visible).toBe(true);
      s.regroup();
      expect(shown(s, 'c', 6)).toEqual(APART);
    }
    s.regroup();
    expect(shown(s, 'c', 6)).toEqual(JOINED);
    // Prêté juste après un changement d'état: il n'a pas encore de place dans son carré.
    s.setStates(new Map([['a', 'chipped']]));
    s.lend('a');
    while (s.regroup());
    expect(shown(s, 'a', 2)).toEqual(JOINED);
    // Une barrière garde sa prise, même si un geste passe par elle.
    s.objectOf('c');
    s.lend('c');
    for (let i = 0; i < 3; i++) s.regroup();
    expect(shown(s, 'c', 6)).toEqual(APART);
  });

  it('montre tout de suite un changement d’état, et ne garde rien d’un meuble parti', () => {
    const s = scene();
    s.setStates(
      new Map([
        ['a', 'chipped'],
        ['b', HARVEST_LOOK.gone],
      ]),
    );
    expect(shown(s, 'a', 2)).toEqual(APART);
    expect(shown(s, 'b', 4).square).toBe(false);
    expect(s.regroup()).toBe(true);
    expect(s.regroup()).toBe(false);
    expect(shown(s, 'a', 2)).toEqual(JOINED);
    expect(shown(s, 'b', 4).square).toBe(false);
    expect(shown(s, 'c', 6)).toEqual(JOINED);
  });

  it('refait un carré sans attendre un meuble visé, qui y rentre une fois au repos', () => {
    const s = scene();
    s.setStates(new Map([['a', 'chipped']]));
    s.aimable('b')?.setGlow(0.1);
    // Les autres sont réunis tout de suite (JR02), et rien n'est refait tant que la visée dure.
    expect(s.regroup()).toBe(true);
    expect(s.regroup()).toBe(false);
    expect(shown(s, 'a', 2)).toEqual(JOINED);
    expect(shown(s, 'c', 6)).toEqual(JOINED);
    expect(shown(s, 'b', 4)).toEqual(APART);
    s.aimable('b')?.setGlow(0);
    expect(s.regroup()).toBe(true);
    for (const [id, x] of [
      ['a', 2],
      ['b', 4],
      ['c', 6],
    ] as const)
      expect(shown(s, id, x), id).toEqual(JOINED);
  });

  it('ne montre pas dans une pièce un carré refait pendant qu’on y est', () => {
    const s = scene();
    s.showWhere((v) => !outdoor(v));
    s.setStates(new Map([['a', 'chipped']]));
    expect(s.regroup()).toBe(true);
    expect(shown(s, 'a', 2)).toEqual(HIDDEN);
    s.showWhere(outdoor);
    expect(shown(s, 'a', 2)).toEqual(JOINED);
  });

  it('libère les géométries réunies, jamais les modèles', () => {
    const s = scene();
    const freed = new Set<unknown>();
    const watch = (geometry: BufferGeometry | undefined): void => {
      geometry?.addEventListener('dispose', () => freed.add(geometry));
    };
    watch(shared);
    const first = square(s)?.geometry;
    watch(first);
    s.setStates(new Map([['a', 'chipped']]));
    s.regroup();
    expect(freed.has(first)).toBe(true);
    const second = square(s)?.geometry;
    watch(second);
    s.dispose();
    expect(freed.has(second)).toBe(true);
    expect(freed.has(shared)).toBe(false);
  });
});

describe('appels de dessin par vue d’Aubrune', () => {
  /**
   * Part du budget de 200 appels laissée au décor: les 21 habitants (deux maillages chacun, dans la
   * scène et dans l'ombre) tiennent dans le reste, même tous réunis sur la place.
   */
  const DECOR_CALLS = INK_SETTINGS.budget.calls - 21 * 2 * 2;

  it('laisse la place des habitants dans le budget, en vue de 28 m', async () => {
    const aubrune = await buildAubruneView();
    const nodes = gameContent().places.aubrune?.map.graph?.nodes ?? {};
    const over: string[] = [];
    for (const id of ['gr6', 'gr5', 'porte-cafe', 'bj', 'quai', 'quai-o', 'porte-eglise', 'pl']) {
      const node = nodes[id];
      if (node === undefined) throw new Error(`point absent: ${id}`);
      for (const minutes of [450, 720, 1080]) {
        aubrune.look(node.x, node.y, 28, minutes);
        const { calls } = aubrune.count();
        if (calls > DECOR_CALLS) over.push(`${id} à ${String(minutes)}: ${String(calls)}`);
      }
    }
    expect(over).toEqual([]);
  }, 20_000);
});
