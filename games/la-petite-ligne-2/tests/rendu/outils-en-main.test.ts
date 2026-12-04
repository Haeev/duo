// L'outil dans la main pendant un geste (`held` des fiches d'objets, `rendu/personnages/outils-en-main.ts`):
// chaque outil déclaré a son modèle au manifeste et dans le GLB, ses gestes existent dans body.glb, et un
// outil factice ajouté par les seules données paraît dans la main sans toucher au moteur.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Bone, BoxGeometry, Group, Mesh, MeshBasicMaterial, Object3D, Vector3 } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import {
  gripMatrix,
  HELD_MANIFEST,
  heldToolFor,
  HeldToolLibrary,
} from '../../src/rendu/personnages/outils-en-main';
import { targetWeights } from '../../src/rendu/personnages/animation';
import { CHARACTER_SETTINGS } from '../../src/rendu/personnages/reglages';
import { gameContent } from '../aides';
import { contentWith } from '../aides-l3';

const ASSETS = fileURLToPath(new URL('../../assets/commun/', import.meta.url));

/** Partie JSON d'un GLB (Node ne décode pas tout: on lit la hiérarchie à la main). */
function gltfJson(path: string): {
  nodes: { name?: string; mesh?: number }[];
  animations?: { name: string }[];
} {
  const buffer = readFileSync(path);
  const length = buffer.readUInt32LE(12);
  return JSON.parse(buffer.subarray(20, 20 + length).toString('utf8')) as ReturnType<
    typeof gltfJson
  >;
}

const content = gameContent();
const toolsGlb = gltfJson(`${ASSETS}objets/${HELD_MANIFEST.file}`);
const clips = new Set(
  (gltfJson(`${ASSETS}personnages/body.glb`).animations ?? []).map((a) => a.name),
);

/** Un GLB réduit à des nœuds nommés (ce que `HeldToolLibrary` lit de `gltf.scene`). */
function fakeGltf(names: readonly string[]): GLTF {
  const scene = new Group();
  for (const name of names) {
    const mesh = new Mesh(new BoxGeometry(0.02, 0.3, 0.02), new MeshBasicMaterial());
    mesh.name = name;
    scene.add(mesh);
  }
  return { scene } as unknown as GLTF;
}

/** Un squelette minimal: la racine et les deux os de main nommés par le manifeste. */
function rig(): Object3D {
  const root = new Object3D();
  for (const hand of Object.values(HELD_MANIFEST.hands)) {
    const bone = new Bone();
    bone.name = hand.bone;
    root.add(bone);
  }
  return root;
}

describe('outils en main', () => {
  it('chaque outil déclaré a son modèle au manifeste, son nœud dans le GLB et des gestes connus', () => {
    const declared = Object.values(content.items).filter((item) => item.held !== undefined);
    expect(declared.length).toBeGreaterThanOrEqual(8);
    for (const item of declared) {
      const held = item.held;
      if (held === undefined) continue;
      const model = HELD_MANIFEST.models[held.model];
      expect(model, `${item.id}: ${held.model}`).toBeDefined();
      expect(model?.triangles ?? 999).toBeLessThanOrEqual(150);
      expect(
        toolsGlb.nodes.some((n) => n.name === model?.node && n.mesh !== undefined),
        item.id,
      ).toBe(true);
      for (const clip of held.clips) expect(clips.has(clip), `${item.id}: ${clip}`).toBe(true);
    }
  });

  it('montre l’outil du geste: celui tenu, ou celui déclaré d’office les mains vides', () => {
    expect(heldToolFor(content.items, 'dig', 'beche-forgee')).toEqual({
      model: 'held-spade-forged',
      hand: 'right',
    });
    expect(heldToolFor(content.items, 'dig', null)?.model).toBe('held-spade');
    expect(heldToolFor(content.items, 'sow', 'graines-carotte')?.hand).toBe('left');
    // Un objet qui ne déclare pas ce geste: rien (pas de bêche dans la main qui tient une pomme).
    expect(heldToolFor(content.items, 'dig', 'pomme')).toBeNull();
    expect(heldToolFor(content.items, 'pickup', null)).toBeNull();
    expect(heldToolFor(content.items, null, null)).toBeNull();
  });

  it('tient l’outil choisi dans la barre à l’arrêt, en marche et pendant un autre geste', () => {
    // Sans geste (arrêt, marche): l'outil de la case choisie est en main.
    expect(heldToolFor(content.items, null, 'beche')?.model).toBe('held-spade');
    // Un geste que l'outil ne déclare pas (cueillir) ne le lui retire pas.
    expect(heldToolFor(content.items, 'pickup', 'beche')?.model).toBe('held-spade');
    // Marteler au chantier la bêche en main: le marteau, déclaré d'office pour ce geste.
    expect(heldToolFor(content.items, 'hammer', 'beche')?.model).toBe('held-hammer');
    // Un objet sans `held` ne montre rien, et mains vides rien hors geste.
    expect(heldToolFor(content.items, null, 'pomme')).toBeNull();
  });

  it('replie un geste sans clip livré sur le repos', () => {
    const out = new Map<string, number>();
    targetWeights({ kind: 'clip', clip: 'geste-inconnu' }, new Set(['idle', 'walk']), out);
    expect(CHARACTER_SETTINGS.clips.gesture).toBe('idle');
    expect([...out]).toEqual([['idle', 1]]);
  });

  it('pose le manche le long du pouce, le poing au point de prise', () => {
    const hand = HELD_MANIFEST.hands.right;
    const m = gripMatrix(hand);
    const thumb = new Vector3(...hand.thumb).normalize();
    expect(new Vector3(0, 1, 0).transformDirection(m).dot(thumb)).toBeCloseTo(1, 5);
    expect(new Vector3().setFromMatrixPosition(m).toArray()).toEqual(hand.grip);
    expect(m.determinant()).toBeCloseTo(1, 5);
  });

  it('accepte un outil factice ajouté par les seules données et son modèle, sans changer le moteur', () => {
    const fake = contentWith((files) => {
      files['commun/objets/pelle-factice.json'] = {
        schema: 1,
        id: 'pelle-factice',
        name: 'Pelle',
        family: 'tool',
        stack: 1,
        food: null,
        tool: { kind: 'spade', durability: 0, gestureSeconds: 1, bluntGestureSeconds: 1 },
        held: { model: 'held-shovel-fake', clips: ['dig'], hand: 'left' },
      };
    });
    const tool = heldToolFor(fake.items, 'dig', 'pelle-factice');
    expect(tool).toEqual({ model: 'held-shovel-fake', hand: 'left' });
    const manifest = {
      ...HELD_MANIFEST,
      models: {
        ...HELD_MANIFEST.models,
        'held-shovel-fake': {
          node: 'held-shovel-fake',
          triangles: 12,
          size: [0.02, 0.3, 0.02] as [number, number, number],
        },
      },
    };
    const library = new HeldToolLibrary(fakeGltf(['held-shovel-fake']), manifest);
    const root = rig();
    if (tool === null) throw new Error('outil factice non résolu');
    const mesh = library.attach(root, tool, new MeshBasicMaterial());
    expect(mesh?.parent?.name).toBe('LeftHand');
    expect(mesh?.geometry.getAttribute('aInk')).toBeDefined();
    library.dispose();
  });

  it('refuse deux objets montrés d’office pour le même geste', () => {
    expect(() =>
      contentWith((files) => {
        const sheet = files['commun/objets/beche-forgee.json'] as { held: Record<string, unknown> };
        sheet.held = { ...sheet.held, fallback: true };
      }),
    ).toThrow(/déjà montré d'office/);
  });
});
