/**
 * Bâtiments livrés d'un lieu (`assets/lieux/<lieu>/batiments/`, manifeste `batiments.json`): pour
 * chaque identifiant de `buildings` de la carte, son modèle fusionné en une seule géométrie (un
 * appel de dessin par bâtiment) et ses fenêtres du rez-de-chaussée (rectangles de lumière la
 * nuit). La couche de traits de chaque morceau vient du NOM de son matériau (`pierre`, `tuile`,
 * `vitre`...), table `INK_SETTINGS.materials`; la teinte vient des couleurs de sommets. Un
 * bâtiment sans modèle garde ses volumes provisoires. Aucun bâtiment n'est nommé ici: en livrer
 * un de plus, c'est un fichier et une entrée du manifeste.
 */
import { BufferAttribute, BufferGeometry, Group, Mesh, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as v from 'valibot';
import { BuildingManifestSchema, type BuildingManifest } from '../../donnees/schemas/batiment';
import { inkTag } from '../encre/conversion';
import { inkCode, KIND, LAYER } from '../encre/couches';
import type { WindowLight } from '../encre/matiere';
import { INK_SETTINGS } from '../encre/reglages';
import { gameClocks } from './aiguilles';
import type { BuildingSheet } from './pieces';

const URLS = import.meta.glob<string>('../../../assets/lieux/*/batiments/*.glb', {
  query: '?url',
  import: 'default',
  eager: true,
});
const MANIFESTS = import.meta.glob<unknown>('../../../assets/lieux/*/batiments/batiments.json', {
  import: 'default',
  eager: true,
});

/** Ce qu'un bâtiment montre dans un état: sa géométrie et les baies qui éclairent alors. */
export interface BuildingLook {
  /** Géométrie fusionnée, origine au milieu de l'emprise, au sol; elle reste à la source. */
  readonly geometry: BufferGeometry;
  /** Ouvertures vitrées du rez-de-chaussée, dans le repère du bâtiment (m depuis le milieu de l'emprise). */
  readonly windows: readonly WindowLight[];
  /** Rien n'éclaire dans cet état (maison vide), même si la vie du bourg l'allumerait. */
  readonly dark: boolean;
}

/** Sommet d'un conduit qui peut fumer, dans le repère du bâtiment (m). */
export interface ChimneyTop {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface BuildingModel extends BuildingLook {
  readonly height: number;
  /** Variantes par état (`etats` de la fiche), chargées avec le modèle de base. */
  readonly states: ReadonlyMap<string, BuildingLook>;
  /** Conduits qui peuvent fumer (`fumee` de la fiche). */
  readonly chimneys: readonly ChimneyTop[];
}

type Glazing = BuildingManifest['batiments'][string]['fenetres'][number];

function windowsOf(list: readonly Glazing[]): WindowLight[] {
  return list.map((w) => ({
    x: w.x,
    sill: w.appui,
    z: w.z,
    width: w.largeur,
    height: w.hauteur,
    nx: w.nx,
    nz: w.nz,
    ...(w.foyer === true ? { hearth: true } : {}),
  }));
}

/** Ce que le rendu d'un lieu demande: le modèle d'un bâtiment de la carte, ou `null`. */
export interface BuildingSource {
  model(place: string, id: string): BuildingModel | null;
  /**
   * Fiche du manifeste (emprise, façade de la porte, fenêtres), connue dès le démarrage, que le
   * modèle soit chargé ou non: les pièces en tirent leurs fenêtres. Absente: aucune fiche.
   */
  sheet?(place: string, id: string): BuildingSheet | null;
}

function isMesh(object: Object3D): object is Mesh {
  return (object as Partial<Mesh>).isMesh === true;
}

/** Une retouche d'état: triangles `[début, fin)` de la base remplacés par `[ajoutDébut, ajoutFin)` de la surcouche. */
export type StateSplice = readonly [number, number, number, number];

/** Attributs lus par la matière encrée (les autres sont jetés à la fusion). */
const KEPT = ['position', 'normal', 'color'] as const;

function triangleCount(geometry: BufferGeometry): number {
  return Math.floor((geometry.index?.count ?? geometry.getAttribute('position').count) / 3);
}

/**
 * Les triangles d'un matériau dans un état: ceux du modèle de base, où chaque retouche remplace
 * une tranche par des triangles de la surcouche, à la même place (l'ordre des morceaux, donc leurs
 * numéros de trait, reste celui de l'état complet). Sommets dans l'ordre de leur premier emploi;
 * `null` s'il ne reste aucun triangle.
 */
export function spliceGeometry(
  base: BufferGeometry | null,
  added: BufferGeometry | null,
  splices: readonly StateSplice[],
): BufferGeometry | null {
  const order: { readonly from: BufferGeometry; readonly triangle: number }[] = [];
  const take = (from: BufferGeometry | null, start: number, end: number): void => {
    if (from === null) return;
    const last = Math.min(end, triangleCount(from));
    for (let triangle = start; triangle < last; triangle++) order.push({ from, triangle });
  };
  let cursor = 0;
  for (const [start, end, addStart, addEnd] of splices) {
    take(base, cursor, start);
    take(added, addStart, addEnd);
    cursor = Math.max(cursor, end);
  }
  take(base, cursor, Infinity);
  if (order.length === 0) return null;
  const sources = [base, added].filter((g): g is BufferGeometry => g !== null);
  const names = KEPT.filter((name) => sources.every((g) => g.hasAttribute(name)));
  const ids = new Map<BufferGeometry, Map<number, number>>(sources.map((g) => [g, new Map()]));
  const vertices: { readonly from: BufferGeometry; readonly index: number }[] = [];
  const index: number[] = [];
  for (const { from, triangle } of order) {
    const seen = ids.get(from);
    if (seen === undefined) continue;
    for (let k = 0; k < 3; k++) {
      const corner = triangle * 3 + k;
      const vertex = from.index === null ? corner : from.index.getX(corner);
      let id = seen.get(vertex);
      if (id === undefined) {
        id = vertices.length;
        seen.set(vertex, id);
        vertices.push({ from, index: vertex });
      }
      index.push(id);
    }
  }
  const out = new BufferGeometry();
  for (const name of names) {
    const size = sources[0]?.getAttribute(name).itemSize ?? 3;
    const array = new Float32Array(vertices.length * size);
    vertices.forEach(({ from, index: vertex }, i) => {
      const attribute = from.getAttribute(name);
      for (let c = 0; c < size; c++) array[i * size + c] = attribute.getComponent(vertex, c);
    });
    out.setAttribute(name, new BufferAttribute(array, size));
  }
  out.setIndex(index);
  return out;
}

/** Maillages d'un modèle par nom de matériau (une primitive par matériau, convention du manifeste). */
function meshesByMaterial(root: Object3D | null): Map<string, Mesh> {
  const out = new Map<string, Mesh>();
  root?.traverse((object) => {
    if (!isMesh(object)) return;
    const material = Array.isArray(object.material) ? object.material[0] : object.material;
    out.set(material?.name ?? '', object);
  });
  return out;
}

/**
 * Un état recomposé depuis le modèle de base, sa surcouche (`null`: l'état ne fait que retirer) et
 * ses retouches: un maillage par matériau, dans l'ordre de `materials` (celui du manifeste, donc
 * de l'état complet), prêt pour `mergeBuilding`.
 */
export function composeState(
  base: Object3D,
  overlay: Object3D | null,
  splices: Readonly<Record<string, readonly StateSplice[]>>,
  materials: readonly string[],
): Object3D {
  base.updateMatrixWorld(true);
  overlay?.updateMatrixWorld(true);
  const own = meshesByMaterial(base);
  const extra = meshesByMaterial(overlay);
  const root = new Group();
  root.name = base.name;
  const names = [...new Set([...own.keys(), ...extra.keys()])].sort(
    (a, b) =>
      (materials.indexOf(a) + 1 || Infinity) - (materials.indexOf(b) + 1 || Infinity) ||
      a.localeCompare(b),
  );
  for (const name of names) {
    const a = own.get(name) ?? null;
    const b = extra.get(name) ?? null;
    // Géométries dans le repère du modèle (le nœud porte la pose du fichier).
    const placed = (mesh: Mesh | null): BufferGeometry | null =>
      mesh === null ? null : mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    const from = placed(a);
    const added = placed(b);
    const geometry = spliceGeometry(from, added, splices[name] ?? []);
    from?.dispose();
    added?.dispose();
    if (geometry === null) continue;
    const mesh = new Mesh(geometry, (a ?? b)?.material);
    root.add(mesh);
  }
  return root;
}

/**
 * Fusionne les maillages d'un bâtiment (un par matériau) en une géométrie encrée: couche et
 * nature d'après le nom du matériau, morceaux d'un seul tenant, une seule pièce de contour.
 */
export function mergeBuilding(
  root: Object3D,
  index: number,
  materials: typeof INK_SETTINGS.materials = INK_SETTINGS.materials,
): BufferGeometry | null {
  const parts: BufferGeometry[] = [];
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (!isMesh(object)) return;
    const material = Array.isArray(object.material) ? object.material[0] : object.material;
    const rule = materials[material?.name ?? ''];
    // Chaque matériau commence ses numéros de morceau plus loin: la pierre et la tuile d'à côté
    // ne partagent jamais un numéro, le trait passe entre elles.
    const partStart = parts.length * 17;
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    inkTag(
      geometry,
      rule === undefined
        ? { partStart }
        : {
            partStart,
            layer: LAYER[rule.layer],
            kind: rule.window === true ? KIND.window : rule.ember === true ? KIND.ember : KIND.none,
          },
    );
    // Seuls les attributs lus par le matériau encré: les maillages fusionnés doivent avoir les mêmes.
    for (const name of Object.keys(geometry.attributes))
      if (!['position', 'normal', 'color', 'aInk'].includes(name)) geometry.deleteAttribute(name);
    parts.push(geometry);
  });
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  const box = merged.boundingBox;
  const diagonal =
    box === null
      ? 10
      : Math.hypot(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z);
  // Une seule pièce de contour pour tout le bâtiment, ses morceaux gardent leur trait intérieur.
  const ink = merged.getAttribute('aInk');
  const code = inkCode(index, diagonal);
  for (let i = 0; i < ink.count; i++) ink.setY(i, code);
  return merged;
}

