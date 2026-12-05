/**
 * Une tuile de 32 m d'un grand lieu (ADR 0022): sol par nature de terrain (berges et rails
 * compris) en un maillage, eau animée, décor instancié (une instance par boîte, tronc, houppier),
 * bâtiments en trois maillages fusionnés (murs, vitres et lampes, toits), chacun effaçable par
 * bâtiment; végétation semée regroupée en un maillage (`semis.batch`). Budget: 12 appels de dessin
 * par passe (`budget.tileCalls`, contrôlé sur les vraies tuiles par `tests/rendu/budget-tuiles.test.ts`).
 * Construite par étapes (`buildTile` est un
 * générateur) pour étaler le travail sur plusieurs images; tout ce qu'elle crée passe par son
 * `ResourceTracker`.
 */
import {
  BatchedMesh,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  InstancedMesh,
  type Material,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MapDef } from '../../donnees/schemas/lieu';
import { KIND, LAYER, SWAP } from '../encre/couches';
import { INK_HEARTH, INK_INNER, type InkHearth, type InkInner } from '../encre/matiere';
import { SHADOW_ONLY } from '../encre/ombres';
import { Fadable } from '../fondu';
import type { OccluderBox } from '../occultation';
import { ResourceTracker } from '../ressources';
import { FadingMesh, GeometryBuilder } from './geometrie';
import {
  DECOR_MANIFEST,
  type DecorManifest,
  jitterOf,
  stateModel,
  variantOf,
} from './decors-manifeste';
import type { KeepOut } from './emprises';
import type { RunCell, RunLayout } from './files';
import { trackBedGeometry, type TrackBedLayout } from './lits-de-voie';
import type { RunSort } from './reglages-files';
import { HARVEST_LOOK, type HarvestLookSettings } from './reglages-recoltes';
import type { TileSettings } from './reglages-tuiles';
import { type Relief, valueNoise } from './relief';
import { reliefGround } from './relief-sol';
import {
  type BlobItem,
  type BoxItem,
  type BuildingShape,
  type GroundField,
  hash01,
  railPieces,
  type TileDecor,
  tileDecor,
  tileSemis,
  type TreeItem,
} from './terrain-rendu';
import { tileRect } from './tuiles';

export interface TileMaterials {
  readonly ground: Material;
  readonly water: Material;
  readonly instanced: Material;
  readonly glass: Material;
}

export interface TileShapes {
  /** Boîte unité posée sur y = 0, tronc (cylindre unité posé), boule unité centrée. */
  readonly box: BufferGeometry;
  readonly trunk: BufferGeometry;
  readonly blob: BufferGeometry;
  /** Rendu encré: caillou cabossé et touffe dressée du semis (absents de l'ancien rendu). */
  readonly pebble?: BufferGeometry;
  readonly tuft?: BufferGeometry;
}

/**
 * Modèles livrés de la végétation semée (rendu encré): géométrie fusionnée d'un modèle du
 * manifeste (`DecorModels.geometryOf`), posée en instances. Les géométries restent à la source.
 */
export interface TilePlants {
  geometryOf(model: string): BufferGeometry | null;
}

/** Une place de la végétation semée: le modèle tiré, sa pose, et l'arbre qu'elle montre. */
interface Planting {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly scale: number;
  /** Index dans `trees` (houppier effaçable), `null` pour un buisson. */
  readonly tree: number | null;
}

/** Ce que toutes les tuiles d'un lieu partagent (créé et libéré par le lieu). */
export interface TileKit {
  readonly map: MapDef;
  readonly field: GroundField;
  readonly settings: TileSettings;
  readonly buildings: ReadonlyMap<number, readonly BuildingShape[]>;
  /** Bâtiments livrés (rendu encré), par tuile: ils remplacent les volumes provisoires. */
  readonly models?: ReadonlyMap<number, readonly ModeledBuilding[]>;
  readonly materials: TileMaterials;
  readonly shapes: TileShapes;
  /** Relief du sol (rendu encré): le sol, le décor et le semis en suivent la hauteur; absent: sol plan. */
  readonly relief?: Relief | null;
  /** Rendu encré: arbres et buissons semés en modèles livrés; absent: troncs et boules. */
  readonly plants?: TilePlants | null;
  /** Choix des modèles semés et manifeste où les lire (par défaut ceux du jeu). */
  readonly look?: HarvestLookSettings;
  readonly manifest?: DecorManifest;
  /** Emprises où rien ne se sème (meubles, potagers, bâtiments, bords de chemin); absent: partout. */
  readonly keepOut?: KeepOut | null;
  /** Faux: les clôtures de la voie sont posées en modèles livrés par le lieu, pas en boîtes. */
  readonly fences?: boolean;
  /**
   * Rendu encré: haies, talus et rangs en modules livrés (`files.ts`), fusionnés par sorte et par
   * tuile; leurs cases n'ont plus de boîte. Absent: les boîtes du décor provisoire.
   */
  readonly runs?: RunLayout | null;
  /** Rendu encré: lits de voie (ballast, fossés, tranchée) en modules livrés (`lits-de-voie.ts`). */
  readonly beds?: TrackBedLayout | null;
}

/** Végétation semée d'une tuile: ce qui se dessine, et ce qui en porte l'ombre sans se dessiner. */
interface Plantings {
  readonly shown: Map<string, { model: string; twinned: boolean; list: Planting[] }>;
  readonly casters: Map<string, { model: string; list: Planting[] }>;
}

/** L'instance qui montre un arbre (son houppier s'efface devant le joueur). */
export interface CrownSlot {
  readonly mesh: InstancedMesh | BatchedMesh;
  readonly slot: number;
  /** Teinte de la copie effacée (blanc: les couleurs du modèle). */
  readonly color: string;
  /** Géométrie de l'exemplaire (celle d'un maillage regroupé réunit tous les modèles). */
  readonly geometry: BufferGeometry;
}

const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();
const up = new Vector3(0, 1, 0);
const color = new Color();
const corner = [new Color(), new Color(), new Color(), new Color()];

