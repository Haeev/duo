// L'outil qui range teintes et normales des décors en entiers de 16 bits et n'écrit qu'une fois deux
// tableaux identiques (`assets-src/decors/quantifier_couleurs.py`): passé sur une copie des décors
// livrés, le jeu en tire les mêmes modèles, et un second passage n'y touche plus.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Vector3, type BufferGeometry } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { afterAll, describe, expect, it } from 'vitest';
import { DecorModels } from '../../src/rendu/lieu/decors';
import { DECOR_MANIFEST, type DecorManifest } from '../../src/rendu/lieu/decors-manifeste';

const PAQUET = path.join(import.meta.dirname, '../..');
const DECORS = path.join(PAQUET, 'assets/commun/decors');
const OUTIL = path.join(PAQUET, 'assets-src/decors/quantifier_couleurs.py');
const FICHIERS = readdirSync(DECORS).filter((nom) => /^(aubrune|commun)-.*\.glb$/.test(nom));
const numpy = spawnSync('python3', ['-c', 'import numpy']).status === 0;
const copie = mkdtempSync(path.join(tmpdir(), 'normales-'));
afterAll(() => {
  rmSync(copie, { recursive: true, force: true });
});

interface Gltf {
  accessors: {
    bufferView: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    normalized?: boolean;
  }[];
  bufferViews: { byteOffset?: number; byteLength: number; byteStride?: number; target?: number }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
  extensionsRequired?: string[];
}

function lire(fichier: string): { gltf: Gltf; binaire: Buffer } {
  const data = readFileSync(fichier);
  const fin = 20 + data.readUInt32LE(12);
  return {
    gltf: JSON.parse(data.subarray(20, fin).toString('utf8')) as Gltf,
    binaire: data.subarray(fin + 8),
  };
}

/** Octets écrits pour les places, les teintes et les index d'un fichier, morceau par morceau. */
function gardes({ gltf, binaire }: ReturnType<typeof lire>): string[] {
  return gltf.meshes
    .flatMap((mesh) => mesh.primitives)
    .flatMap(({ attributes, indices }) =>
      [attributes.POSITION, attributes.COLOR_0, indices].map((rang = -1) => {
        const acc = gltf.accessors[rang];
        const vue = gltf.bufferViews[acc?.bufferView ?? -1];
        const debut = (vue?.byteOffset ?? 0) + (acc?.byteOffset ?? 0);
        const octets = binaire.subarray(debut, debut + (vue?.byteLength ?? 0)).toString('base64');
        return `${String(acc?.componentType)}:${String(acc?.count)}:${octets}`;
      }),
    );
}

/** Géométries que le jeu tire des modèles d'un fichier, une par maillage. */
async function modeles(dossier: string, fichier: string): Promise<Map<string, BufferGeometry>> {
  const manifest: DecorManifest = {
    ...DECOR_MANIFEST,
    models: Object.fromEntries(
      Object.entries(DECOR_MANIFEST.models).filter(([, sheet]) => sheet.file === fichier),
    ),
  };
  const data = readFileSync(path.join(dossier, fichier));
  const parse = (): Promise<GLTF> =>
    new GLTFLoader().parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.length),
      '',
    );
  const source = new DecorModels(manifest, parse);
  await source.ready;
  const out = new Map<string, BufferGeometry>();
  for (const model of Object.keys(manifest.models)) {
    let rang = 0;
    source.instantiate(model)?.traverse((object) => {
      const { geometry } = object as { geometry?: BufferGeometry };
      if (geometry !== undefined) out.set(`${model}#${String(rang++)}`, geometry);
    });
  }
  return out;
}

type Nombres = ArrayLike<number> | undefined;
const pareils = (a: Nombres, b: Nombres): boolean =>
  a !== undefined && a.length === b?.length && Array.from(a).every((v, i) => v === b[i]);

