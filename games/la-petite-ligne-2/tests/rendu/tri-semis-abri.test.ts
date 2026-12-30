// Une passe qui ne dessine pas le semis ne défait pas son tri: sous la neige ou la pluie, la carte
// d'abri se redessine souvent, et chaque fois tout le semis repartait vers la carte graphique (JQ03).
import {
  BoxGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  OrthographicCamera,
} from 'three';
import { expect, it } from 'vitest';
import { SHELTER_LAYER } from '../../src/rendu/encre/abri';
import { SUN_LAYER } from '../../src/rendu/encre/ombres';
import { trimSown } from '../../src/rendu/lieu/tri-exemplaires';

function above(x: number): OrthographicCamera {
  const camera = new OrthographicCamera(-5, 5, 5, -5, 0, 100);
  camera.position.set(x, 50, 0);
  camera.lookAt(x, 0, 0);
  camera.updateMatrixWorld();
  return camera;
}

it('ni la carte d’abri ni le soleil ne refont le tri; une passe qui le dessine reçoit tout', () => {
  const mesh = new InstancedMesh(new BoxGeometry(0.1, 0.1, 0.1), new MeshBasicMaterial(), 200);
  for (let i = 0; i < 200; i++) mesh.setMatrixAt(i, new Matrix4().makeTranslation(i, 0, 0));
  new Group().add(mesh);
  const view = above(20);
  const sorter = trimSown(mesh, { camera: view });
  sorter.update(view);
  const kept = mesh.count;
  expect(kept).toBeLessThan(100);
  const sent = mesh.instanceMatrix.version;
  for (const layer of [SHELTER_LAYER, SUN_LAYER]) {
    const pass = above(20);
    pass.layers.set(layer);
    for (let i = 0; i < 5; i++) {
      sorter.update(pass);
      sorter.update(view);
    }
  }
  expect(mesh.instanceMatrix.version).toBe(sent);
  expect(mesh.count).toBe(kept);
  sorter.update(above(20));
  expect(mesh.count).toBe(200);
});