/** Un bâtiment livré posé dans une tuile: sa géométrie reste à la source des bâtiments. */
export interface ModeledBuilding {
  readonly id: string;
  /** Géométrie de l'état montré: le lieu la remplace quand l'histoire change l'état (`setBuildingStates`). */
  geometry: BufferGeometry;
  readonly height: number;
  readonly rect: { x: number; y: number; w: number; h: number };
  /** Lumière propre du bâtiment (rendu encré): ses vitres s'allument selon la vie du lieu. */
  readonly inner?: InkInner;
  /** Lueur de son foyer (rendu encré, faces `braise`): elle suit le travail au foyer. */
  readonly hearth?: InkHearth;
}

const modelGlow = new Color(0, 0, 0);
/** Au-delà de tant d'instances d'une forme semée, la construction rend la main après elle. */
const PLANTS_PER_STEP = 40;

export class TileView {
  readonly group = new Group();
  readonly tracker = new ResourceTracker();
  readonly instanced: InstancedMesh[] = [];
  /** Végétation regroupée (`semis.batch`): ce qui se montre, puis ce qui porte les ombres. */
  readonly batched: BatchedMesh[] = [];
  readonly fading: FadingMesh[] = [];
  /** Bâtiments livrés de la tuile, effaçables d'un bloc (par l'identifiant de leurs murs). */
  readonly models = new Map<string, Fadable>();
  /** Maillage de chaque bâtiment livré, par identifiant: sa géométrie suit l'état montré. */
  readonly buildingMeshes = new Map<string, Mesh>();
  readonly occluders: OccluderBox[] = [];
  /** Boîtes des houppiers (même index que `trees`). */
  readonly crownBoxes: OccluderBox[] = [];
  /** Arbres semés, et l'instance qui montre chacun (même index), pour les effacer devant le joueur. */
  trees: readonly TreeItem[] = [];
  readonly crownSlots: CrownSlot[] = [];
  /** Triangles et appels de la passe principale (ce qui se dessine à l'écran). */
  triangles = 0;
  calls = 0;
  /**
   * Triangles et appels des maillages qui ne portent qu'une ombre (`SHADOW_ONLY`): jamais
   * dessinés à l'écran, comptés à part pour ne pas gonfler la passe principale.
   */
  shadowTriangles = 0;
  shadowCalls = 0;

  constructor(readonly tile: number) {
    this.group.name = `tuile-${String(tile)}`;
  }

  add(mesh: Mesh, instances = 1, shadowOnly = false): void {
    const geometry = mesh.geometry;
    this.count(mesh, triangleCount(geometry) * instances, shadowOnly);
  }

  /** Range un maillage dont on connaît les triangles (maillage regroupé de plusieurs modèles). */
  count(mesh: Mesh, count: number, shadowOnly = false): void {
    this.group.add(mesh);
    if (shadowOnly) {
      mesh.userData[SHADOW_ONLY] = true;
      this.shadowTriangles += count;
      this.shadowCalls += 1;
      return;
    }
    this.triangles += count;
    this.calls += 1;
  }

  /** Ombres portées par cette tuile ou non (tuiles proches seulement). */
  setShadows(cast: boolean): void {
    this.group.traverse((object) => {
      // Le semis (cailloux, touffes) ne porte pas d'ombre: elle ne se verrait pas, et la passe
      // d'ombre redessinerait des milliers de petits volumes.
      // Le sol en relief non plus: quelques centimètres ne portent aucune ombre lisible.
      // Un arbre dont l'ombre est portée par sa version allégée n'en porte pas lui-même.
      if ((object as Partial<Mesh>).isMesh === true)
        object.castShadow =
          cast &&
          object.userData.semis !== true &&
          object.userData.ground !== true &&
          object.userData.shadowTwin !== true;
    });
  }

  /** Parties effacées en ce moment (contrôle de fuite). */
  fadedCount(): number {
    let count = 0;
    for (const mesh of this.fading) count += mesh.fadedCount;
    for (const model of this.models.values()) count += model.copies;
    return count;
  }

  dispose(): void {
    for (const mesh of this.fading) mesh.dispose();
    for (const model of this.models.values()) model.dispose();
    this.models.clear();
    // Libère les tampons d'instances; les géométries unité restent au lieu.
    for (const mesh of this.instanced) mesh.dispose();
    // Un maillage regroupé a sa propre copie des modèles: elle part avec lui.
    for (const mesh of this.batched) mesh.dispose();
    this.group.removeFromParent();
    this.group.clear();
    this.tracker.dispose();
  }
}

function groundOf(kit: TileKit, tile: number): BufferGeometry | null {
  const { field, settings, map } = kit;
  const g = settings.ground;
  const { width, height, names, looks, cells } = field;
  const { x0, y0, x1, y1 } = tileRect(map, tile);
  const builder = new GeometryBuilder();
  const bank = new Color(g.bankColor);
  const shade = (target: Color, base: Color, x: number, y: number): Color =>
    target.copy(base).multiplyScalar(1 + (hash01(x, y, 21) - 0.5) * 2 * g.noise);
  const base = new Color();
  // Encre: la teinte et la matière du sol se lisent dans la carte du sol du lieu.
  builder.setInk(LAYER.grass, KIND.ground);
  const at = (x: number, y: number): number =>
    x < 0 || y < 0 || x >= width || y >= height ? -1 : (cells[y * width + x] ?? 0);
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const code = at(x, y);
      const look = looks[code];
      if (look === undefined || look.hidden === true) continue;
      if (look.water === true) {
        // Berges: une paroi de terre là où l'eau touche la terre ferme.
        builder.setInk(LAYER.dirt);
        const top = 0;
        const low = g.waterLevel - 0.04;
        const sides: [number, number, [number, number, number][], [number, number, number]][] = [
          [
            x,
            y - 1,
            [
              [x, top, y],
              [x, low, y],
              [x + 1, low, y],
              [x + 1, top, y],
            ],
            [0, 0, 1],
          ],
          [
            x,
            y + 1,
            [
              [x + 1, top, y + 1],
              [x + 1, low, y + 1],
              [x, low, y + 1],
              [x, top, y + 1],
            ],
            [0, 0, -1],
          ],
          [
            x - 1,
            y,
            [
              [x, top, y + 1],
              [x, low, y + 1],
              [x, low, y],
              [x, top, y],
            ],
            [1, 0, 0],
          ],
          [
            x + 1,
            y,
            [
              [x + 1, top, y],
              [x + 1, low, y],
              [x + 1, low, y + 1],
              [x + 1, top, y + 1],
            ],
            [-1, 0, 0],
          ],
        ];
        for (const [nx, ny, quad, normal] of sides) {
          const other = looks[at(nx, ny)];
          if (other === undefined || other.water === true || other.hidden === true) continue;
          builder.quad(quad, normal, [bank]);
        }
        builder.setInk(LAYER.grass, KIND.ground);
        continue;
      }
      base.set(look.color);
      if (look.verge !== undefined) {
        const name = names[code];
        const edge = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some(
          (other) => other >= 0 && names[other] !== name && looks[other]?.verge === undefined,
        );
        if (edge) base.multiplyScalar(look.verge);
      }
      const [c0, c1, c2, c3] = corner as [Color, Color, Color, Color];
      builder.quad(
        [
          [x, 0, y],
          [x, 0, y + 1],
          [x + 1, 0, y + 1],
          [x + 1, 0, y],
        ],
        [0, 1, 0],
        [
          shade(c0, base, x, y),
          shade(c1, base, x, y + 1),
          shade(c2, base, x + 1, y + 1),
          shade(c3, base, x + 1, y),
        ],
      );
    }
  builder.setInk(LAYER.grain);
  for (const piece of railPieces(map, tile, settings)) builder.box(piece);
  return builder.build();
}

