/**
 * Une tuile de 32 m d'un grand lieu (ADR 0022): sol par nature de terrain (berges et rails
 * compris) en un maillage, eau animée, décor instancié (une instance par boîte, tronc, houppier),
 * bâtiments en trois maillages fusionnés (murs, vitres et lampes, toits), chacun effaçable par
 * bâtiment; végétation semée fusionnée en un maillage (`semis.path`). Budget: 12 appels de dessin
 * par passe, appels réels au pilote (`budget.tileCalls`, `driverCalls`, contrôlé sur les vraies tuiles par `tests/rendu/budget-tuiles.test.ts`).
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
  type InterleavedBufferAttribute,
  type Material,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
} from 'three';
import type { MapDef } from '../../donnees/schemas/lieu';
import { KIND, LAYER, SWAP } from '../encre/couches';
import { INK_HEARTH, INK_INNER, type InkHearth, type InkInner } from '../encre/matiere';
import { SHADOW_ONLY } from '../encre/ombres';
import { Fadable } from '../fondu';
import type { HeightProfile, OccluderBox } from '../occultation';
import { ResourceTracker } from '../ressources';
import { FadingMesh, GeometryBuilder } from './geometrie';
import { drain, joinSteps, spansOf, spanSteps } from './etapes';
import { CITY_SETTINGS, PAINTED_KIND } from './reglages-immeubles';
import {
  DECOR_MANIFEST,
  type DecorManifest,
  jitterOf,
  stateModel,
  variantOf,
} from './decors-manifeste';
import type { KeepOut } from './emprises';
import type { RunCell, RunLayout } from './files';
import { builtRunSteps } from './files-construites';
import { type TrackBedLayout, trackBedSteps } from './lits-de-voie';
import type { RunSort } from './reglages-files';
import {
  HARVEST_LOOK,
  type HarvestLookSettings,
  type VegetationPath,
  vegetationPath,
} from './reglages-recoltes';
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
import { GROUND_ORDER } from '../table';
import { FusedBuilder, type FusedRange, showFused } from './fusion';
import {
  type Eye,
  needsCut,
  PassSorter,
  trianglesOf,
  trimBuilding,
  trimFused,
  trimSown,
} from './tri-exemplaires';
import { tileRect } from './tuiles';

export interface TileMaterials {
  readonly ground: Material;
  readonly water: Material;
  readonly instanced: Material;
  readonly glass: Material;
  /**
   * Façades peintes des immeubles de ville (ADR 0027), présent seulement dans un lieu qui en a et
   * dans le rendu encré. Absent: les lots de façade passent dans les murs, d'une seule teinte.
   */
  readonly facade?: Material;
  /**
   * Végétation en `BatchedMesh` (chemin `lot`): un matériau à elle, même programme, pour que
   * Three.js ne recalcule pas le programme à chaque alternance avec les maillages instanciés
   * (revue de code du 2026-12-05, I2). Absent: `instanced`.
   */
  readonly batched?: Material;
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
  /** Vrai en hiver, relu à chaque image: les arbres semés montrent leurs branches nues. */
  winter?(): boolean;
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
  /** Caméra de la vue: la végétation fusionnée ne dessine que ses exemplaires vus. Absent: tout. */
  readonly eye?: Eye;
}

/** État d'une tuile avant sa végétation (`TileView.mark`). */
interface TileMark {
  readonly children: number;
  readonly instanced: number;
  readonly batched: number;
  readonly triangles: number;
  readonly calls: number;
  readonly shadowTriangles: number;
  readonly shadowCalls: number;
}

/** Végétation semée d'une tuile: ce qui se dessine, et ce qui en porte l'ombre sans se dessiner. */
interface Plantings {
  readonly shown: Map<string, { model: string; twinned: boolean; list: Planting[] }>;
  readonly casters: Map<string, { model: string; list: Planting[] }>;
}

const hiddenPose = new Matrix4().makeScale(0, 0, 0);

/**
 * Un exemplaire semé dans son maillage, quel que soit le chemin (`VegetationPath`): il se cache
 * (houppier effacé devant le joueur, sa copie transparente le remplace) et se remontre sans rien
 * reconstruire. Un arbre abattu est retiré pour de bon: plus rien ne le remontre.
 */
export abstract class PlantSlot {
  private gone = false;

  get removed(): boolean {
    return this.gone;
  }

  show(shown: boolean): void {
    if (!this.gone) this.apply(shown);
  }

  remove(): void {
    this.apply(false);
    this.gone = true;
  }

  /** Montré dans son maillage (contrôle). */
  abstract get shown(): boolean;
  protected abstract apply(shown: boolean): void;
}

/** Instance d'un `InstancedMesh`: cachée par une pose d'échelle nulle. */
class InstanceSlot extends PlantSlot {
  constructor(
    readonly mesh: InstancedMesh,
    readonly slot: number,
    private readonly pose: Matrix4,
  ) {
    super();
  }

  get shown(): boolean {
    this.mesh.getMatrixAt(this.slot, matrix);
    return matrix.determinant() !== 0;
  }

