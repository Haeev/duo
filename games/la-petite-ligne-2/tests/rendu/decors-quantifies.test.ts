// Teintes des décors en entiers de 16 bits (`assets-src/decors/quantifier_couleurs.py`): le jeu les
// ramène en flottants à l'entrée (`floatAttributes`) et la fusion donne les mêmes couleurs qu'avec
// des teintes en flottants, même quand un modèle mêle les deux encodages.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BufferAttribute } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { DecorModels } from '../../src/rendu/lieu/decors';
import { DECOR_MANIFEST, type DecorManifest } from '../../src/rendu/lieu/decors-manifeste';

const FILE = 'aubrune-luminaires.glb';
const path = fileURLToPath(new URL(`../../assets/commun/decors/${FILE}`, import.meta.url));

interface Accessor {
  bufferView: number;
  componentType: number;
  count: number;
  type: string;
  normalized?: boolean;
}
interface View {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
  target?: number;
}
interface Gltf {
  accessors: Accessor[];
  bufferViews: View[];
  buffers: { byteLength: number }[];
  meshes: { primitives: { attributes: Record<string, number> }[] }[];
}

const pad4 = (n: number): number => (n + 3) & ~3;

/**
 * Le GLB livré, avec une teinte sur `every` repassée en flottants 32 bits (l'ancien encodage);
 * `every` = 0: aucune, le fichier tel quel.
 */
function withFloatColors(every: number): ArrayBuffer {
  const data = readFileSync(path);
  const jsonLength = data.readUInt32LE(12);
  const gltf = JSON.parse(data.subarray(20, 20 + jsonLength).toString('utf8')) as Gltf;
  const binStart = 20 + jsonLength + 8;
  const bin = data.subarray(binStart, binStart + data.readUInt32LE(20 + jsonLength));
  const parts: Buffer[] = [bin];
  let end = bin.length;
  const colors = [
    ...new Set(gltf.meshes.flatMap((m) => m.primitives.map((p) => p.attributes.COLOR_0))),
  ];
  colors.forEach((index, rank) => {
    const accessor = index === undefined ? undefined : gltf.accessors[index];
    const view = accessor === undefined ? undefined : gltf.bufferViews[accessor.bufferView];
    if (accessor === undefined || view === undefined || every === 0 || rank % every !== 0) return;
    expect(accessor.componentType).toBe(5123);
    const floats = Buffer.alloc(accessor.count * 12);
    const stride = view.byteStride ?? 6;
    for (let i = 0; i < accessor.count; i++)
      for (let c = 0; c < 3; c++)
        floats.writeFloatLE(
          bin.readUInt16LE((view.byteOffset ?? 0) + i * stride + c * 2) / 65535,
          (i * 3 + c) * 4,
        );
    parts.push(Buffer.alloc(pad4(end) - end));
    end = pad4(end);
    gltf.bufferViews.push({ buffer: 0, byteOffset: end, byteLength: floats.length, target: 34962 });
    accessor.bufferView = gltf.bufferViews.length - 1;
    accessor.componentType = 5126;
    delete accessor.normalized;
    parts.push(floats);
    end += floats.length;
  });
  const newBin = Buffer.concat(parts);
  const paddedBin = Buffer.concat([newBin, Buffer.alloc(pad4(newBin.length) - newBin.length)]);
  const first = gltf.buffers[0];
  if (first !== undefined) first.byteLength = paddedBin.length;
  const json = Buffer.from(JSON.stringify(gltf), 'utf8');
  const paddedJson = Buffer.concat([json, Buffer.alloc(pad4(json.length) - json.length, 0x20)]);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + paddedJson.length + 8 + paddedBin.length, 8);
  const chunk = (length: number, kind: number): Buffer => {
    const b = Buffer.alloc(8);
    b.writeUInt32LE(length, 0);
    b.writeUInt32LE(kind, 4);
    return b;
  };
  const glb = Buffer.concat([
    header,
    chunk(paddedJson.length, 0x4e4f534a),
    paddedJson,
    chunk(paddedBin.length, 0x004e4942),
    paddedBin,
  ]);
  return glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);
}

const manifest: DecorManifest = {
  ...DECOR_MANIFEST,
  models: Object.fromEntries(
    Object.entries(DECOR_MANIFEST.models).filter(([, sheet]) => sheet.file === FILE),
  ),
};

async function colorsOf(data: ArrayBuffer): Promise<Map<string, Float32Array>> {
  const parse = (): Promise<GLTF> => new GLTFLoader().parseAsync(data, '');
  const models = new DecorModels(manifest, parse);
  await models.ready;
  const out = new Map<string, Float32Array>();
  for (const model of Object.keys(manifest.models)) {
    const color = models.geometryOf(model)?.getAttribute('color');
    if (!(color instanceof BufferAttribute)) continue;
    expect(color.array).toBeInstanceOf(Float32Array);
    expect(color.normalized).toBe(false);
    expect(color.itemSize).toBe(3);
    out.set(model, color.array as Float32Array);
  }
  return out;
}

describe('décors aux teintes quantifiées', () => {
  it('le GLB livré range ses teintes en 16 bits normalisés', () => {
    const data = readFileSync(path);
    const gltf = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8')) as Gltf;
    for (const mesh of gltf.meshes)
      for (const primitive of mesh.primitives) {
        const accessor = gltf.accessors[primitive.attributes.COLOR_0 ?? -1];
        expect(accessor?.componentType).toBe(5123);
        expect(accessor?.normalized).toBe(true);
      }
  });

  it('fusionne aux mêmes couleurs que des teintes en flottants, encodages mêlés compris', async () => {
    const quantized = await colorsOf(withFloatColors(0));
    const floats = await colorsOf(withFloatColors(1));
    const mixed = await colorsOf(withFloatColors(2));
    expect(quantized.size).toBeGreaterThan(0);
    for (const [model, colors] of quantized) {
      for (const other of [floats, mixed]) {
        const reference = other.get(model);
        expect(reference?.length).toBe(colors.length);
        let worst = 0;
        colors.forEach((value, i) => {
          worst = Math.max(worst, Math.abs(value - (reference?.[i] ?? Infinity)));
        });
        expect(worst).toBeLessThan(1e-6);
      }
    }
  });
});