/** Pose une boîte du décor sur le sol en relief: son pied s'y enfonce un peu (rien ne flotte). */
function settle(relief: Relief, item: BoxItem): void {
  const h = relief.heightAt(item.x, item.z);
  if (item.base > 0) {
    item.base += h;
    return;
  }
  const bury = relief.settings.mesh.bury;
  item.base = h - bury;
  item.h += bury;
}

function waterOf(kit: TileKit, tile: number): BufferGeometry | null {
  const { field, settings, map } = kit;
  const { width, height, looks, cells } = field;
  const { x0, y0, x1, y1 } = tileRect(map, tile);
  const builder = new GeometryBuilder();
  const white = [color.set('#ffffff')];
  builder.setInk(LAYER.plain, KIND.water);
  const relief = kit.relief ?? null;
  const level = relief?.settings.water.level ?? settings.ground.waterLevel;
  const wet = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < width && y < height && looks[cells[y * width + x] ?? 0]?.water === true;
  // Sol en relief: la nappe déborde d'une case sur la terre. La ligne d'eau est alors là où la
  // berge passe sous la surface (limites adoucies comprises), plus au bord des cases.
  // Un gué (`ford`) est sous la nappe: l'eau passe entre ses dalles.
  const covered = (x: number, y: number): boolean => {
    if (wet(x, y)) return true;
    if (relief === null) return false;
    if (looks[cells[y * width + x] ?? 0]?.ford === true) return true;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if (wet(x + dx, y + dy)) return true;
    return false;
  };
  // Frange claire le long des rives (rendu encré): près de la terre, la nappe est serrée et
  // chaque sommet porte sa distance à la rive affichée (le nuanceur n'a plus à lire la carte du
  // sol); plus loin, des bandes d'un seul tenant, à distance pleine.
  const near = (x: number, y: number): boolean => {
    if (relief === null) return false;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) if (!wet(x + dx, y + dy)) return true;
    return false;
  };
  const steps = relief?.shore.steps ?? 1;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const shores: number[] = [];
  const fine = (x: number, y: number): void => {
    if (relief === null) return;
    positions.length = 0;
    normals.length = 0;
    indices.length = 0;
    shores.length = 0;
    for (let j = 0; j <= steps; j++)
      for (let i = 0; i <= steps; i++) {
        positions.push(x + i / steps, level, y + j / steps);
        normals.push(0, 1, 0);
        shores.push(relief.shoreDistance(x + i / steps, y + j / steps));
      }
    for (let j = 0; j < steps; j++)
      for (let i = 0; i < steps; i++) {
        const a = j * (steps + 1) + i;
        const b = a + steps + 1;
        indices.push(a, b, b + 1, a, b + 1, a + 1);
      }
    builder.sheet(positions, normals, indices, white[0] ?? color, shores);
  };
  if (relief !== null) builder.shore(2);
  for (let y = y0; y < y1; y++) {
    let x = x0;
    while (x < x1) {
      if (!covered(x, y)) {
        x++;
        continue;
      }
      if (near(x, y)) {
        fine(x, y);
        x++;
        continue;
      }
      let end = x + 1;
      while (end < x1 && covered(end, y) && !near(end, y)) end++;
      builder.quad(
        [
          [x, level, y],
          [x, level, y + 1],
          [end, level, y + 1],
          [end, level, y],
        ],
        [0, 1, 0],
        white,
      );
      x = end;
    }
  }
  return builder.build();
}

function instances(
  view: TileView,
  geometry: BufferGeometry,
  material: Material,
  count: number,
  name: string,
  fill: (mesh: InstancedMesh, i: number) => void,
  shadowOnly = false,
): InstancedMesh | null {
  if (count === 0) return null;
  const mesh = new InstancedMesh(geometry, material, count);
  mesh.name = name;
  for (let i = 0; i < count; i++) fill(mesh, i);
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor !== null) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  view.instanced.push(mesh);
  view.add(mesh, count, shadowOnly);
  return mesh;
}