  protected apply(shown: boolean): void {
    this.mesh.setMatrixAt(this.slot, shown ? this.pose : hiddenPose);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Exemplaire d'un `BatchedMesh`: retiré de la liste de dessin (revue de code, M1). */
class BatchSlot extends PlantSlot {
  constructor(
    readonly mesh: BatchedMesh,
    readonly slot: number,
  ) {
    super();
  }

  get shown(): boolean {
    return this.mesh.getVisibleAt(this.slot);
  }

  protected apply(shown: boolean): void {
    this.mesh.setVisibleAt(this.slot, shown);
  }
}

/**
 * Exemplaire d'une végétation fusionnée: sa plage de sommets. L'échelle de sa pose (`aPoseScale`)
 * passe en négatif, le nuanceur jette alors ses sommets hors du champ; seule sa plage est renvoyée
 * au processeur graphique (quelques centaines de nombres).
 */
class FusedSlot extends PlantSlot {
  readonly start: number;
  readonly count: number;

  constructor(private readonly range: FusedRange) {
    super();
    this.start = range.start;
    this.count = range.count;
  }

  get shown(): boolean {
    return this.range.flags.getX(this.start) > 0;
  }

  protected apply(shown: boolean): void {
    showFused(this.range, shown);
  }
}

/** L'exemplaire qui montre un arbre (son houppier s'efface devant le joueur). */
export interface CrownSlot {
  readonly slot: PlantSlot;
  /** Pose de l'exemplaire dans le lieu (la copie effacée la prend). */
  readonly pose: Matrix4;
  /** Teinte de la copie effacée (blanc: les couleurs du modèle). */
  readonly color: string;
  /** Géométrie de l'exemplaire seul (le modèle posé, pas le maillage qui réunit la tuile). */
  readonly geometry: BufferGeometry;
}

/** Appels réels au pilote d'une tuile, par passe (un dessin multiple de N exemplaires en vaut N). */
export interface DriverCalls {
  readonly main: number;
  readonly shadow: number;
}

const matrix = new Matrix4();
const position = new Vector3();
const rotation = new Quaternion();
const scale = new Vector3();
const up = new Vector3(0, 1, 0);
const color = new Color();
const corner = [new Color(), new Color(), new Color(), new Color()];
/** Teinte d'un lot de façade (réutilisée: rien à allouer par lot). */
const tint = new Color();

/** Un bâtiment livré posé dans une tuile: sa géométrie reste à la source des bâtiments. */
export interface ModeledBuilding {
  readonly id: string;
  /** Géométrie de l'état montré: le lieu la remplace quand l'histoire change l'état (`setBuildingStates`). */
  geometry: BufferGeometry;
  /** Son sol (m): 0, ou l'altitude de sa porte dans un lieu en étages. Son toit est à `base + height`. */
  readonly base: number;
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
  /** Végétation en `BatchedMesh` (chemin `lot`): ce qui se montre, puis ce qui porte les ombres. */
  readonly batched: BatchedMesh[] = [];
  readonly fading: FadingMesh[] = [];
  /** Bâtiments livrés de la tuile, effaçables d'un bloc (par l'identifiant de leurs murs). */
  readonly models = new Map<string, Fadable>();
  /** Maillage de chaque bâtiment livré, par identifiant: sa géométrie suit l'état montré. */
  readonly buildingMeshes = new Map<string, Mesh>();
  readonly occluders: OccluderBox[] = [];
  /**
   * Immeubles de ville: partie qui s'efface avec chaque partie effaçable (murs et toit, l'un
   * avec l'autre), et partie des souches de chaque toit (`<id>-souches`).
   */
  readonly linkedParts = new Map<string, string>();
  readonly roofStacks = new Map<string, string>();
  /** Boîtes des houppiers (même index que `trees`). */
  readonly crownBoxes: (OccluderBox | undefined)[] = [];
  /** Arbres semés, et l'instance qui montre chacun (même index), pour les effacer devant le joueur. */
  trees: readonly TreeItem[] = [];
  readonly crownSlots: CrownSlot[] = [];
  /** L'exemplaire qui porte l'ombre de chaque arbre quand ce n'est pas lui-même (même index). */
  readonly shadowSlots: PlantSlot[] = [];
  /** Chemin suivi par la végétation de cette tuile (`null`: pas de modèles semés). */
  path: VegetationPath | null = null;
  /** Erreur qui a privé la tuile de sa végétation (elle est montrée sans), `null` sinon. */
  plantError: string | null = null;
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
    this.count(mesh, trianglesOf(geometry) * instances, shadowOnly);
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

  /**
   * Retire un arbre semé abattu (index dans `trees`): son exemplaire et celui qui porte son ombre
   * disparaissent sans reconstruire la tuile, et son houppier ne s'efface plus. Faux s'il n'y a
   * pas d'arbre à cet index ou s'il est déjà retiré.
   */
  removeTree(index: number): boolean {
    const crown = this.crownSlots[index];
    if (crown === undefined || crown.slot.removed) return false;
    crown.slot.remove();
    this.shadowSlots[index]?.remove();
    // Sa boîte ne cache plus rien: le fondu ne le cherche plus.
    this.crownBoxes[index] = undefined;
    return true;
  }

  /**
   * Appels réels au pilote, par passe, pour la tuile entière construite (sans le test de champ):
   * un `BatchedMesh` en vaut autant que d'exemplaires montrés, car Direct3D 11 n'a pas de dessin
   * multiple (ANGLE et Three.js le déroulent en une boucle d'appels), un maillage à groupes autant
   * que de groupes, tout autre maillage un.
   */
  driverCalls(): DriverCalls {
    let main = 0;
    let shadow = 0;
    for (const child of this.group.children) {
      const object = child instanceof PassSorter ? child.children[0] : child;
      if ((object as Partial<Mesh> | undefined)?.isMesh !== true) continue;
      const mesh = object as Mesh;
      let calls = 1;
      if (mesh instanceof BatchedMesh) {
        calls = 0;
        for (let i = 0; i < mesh.instanceCount; i++) if (mesh.getVisibleAt(i)) calls += 1;
      } else if (Array.isArray(mesh.material)) calls = Math.max(1, mesh.geometry.groups.length);
      if (mesh.userData[SHADOW_ONLY] === true) shadow += calls;
      else main += calls;
    }
    return { main, shadow };
  }

  /** Repère avant la végétation: si elle échoue, la tuile revient à cet état (`rollback`). */
  mark(): TileMark {
    return {
      children: this.group.children.length,
      instanced: this.instanced.length,
      batched: this.batched.length,
      triangles: this.triangles,
      calls: this.calls,
      shadowTriangles: this.shadowTriangles,
      shadowCalls: this.shadowCalls,
    };
  }

  /** Retire tout ce qui a été ajouté depuis `mark` (maillages, tampons, exemplaires, compteurs). */
  rollback(mark: TileMark): void {
    for (const object of this.group.children.slice(mark.children)) {
      object.removeFromParent();
      if (object instanceof BatchedMesh || object instanceof InstancedMesh) object.dispose();
      else if (object instanceof Mesh && object.userData.fused === true)
        this.tracker.release(object.geometry as BufferGeometry);
    }
    this.instanced.length = mark.instanced;
    this.batched.length = mark.batched;
    this.crownSlots.length = 0;
    this.crownBoxes.length = 0;
    this.shadowSlots.length = 0;
    this.triangles = mark.triangles;
    this.calls = mark.calls;
    this.shadowTriangles = mark.shadowTriangles;
    this.shadowCalls = mark.shadowCalls;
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
    // Un maillage regroupé a sa propre copie des modèles: elle part avec lui. Une végétation
    // fusionnée a sa géométrie suivie par le `tracker`.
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
/**
 * Relevé des hauteurs d'un repère de ville (tour, kiosque) fait de boîtes droites: une tour
 * sur son socle ne cache que là où passe son fût, pas toute son emprise jusqu'à la corniche.
 * Cases de 0,5 m; chaque boîte grossie d'une case (la marge de l'occultation, que le relevé
 * n'ajoute pas de lui-même).
 */
export function boxesProfile(
  boxes: readonly BoxItem[],
  rect: { x: number; y: number; w: number; h: number },
  cell = 0.5,
): HeightProfile {
  const x0 = rect.x - cell;
  const z0 = rect.y - cell;
  const columns = Math.ceil(rect.w / cell) + 2;
  const rows = Math.ceil(rect.h / cell) + 2;
  const tops = new Float32Array(columns * rows).fill(Number.NEGATIVE_INFINITY);
  for (const box of boxes) {
    const top = box.base + box.h;
    const i0 = Math.max(0, Math.floor((box.x - box.w / 2 - x0) / cell) - 1);
    const i1 = Math.min(columns - 1, Math.floor((box.x + box.w / 2 - x0) / cell) + 1);
    const j0 = Math.max(0, Math.floor((box.z - box.d / 2 - z0) / cell) - 1);
    const j1 = Math.min(rows - 1, Math.floor((box.z + box.d / 2 - z0) / cell) + 1);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * columns + i;
        tops[k] = Math.max(tops[k] ?? Number.NEGATIVE_INFINITY, top);
      }
  }
  return { x0, z0, cell, columns, rows, tops };
}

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
      while (end < x1 && (relief?.base ?? null) === null && covered(end, y) && !near(end, y)) end++;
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
  const sheet = builder.build();
  // Un ruisseau descend avec son lit.
  if (sheet !== null) relief?.base?.lift(sheet);
  return sheet;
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

/** Boîte du houppier d'un arbre semé: la largeur réelle du modèle tel qu'il est posé. */
function crownBox(
  manifest: DecorManifest,
  model: string,
  item: Planting,
  tree: number,
): OccluderBox {
  const size = manifest.models[model]?.size;
  const half = (Math.max(size?.w ?? 2, size?.d ?? 2) * item.scale) / 2;
  return {
    id: String(tree),
    min: { x: item.x - half, y: item.y, z: item.z - half },
    max: { x: item.x + half, y: item.y + (size?.h ?? 4) * item.scale, z: item.z + half },
  };
}

/**
 * Attributs de la végétation regroupée ou fusionnée: ceux des modèles livrés (`decors.ts`), en
 * flottants. Un modèle exporté autrement y est ramené (`plantForm`).
 */
const PLANT_LAYOUT: readonly (readonly [name: string, size: number, fill: number])[] = [
  ['position', 3, 0],
  ['normal', 3, 0],
  // Sans couleur de sommet: blanc, la teinte vient du matériau (comme la couleur par défaut).
  ['color', 3, 1],
  // Sans nombres d'encre: zéro, la pièce se tire de la taille (comme une forme unité).
  ['aInk', 4, 0],
];

const plantForms = new WeakMap<BufferGeometry, BufferGeometry>();

function conforms(geometry: BufferGeometry): boolean {
  if (geometry.index === null) return false;
  if (Object.keys(geometry.attributes).length !== PLANT_LAYOUT.length) return false;
  return PLANT_LAYOUT.every(([name, size]) => {
    const attribute = geometry.attributes[name];
    return (
      attribute instanceof BufferAttribute &&
      attribute.itemSize === size &&
      !attribute.normalized &&
      attribute.array instanceof Float32Array
    );
  });
}

/**
 * Un modèle semé dans la disposition commune (`PLANT_LAYOUT`, indexé): un arbre exporté avec des
 * UV, des couleurs sur quatre nombres ou en entiers, sans normales ou sans index se regroupe et se
 * fusionne avec les autres au lieu de faire échouer la tuile (revue de code du 2026-12-05, I3).
 * Les attributs en trop sont laissés. Un modèle déjà conforme est rendu tel quel.
 */
export function plantForm(source: BufferGeometry, model: string): BufferGeometry {
  if (conforms(source)) return source;
  const known = plantForms.get(source);
  if (known !== undefined) return known;
  const points: BufferAttribute | InterleavedBufferAttribute | undefined =
    source.attributes.position;
  if (points === undefined || points.itemSize < 3)
    throw new Error(`modèle semé « ${model} »: pas de positions en trois nombres`);
  const count = points.count;
  const out = new BufferGeometry();
  for (const [name, size, fill] of PLANT_LAYOUT) {
    const from: BufferAttribute | InterleavedBufferAttribute | undefined = source.attributes[name];
    if (name === 'normal' && from === undefined) continue;
    const array = new Float32Array(count * size);
    for (let i = 0; i < count; i++)
      for (let k = 0; k < size; k++)
        array[i * size + k] =
          from !== undefined && k < from.itemSize ? from.getComponent(i, k) : fill;
    out.setAttribute(name, new BufferAttribute(array, size));
  }
  const index = source.index;
  if (index !== null) {
    const kept = new Uint32Array(index.count);
    for (let i = 0; i < index.count; i++) kept[i] = index.getX(i);
    out.setIndex(new BufferAttribute(kept, 1));
  } else {
    if (count % 3 !== 0)
      throw new Error(
        `modèle semé « ${model} »: ${String(count)} sommets sans index, pas des triangles`,
      );
    out.setIndex(
      new BufferAttribute(
        Uint32Array.from({ length: count }, (_, i) => i),
        1,
      ),
    );
  }
  if (out.attributes.normal === undefined) {
    out.computeVertexNormals();
  }
  out.userData = { ...source.userData };
  out.computeBoundingBox();
  out.computeBoundingSphere();
  plantForms.set(source, out);
  return out;
}

const compactForms = new WeakMap<BufferGeometry, BufferGeometry>();

/**
 * La même forme sans les sommets qu'aucun triangle ne garde (après `visibleFaces`): la végétation
 * fusionnée recopie chaque sommet par exemplaire, inutile d'y porter ceux qu'on ne dessine pas.
 */
function compactForm(geometry: BufferGeometry): BufferGeometry {
  const known = compactForms.get(geometry);
  if (known !== undefined) return known;
  const index = geometry.index;
  const count = geometry.getAttribute('position').count;
  if (index === null) return geometry;
  const remap = new Int32Array(count).fill(-1);
  let kept = 0;
  for (let i = 0; i < index.count; i++) {
    const v = index.getX(i);
    if (remap[v] === -1) remap[v] = kept++;
  }
  let out = geometry;
  if (kept < count) {
    out = new BufferGeometry();
    for (const [name, size] of PLANT_LAYOUT) {
      const from = geometry.getAttribute(name);
      const array = new Float32Array(kept * size);
      for (let v = 0; v < count; v++) {
        const to = remap[v] ?? -1;
        if (to < 0) continue;
        for (let k = 0; k < size; k++) array[to * size + k] = from.getComponent(v, k);
      }
      out.setAttribute(name, new BufferAttribute(array, size));
    }
    const faces = new Uint32Array(index.count);
    for (let i = 0; i < index.count; i++) faces[i] = remap[index.getX(i)] ?? 0;
    out.setIndex(new BufferAttribute(faces, 1));
    out.userData = { ...geometry.userData };
    out.computeBoundingBox();
    out.computeBoundingSphere();
  }
  compactForms.set(geometry, out);
  return out;
}

/** Un exemplaire semé, sa forme prête et le modèle qu'il montre. */
interface PlantEntry {
  readonly geometry: BufferGeometry;
  readonly model: string;
  readonly item: Planting;
}

/**
 * Végétation d'une tuile en deux listes (chemins `fusion` et `lot`): tout ce qui se montre (faces
 * cachées retirées, aucune ombre portée), et tout ce qui porte les ombres sans se dessiner (les
 * versions allégées des arbres, et les souches et buissons dans leur forme entière).
 */
function* plantEntries(
  kit: TileKit,
  planted: Plantings,
  compact: boolean,
): Generator<void, { shown: PlantEntry[]; cast: PlantEntry[] }> {
  const pitch = (kit.look ?? HARVEST_LOOK).semis.minPitchDeg ?? null;
  const shown: PlantEntry[] = [];
  const cast: PlantEntry[] = [];
  for (const { model, twinned, list } of planted.shown.values()) {
    const source = kit.plants?.geometryOf(model) ?? null;
    if (source === null) continue;
    const whole = plantForm(source, model);
    const faces = visibleFaces(whole, pitch);
    const geometry = compact ? compactForm(faces) : faces;
    // La première fois, retirer les faces cachées d'un modèle prend du temps.
    yield;
    for (const item of list) {
      shown.push({ geometry, model, item });
      // Sans version allégée pour la porter, la forme entière porte son ombre elle-même.
      if (!twinned) cast.push({ geometry: whole, model, item });
    }
  }
  for (const { model, list } of planted.casters.values()) {
    const source = kit.plants?.geometryOf(model) ?? null;
    if (source === null) continue;
    const geometry = plantForm(source, model);
    for (const item of list) cast.push({ geometry, model, item });
  }
  return { shown, cast };
}

/**
 * Végétation d'une tuile fusionnée (chemin `fusion`): un maillage pour tout ce qui se montre, un
 * autre, jamais dessiné, pour toutes les ombres. Un seul `drawElements` chacun, quel que soit le
 * pilote. Chaque houppier garde sa plage de sommets, effaçable sans reconstruire.
 */
function* fusePlantings(kit: TileKit, view: TileView, planted: Plantings): Generator<void, void> {
  const manifest = kit.manifest ?? DECOR_MANIFEST;
  const { shown, cast } = yield* plantEntries(kit, planted, true);
  const material = kit.materials.instanced;
  const { eye } = kit;
  const visible = yield* fuse(view, shown, material, 'vegetation', false, eye, (slot, entry) => {
    const tree = entry.item.tree;
    if (tree !== null) putCrown(view, manifest, tree, entry, slot);
  });
  // L'ombre est portée par l'autre maillage: celui-ci n'en porte jamais.
  if (visible !== null) visible.userData.shadowTwin = true;
  yield;
  yield* fuse(view, cast, material, 'vegetation-ombre', true, eye, (slot, entry) => {
    if (entry.item.tree !== null) view.shadowSlots[entry.item.tree] = slot;
  });
}

/** Le houppier d'un arbre: sa place dans le maillage, et la boîte qui cache un joueur. */
function putCrown(
  view: TileView,
  manifest: DecorManifest,
  tree: number,
  entry: PlantEntry,
  slot: CrownSlot['slot'],
): void {
  view.crownSlots[tree] = {
    slot,
    pose: posePlanting(entry.item).clone(),
    color: '#ffffff',
    geometry: entry.geometry,
  };
  view.crownBoxes[tree] = crownBox(manifest, entry.model, entry.item, tree);
}

/** Exemplaires recopiés entre deux pauses de la construction. */
const FUSED_PER_STEP = 32;

/**
 * Un maillage fusionné: chaque exemplaire recopié à sa place (positions et normales posées), avec
 * sa pose sur chaque sommet (`aPose`: pied, cap décalé de `FUSED_TURN`; `aPoseScale`: échelle).
 * Le nuanceur en tire ce qu'une instance tire de sa matrice: vent, numéro de contour, hauteur au
 * pied; une échelle négative cache l'exemplaire.
 */
function* fuse(
  view: TileView,
  entries: readonly PlantEntry[],
  material: Material,
  name: string,
  shadowOnly: boolean,
  eye: Eye | undefined,
  each: (slot: FusedSlot, entry: PlantEntry) => void,
): Generator<void, Mesh | null> {
  if (entries.length === 0) return null;
  const builder = new FusedBuilder(entries.map((entry) => entry.geometry));
  for (const [n, entry] of entries.entries()) {
    each(new FusedSlot(builder.add(entry.geometry, entry.item)), entry);
    if ((n + 1) % FUSED_PER_STEP === 0) yield;
  }
  yield;
  const geometry = yield* builder.steps();
  const mesh = new Mesh(view.tracker.track(geometry), material);
  mesh.name = name;
  mesh.userData.fused = true;
  mesh.receiveShadow = true;
  // L'ombre des arbres sert aussi à la carte d'abri, qui la veut entière.
  if (eye !== undefined)
    trimFused(mesh, builder.pieces, eye, {
      view: !shadowOnly,
      sun: shadowOnly,
      others: shadowOnly,
    });
  view.count(mesh, builder.triangles, shadowOnly);
  return mesh;
}

/**
 * Végétation d'une tuile regroupée (chemin `lot`): les mêmes deux listes que la fusion, chacune
 * en un `BatchedMesh` (chaque exemplaire hors du champ écarté, les autres triés d'avant en arrière).
 * Gardée pour la mesure sur le PC (bascule F9).
 */
function batchPlantings(kit: TileKit, view: TileView, planted: Plantings): void {
  const manifest = kit.manifest ?? DECOR_MANIFEST;
  const material = kit.materials.batched ?? kit.materials.instanced;
  const { shown, cast } = drain(plantEntries(kit, planted, false));
  const visible = batchOf(view, shown, material, 'vegetation', false, (mesh, id, entry) => {
    const tree = entry.item.tree;
    if (tree !== null) putCrown(view, manifest, tree, entry, new BatchSlot(mesh, id));
  });
  if (visible !== null) visible.userData.shadowTwin = true;
  batchOf(view, cast, material, 'vegetation-ombre', true, (mesh, id, entry) => {
    if (entry.item.tree !== null) view.shadowSlots[entry.item.tree] = new BatchSlot(mesh, id);
  });
}

/** Un maillage regroupé: chaque géométrie distincte une fois, un exemplaire par place. */
function batchOf(
  view: TileView,
  entries: readonly PlantEntry[],
  material: Material,
  name: string,
  shadowOnly: boolean,
  each: (mesh: BatchedMesh, id: number, entry: PlantEntry) => void,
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
    triangles += trianglesOf(entry.geometry);
    each(mesh, id, entry);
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

/**
 * Arbres et buissons semés de la tuile, par le chemin du moment (`vegetationPath`); sans modèles
 * livrés, troncs et boules.
 */
function* vegetation(
  kit: TileKit,
  view: TileView,
  decor: TileDecor,
  tile: number,
): Generator<void, void> {
  const planted =
    kit.plants === undefined || kit.plants === null ? null : plantings(kit, decor, tile);
  yield;
  if (planted === null) {
    trunksAndBlobs(kit, view, decor);
    return;
  }
  const path = vegetationPath(kit.look ?? HARVEST_LOOK);
  view.path = path;
  if (path === 'fusion') yield* fusePlantings(kit, view, planted);
  else if (path === 'lot') batchPlantings(kit, view, planted);
  else yield* instancePlantings(kit, view, planted);
}

/**
 * Végétation instanciée (chemin `instances`): un maillage par modèle tiré et par morceau de tuile,
 * un appel de dessin par forme quel que soit le nombre; un morceau hors du champ n'est pas dessiné.
 */
function* instancePlantings(
  kit: TileKit,
  view: TileView,
  planted: Plantings,
): Generator<void, void> {
  const manifest = kit.manifest ?? DECOR_MANIFEST;
  const pose = (mesh: InstancedMesh, i: number, item: Planting): void => {
    mesh.setMatrixAt(i, posePlanting(item));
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
      kit.materials.instanced,
      list.length,
      model,
      (mesh, i) => {
        const item = list[i];
        if (item === undefined) return;
        pose(mesh, i, item);
        if (item.tree === null) return;
        const placed = posePlanting(item).clone();
        view.crownSlots[item.tree] = {
          slot: new InstanceSlot(mesh, i, placed),
          pose: placed,
          color: '#ffffff',
          geometry,
        };
        view.crownBoxes[item.tree] = crownBox(manifest, model, item, item.tree);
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
      kit.materials.instanced,
      list.length,
      `${model}-ombre`,
      (mesh, i) => {
        const item = list[i];
        if (item === undefined) return;
        pose(mesh, i, item);
        if (item.tree !== null)
          view.shadowSlots[item.tree] = new InstanceSlot(mesh, i, posePlanting(item).clone());
      },
      true,
    );
  }
}

/**
 * Construit la tuile par étapes: chaque `yield` rend la main au moteur (budget par image).
 * Abandonnée en route (`return`) ou en panne, elle libère ce qu'elle avait déjà fait.
 */
export function* buildTile(kit: TileKit, tile: number): Generator<void, TileView> {
  const view = new TileView(tile);
  let done = false;
  try {
    yield* tileSteps(kit, view, tile);
    done = true;
    return view;
  } finally {
    if (!done) view.dispose();
  }
}

/**
 * Dallages, ballast et files (haies, murs, grilles): seuls partent les morceaux que la vue montre, ou dont l'ombre y tombe
 * (`sun`), comme pour les arbres. Le maillage reste un seul appel et garde son ordre.
 */
function* trimGround(kit: TileKit, mesh: Mesh, sun: boolean, rigid = false): Generator<void, void> {
  if (kit.eye === undefined) return;
  yield;
  const pieces = yield* spanSteps(mesh.geometry);
  mesh.userData.fused = true;
  trimFused(mesh, pieces, kit.eye, { view: true, sun, others: true, rigid });
}

/** Ajoute à la tuile un maillage fusionné (files, lits de voie, étages), réduit à ce qui se voit. */
function* addFused(
  kit: TileKit,
  view: TileView,
  geometry: BufferGeometry,
  name: string,
): Generator<void, void> {
  const mesh = new Mesh(view.tracker.track(geometry), kit.materials.ground);
  mesh.name = name;
  mesh.receiveShadow = true;
  view.add(mesh);
  yield* trimGround(kit, mesh, true);
}

function* tileSteps(kit: TileKit, view: TileView, tile: number): Generator<void, void> {
  const { materials, shapes } = kit;

  const relief = kit.relief ?? null;
  // `shadeless`: le sol en relief ne porte pas d'ombre (`TileView.add`).
  const layGround = (geometry: BufferGeometry, shadeless: boolean): Mesh => {
    const mesh = new Mesh(view.tracker.track(geometry), materials.ground);
    mesh.name = 'sol';
    mesh.renderOrder = GROUND_ORDER.tiles;
    mesh.receiveShadow = true;
    mesh.userData.ground = shadeless;
    view.add(mesh);
    return mesh;
  };
  if (relief === null) {
    const flat = groundOf(kit, tile);
    if (flat !== null) {
      layGround(flat, false);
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
        const mesh = layGround(shaped, true);
        yield* trimGround(kit, mesh, false, true);
      }
    const parts = relief.base?.parts(new GeometryBuilder(), color, tileRect(kit.map, tile)) ?? null;
    if (parts !== null) {
      yield* addFused(kit, view, parts, 'etages');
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
  const mark = view.mark();
  try {
    yield* vegetation(kit, view, decor, tile);
  } catch (error) {
    // Un modèle semé illisible ne prive pas la tuile du reste: elle est montrée sans végétation.
    view.rollback(mark);
    view.plantError = error instanceof Error ? error.message : String(error);
    // eslint-disable-next-line no-console -- vraie panne, relevée par le carnet du SDK
    console.error(
      `Tuile ${String(tile)}: végétation non construite, tuile montrée sans elle. ${view.plantError}`,
    );
  }
  yield;

  // Files de modules (haies, talus, rangs): un maillage par sorte, chaque file d'une seule pièce.
  const runs = kit.runs ?? null;
  if (runs !== null && kit.plants !== undefined && kit.plants !== null)
    for (const [sort, cells] of runs.inTile(kit.map, tile)) {
      const built = runs.sorts[sort]?.built;
      const geometry =
        built === undefined
          ? yield* runSteps(cells, kit.plants, relief, runs.sorts[sort])
          : yield* builtRunSteps(cells, runs, built, relief);
      if (geometry === null) continue;
      yield* addFused(kit, view, geometry, `file-${sort}`);
      yield;
    }

  // Lits de voie: un maillage par tuile, chaque voie d'une seule pièce.
  const beds = kit.beds ?? null;
  const plants = kit.plants ?? null;
  if (beds !== null && plants !== null) {
    const geometry = yield* trackBedSteps(
      beds,
      beds.inTile(tile),
      (model) => plants.geometryOf(model),
      (x, z) => relief?.heightAt(x, z) ?? 0,
      kit.field,
    );
    if (geometry !== null) {
      yield* addFused(kit, view, geometry, 'lit-de-voie');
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
        relief.shownLookAt(x, z) === relief.lookAt(Math.floor(x), Math.floor(z)) &&
        relief.base?.walled(x, z) !== true;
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
    for (const mesh of [stones, blades]) {
      if (mesh === null) continue;
      mesh.userData.semis = true;
      if (kit.eye !== undefined) trimSown(mesh, kit.eye);
    }
    yield;
  }

  for (const b of kit.models?.get(tile) ?? []) {
    // Posé au milieu de son emprise, rotation 0 (convention du manifeste des bâtiments).
    const mesh = new Mesh(b.geometry, materials.ground);
    mesh.name = b.id;
    mesh.position.set(b.rect.x + b.rect.w / 2, b.base, b.rect.y + b.rect.h / 2);
    mesh.receiveShadow = true;
    if (b.inner !== undefined) mesh.userData[INK_INNER] = b.inner;
    if (b.hearth !== undefined) mesh.userData[INK_HEARTH] = b.hearth;
    view.add(mesh);
    view.buildingMeshes.set(b.id, mesh);
    if (kit.eye !== undefined) {
      yield;
      // Une église entière se coupait d'une traite, au-delà du temps d'une image (JI04).
      const cut = needsCut(b.geometry) ? yield* spanSteps(b.geometry) : null;
      trimBuilding(mesh, kit.eye, spansOf, cut);
    }
    const wallId = `${b.id}-murs`;
    view.models.set(wallId, new Fadable(mesh, modelGlow));
    view.occluders.push({
      id: wallId,
      min: { x: b.rect.x, y: 0, z: b.rect.y },
      max: { x: b.rect.x + b.rect.w, y: b.base + b.height, z: b.rect.y + b.rect.h },
    });
  }

  const buildings = kit.buildings.get(tile) ?? [];
  if (buildings.length > 0) {
    const walls = new GeometryBuilder();
    const glass = new GeometryBuilder();
    const roofs = new GeometryBuilder();
    const painted = materials.facade === undefined ? null : new GeometryBuilder(true);
    walls.setInk(LAYER.wall);
    painted?.setInk(LAYER.wall);
    for (const b of buildings) {
      // Un immeuble par étape: une tuile de ville en porte quatre ou cinq.
      yield;
      const wallId = `${b.id}-murs`;
      const roofId = `${b.id}-toit`;
      walls.begin(wallId);
      for (const box of b.walls) walls.box(box);
      // Sans atlas (ancien rendu), un lot de façade est un pan de mur d'une teinte.
      const quads = [...(b.facades ?? []), ...(b.plates ?? [])];
      if (painted === null) for (const quad of quads) walls.facade(quad, tint.set(quad.color));
      walls.end();
      if (painted !== null && b.facades !== undefined) {
        painted.begin(wallId);
        for (const quad of quads) painted.facade(quad, tint.set(quad.color));
        painted.end();
      }
      glass.begin(wallId);
      for (const box of b.glass) glass.box(box);
      glass.end();
      if (b.roof !== null) {
        const roof = b.roof;
        // Zinc et gravillon: peints par le programme des façades quand il est là.
        const target = roof.paint !== undefined && painted !== null ? painted : roofs;
        target.begin(roofId);
        // Les rangs de tuiles courent le long du faîtage.
        target.setInk(
          LAYER[target === painted ? 'roof' : (roof.layer ?? 'roof')],
          roof.alongX !== (roof.across === true) ? 0 : SWAP,
        );
        // Sans le programme des façades, la même forme sans peinture (couche du toit seule).
        const { paint, ...bare } = roof;
        const shapeOf = target === painted && paint !== undefined ? { ...bare, paint } : bare;
        if (roof.form === 'hip') target.hip(shapeOf);
        else if (roof.form === 'flat') target.flat(shapeOf);
        else target.gable(roof);
        // Souches, faîtage, édicule: dans la partie du toit (ils s'effacent avec lui). Sur un
        // immeuble de ville, une partie à eux (`<id>-souches`): effacés, ils disparaissent tout
        // à fait au lieu de laisser un fantôme posé sur le fantôme du toit (`roofPartsOf`).
        const onRoof = b.roofBoxes ?? [];
        const stackId = b.facades !== undefined ? `${b.id}-souches` : roofId;
        if (target === roofs) {
          if (stackId !== roofId) {
            roofs.end();
            roofs.begin(stackId);
          }
          roofs.setInk(LAYER.roof);
          for (const box of onRoof) roofs.box(box);
          roofs.end();
        } else {
          target.end();
          painted?.setInk(LAYER.wall);
          if (onRoof.length > 0) {
            roofs.begin(stackId);
            roofs.setInk(LAYER.roof);
            for (const box of onRoof) roofs.box(box);
            roofs.end();
          }
        }
        if (stackId !== roofId) view.roofStacks.set(roofId, stackId);
        // Immeuble de ville: murs et toit s'effacent ensemble (un toit plein ne flotte pas
        // au-dessus d'une façade effacée).
        if (b.facades !== undefined) view.linkedParts.set(roofId, wallId).set(wallId, roofId);
        const o = kit.settings.building.overhang;
        // Repère de ville (tour, kiosque): la boîte de son toit est celle de son toit (le
        // pavillon d'une tour sur son fût, pas toute l'emprise du socle).
        const roofBox =
          b.landmark === undefined
            ? {
                x0: b.rect.x - o,
                z0: b.rect.y - o,
                x1: b.rect.x + b.rect.w + o,
                z1: b.rect.y + b.rect.h + o,
              }
            : {
                x0: roof.cx - roof.w / 2,
                z0: roof.cz - roof.d / 2,
                x1: roof.cx + roof.w / 2,
                z1: roof.cz + roof.d / 2,
              };
        const wallProfile = b.landmark === undefined ? undefined : boxesProfile(b.walls, b.rect);
        view.occluders.push(
          {
            id: wallId,
            min: { x: b.rect.x, y: 0, z: b.rect.y },
            max: { x: b.rect.x + b.rect.w, y: b.wallHeight, z: b.rect.y + b.rect.h },
            ...(wallProfile === undefined ? {} : { profile: wallProfile }),
          },
          {
            id: roofId,
            min: { x: roofBox.x0, y: b.wallHeight, z: roofBox.z0 },
            max: { x: roofBox.x1, y: b.wallHeight + roof.ridge, z: roofBox.z1 },
          },
        );
      }
    }
    // Fond d'un immeuble effacé (ADR 0027): son emprise en pierre hachurée et le pied de ses murs,
    // en retrait derrière les façades, hors de toute partie effaçable. Dessinés en dernier dans le
    // dernier appel des bâtiments: le volume plein, déjà dessiné, les cache au test de profondeur
    // (aucun point de plus à colorer); effacé, il les laisse voir au lieu du dallage de la rue.
    const backing = painted ?? walls;
    const { color: stone, top, foot } = CITY_SETTINGS.hollow;
    backing.setInk(LAYER.plain);
    for (const b of buildings) {
      if (b.facades === undefined) continue;
      const x = b.rect.x + b.rect.w / 2;
      const z = b.rect.y + b.rect.h / 2;
      const [w, d] = [b.rect.w - foot.inset * 2, b.rect.h - foot.inset * 2];
      backing.paintAs([PAINTED_KIND.hollow, 0, 0, 0]);
      backing.box({ x, z, base: top - 0.3, w, h: 0.3, d, yaw: 0, color: stone });
      backing.paintAs([PAINTED_KIND.plain, 0, 0, 0]);
      const t = foot.thickness;
      const wall = { base: 0, h: foot.height, yaw: 0, color: foot.color };
      for (const side of [-1, 1])
        for (const [along, isX] of [
          [w, true],
          [d - t * 2, false],
        ] as const) {
          // Un mur, d'un bout à l'autre, ou en deux morceaux de part et d'autre de la porte.
          const [cx, cz] = isX ? [x, z + (side * (d - t)) / 2] : [x + (side * (w - t)) / 2, z];
          const at = b.entrance;
          const facing = isX ? (side > 0 ? 'south' : 'north') : side > 0 ? 'east' : 'west';
          const gap =
            at === undefined || b.doorSide !== facing ? null : isX ? at.x - cx : at.y - cz;
          const spans =
            gap === null
              ? [[-along / 2, along / 2] as const]
              : [
                  [-along / 2, gap - foot.door / 2] as const,
                  [gap + foot.door / 2, along / 2] as const,
                ];
          for (const [from, to] of spans) {
            if (to - from < 0.05) continue;
            const mid = (from + to) / 2;
            backing.box({
              ...wall,
              x: isX ? cx + mid : cx,
              z: isX ? cz : cz + mid,
              w: isX ? to - from : t,
              d: isX ? t : to - from,
            });
          }
        }
    }
    const parts: [GeometryBuilder, Material, string][] = [
      [walls, materials.ground, 'murs'],
      [glass, materials.glass, 'vitres'],
      [roofs, materials.ground, 'toits'],
    ];
    if (painted !== null && materials.facade !== undefined)
      parts.push([painted, materials.facade, 'facades']);
    for (const [builder, material, name] of parts) {
      yield;
      const geometry = yield* builder.steps();
      if (geometry === null) continue;
      const fading = new FadingMesh(view.tracker.track(geometry), material, builder.ranges);
      fading.mesh.name = name;
      fading.mesh.receiveShadow = true;
      view.add(fading.mesh);
      view.fading.push(fading);
    }
  }
}

/** Modules de file posés entre deux pauses. */
const MODULES_PER_STEP = 8;

/**
 * Modules d'une sorte de file dans une tuile, fusionnés en un maillage posé à l'origine du lieu:
 * le contour encré tire le numéro de pièce de l'origine du maillage, la même pour toutes les
 * tuiles, et chaque file garde le sien (`RunCell.piece`): aucun trait aux raccords, ni entre deux
 * modules ni d'une tuile à l'autre. Chaque sommet suit le relief du sol sous lui (hauteur
 * continue: deux modules voisins se rejoignent exactement); le pied s'enfonce de `bury`.
 */
function* runSteps(
  cells: readonly RunCell[],
  plants: TilePlants,
  relief: Relief | null,
  sort?: RunSort,
): Generator<void, BufferGeometry | null> {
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
    if (parts.length % MODULES_PER_STEP === 0) yield;
  }
  if (parts.length === 0) return null;
  const merged = new BufferGeometry();
  yield* joinSteps(parts, merged);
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
        const h = relief.fineAt(px, pz);
        // Sur la terre de la berge, ou dans l'eau jusqu'à 5 cm de fond.
        if (h < level - 0.05 || relief.waterDistance(px, pz) > bank.earth - 0.08) continue;
        if (keepOut?.free(px, pz, 0.05) === false) continue;
        const size =
          bank.stoneSize[0] + hash01(x + k, y, 154) ** 2 * (bank.stoneSize[1] - bank.stoneSize[0]);
        out.push({
          x: px,
          y: h + size * 0.12 + (relief.base?.standAt(px, pz) ?? 0),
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
    if (crowns !== null) {
      const placed = new Matrix4();
      crowns.getMatrixAt(i, placed);
      view.crownSlots.push({
        slot: new InstanceSlot(crowns, i, placed),
        pose: placed,
        color: tree.color,
        geometry: shapes.blob,
      });
    }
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
 * L'hiver, tous montrent leurs branches nues: elles portent leur propre ombre là où l'on marche, et
 * la forme d'ombre de l'essence, réduite, au fond du bois (trois fois moins de triangles).
 * `null`: une essence manque au manifeste ou à la source (le moteur garde troncs et boules).
 */
function plantings(kit: TileKit, decor: TileDecor, tile: number): Plantings | null {
  const look = kit.look ?? HARVEST_LOOK;
  const manifest = kit.manifest ?? DECOR_MANIFEST;
  const { x0, y0 } = tileRect(kit.map, tile);
  const side = look.semis.chunk;
  const out: Plantings = { shown: new Map(), casters: new Map() };
  const light = look.semis.light;
  const winter = kit.plants?.winter?.() === true;
  /** Les branches nues de cette forme en hiver, si elles sont livrées et chargées. */
  const nakedOf = (model: string): string | null => {
    const naked = winter ? stateModel(model, 'winter', manifest) : null;
    return naked !== null && kit.plants?.geometryOf(naked) !== null ? naked : null;
  };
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
    const inDepth = deep !== null && light !== null && away > light.beyond;
    const naked = nakedOf(inDepth && !light.variants ? essence : whole);
    const model = naked ?? (inDepth ? deep : whole);
    // Qui porte son ombre: près du couloir, sa version allégée (un peu rétrécie sous l'arbre
    // entier) ou ses branches nues; au fond du bois, la forme d'ombre de l'essence, sinon lui-même.
    const shadeState = light?.deepShadow ?? null;
    const shade = shadeState === null ? null : stateModel(essence, shadeState, manifest);
    const deepCaster = shade !== null && kit.plants?.geometryOf(shade) !== null ? shade : model;
    const caster = light?.shadow !== true ? null : inDepth ? deepCaster : (naked ?? slim);
    const { yaw, scale } = jitterOf(essence, key, manifest);
    const posed = { x, y, z, yaw, scale: scale * size, tree };
    const shownKey = `${chunkOf(x, z, side)}|${model}`;
    const group = out.shown.get(shownKey) ?? { model, twinned: caster !== null, list: [] };
    group.list.push(posed);
    out.shown.set(shownKey, group);
    if (caster !== null && light !== null) {
      const casterKey = `${chunkOf(x, z, light.shadowChunk)}|${caster}`;
      const twins = out.casters.get(casterKey) ?? { model: caster, list: [] };
      const shrink =
        naked !== null && inDepth
          ? (light.nakedShrink ?? 1)
          : caster === slim && !inDepth
            ? light.shadowShrink
            : 1;
      twins.list.push({ ...posed, scale: posed.scale * shrink });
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
