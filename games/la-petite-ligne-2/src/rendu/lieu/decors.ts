/**
 * Source des modèles de décor (`ModelSource`): les GLB de `assets/commun/decors/`, chargés une fois
 * pour la partie. Chaque modèle est un nœud racine nommé par son identifiant (champ `model` des
 * fiches de meubles); `instantiate` en rend une copie qui partage géométries et matériau.
 * Tant que les fichiers ne sont pas chargés, `instantiate` rend `null` (forme provisoire):
 * attendre `ready` avant d'entrer dans le premier lieu.
 */
import { BufferAttribute, BufferGeometry, Group, Mesh, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inkTag } from '../encre/conversion';
import { inkCode, KIND, LAYER } from '../encre/couches';
import { INK_RISE } from '../encre/matiere';
import { gamePlaceBuildings } from './batiments';
import type { ModelSource } from './lieu';
import { isMesh } from '../fondu';
import { gameClocks } from './aiguilles';
import {
  DECOR_MANIFEST,
  type DecorManifest,
  type DecorMaterial,
  decorFiles,
  jitterOf,
  LATE_DECORS,
  shownModel,
} from './decors-manifeste';

const URLS = import.meta.glob<string>('../../../assets/commun/decors/*.glb', {
  query: '?url',
  import: 'default',
  eager: true,
});

function urlOf(file: string): string | null {
  for (const [path, url] of Object.entries(URLS)) if (path.endsWith(`/${file}`)) return url;
  return null;
}

const loader = new GLTFLoader();

async function loadFromAssets(file: string): Promise<GLTF> {
  const url = urlOf(file);
  if (url === null) throw new Error(`décors: ${file} absent des assets`);
  return loader.loadAsync(url);
}

/**
 * Ramène chaque attribut des maillages d'un GLB de décor en flottants 32 bits, sans normalisation
 * ni entrelacement. Les GLB rangent leurs teintes en entiers de 16 bits normalisés (moins lourds,
 * `assets-src/decors/quantifier_couleurs.py`), mais la suite du rendu lit les `.array` en
 * `Float32Array` (semis des tuiles, `tuile.ts`) et `mergeGeometries` exige des types identiques.
 * Fait une fois par fichier, à l'arrivée dans `DecorModels`: tout décor passe par là, quel que soit
 * le chargeur (jeu, Atelier, tests).
 */
export function floatAttributes(scene: Object3D): void {
  const done = new Set<BufferGeometry>();
  scene.traverse((object) => {
    if ((object as Partial<Mesh>).isMesh !== true) return;
    const geometry = (object as Mesh).geometry;
    if (done.has(geometry)) return;
    done.add(geometry);
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      if (
        attribute instanceof BufferAttribute &&
        attribute.array instanceof Float32Array &&
        !attribute.normalized
      )
        continue;
      const size = attribute.itemSize;
      const values = new Float32Array(attribute.count * size);
      for (let i = 0; i < attribute.count; i++)
        for (let c = 0; c < size; c++) values[i * size + c] = attribute.getComponent(i, c);
      geometry.setAttribute(name, new BufferAttribute(values, size));
    }
  });
}

/** Attributs gardés à la fusion d'un modèle aux matériaux nommés (`mergeNamed`). */
const KEPT: readonly string[] = ['position', 'normal', 'color', 'aInk'];
const KEPT_TEXTURED: readonly string[] = [...KEPT, 'uv'];