function triangleCount(geometry: BufferGeometry): number {
  return (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
}

/** Faces gardées par plongée minimale, par géométrie source (les sources restent au lieu). */
const facing = new WeakMap<BufferGeometry, Map<number, BufferGeometry>>();
const fa = new Vector3();
const fb = new Vector3();
const fc = new Vector3();

/**
 * La géométrie sans les faces qu'aucune caméra de plongée `minPitchDeg` ou plus ne voit de face:
 * posée debout (cap et taille seulement), une face dont la normale descend sous l'horizon de plus
 * de (90 - plongée) degrés tourne le dos à toutes ces caméras, quel que soit le cap. Mêmes
 * attributs (partagés avec la source), index réduit; plongée `null`: la source telle quelle.
 */
export function visibleFaces(source: BufferGeometry, minPitchDeg: number | null): BufferGeometry {
  if (minPitchDeg === null) return source;
  const index = source.index;
  if (index === null) return source;
  const known = facing.get(source)?.get(minPitchDeg);
  if (known !== undefined) return known;
  const limit = -Math.cos((minPitchDeg * Math.PI) / 180);
  const points = source.getAttribute('position');
  const kept: number[] = [];
  for (let i = 0; i + 2 < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    fa.fromBufferAttribute(points, a);
    fb.fromBufferAttribute(points, b).sub(fa);
    fc.fromBufferAttribute(points, c).sub(fa);
    fb.cross(fc);
    const length = fb.length();
    // Une face dégénérée (sans normale) est gardée telle quelle.
    if (length > 1e-12 && fb.y / length < limit) continue;
    kept.push(a, b, c);
  }
  let out = source;
  if (kept.length < index.count) {
    out = new BufferGeometry();
    for (const [name, attribute] of Object.entries(source.attributes))
      out.setAttribute(name, attribute);
    out.setIndex(new BufferAttribute(Uint32Array.from(kept), 1));
    out.userData = { ...source.userData };
    out.computeBoundingBox();
    out.computeBoundingSphere();
  }
  const byPitch = facing.get(source) ?? new Map<number, BufferGeometry>();
  byPitch.set(minPitchDeg, out);
  facing.set(source, byPitch);
  return out;
}

/** Pose d'une place semée (cap et taille), dans `matrix`. */
function posePlanting(item: Planting): Matrix4 {
  rotation.setFromAxisAngle(up, item.yaw);
  return matrix.compose(
    position.set(item.x, item.y, item.z),
    rotation,
    scale.setScalar(item.scale),
  );
}

/**
 * Végétation d'une tuile regroupée (`semis.batch`): un maillage pour tout ce qui se montre (faces
 * cachées retirées, aucune ombre portée), un autre, jamais dessiné, pour toutes les ombres (les
 * versions allégées des arbres, et les souches et buissons dans leur forme entière). Chaque
 * houppier garde son exemplaire effaçable.
 */
function batchPlantings(kit: TileKit, view: TileView, planted: Plantings): void {
  const look = kit.look ?? HARVEST_LOOK;
  const manifest = kit.manifest ?? DECOR_MANIFEST;
  const pitch = look.semis.minPitchDeg ?? null;
  const shown: { geometry: BufferGeometry; model: string; item: Planting }[] = [];
  const cast: { geometry: BufferGeometry; item: Planting }[] = [];
  for (const { model, twinned, list } of planted.shown.values()) {
    const source = kit.plants?.geometryOf(model) ?? null;
    if (source === null) continue;
    const geometry = visibleFaces(source, pitch);
    for (const item of list) {
      shown.push({ geometry, model, item });
      // Sans version allégée pour la porter, la forme entière porte son ombre elle-même.
      if (!twinned) cast.push({ geometry: source, item });
    }
  }
  for (const { model, list } of planted.casters.values()) {
    const geometry = kit.plants?.geometryOf(model) ?? null;
    if (geometry === null) continue;
    for (const item of list) cast.push({ geometry, item });
  }
  const visible = batchOf(
    view,
    shown,
    kit.materials.instanced,
    'vegetation',
    false,
    (mesh, id, { item, model, geometry }) => {
      if (item.tree === null) return;
      view.crownSlots[item.tree] = { mesh, slot: id, color: '#ffffff', geometry };
      // Boîte du houppier: la largeur réelle du modèle tel qu'il est posé.
      const size = manifest.models[model]?.size;
      const half = (Math.max(size?.w ?? 2, size?.d ?? 2) * item.scale) / 2;
      view.crownBoxes[item.tree] = {
        id: String(item.tree),
        min: { x: item.x - half, y: item.y, z: item.z - half },
        max: { x: item.x + half, y: item.y + (size?.h ?? 4) * item.scale, z: item.z + half },
      };
    },
  );
  // L'ombre est portée par l'autre maillage: celui-ci n'en porte jamais.
  if (visible !== null) visible.userData.shadowTwin = true;
  batchOf(view, cast, kit.materials.instanced, 'vegetation-ombre', true);
}

/** Un maillage regroupé: chaque géométrie distincte une fois, un exemplaire par place. */
function batchOf<T extends { readonly geometry: BufferGeometry; readonly item: Planting }>(
  view: TileView,
  entries: readonly T[],
  material: Material,
  name: string,
  shadowOnly: boolean,
  each?: (mesh: BatchedMesh, id: number, entry: T) => void,
): BatchedMesh | null {
  if (entries.length === 0) return null;
  const ids = new Map<BufferGeometry, number>();
  let vertices = 0;
  let indices = 0;
  for (const { geometry } of entries) {
    if (ids.has(geometry)) continue;
    ids.set(geometry, -1);
    vertices += geometry.getAttribute('position').count;
    indices += geometry.index?.count ?? 0;
  }
  const mesh = new BatchedMesh(entries.length, vertices, indices, material);
  mesh.name = name;
  // Les ombres n'ont pas d'ordre utile; ce qui se montre, d'avant en arrière, épargne des pixels.
  mesh.sortObjects = !shadowOnly;
  for (const geometry of ids.keys()) ids.set(geometry, mesh.addGeometry(geometry));
  let triangles = 0;
  for (const entry of entries) {
    const id = mesh.addInstance(ids.get(entry.geometry) ?? 0);
    mesh.setMatrixAt(id, posePlanting(entry.item));
    triangles += triangleCount(entry.geometry);
    each?.(mesh, id, entry);
  }
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  mesh.receiveShadow = true;
  view.batched.push(mesh);
  view.count(mesh, triangles, shadowOnly);
  return mesh;
}

function putBox(mesh: InstancedMesh, i: number, item: BoxItem): void {
  rotation.setFromAxisAngle(up, item.yaw);
  matrix.compose(
    position.set(item.x, item.base, item.z),
    rotation,
    scale.set(item.w, item.h, item.d),
  );
  mesh.setMatrixAt(i, matrix);
  mesh.setColorAt(i, color.set(item.color).multiplyScalar(0.92 + hash01(i, item.x * 7, 31) * 0.16));
}

function putBlob(mesh: InstancedMesh, i: number, item: BlobItem): void {
  rotation.identity();
  matrix.compose(
    position.set(item.x, item.y, item.z),
    rotation,
    scale.set(item.rx, item.ry, item.rz),
  );
  mesh.setMatrixAt(i, matrix);
  mesh.setColorAt(i, color.set(item.color));
}

/** Boule d'un houppier (pour l'instance et pour sa copie effacée). */
export function crownBlob(tree: TreeItem): BlobItem {
  return {
    x: tree.x,
    y: (tree.ground ?? 0) + tree.trunkHeight + tree.crownHeight * 0.45,
    z: tree.z,
    rx: tree.crownRadius,
    ry: tree.crownHeight,
    rz: tree.crownRadius,
    color: tree.color,
  };
}

/** Construit la tuile par étapes: chaque `yield` rend la main au moteur (budget par image). */
export function* buildTile(kit: TileKit, tile: number): Generator<void, TileView> {
  const view = new TileView(tile);
  const { materials, shapes } = kit;

  const relief = kit.relief ?? null;
  if (relief === null) {
    const flat = groundOf(kit, tile);
    if (flat !== null) {
      const mesh = new Mesh(view.tracker.track(flat), materials.ground);
      mesh.name = 'sol';
      mesh.receiveShadow = true;
      view.add(mesh);
    }
  } else {
    // Le sol en relief va par morceaux: ceux qui sortent du champ ne sont pas dessinés.
    const { x0, y0, x1, y1 } = tileRect(kit.map, tile);
    const side = relief.settings.mesh.chunk;
    for (let cy = y0; cy < y1; cy += side)
      for (let cx = x0; cx < x1; cx += side) {
        const chunk = { x0: cx, y0: cy, x1: Math.min(x1, cx + side), y1: Math.min(y1, cy + side) };
        const shaped = yield* reliefGround(relief, chunk);
        if (shaped === null) continue;
        const mesh = new Mesh(view.tracker.track(shaped), materials.ground);
        mesh.name = 'sol';
        mesh.receiveShadow = true;
        mesh.userData.ground = true;
        view.add(mesh);
      }
  }
  yield;
  const water = waterOf(kit, tile);
  if (water !== null) {
    const mesh = new Mesh(view.tracker.track(water), materials.water);
    mesh.name = 'eau';
    mesh.receiveShadow = true;
    // Une nappe plane sous le sol ne porte d'ombre sur rien qu'on voie.
    mesh.userData.ground = true;
    view.add(mesh);
  }
  yield;

  const decor = tileDecor(
    kit.field,
    kit.map,
    tile,
    kit.settings,
    kit.keepOut ?? null,
    kit.fences !== false,
    kit.runs ?? null,
  );
  // Une pause après chaque calcul lourd: la construction s'étale sur plus d'images (`buildMsPerFrame`).
  yield;
  if (relief !== null) {
    // Le sol en relief ne porte pas d'ombre: les rails rejoignent les traverses (boîtes
    // instanciées), qui en portent, sans appel de dessin de plus.
    decor.boxes.push(...railPieces(kit.map, tile, kit.settings));
    for (const item of decor.boxes) settle(relief, item);
    for (const tree of decor.trees) tree.ground = relief.heightAt(tree.x, tree.z);
    for (const bush of decor.bushes) bush.y += relief.heightAt(bush.x, bush.z);
  }
  view.trees = decor.trees;
  yield;
  instances(view, shapes.box, materials.instanced, decor.boxes.length, 'boites', (mesh, i) => {
    const item = decor.boxes[i];
    if (item !== undefined) putBox(mesh, i, item);
  });
  yield;
  const planted =
    kit.plants === undefined || kit.plants === null ? null : plantings(kit, decor, tile);
  yield;
  if (planted === null) trunksAndBlobs(kit, view, decor);
  else if ((kit.look ?? HARVEST_LOOK).semis.batch === true) batchPlantings(kit, view, planted);
  else {
    // Un maillage instancié par modèle tiré et par morceau de tuile: un appel de dessin par forme,
    // quel que soit le nombre, et un bois hors du champ n'est pas dessiné.
    const pose = (mesh: InstancedMesh, i: number, item: Planting): void => {
      rotation.setFromAxisAngle(up, item.yaw);
      matrix.compose(position.set(item.x, item.y, item.z), rotation, scale.setScalar(item.scale));
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.set('#ffffff'));
    };
    const pitch = (kit.look ?? HARVEST_LOOK).semis.minPitchDeg ?? null;
    for (const { model, twinned, list } of planted.shown.values()) {
      const source = kit.plants?.geometryOf(model) ?? null;
      if (source === null) continue;
      // Une forme qui porte aussi son ombre la garde entière (la carte d'ombre voit d'en haut).
      const geometry = twinned ? visibleFaces(source, pitch) : source;
      const shown = instances(
        view,
        geometry,
        materials.instanced,
        list.length,
        model,
        (mesh, i) => {
          const item = list[i];
          if (item === undefined) return;
          pose(mesh, i, item);
          if (item.tree === null) return;
          view.crownSlots[item.tree] = { mesh, slot: i, color: '#ffffff', geometry };
          // Boîte du houppier: la largeur réelle du modèle tel qu'il est posé.
          const size = (kit.manifest ?? DECOR_MANIFEST).models[model]?.size;
          const half = (Math.max(size?.w ?? 2, size?.d ?? 2) * item.scale) / 2;
          view.crownBoxes[item.tree] = {
            id: String(item.tree),
            min: { x: item.x - half, y: item.y, z: item.z - half },
            max: { x: item.x + half, y: item.y + (size?.h ?? 4) * item.scale, z: item.z + half },
          };
        },
      );
      if (shown !== null && twinned) shown.userData.shadowTwin = true;
      // Une forme par étape au fond d'un bois dense (des centaines d'instances chacune).
      if (list.length > PLANTS_PER_STEP) yield;
    }
    yield;
    // L'ombre des arbres: leur version allégée aux mêmes places, jamais dessinée, rangée par
    // morceaux plus grands (la carte d'ombre couvre tout le disque vu: moins d'appels).
    for (const { model, list } of planted.casters.values()) {
      const geometry = kit.plants?.geometryOf(model) ?? null;
      if (geometry === null) continue;
      instances(
        view,
        geometry,
        materials.instanced,
        list.length,
        `${model}-ombre`,
        (mesh, i) => {
          const item = list[i];
          if (item !== undefined) pose(mesh, i, item);
        },
        true,
      );
    }
  }
  yield;

  // Files de modules (haies, talus, rangs): un maillage par sorte, chaque file d'une seule pièce.
  const runs = kit.runs ?? null;
  if (runs !== null && kit.plants !== undefined && kit.plants !== null)
    for (const [sort, cells] of runs.inTile(kit.map, tile)) {
      const geometry = runGeometry(cells, kit.plants, relief, runs.sorts[sort]);
      if (geometry === null) continue;
      const mesh = new Mesh(view.tracker.track(geometry), materials.ground);
      mesh.name = `file-${sort}`;
      mesh.receiveShadow = true;
      view.add(mesh);
      yield;
    }

  // Lits de voie: un maillage par tuile, chaque voie d'une seule pièce.
  const beds = kit.beds ?? null;
  const plants = kit.plants ?? null;
  if (beds !== null && plants !== null) {
    const geometry = trackBedGeometry(
      beds,
      beds.inTile(tile),
      (model) => plants.geometryOf(model),
      (x, z) => relief?.heightAt(x, z) ?? 0,
      kit.field,
    );
    if (geometry !== null) {
      const mesh = new Mesh(view.tracker.track(geometry), materials.ground);
      mesh.name = 'lit-de-voie';
      mesh.receiveShadow = true;
      view.add(mesh);
      yield;
    }
  }

  if (shapes.pebble !== undefined && shapes.tuft !== undefined) {
    // Semis de petits volumes: ce qui ponctue le sol est un volume, pas un dessin à plat.
    const semis = tileSemis(kit.field, kit.map, tile, kit.settings, kit.keepOut ?? null);
    yield;
    if (relief !== null) {
      // Une touffe ou un caillou tiré dans une case ne pousse que là où sa nature se montre: pas
      // d'herbe sur un chemin dont le bord lissé a gagné sur le pré, ni l'inverse.
      const shown = (x: number, z: number): boolean =>
        relief.shownLookAt(x, z) === relief.lookAt(Math.floor(x), Math.floor(z));
      semis.pebbles = semis.pebbles.filter((p) => shown(p.x, p.z));
      semis.tufts = semis.tufts.filter((t) => shown(t.x, t.z));
      for (const pebble of semis.pebbles) pebble.y += relief.heightAt(pebble.x, pebble.z);
      yield;
      for (const tuft of semis.tufts) settle(relief, tuft);
      yield;
      // Les pierres de la berge rejoignent les cailloux: pas d'appel de dessin de plus.
      const banked = yield* bankStones(relief, tileRect(kit.map, tile), kit.keepOut ?? null);
      semis.pebbles.push(...banked);
      yield;
    }
    const stones = instances(
      view,
      shapes.pebble,
      materials.instanced,
      semis.pebbles.length,
      'cailloux',
      (mesh, i) => {
        const item = semis.pebbles[i];
        if (item === undefined) return;
        putBlob(mesh, i, item);
        // Chaque caillou tourne sur lui-même: quatre facettes ne font pas deux fois la même pierre.
        rotation.setFromAxisAngle(up, hash01(i, tile, 81) * Math.PI * 2);
        matrix.compose(
          position.set(item.x, item.y, item.z),
          rotation,
          scale.set(item.rx, item.ry, item.rz),
        );
        mesh.setMatrixAt(i, matrix);
      },
    );
    yield;
    const blades = instances(
      view,
      shapes.tuft,
      materials.instanced,
      semis.tufts.length,
      'touffes',
      (mesh, i) => {
        const item = semis.tufts[i];
        if (item !== undefined) putBox(mesh, i, item);
      },
    );
    for (const mesh of [stones, blades]) if (mesh !== null) mesh.userData.semis = true;
    yield;
  }

  for (const b of kit.models?.get(tile) ?? []) {
    // Posé au milieu de son emprise, rotation 0 (convention du manifeste des bâtiments).
    const mesh = new Mesh(b.geometry, materials.ground);
    mesh.name = b.id;
    mesh.position.set(b.rect.x + b.rect.w / 2, 0, b.rect.y + b.rect.h / 2);
    mesh.receiveShadow = true;
    if (b.inner !== undefined) mesh.userData[INK_INNER] = b.inner;
    if (b.hearth !== undefined) mesh.userData[INK_HEARTH] = b.hearth;
    view.add(mesh);
    view.buildingMeshes.set(b.id, mesh);
    const wallId = `${b.id}-murs`;
    view.models.set(wallId, new Fadable(mesh, modelGlow));
    view.occluders.push({
      id: wallId,
      min: { x: b.rect.x, y: 0, z: b.rect.y },
      max: { x: b.rect.x + b.rect.w, y: b.height, z: b.rect.y + b.rect.h },
    });
  }

  const buildings = kit.buildings.get(tile) ?? [];
  if (buildings.length > 0) {
    const walls = new GeometryBuilder();
    const glass = new GeometryBuilder();
    const roofs = new GeometryBuilder();
    walls.setInk(LAYER.wall);
    for (const b of buildings) {
      const wallId = `${b.id}-murs`;
      const roofId = `${b.id}-toit`;
      walls.begin(wallId);
      for (const box of b.walls) walls.box(box);
      walls.end();
      glass.begin(wallId);
      for (const box of b.glass) glass.box(box);
      glass.end();
      if (b.roof !== null) {
        roofs.begin(roofId);
        // Les rangs de tuiles courent le long du faîtage.
        roofs.setInk(LAYER.roof, b.roof.alongX ? 0 : SWAP);
        roofs.gable(b.roof);
        roofs.end();
        const o = kit.settings.building.overhang;
        view.occluders.push(
          {
            id: wallId,
            min: { x: b.rect.x, y: 0, z: b.rect.y },
            max: { x: b.rect.x + b.rect.w, y: b.wallHeight, z: b.rect.y + b.rect.h },
          },
          {
            id: roofId,
            min: { x: b.rect.x - o, y: b.wallHeight, z: b.rect.y - o },
            max: {
              x: b.rect.x + b.rect.w + o,
              y: b.wallHeight + b.roof.ridge,
              z: b.rect.y + b.rect.h + o,
            },
          },
        );
      }
    }
    const parts: [GeometryBuilder, Material, string][] = [
      [walls, materials.ground, 'murs'],
      [glass, materials.glass, 'vitres'],
      [roofs, materials.ground, 'toits'],
    ];
    for (const [builder, material, name] of parts) {
      const geometry = builder.build();
      if (geometry === null) continue;
      const fading = new FadingMesh(view.tracker.track(geometry), material, builder.ranges);
      fading.mesh.name = name;
      fading.mesh.receiveShadow = true;
      view.add(fading.mesh);
      view.fading.push(fading);
    }
  }
  return view;
}