const lancer = (): string =>
  spawnSync('python3', ['-B', OUTIL, copie], { encoding: 'utf8' }).stdout;

// En CI (variable `CI`), un numpy absent fait échouer l'essai au lieu de le sauter en silence.
describe.skipIf(!numpy && process.env.CI === undefined)('décors aux normales en 16 bits', () => {
  it('une copie passée à l’outil: normales en entiers, aucun tableau écrit deux fois', () => {
    expect(FICHIERS.length).toBeGreaterThan(10);
    for (const nom of FICHIERS) copyFileSync(path.join(DECORS, nom), path.join(copie, nom));
    expect(lancer()).toContain('ENTIERS');
    for (const nom of FICHIERS) {
      const { gltf, binaire } = lire(path.join(copie, nom));
      expect(gltf.extensionsRequired, nom).toContain('KHR_mesh_quantization');
      for (const { attributes } of gltf.meshes.flatMap((mesh) => mesh.primitives)) {
        const normale = gltf.accessors[attributes.NORMAL ?? -1];
        expect([normale?.componentType, normale?.normalized], nom).toEqual([5122, true]);
        // Les places restent en flottants: aucun sommet ne bouge.
        expect(gltf.accessors[attributes.POSITION ?? -1]?.componentType, nom).toBe(5126);
      }
      const vus = new Set(
        gltf.bufferViews.map((vue) => {
          const debut = vue.byteOffset ?? 0;
          const octets = binaire.subarray(debut, debut + vue.byteLength).toString('latin1');
          return `${String(vue.byteStride)}:${String(vue.target)}:${octets}`;
        }),
      );
      expect(vus.size, `${nom}: tableaux distincts`).toBe(gltf.bufferViews.length);
    }
  });

  it('le jeu en tire les mêmes modèles: places, teintes et index égaux, normales à 0,01 degré', async () => {
    const [a, b] = [new Vector3(), new Vector3()];
    // Les octets d'abord: avec des index faux, le chargement du jeu ne rendrait plus la main.
    for (const nom of FICHIERS) {
      const [livre, passe] = [DECORS, copie].map((d) => gardes(lire(path.join(d, nom))));
      expect(
        livre?.length === passe?.length && livre?.every((octets, i) => octets === passe?.[i]),
        `${nom}: places, teintes et index écrits`,
      ).toBe(true);
    }
    for (const nom of FICHIERS) {
      const avant = await modeles(DECORS, nom);
      const apres = await modeles(copie, nom);
      expect([...apres.keys()], nom).toEqual([...avant.keys()]);
      expect(avant.size, nom).toBeGreaterThan(0);
      for (const [model, geometry] of avant) {
        const autre = apres.get(model);
        // Un oui ou un non: l'écart de deux tableaux de milliers de nombres ne se lit pas.
        for (const attribut of ['position', 'color'])
          expect(
            pareils(autre?.getAttribute(attribut).array, geometry.getAttribute(attribut).array),
            `${model}: ${attribut}`,
          ).toBe(true);
        expect(pareils(autre?.index?.array, geometry.index?.array), `${model}: index`).toBe(true);
        const [n, m] = [geometry.getAttribute('normal'), autre?.getAttribute('normal')];
        let pire = m === undefined ? Infinity : 0;
        if (m !== undefined)
          for (let i = 0; i < n.count; i++)
            pire = Math.max(pire, a.fromBufferAttribute(n, i).angleTo(b.fromBufferAttribute(m, i)));
        expect((pire * 180) / Math.PI, `${model}: normales (degrés)`).toBeLessThan(0.01);
      }
    }
  });

  it('un second passage ne réécrit rien', () => {
    const avant = FICHIERS.map((nom) => readFileSync(path.join(copie, nom)));
    lancer();
    FICHIERS.forEach((nom, i) => {
      expect(readFileSync(path.join(copie, nom)).equals(avant[i] ?? Buffer.alloc(0)), nom).toBe(
        true,
      );
    });
  });
});
