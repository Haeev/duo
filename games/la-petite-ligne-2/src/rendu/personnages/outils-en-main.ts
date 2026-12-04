/**
 * L'outil dans la main pendant un geste (bêche, hache, arrosoir, marteau, sachet de graines). Tout est
 * déclaré: l'objet du jeu dit quel modèle il montre et pendant quels gestes (`held` de sa fiche,
 * `schemas/objets.ts`), le manifeste `assets/commun/objets/en-main.json` (écrit par
 * `assets-src/objets/en_main.py`) dit où est la prise dans l'os de chaque main. Aucun outil n'est
 * nommé ici: un outil de plus, c'est une fiche et un modèle.
 */
import * as v from 'valibot';
import {
  type BufferAttribute,
  type BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  type Material,
  Mesh,
  type Object3D,
  Vector3,
} from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import manifestJson from '../../../assets/commun/objets/en-main.json';
import type { ItemDef } from '../../donnees/schemas/objets';
import { inkTag } from '../encre/conversion';

const Vec3 = v.tuple([v.number(), v.number(), v.number()]);
const HandSchema = v.object({ bone: v.string(), grip: Vec3, thumb: Vec3 });

export const HeldManifestSchema = v.object({
  schema: v.literal(1),
  file: v.string(),
  /** Prise de chaque main, dans le repère de son os: milieu du poing et axe du pouce. */
  hands: v.object({ right: HandSchema, left: HandSchema }),
  models: v.record(v.string(), v.object({ node: v.string(), triangles: v.number(), size: Vec3 })),
});
export type HeldManifest = v.InferOutput<typeof HeldManifestSchema>;
export type Hand = keyof HeldManifest['hands'];

export const HELD_MANIFEST: HeldManifest = v.parse(HeldManifestSchema, manifestJson);

/** Ce qu'une main montre: le modèle et la main. */
export interface HeldTool {
  readonly model: string;
  readonly hand: Hand;
}

/**
 * Outil montré: celui de l'objet en main s'il déclare `held`, à l'arrêt, en marche et pendant tout
 * geste (`clip` ou non). Mains vides, seul l'objet déclaré d'office (`fallback`) paraît, et
 * seulement pendant un des gestes qu'il déclare (habitants, Atelier); sinon rien.
 */
export function heldToolFor(
  items: Readonly<Record<string, ItemDef>>,
  clip: string | null,
  inHand: string | null,
): HeldTool | null {
  const toolOf = (item: ItemDef | undefined): HeldTool | null =>
    item?.held === undefined
      ? null
      : { model: item.held.model, hand: item.held.hand ?? 'right' };
  const mine = inHand === null ? undefined : items[inHand];
  // Un objet sans `held` (une pomme) ne montre rien, geste ou non.
  if (clip === null || (mine !== undefined && mine.held === undefined)) return toolOf(mine);
  // Le geste que l'outil en main ne déclare pas (marteler une ardoise, la hache choisie) prend l'outil
  // déclaré d'office pour ce geste; un geste que personne ne déclare (cueillir) laisse la main telle quelle.
  if (mine?.held?.clips.includes(clip) === true) return toolOf(mine);
  for (const item of Object.values(items))
    if (item.held?.fallback === true && item.held.clips.includes(clip)) return toolOf(item);
  return toolOf(mine);
}

/**
 * Placement du modèle dans l'os de la main: le repère du modèle (origine au poing, +Y côté pouce le
 * long du manche, +Z vers le bout des doigts) posé sur la prise du manifeste.
 */
export function gripMatrix(hand: HeldManifest['hands'][Hand], out = new Matrix4()): Matrix4 {
  const y = new Vector3(...hand.thumb).normalize();
  const along = new Vector3(0, 1, 0);
  const z = along.sub(y.clone().multiplyScalar(along.dot(y))).normalize();
  const x = new Vector3().crossVectors(y, z);
  return out.makeBasis(x, y, z).setPosition(new Vector3(...hand.grip));
}

/**
 * Couleurs de sommets en RVB: Blender exporte RVBA, et le matériau des personnages (encre comme ancien
 * rendu) multiplie une teinte RVB par `color` (un `vec4` ne se compile pas dans le nuanceur encré).
 */
function rgbOnly(geometry: BufferGeometry): void {
  const color = geometry.getAttribute('color') as BufferAttribute | undefined;
  if (color === undefined || color.itemSize === 3) return;
  const rgb = new Float32Array(color.count * 3);
  for (let i = 0; i < color.count; i += 1) {
    rgb[i * 3] = color.getX(i);
    rgb[i * 3 + 1] = color.getY(i);
    rgb[i * 3 + 2] = color.getZ(i);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(rgb, 3));
}

/** Les géométries des outils, chargées une fois pour la partie (un nœud par modèle). */
export class HeldToolLibrary {
  private readonly geometries = new Map<string, BufferGeometry>();
  private readonly grips: Record<Hand, Matrix4>;

  constructor(
    gltf: GLTF,
    readonly manifest: HeldManifest = HELD_MANIFEST,
  ) {
    for (const [id, model] of Object.entries(manifest.models)) {
      const node = gltf.scene.getObjectByName(model.node);
      const mesh = node as Partial<Mesh> | undefined;
      if (mesh?.isMesh === true && mesh.geometry !== undefined) {
        rgbOnly(mesh.geometry);
        // L'encre lit `aInk` (morceaux et couches de traits, tirés des teintes); l'ancien rendu l'ignore.
        this.geometries.set(id, inkTag(mesh.geometry, { partStart: 32 }));
      }
    }
    this.grips = { right: gripMatrix(manifest.hands.right), left: gripMatrix(manifest.hands.left) };
  }

  has(model: string): boolean {
    return this.geometries.has(model);
  }

  /** Un maillage de l'outil posé dans la main de ce squelette, ou `null` (modèle ou os absent). */
  attach(root: Object3D, tool: HeldTool, material: Material): Mesh | null {
    const geometry = this.geometries.get(tool.model);
    const bone = root.getObjectByName(this.manifest.hands[tool.hand].bone);
    if (geometry === undefined || bone === undefined) return null;
    const mesh = new Mesh(geometry, material);
    mesh.name = `en-main-${tool.model}`;
    mesh.matrixAutoUpdate = false;
    mesh.matrix.copy(this.grips[tool.hand]);
    mesh.castShadow = true;
    // Les bornes suivent l'os, pas le modèle au repos: toujours dessiné (un outil à la fois par personnage).
    mesh.frustumCulled = false;
    bone.add(mesh);
    return mesh;
  }

  dispose(): void {
    for (const geometry of this.geometries.values()) geometry.dispose();
    this.geometries.clear();
  }
}

const URLS = import.meta.glob<string>('../../../assets/commun/objets/*.glb', {
  query: '?url',
  import: 'default',
  eager: true,
});

/** Charge le GLB des outils nommé par le manifeste (servi par Vite). */
export async function loadHeldTools(
  load: (file: string) => Promise<GLTF> = loadFromAssets,
): Promise<HeldToolLibrary> {
  return new HeldToolLibrary(await load(HELD_MANIFEST.file));
}

async function loadFromAssets(file: string): Promise<GLTF> {
  const url = Object.entries(URLS).find(([path]) => path.endsWith(`/${file}`))?.[1];
  if (url === undefined) throw new Error(`outils en main: ${file} absent des assets`);
  return new GLTFLoader().loadAsync(url);
}