/**
 * Modules d'une sorte de file dans une tuile, fusionnés en un maillage posé à l'origine du lieu:
 * le contour encré tire le numéro de pièce de l'origine du maillage, la même pour toutes les
 * tuiles, et chaque file garde le sien (`RunCell.piece`): aucun trait aux raccords, ni entre deux
 * modules ni d'une tuile à l'autre. Chaque sommet suit le relief du sol sous lui (hauteur
 * continue: deux modules voisins se rejoignent exactement); le pied s'enfonce de `bury`.
 */
function runGeometry(
  cells: readonly RunCell[],
  plants: TilePlants,
  relief: Relief | null,
  sort?: RunSort,
): BufferGeometry | null {
  const parts: BufferGeometry[] = [];
  const bury = relief?.settings.mesh.bury ?? 0;
  const across = sort?.scale?.across ?? 1;
  const tall = sort?.scale?.up ?? 1;
  const crest = sort?.crest;
  for (const cell of cells) {
    const source = plants.geometryOf(cell.model);
    if (source === null) continue;
    const part = source.clone();
    rotation.setFromAxisAngle(up, (cell.quarter * Math.PI) / 2);
    matrix.compose(
      position.set(cell.x + 0.5, 0, cell.y + 0.5),
      rotation,
      scale.set((cell.mirror ? -1 : 1) * across, tall, 1),
    );
    part.applyMatrix4(matrix);
    // Un miroir retourne les faces: on rend aux triangles leur sens, sinon l'envers se verrait.
    const index = part.index;
    if (cell.mirror && index !== null)
      for (let i = 0; i + 2 < index.count; i += 3) {
        const b = index.getX(i + 1);
        index.setX(i + 1, index.getX(i + 2));
        index.setX(i + 2, b);
      }
    const points = part.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const y = points.getY(i);
      const px = points.getX(i);
      const pz = points.getZ(i);
      // Ligne du dessus inégale: une fonction de la place, donc continue d'un module au suivant.
      const grown =
        crest === undefined ? y : y * (1 + crest.amount * valueNoise(px, pz, crest.span, 141));
      const ground = relief === null ? 0 : relief.heightAt(px, pz) - (y < 0.02 ? bury : 0);
      points.setY(i, grown + ground);
    }
    const ink = part.getAttribute('aInk');
    for (let i = 0; i < ink.count; i++) {
      // La classe de taille du module reste (hachures), le numéro devient celui de la file.
      const size = Math.floor(ink.getY(i) / 64);
      ink.setY(i, size * 64 + cell.piece);
    }
    parts.push(part);
  }
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Pierres de la berge d'une tuile: tirées dans les cases qui bordent l'eau et gardées si elles
 * tombent sur la pente de terre que le relief montre entre l'ourlet d'herbe et l'eau (la ligne
 * lissée, pas les cases). À demi enterrées; les plus basses trempent dans l'eau.
 */
