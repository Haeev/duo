// L'empreinte d'un lieu change avec tout ce qui change le dessin (JZ08).
import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
} from 'three';
import { expect, it } from 'vitest';
import { sceneFingerprint } from './aides-empreinte';

interface Scene {
  readonly root: Object3D;
  readonly crowd: InstancedMesh;
  readonly block: Mesh<BoxGeometry, MeshStandardMaterial>;
}

function scene(): Scene {
  const root = new Group();
  const crowd = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial({ name: 'sol' }), 3);
  for (let i = 0; i < 3; i++) {
    crowd.setMatrixAt(i, new Matrix4().makeTranslation(i, 0, 0));
    crowd.setColorAt(i, new Color('#ffffff'));
  }
  const block = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ name: 'volume' }));
  const house = new Group();
  house.add(block);
  root.add(crowd, house);
  return { root, crowd, block };
}

const print = (change: (s: Scene) => void): string => {
  const made = scene();
  change(made);
  return sceneFingerprint(made.root).hash;
};

it('deux constructions pareilles ont la même empreinte', () => {
  expect(print(() => undefined)).toBe(print(() => undefined));
});

it.each<[string, (s: Scene) => void]>([
  ['un maillage caché', ({ block }) => (block.visible = false)],
  [
    'un groupe caché',
    ({ block }) => {
      if (block.parent !== null) block.parent.visible = false;
    },
  ],
  ['moins d’exemplaires', ({ crowd }) => (crowd.count = 2)],
  [
    'la teinte d’un exemplaire',
    ({ crowd }) => {
      crowd.setColorAt(1, new Color('#ff0000'));
    },
  ],
  ['une autre matière', ({ block }) => (block.material.name = 'facade')],
  ['une autre couleur', ({ block }) => block.material.color.set('#123456')],
  ['une matière transparente', ({ block }) => (block.material.transparent = true)],
  ['une ombre reçue', ({ block }) => (block.receiveShadow = true)],
  [
    'une part de la géométrie',
    ({ block }) => {
      block.geometry.setDrawRange(0, 6);
    },
  ],
])('elle change avec %s', (_, change) => {
  expect(print(change)).not.toBe(print(() => undefined));
});
