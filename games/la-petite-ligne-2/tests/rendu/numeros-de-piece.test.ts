// Le numéro de pièce d'un décor (contours entre voisins, teinte d'un buisson, neige) tient au modèle
// et non à son rang dans un fichier: ajouter, retirer ou déplacer un décor ne change aucun voisin.
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it } from 'vitest';
import { inkCode } from '../../src/rendu/encre/couches';
import { DecorModels } from '../../src/rendu/lieu/decors';
import { DECOR_MANIFEST, type DecorManifest } from '../../src/rendu/lieu/decors-manifeste';
import { pieceOf, SHIPPED_MODELS } from '../../src/rendu/lieu/numeros-de-piece';

const MATERIAL = Object.keys(DECOR_MANIFEST.materials ?? {})[0] ?? '';

/** Range un fichier factice qui contient ces modèles, dans cet ordre, et lit leurs codes. */
async function codes(names: readonly string[]): Promise<Map<string, number>> {
  const sheet = DECOR_MANIFEST.models['fishing-spot'];
  if (sheet === undefined) throw new Error('modèle de l’essai absent du manifeste');
  const manifest: DecorManifest = {
    ...DECOR_MANIFEST,
    models: Object.fromEntries(names.map((name) => [name, { ...sheet, file: 'factice.glb' }])),
  };
  const scene = new Group();
  for (const name of names) {
    const root = new Group();
    root.name = name;
    const material = new MeshBasicMaterial();
    material.name = MATERIAL;
    root.add(new Mesh(new PlaneGeometry(1, 1), material));
    scene.add(root);
  }
  const models = new DecorModels(manifest, () => Promise.resolve({ scene } as unknown as GLTF));
  await models.ready;
  return new Map(
    names.map((name) => [name, models.geometryOf(name)?.getAttribute('aInk').getY(0) ?? -1]),
  );
}

it('un décor ajouté au milieu d’un fichier, ou parti, ne change le numéro d’aucun voisin', async () => {
  const before = await codes(['dig-spot', 'fishing-spot', 'poppies', 'rock']);
  const added = await codes(['decor-factice', 'dig-spot', 'fishing-spot', 'poppies', 'rock']);
  const left = await codes(['fishing-spot', 'poppies', 'rock']);
  for (const name of ['fishing-spot', 'poppies', 'rock']) {
    expect(before.get(name), name).toBeGreaterThan(0);
    expect(added.get(name), `${name}, après un ajout`).toBe(before.get(name));
    expect(left.get(name), `${name}, après un départ`).toBe(before.get(name));
  }
});

it('les modèles livrés gardent le numéro de l’image livrée, où que soit leur fichier', () => {
  // Rangs relevés dans les fichiers du 2026-12-28 (premier numéro du fichier, plus le rang).
  expect(pieceOf('berry-bush')).toBe(336);
  expect(pieceOf('dig-spot'), 'passé depuis dans commun-reperes.glb').toBe(336 + 12);
  expect(pieceOf('fishing-spot')).toBe(336 + 13);
  expect(pieceOf('woodpile-bare')).toBe(336 + 26);
});

it('deux modèles neufs ne tirent jamais le même numéro, ni celui d’un modèle livré', () => {
  const owner = new Map<number, string>();
  for (const name of SHIPPED_MODELS) owner.set(pieceOf(name), name);
  const fresh = Object.keys(DECOR_MANIFEST.models).filter((name) => !SHIPPED_MODELS.has(name));
  expect(fresh.length).toBeGreaterThan(10);
  for (const name of fresh) {
    const piece = pieceOf(name);
    expect(owner.get(piece), `${name} tire le numéro d’un autre: renomme-le`).toBeUndefined();
    owner.set(piece, name);
    expect(inkCode(piece, 1) % 64, name).toBeGreaterThan(0);
  }
});
