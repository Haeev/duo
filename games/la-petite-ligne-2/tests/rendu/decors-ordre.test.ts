// Le numéro de pièce d'un décor (il teinte les buissons et sépare les contours) ne dépend pas de
// l'ordre où ses fichiers arrivent: la même image d'un lancement à l'autre, et chez les deux joueurs.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { DecorModels } from '../../src/rendu/lieu/decors';
import {
  DECOR_MANIFEST,
  decorFiles,
  type DecorManifest,
} from '../../src/rendu/lieu/decors-manifeste';

const ROOT = fileURLToPath(new URL('../../assets/commun/decors/', import.meta.url));

/** Trois petits fichiers livrés, pour un test court. */
const FILES = decorFiles()
  .map((file) => ({ file, size: readFileSync(ROOT + file).byteLength }))
  .sort((a, b) => a.size - b.size)
  .slice(0, 3)
  .map(({ file }) => file);
const manifest: DecorManifest = {
  ...DECOR_MANIFEST,
  models: Object.fromEntries(
    Object.entries(DECOR_MANIFEST.models).filter(([, sheet]) => FILES.includes(sheet.file)),
  ),
};

/** Codes de pièce de chaque modèle, les fichiers arrivant dans l'ordre `order`. */
async function pieces(order: readonly string[], broken?: string): Promise<Map<string, number>> {
  const arrived = new Map<string, () => void>();
  const gates = new Map(
    order.map((file) => [file, new Promise<void>((open) => arrived.set(file, open))] as const),
  );
  const models = new DecorModels(manifest, async (file): Promise<GLTF> => {
    await gates.get(file);
    if (file === broken) throw new Error('fichier abîmé');
    const bytes = readFileSync(ROOT + file);
    const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    return new GLTFLoader().parseAsync(data, '');
  });
  for (const file of order) {
    arrived.get(file)?.();
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  await models.ready;
  const out = new Map<string, number>();
  for (const name of Object.keys(manifest.models)) {
    const ink = models.geometryOf(name)?.getAttribute('aInk');
    if (ink !== undefined) out.set(name, ink.getY(0));
  }
  return out;
}

describe('numéro de pièce des décors', () => {
  it('ne dépend pas de l’ordre d’arrivée des fichiers', async () => {
    const files = decorFiles(manifest);
    const first = await pieces(files);
    expect(first.size).toBeGreaterThan(3);
    expect(await pieces([...files].reverse())).toEqual(first);
  });

  it('un fichier abîmé ne prive pas de ceux d’après', async () => {
    const files = decorFiles(manifest);
    const after = manifest.models;
    const kept = await pieces(files, files[0]);
    for (const name of kept.keys()) expect(after[name]?.file).not.toBe(files[0]);
    expect(kept.size).toBeGreaterThan(0);
  });
});