/** Fusionne des morceaux déjà marqués en une géométrie que `inkTag` ne reprendra pas. */
function joinParts(parts: readonly BufferGeometry[]): BufferGeometry {
  // `inkTag` retient les géométries qu'il a vues: celle-ci lui est montrée vide, puis remplie,
  // pour que la conversion par la teinte (`inkifyModel`, à la pose) ne repasse pas dessus.
  const merged = inkTag(new BufferGeometry());
  const joined = mergeGeometries([...parts]);
  merged.copy(joined);
  joined.dispose();
  for (const part of parts) part.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Modèle aux matériaux nommés (`materials` du manifeste: feuillage, ecorce, pierre...): ses
 * primitives sont fusionnées en un seul maillage (un appel de dessin par exemplaire), la couche
 * de traits et la prise au vent de chaque morceau viennent du NOM de son matériau, la teinte
 * reste celle des sommets. Rend `null` si aucun matériau du modèle n'est nommé dans la table:
 * il garde alors la conversion par la teinte (`inkifyModel`).
 *
 * Parties mobiles (`nodes`: noms de nœuds du manifeste): chaque nœud nommé est fusionné à part et
 * reste un enfant nommé du modèle, posé à son pivot (le jeu le fait tourner). Même pièce de
 * contour que le corps, mêmes couches; un appel de dessin de plus par partie mobile seulement.
 * Une partie de `textured` garde ses coordonnées de texture (`uv`): le jeu y plaque une image
 * (la face d'une ardoise de boutique, `ardoises.ts`); les autres les perdent, inutiles à l'encre.
 */
export function mergeNamed(
  root: Object3D,
  index: number,
  materials: Readonly<Record<string, DecorMaterial>>,
): Mesh | null;
export function mergeNamed(
  root: Object3D,
  index: number,
  materials: Readonly<Record<string, DecorMaterial>>,
  nodes: readonly string[],
  textured?: readonly string[],
): Object3D | null;
export function mergeNamed(
  root: Object3D,
  index: number,
  materials: Readonly<Record<string, DecorMaterial>>,
  nodes: readonly string[] = [],
  textured: readonly string[] = [],
): Object3D | null {
  root.updateMatrixWorld(true);
  const wanted = new Set(nodes);
  // Propriétaire de chaque maillage: le nœud mobile le plus proche au-dessus de lui, sinon la racine.
  const owners: Object3D[] = [root];
  const meshes: Mesh[] = [];
  root.traverse((object) => {
    if (object !== root && wanted.has(object.name) && !owners.includes(object)) owners.push(object);
    if ((object as Partial<Mesh>).isMesh === true) meshes.push(object as Mesh);
  });
  const ownerOf = (object: Object3D): Object3D => {
    let at: Object3D | null = object;
    while (at !== null && at !== root) {
      if (owners.includes(at)) return at;
      at = at.parent;
    }
    return root;
  };
  const nameOf = (mesh: Mesh): string =>
    (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material)?.name ?? '';
  const first = meshes[0];
  // Aucun matériau nommé dans la table: le modèle garde la conversion par la teinte.
  if (first === undefined || !meshes.some((mesh) => materials[nameOf(mesh)] !== undefined))
    return null;
  const undo = root.matrixWorld.clone().invert();
  const parts = new Map<Object3D, BufferGeometry[]>(owners.map((owner) => [owner, []]));
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  meshes.forEach((mesh, at) => {
    const rule = materials[nameOf(mesh)];
    const geometry = mesh.geometry.clone();
    geometry.applyMatrix4(undo.clone().multiply(mesh.matrixWorld));
    // La boîte du modèle entier (repère de la racine): la classe de taille du contour.
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    if (box !== null) {
      min = [
        Math.min(min[0] ?? 0, box.min.x),
        Math.min(min[1] ?? 0, box.min.y),
        Math.min(min[2] ?? 0, box.min.z),
      ];
      max = [
        Math.max(max[0] ?? 0, box.max.x),
        Math.max(max[1] ?? 0, box.max.y),
        Math.max(max[2] ?? 0, box.max.z),
      ];
    }
    // Chaque matériau commence ses numéros de morceau plus loin: le trait passe entre eux.
    const partStart = at * 17;
    inkTag(
      geometry,
      rule === undefined
        ? { partStart }
        : { partStart, layer: LAYER[rule.layer], kind: KIND[rule.kind ?? 'none'] },
    );
    const owner = ownerOf(mesh);
    const kept = textured.includes(owner.name) ? KEPT_TEXTURED : KEPT;
    for (const name of Object.keys(geometry.attributes))
      if (!kept.includes(name)) geometry.deleteAttribute(name);
    // Une partie mobile garde ses sommets dans son propre repère: elle tourne autour de son pivot.
    if (owner !== root) geometry.applyMatrix4(undo.clone().multiply(owner.matrixWorld).invert());
    parts.get(owner)?.push(geometry);
  });
  const diagonal = Number.isFinite(min[0])
    ? Math.hypot(
        (max[0] ?? 0) - (min[0] ?? 0),
        (max[1] ?? 0) - (min[1] ?? 0),
        (max[2] ?? 0) - (min[2] ?? 0),
      )
    : 1;
  // Une seule pièce de contour pour tout le modèle, ses morceaux gardent leur trait intérieur.
  const code = inkCode(index, diagonal);
  const built = new Map<Object3D, Object3D>();
  for (const owner of owners) {
    const list = parts.get(owner) ?? [];
    let made: Object3D;
    if (list.length === 0) made = new Group();
    else {
      const merged = joinParts(list);
      const ink = merged.getAttribute('aInk');
      for (let i = 0; i < ink.count; i++) ink.setY(i, code);
      made = new Mesh(merged, first.material);
    }
    made.name = owner === root ? root.name : owner.name;
    if (owner !== root) {
      // Posé à son pivot, dans le repère de la partie qui le porte (la racine le plus souvent).
      const parent = ownerOf(owner.parent ?? root);
      const relative = (
        parent === root ? undo.clone() : parent.matrixWorld.clone().invert()
      ).multiply(owner.matrixWorld);
      relative.decompose(made.position, made.quaternion, made.scale);
      made.userData[INK_RISE] = undo.clone().multiply(owner.matrixWorld).elements[13];
      built.get(parent)?.add(made);
    }
    built.set(owner, made);
  }
  return built.get(root) ?? null;
}

export class DecorModels implements ModelSource {
  private readonly prototypes = new Map<string, Object3D>();
  /** Rang de pose par modèle: la clé de tirage quand l'appelant n'en donne pas. */
  private readonly drawn = new Map<string, number>();
  /** Résolue quand tous les fichiers du manifeste sont chargés (ou ont échoué: formes provisoires). */
  readonly ready: Promise<void>;

  constructor(
    private readonly manifest: DecorManifest = DECOR_MANIFEST,
    private readonly load: (file: string) => Promise<GLTF> = loadFromAssets,
    /** Autre chargement à attendre avec les décors (bâtiments des lieux). */
    also: Promise<void> = Promise.resolve(),
    /** Fichiers que `ready` n'attend pas: ils se demandent (`need`). */
    late: ReadonlySet<string> = new Set(),
    /** Ceux des lieux à lots, qui viennent chacun avec son lieu: `ready` ne les attend pas non plus. */
    ofPlaces: ReadonlySet<string> = new Set(),
  ) {
    const first = decorFiles(manifest).filter((file) => !late.has(file) && !ofPlaces.has(file));
    this.ready = this.need(first).then(() => also);
  }

  private readonly asked = new Map<string, Promise<void>>();

  /** Charge ces fichiers, une fois chacun. Se résout toujours. */
  need(files: Iterable<string>): Promise<void> {
    return Promise.all(
      [...files].map((file) => {
        let one = this.asked.get(file);
        if (one === undefined) {
          // Un fichier manquant ou abîmé: ses modèles restent en formes provisoires.
          one = this.read(file).catch(() => undefined);
          this.asked.set(file, one);
        }
        return one;
      }),
    ).then(() => undefined);
  }

  private async read(file: string): Promise<void> {
    const [gltf, { pieceOf }] = await Promise.all([this.load(file), import('./numeros-de-piece')]);
    this.store(gltf, pieceOf);
  }

  /** Range les modèles d'un fichier; leur numéro de pièce tient à leur nom (`pieceOf`). */
  private store(gltf: GLTF, pieceOf: (model: string) => number): void {
    const { manifest } = this;
    floatAttributes(gltf.scene);
    // Deux modèles d'un même fichier peuvent nommer pareil leurs parties (les portières des deux
    // caisses d'une rame): le chargeur renomme la seconde, on lui rend son nom du manifeste.
    gltf.scene.traverse((node) => {
      const { name } = node.userData as { name?: unknown };
      if (typeof name === 'string') node.name = name;
    });
    for (const node of gltf.scene.children) {
      const sheet = manifest.models[node.name];
      if (sheet === undefined) continue;
      const parts = Object.entries(sheet.nodes ?? {});
      const merged =
        manifest.materials === undefined
          ? null
          : mergeNamed(
              node,
              pieceOf(node.name),
              manifest.materials,
              parts.map(([name]) => name),
              parts.filter(([, part]) => part.uv === true).map(([name]) => name),
            );
      const model = merged ?? node;
      this.prototypes.set(node.name, model);
      model.traverse((object) => {
        if (isMesh(object)) gameClocks.add(node.name, object.geometry);
      });
    }
  }

  /**
   * Une copie du modèle. S'il a des variantes ou des écarts de pose (`variants`, `jitter` du
   * manifeste), l'exemplaire tire sa forme, son cap et son échelle de `key` (l'identifiant de
   * l'exemplaire posé: le même arbre garde sa forme d'une visite à l'autre, et chez les deux
   * joueurs); sans `key`, du rang de pose de ce modèle. `state` (`stump`, `bare`...): le modèle de
   * cet état pour la forme tirée (`shownModel`), avec le même cap et la même échelle.
   */
  instantiate(model: string, key?: string, state: string | null = null): Object3D | null {
    const sheet = this.manifest.models[model];
    if (sheet?.variants === undefined && sheet?.jitter === undefined && state === null)
      return this.prototypes.get(model)?.clone() ?? null;
    const rank = this.drawn.get(model) ?? 0;
    if (key === undefined) this.drawn.set(model, rank + 1);
    const draw = key ?? `${model}#${String(rank)}`;
    const shown = shownModel(model, draw, state, this.manifest);
    const copy = this.prototypes.get(shown)?.clone() ?? null;
    if (copy === null || sheet?.jitter === undefined) return copy;
    const { yaw, scale } = jitterOf(model, draw, this.manifest);
    copy.rotation.y = yaw;
    copy.scale.setScalar(scale);
    // L'appelant pose et tourne l'objet rendu: les écarts restent sur la copie, à l'intérieur.
    const holder = new Group();
    holder.name = model;
    holder.add(copy);
    return holder;
  }

  /**
   * Géométrie fusionnée d'un modèle (un seul maillage, `mergeNamed`), pour le poser en instances
   * (végétation semée des tuiles); `null` s'il n'est pas chargé ou pas fusionné. Elle reste à la
   * source: l'appelant ne la libère pas.
   */
  geometryOf(model: string): BufferGeometry | null {
    const prototype = this.prototypes.get(model);
    // Un modèle à parties mobiles ne se pose pas en instances: elles y resteraient figées.
    return prototype !== undefined &&
      (prototype as Partial<Mesh>).isMesh === true &&
      prototype.children.length === 0
      ? (prototype as Mesh).geometry
      : null;
  }

  /** Modèles chargés (contrôle). */
  get size(): number {
    return this.prototypes.size;
  }
}

let shared: DecorModels | null = null;

/**
 * La source du jeu, créée au premier appel et partagée par tous les lieux. `ofPlaces`: les décors des
 * lieux à lots (ADR 0029), que le jeu demande avec chacun (`need`). Les outils n'en donnent pas:
 * chez eux, `ready` attend tout. Seul le premier appel compte.
 */
export function gameDecorModels(ofPlaces: ReadonlySet<string> = new Set()): DecorModels {
  // Le jeu attend `ready` avant d'entrer dans le premier lieu: les bâtiments livrés des lieux
  // (rendu encré) se chargent dans la même attente, sinon ils resteraient en volumes provisoires.
  shared ??= new DecorModels(
    DECOR_MANIFEST,
    loadFromAssets,
    gamePlaceBuildings().ready,
    LATE_DECORS,
    ofPlaces,
  );
  return shared;
}