function* bankStones(
  relief: Relief,
  rect: { x0: number; y0: number; x1: number; y1: number },
  keepOut: KeepOut | null,
): Generator<void, BlobItem[]> {
  const bank = relief.settings.bank;
  const level = relief.settings.water.level;
  const out: BlobItem[] = [];
  let laid = 0;
  const wet = (x: number, y: number): boolean => relief.lookAt(x, y)?.water === true;
  for (let y = rect.y0; y < rect.y1; y++) {
    for (let x = rect.x0; x < rect.x1; x++) {
      if (!relief.isSoft(x, y)) continue;
      const own = wet(x, y);
      // Case de berge: de l'eau d'un côté, de la terre de l'autre.
      if (
        own === wet(x - 1, y) &&
        own === wet(x + 1, y) &&
        own === wet(x, y - 1) &&
        own === wet(x, y + 1)
      )
        continue;
      const tries = Math.floor(bank.stones) + (hash01(x, y, 151) < bank.stones % 1 ? 1 : 0);
      for (let k = 0; k < tries; k++) {
        const px = x + hash01(x * 3 + k, y, 152);
        const pz = y + hash01(x, y * 3 + k, 153);
        const h = relief.heightAt(px, pz);
        // Sur la terre de la berge, ou dans l'eau jusqu'à 5 cm de fond.
        if (h < level - 0.05 || relief.waterDistance(px, pz) > bank.earth - 0.08) continue;
        if (keepOut?.free(px, pz, 0.05) === false) continue;
        const size =
          bank.stoneSize[0] + hash01(x + k, y, 154) ** 2 * (bank.stoneSize[1] - bank.stoneSize[0]);
        out.push({
          x: px,
          y: h + size * 0.12,
          z: pz,
          rx: size * (0.8 + hash01(x, y + k, 155) * 0.6),
          ry: size * (0.5 + hash01(x + k, y, 156) * 0.35),
          rz: size * (0.8 + hash01(x - k, y, 157) * 0.6),
          color: pick(bank.stoneColors, hash01(x, y + k * 3, 158)) ?? '#b9b2a0',
        });
      }
    }
    // La hauteur et la distance à l'eau se calculent pierre par pierre: une pause après chaque
    // rangée qui en a posé (une berge longe parfois toute la tuile).
    if (out.length > laid) {
      laid = out.length;
      yield;
    }
  }
  return out;
}