export class PlaceBuildings implements BuildingSource {
  private readonly models = new Map<string, BuildingModel>();
  private readonly sheets = new Map<string, BuildingSheet>();
  /** Résolue quand tous les bâtiments sont chargés (ou ont échoué: volumes provisoires). */
  readonly ready: Promise<void>;

  constructor(
    manifests: Readonly<Record<string, unknown>> = MANIFESTS,
    load: (url: string) => Promise<GLTF> = (url) => new GLTFLoader().loadAsync(url),
    urls: Readonly<Record<string, string>> = URLS,
  ) {
    const jobs: Promise<void>[] = [];
    for (const [path, raw] of Object.entries(manifests)) {
      const parsed = v.safeParse(BuildingManifestSchema, raw);
      if (!parsed.success) continue;
      const manifest: BuildingManifest = parsed.output;
      const folder = path.slice(0, path.lastIndexOf('/') + 1);
      Object.entries(manifest.batiments).forEach(([id, sheet], index) => {
        this.sheets.set(`${manifest.lieu}/${id}`, {
          width: sheet.emprise.largeur,
          depth: sheet.emprise.profondeur,
          door: sheet.porte?.facade ?? null,
          windows: sheet.fenetres.map((w) => ({
            x: w.x,
            z: w.z,
            nx: w.nx,
            nz: w.nz,
            width: w.largeur,
            sill: w.appui,
            height: w.hauteur,
          })),
        });
        const url = urls[`${folder}${sheet.fichier}`];
        if (url === undefined) return;
        // Le nœud d'un modèle (base ou surcouche), `null` s'il manque ou s'il est abîmé.
        const nodeOf = (file: string): Promise<Object3D | null> => {
          const at = urls[`${folder}${file}`];
          if (at === undefined) return Promise.resolve(null);
          return load(at).then(
            (gltf) => gltf.scene.getObjectByName(sheet.noeud) ?? gltf.scene,
            () => null,
          );
        };
        const variants = Object.entries(sheet.etats ?? {});
        jobs.push(
          Promise.all([
            nodeOf(sheet.fichier),
            // `undefined`: l'état n'a pas de surcouche (il ne fait que retirer).
            ...variants.map(([, s]) =>
              s.fichier === null ? Promise.resolve(undefined) : nodeOf(s.fichier),
            ),
          ])
            .then(([node, ...overlays]) => {
              // Modèle de base manquant: ce bâtiment garde ses volumes provisoires.
              if (node === null) return;
              const geometry = mergeBuilding(node, index);
              if (geometry === null) return;
              const states = new Map<string, BuildingLook>();
              variants.forEach(([name, s], k) => {
                const overlay = overlays[k];
                // Surcouche manquante: l'état montre le modèle de base, rien ne disparaît.
                if (overlay === null) return;
                // État recomposé à la construction du lieu: une géométrie fusionnée, comme la base.
                const look = mergeBuilding(
                  composeState(node, overlay ?? null, s.retouches ?? {}, manifest.materiaux),
                  index,
                );
                if (look === null) return;
                states.set(name, {
                  geometry: look,
                  windows: windowsOf([...s.fenetres, ...(s.lueurs ?? [])]),
                  dark: s.eteint === true,
                });
              });
              for (const shown of [geometry, ...[...states.values()].map((s) => s.geometry)])
                gameClocks.add(`${manifest.lieu}/${id}`, shown);
              this.models.set(`${manifest.lieu}/${id}`, {
                geometry,
                height: sheet.hauteur,
                // Fenêtres, puis devantures, portes à carreaux et vitraux: tout ce qui éclaire dehors.
                windows: windowsOf([...sheet.fenetres, ...(sheet.lueurs ?? [])]),
                dark: false,
                states,
                chimneys: sheet.fumees ?? [],
              });
            })
            .catch(() => undefined),
        );
      });
    }
    this.ready = Promise.all(jobs).then(() => undefined);
  }

  model(place: string, id: string): BuildingModel | null {
    return this.models.get(`${place}/${id}`) ?? null;
  }

  sheet(place: string, id: string): BuildingSheet | null {
    return this.sheets.get(`${place}/${id}`) ?? null;
  }

  get size(): number {
    return this.models.size;
  }
}

let shared: PlaceBuildings | null = null;

/** La source du jeu, créée au premier appel et partagée par tous les lieux. */
export function gamePlaceBuildings(): PlaceBuildings {
  shared ??= new PlaceBuildings();
  return shared;
}
