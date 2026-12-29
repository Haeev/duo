// Triangles d'un modèle livré (GLB), par matière, dans son repère: pour vérifier une forme sur ce que
// le jeu affiche, et non sur des cotes recopiées.
import { readFileSync } from 'node:fs';

export type Sommet = readonly [number, number, number];
export type Triangle = readonly [Sommet, Sommet, Sommet];

interface Gltf {
  nodes: { name?: string; mesh?: number }[];
  meshes: {
    primitives: { attributes: { POSITION: number }; indices: number; material: number }[];
  }[];
  materials: { name: string }[];
  accessors: {
    bufferView: number;
    byteOffset?: number;
    count: number;
    componentType: number;
  }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
}

/** Triangles du modèle `nom` de `fichier` (dans `assets/commun/decors/`), rangés par matière. */
export function trianglesDe(fichier: string, nom: string): Map<string, Triangle[]> {
  const glb = readFileSync(new URL(`../assets/commun/decors/${fichier}`, import.meta.url));
  const entete = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + entete).toString('utf8')) as Gltf;
  const lieu = (i: number): { debut: number; pas: number | undefined; type: number; n: number } => {
    const acc = json.accessors[i];
    const vue = json.bufferViews[acc?.bufferView ?? -1];
    if (acc === undefined || vue === undefined) throw new Error(`${nom}: données absentes`);
    const debut = 20 + entete + 8 + (vue.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    return { debut, pas: vue.byteStride, type: acc.componentType, n: acc.count };
  };
  const mesh = json.meshes[json.nodes.find((n) => n.name === nom)?.mesh ?? -1];
  if (mesh === undefined) throw new Error(`modèle ${nom} absent de ${fichier}`);
  const out = new Map<string, Triangle[]>();
  for (const { attributes, indices, material } of mesh.primitives) {
    const pos = lieu(attributes.POSITION);
    const sommet = (i: number): Sommet => {
      const o = pos.debut + i * (pos.pas ?? 12);
      return [glb.readFloatLE(o), glb.readFloatLE(o + 4), glb.readFloatLE(o + 8)];
    };
    const ind = lieu(indices);
    const court = ind.type === 5123;
    const rang = (k: number): number =>
      court ? glb.readUInt16LE(ind.debut + k * 2) : glb.readUInt32LE(ind.debut + k * 4);
    const matiere = json.materials[material]?.name ?? '';
    const liste = out.get(matiere) ?? [];
    for (let k = 0; k + 2 < ind.n; k += 3)
      liste.push([sommet(rang(k)), sommet(rang(k + 1)), sommet(rang(k + 2))]);
    out.set(matiere, liste);
  }
  return out;
}