/** Ancien décor semé (rendu en aplats, ou modèles absents): un tronc et une boule par arbre. */
function trunksAndBlobs(kit: TileKit, view: TileView, decor: TileDecor): void {
  const { materials, shapes } = kit;
  const relief = kit.relief ?? null;
  instances(view, shapes.trunk, materials.instanced, decor.trees.length, 'troncs', (mesh, i) => {
    const tree = decor.trees[i];
    if (tree === undefined) return;
    rotation.identity();
    // Le tronc part d'un peu sous le sol: sur une pente, son pied ne laisse pas de jour.
    const sunk = relief === null ? 0 : relief.settings.mesh.bury;
    matrix.compose(
      position.set(tree.x, (tree.ground ?? 0) - sunk, tree.z),
      rotation,
      scale.set(
        tree.trunkRadius,
        tree.trunkHeight + tree.crownHeight * 0.3 + sunk,
        tree.trunkRadius,
      ),
    );
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color.set(kit.settings.decor.trunkColor));
  });
  // Houppiers d'abord (index = index de l'arbre), buissons ensuite.
  const crowns = instances(
    view,
    shapes.blob,
    materials.instanced,
    decor.trees.length + decor.bushes.length,
    'boules',
    (mesh, i) => {
      const tree = decor.trees[i];
      const item = tree !== undefined ? crownBlob(tree) : decor.bushes[i - decor.trees.length];
      if (item !== undefined) putBlob(mesh, i, item);
    },
  );
  for (const [i, tree] of decor.trees.entries()) {
    const blob = crownBlob(tree);
    if (crowns !== null)
      view.crownSlots.push({ mesh: crowns, slot: i, color: tree.color, geometry: shapes.blob });
    view.crownBoxes.push({
      id: String(i),
      min: { x: blob.x - blob.rx, y: blob.y - blob.ry, z: blob.z - blob.rz },
      max: { x: blob.x + blob.rx, y: blob.y + blob.ry, z: blob.z + blob.rz },
    });
  }
}

function pick<T>(list: readonly T[], t: number): T | undefined {
  return list[Math.min(list.length - 1, Math.floor(t * list.length))];
}

/**
 * Végétation semée en modèles livrés: pour chaque arbre et buisson du décor, une essence tirée de
 * sa place (`look.semis`), puis sa variante, son cap et sa taille (`variantOf`, `jitterOf`): la
 * même forme à chaque chargement de la tuile et chez les deux joueurs. Rangée par morceau de
 * tuile (`semis.chunk`) et par modèle. Loin du couloir de jeu (`semis.light.beyond`), un arbre prend
 * sa version allégée; l'ombre de tous est portée par cette version (`casters`, `shadowChunk`).
 * `null`: une essence manque au manifeste ou à la source (le moteur garde troncs et boules).
 */
function plantings(kit: TileKit, decor: TileDecor, tile: number): Plantings | null {
  const look = kit.look ?? HARVEST_LOOK;
  const manifest = kit.manifest ?? DECOR_MANIFEST;
  const { x0, y0 } = tileRect(kit.map, tile);
  const side = look.semis.chunk;
  const out: Plantings = { shown: new Map(), casters: new Map() };
  const light = look.semis.light;
  const chunkOf = (x: number, z: number, size: number): string =>
    `${String(Math.floor((x - x0) / size))}:${String(Math.floor((z - y0) / size))}`;
  const place = (
    choices: readonly string[],
    x: number,
    y: number,
    z: number,
    size: number,
    tree: number | null,
    away = 0,
    stump = false,
  ): boolean => {
    const essence = pick(choices, hash01(Math.floor(x * 10), Math.floor(z * 10), 41));
    if (essence === undefined || manifest.models[essence] === undefined) return false;
    const key = `semis:${String(Math.round(x * 100))}:${String(Math.round(z * 100))}`;
    const whole = variantOf(essence, key, manifest);
    if (kit.plants?.geometryOf(whole) === null) return false;
    // Une souche (nature à `trees.stumps`): l'état `stump` de l'essence, sans ombre ni houppier.
    const cut = stump
      ? (stateModel(whole, 'stump', manifest) ?? stateModel(essence, 'stump', manifest))
      : null;
    if (cut !== null && kit.plants?.geometryOf(cut) !== null) {
      const { yaw, scale } = jitterOf(essence, key, manifest);
      const shownKey = `${chunkOf(x, z, side)}|${cut}`;
      const group = out.shown.get(shownKey) ?? { model: cut, twinned: false, list: [] };
      group.list.push({ x, y, z, yaw, scale: scale * size, tree: null });
      out.shown.set(shownKey, group);
      return true;
    }
    // La version allégée de cette forme, si elle est livrée et chargée.
    const far = light === null ? null : stateModel(whole, light.state, manifest);
    const slim = far !== null && kit.plants?.geometryOf(far) !== null ? far : null;
    // Au fond du bois, la forme allégée de l'essence elle-même si une seule suffit (`variants`).
    const base =
      light === null || light.variants ? null : stateModel(essence, light.state, manifest);
    const deep = base !== null && kit.plants?.geometryOf(base) !== null ? base : slim;
    const model = deep !== null && light !== null && away > light.beyond ? deep : whole;
    // Qui porte son ombre: près du couloir, sa version allégée (un peu rétrécie sous l'arbre
    // entier); au fond du bois, la forme d'ombre de l'essence, sinon lui-même.
    const shadeState = light?.deepShadow ?? null;
    const shade = shadeState === null ? null : stateModel(essence, shadeState, manifest);
    const deepCaster = shade !== null && kit.plants?.geometryOf(shade) !== null ? shade : model;
    const caster = light?.shadow !== true ? null : model === whole ? slim : deepCaster;
    const { yaw, scale } = jitterOf(essence, key, manifest);
    const posed = { x, y, z, yaw, scale: scale * size, tree };
    const shownKey = `${chunkOf(x, z, side)}|${model}`;
    const group = out.shown.get(shownKey) ?? { model, twinned: caster !== null, list: [] };
    group.list.push(posed);
    out.shown.set(shownKey, group);
    if (caster !== null && light !== null) {
      const casterKey = `${chunkOf(x, z, light.shadowChunk)}|${caster}`;
      const twins = out.casters.get(casterKey) ?? { model: caster, list: [] };
      twins.list.push(
        model === whole ? { ...posed, scale: posed.scale * light.shadowShrink } : posed,
      );
      out.casters.set(casterKey, twins);
    }
    return true;
  };
  for (const [i, tree] of decor.trees.entries()) {
    // La taille tirée par le décor (0,75 à 1,35) reste, resserrée autour de celle du modèle.
    const size = 0.8 + ((tree.trunkHeight / 1.7 - 0.75) / 0.6) * 0.4;
    const stump = tree.stump === true;
    const placed = place(
      look.semis.trees,
      tree.x,
      tree.ground ?? 0,
      tree.z,
      size,
      i,
      tree.away ?? 0,
      stump,
    );
    if (!placed) return null;
  }
  for (const bush of decor.bushes) {
    // Le pied du buisson: le bas de sa boule (posée sur le sol, relief compris).
    const size = 0.8 + bush.rx * 0.6;
    if (!place(look.semis.bushes, bush.x, bush.y - bush.ry * 0.875, bush.z, size, null))
      return null;
  }
  return out;
}
