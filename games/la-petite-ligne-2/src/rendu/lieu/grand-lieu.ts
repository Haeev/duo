/**
 * Un grand lieu rendu par tuiles (ADR 0022, technique 3.2.1): chaque machine ne construit que les
 * tuiles autour de SON joueur (`TileRing`), étalées sur plusieurs images (4 ms par image, sauf une
 * tuile déjà dans la vue), et libère les autres. Hors des tuiles chargées: un sol simplifié (une
 * case de 4 m) et les repères, toujours affichés. Occultation des murs, toits et houppiers devant
 * le joueur local; lueur des fenêtres la nuit; eau animée.
 */
import {
  Box3,
  BoxGeometry,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  type Material,
  MeshStandardMaterial,
  type Texture,
  Vector3,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { tileGrid } from '../../donnees/carte';
import type { MapDef } from '../../donnees/schemas/lieu';
import { DOORS, doorSills, wallTest } from '../../donnees/seuils';
import type { InkKit } from '../encre/index';
import { inkUnit } from '../encre/conversion';
import { KIND, LAYER } from '../encre/couches';
import { modelLamp, type PlaceLights } from '../encre/lumieres';
import { withDoorLamps } from './lampes-de-porte';
import { SHADOW_ONLY } from '../encre/ombres';
import {
  INK_INNER,
  INNER_SCALED,
  type InkHearth,
  type InkInner,
  type Lamp,
  type WindowLight,
} from '../encre/matiere';
import { INK_SETTINGS } from '../encre/reglages';
import { createEdgeMap, createGroundMap } from '../encre/sol';
import { Fadable } from '../fondu';
import {
  type HeightProfile,
  heightProfile,
  Occlusion,
  rayHitsBox,
  type Vec3,
} from '../occultation';
import { RENDER_SETTINGS } from '../reglages';
import { ResourceTracker } from '../ressources';
import { DECOR_MANIFEST } from './decors-manifeste';
import {
  type BuildingLight,
  gameLightSheets,
  type HearthLamp,
  hearthGoal,
  hearthLamp,
  hearthPoolLook,
  type LightSheet,
  type TradingHouse,
} from './eclairage';
import { doorstep, type Footprint, KeepOut } from './emprises';
import { type LandmarkPose, landmarkPoses, layRuns, sortAvailable } from './files';
import { layTrackBeds } from './lits-de-voie';
import { RUN_SORTS } from './reglages-files';
import { GeometryBuilder } from './geometrie';
import { buildRoom } from './piece-geometrie';
import { type RoomDef, roomFacades, type RoomObstacle, roomPlan } from './pieces';
import { ROOM_SETTINGS } from './reglages-pieces';
import { HARVEST_LOOK, type HarvestLookSettings, vegetationRevision } from './reglages-recoltes';
import { type SurfaceKind, TILE_SETTINGS, type TileSettings } from './reglages-tuiles';
import { createRelief, type Relief } from './relief';
import {
  type BuildingShape,
  buildingsByTile,
  type GroundField,
  placeGroundField,
  signsOf,
  kindAt,
  surfaceAt,
} from './terrain-rendu';
import type { BuildingModel, BuildingSource } from './batiments';
import {
  buildTile,
  type ModeledBuilding,
  type PlantSlot,
  type TileKit,
  type TilePlants,
  TileView,
} from './tuile';
import type { Spot } from './sorties';
import { type Eye, trianglesOf } from './tri-exemplaires';
import { TileRing, tileRect } from './tuiles';

/** Compteurs du rendu par tuiles (construits, pas dessinés: la vue n'en montre qu'une partie). */
export interface TileStats {
  readonly loaded: number;
  readonly pending: number;
  /**
   * Triangles et appels de dessin de la passe principale, sommés sur les tuiles chargées, et la
   * pire tuile. Les maillages qui ne portent qu'une ombre n'y sont pas: `shadow*` à part.
   */
  readonly triangles: number;
  readonly calls: number;
  readonly worstTriangles: number;
  readonly worstCalls: number;
  readonly shadowTriangles: number;
  readonly shadowCalls: number;
  readonly worstShadowTriangles: number;
  /**
   * Appels réels au pilote de la pire tuile, passe principale (`TileView.driverCalls`: un dessin
   * multiple de N exemplaires en vaut N), et chemin de la végétation des tuiles construites.
   */
  readonly worstDriverCalls: number;
  readonly vegetation: string;
  /** Lointain et repères: triangles et appels. */
  readonly farTriangles: number;
  readonly farCalls: number;
  readonly fading: number;
  readonly tiles: readonly {
    tile: number;
    triangles: number;
    calls: number;
    shadowTriangles: number;
    shadowCalls: number;
    /** Appels réels au pilote, passe principale et ombres. */
    driverCalls: number;
    driverShadowCalls: number;
  }[];
  /** Temps de construction de la dernière image (ms), et la plus longue étape (ms) depuis le chargement. */
  readonly buildMs: number;
  readonly maxStepMs: number;
  /** Géométries tenues par les tuiles chargées (contrôle de fuite: le reste doit rester constant). */
  readonly geometries: number;
}

/** Géométrie unité à couleurs de sommets blanches (la couleur vient de l'instance). */
function white(geometry: BufferGeometry): BufferGeometry {
  const count = geometry.getAttribute('position').count;
  geometry.setAttribute(
    'color',
    new Float32BufferAttribute(new Float32Array(count * 3).fill(1), 3),
  );
  return geometry;
}

/** Ce que le fondu d'un houppier règle sur son matériau (standard ou encré). */
type FadeMaterial = Material & { color: Color; opacity: number };

/** Caillou du semis: un polyèdre à vingt faces cabossé, à facettes franches (un ton par face). */
function pebbleShape(): BufferGeometry {
  const geometry = new IcosahedronGeometry(1, 0);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) {
    // Même décalage pour les sommets confondus: le tirage ne dépend que de la place du sommet.
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const k =
      0.78 + 0.44 * Math.abs((Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453) % 1);
    position.setXYZ(i, x * k, y * k, z * k);
  }
  geometry.computeVertexNormals();
  return geometry;
}

interface CrownFade {
  readonly view: TileView;
  /** L'exemplaire caché pendant le fondu (il se remontre à la fin). */
  readonly slot: PlantSlot;
  readonly mesh: Mesh;
  readonly material: FadeMaterial;
  opacity: number;
  hidden: boolean;
}

/** Une pièce construite: ses maillages, ses murs dans leurs deux formes, ses lampes. */
interface RoomView {
  readonly group: Group;
  readonly walls: {
    readonly nx: number;
    readonly nz: number;
    readonly full: Mesh;
    readonly stub: Mesh;
    front: boolean;
  }[];
  readonly lights: PlaceLights;
  /** Aucune fenêtre (cave): il y fait nuit à toute heure, lampes allumées. */
  readonly blind: boolean;
  /**
   * Lumière propre de ses murs (mode `INNER_SCALED`): y, part de ses appliques; leurs globes
   * s'éteignent avec elles (revue n° 5, N9).
   */
  readonly inner: InkInner;
}

const corner = new Vector3();

/** Relevé des hauteurs d'un repère posé, dans le repère du monde (occultation d'un grand volume). */
function landmarkProfile(mesh: Mesh, cell: number): HeightProfile {
  const position = mesh.geometry.getAttribute('position');
  const world = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    corner.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    world[i * 3] = corner.x;
    world[i * 3 + 1] = corner.y;
    world[i * 3 + 2] = corner.z;
  }
  return heightProfile(world, mesh.geometry.index?.array ?? null, cell);
}

/** Vie d'un lieu, lue dans ses données, que son décor montre. */
export interface PlaceLife {
  /** Le lieu a une foule d'ambiance (`foule.json`). */
  readonly crowd: boolean;
  /** Immeubles où un commerce est tenu (`tradingHouses`). */
  readonly houses: ReadonlyMap<string, TradingHouse>;
}

/** Marge (m) du disque de la vue pour ce qui se construit d'un bloc: le coin d’un volume haut dépasse un peu du disque. */
const SEEN_MARGIN = 1.5;

const NONE: ReadonlySet<string> = new Set();

const QUIET: PlaceLife = { crowd: false, houses: new Map() };

const NO_LIGHTS: PlaceLights = { lamps: [], windows: [] };
const DARK: BuildingLight = { ground: 0, upper: 0 };
/** Clé d'un houppier en fondu: `tuile * CROWN_KEY + index` (moins de CROWN_KEY arbres par tuile). */
const CROWN_KEY = 1 << 16;

/** Un bâtiment livré et ce qui s'allume avec lui: ses vitres, ses rectangles de lumière dehors. */
interface LitBuilding {
  /** Lumière propre du maillage (`userData.inkInner`): parts du rez-de-chaussée et de l'étage. */
  readonly inner: InkInner;
  /** Lueur de son foyer (faces `braise` du modèle), de 0 à 1. */
  readonly hearth: InkHearth;
  /** Baies qui éclairent dehors dans l'état montré (repère du lieu). */
  windows: WindowLight[];
  /** Le modèle livré, ses variantes, et ce que la tuile dessine (sa géométrie suit l'état). */
  readonly model: BuildingModel;
  readonly modeled: ModeledBuilding;
  /** Identifiant de ses murs dans l'occultation (`<id>-murs`). */
  readonly wall: string;
  /** État montré (`null`: le modèle de base). */
  state: string | null;
  /** L'état montré n'éclaire pas (maison vide): la vie du bourg ne l'allume pas. */
  dark: boolean;
  /** Flaques de son foyer (`lumieres.flaque` de la fiche): elles suivent `hearth`. */
  readonly pools: readonly HearthLamp[];
  /** Sa fiche (foyer qui couve la nuit: `hearthGoal`). */
  readonly sheet: LightSheet | undefined;
}

/** Ouvertures du manifeste, du repère du bâtiment à celui du lieu. */
function placeWindows(
  windows: readonly WindowLight[],
  { rect, base }: Pick<ModeledBuilding, 'rect' | 'base'>,
): WindowLight[] {
  return windows.map((w) => ({
    ...w,
    x: w.x + rect.x + rect.w / 2,
    z: w.z + rect.y + rect.h / 2,
    sill: w.sill + base,
    power: 0,
  }));
}

export class TiledPlace {
  readonly root = new Group();
  /** Le dehors (tuiles, sol lointain, repères) et les pièces: un seul des deux est dessiné. */
  private readonly outside = new Group();
  /** Lumière du dehors par les passages ouverts d'une pièce (`jour-des-passages.ts`), posée par le moteur. */
  daylight: (room: string) => readonly WindowLight[] = () => [];
  private readonly roomViews = new Map<string, RoomView>();
  private shownRoom: string | null = null;
  /** Façades de chaque pièce (fenêtres), cherchées à la première pièce visitée. */
  private facades: ReturnType<typeof roomFacades> | null = null;
  private readonly ink: InkKit | null;
  private readonly delivered: { readonly place: string; readonly source: BuildingSource } | null;
  readonly occlusion = new Occlusion();
  readonly field: GroundField;
  private readonly tracker = new ResourceTracker();
  private readonly ring: TileRing;
  private readonly kit: TileKit;
  private readonly views = new Map<number, TileView>();
  private readonly pending = new Map<number, Generator<void, TileView>>();
  private queue: number[] = [];
  /**
   * Amorces: une boîte de taille nulle par famille de matériau que le dehors ajoute (volumes
   * instanciés, façades peintes, foule, volumes effacés), en scène pendant `prepare` et tant que
   * le noir tient (`dark`). Leur programme se compile ainsi pendant le trajet, dans une pièce ou à
   * l'ouverture de la partie, une famille par image, et non au premier pas dehors. Elles ne
   * couvrent aucun point.
   */
  private readonly primers = new Group();
  /** L'image est au noir (`Cut`): les amorces restent en scène. */
  dark = false;
  /** Tuiles construites d'avance (`prepare`), cachées jusqu'à la prochaine image dehors. */
  private readonly prepared = new Set<number>();
  /** Ce qui a fini d'être préparé (`prepare`): rien à recalculer tant que rien n'a changé. */
  private readyFor: { readonly spots: readonly Spot[]; readonly viewRadius: number } | null = null;
  /** Tuile de chaque partie effaçable (murs, toit) pour appliquer l'occultation. */
  private readonly partTile = new Map<string, number>();
  private readonly far: Mesh | null;
  private readonly farRanges = new Map<number, { start: number; count: number }>();
  private farTriangles = 0;
  private landmarkTriangles = 0;
  private landmarkCalls = 0;
  /** Repères livrés (rendu encré): effaçables devant le joueur, comme un bâtiment. */
  private readonly landmarkFades = new Map<string, Fadable>();
  private readonly landmarkPoses: readonly LandmarkPose[];
  private readonly plants: TilePlants | null;
  private farDirty = true;
  private readonly shadowed = new Map<number, boolean>();
  /** Houppiers en fondu, par clé `tuile * CROWN_KEY + index` (un nombre: rien à allouer par image). */
  private readonly crownFades = new Map<number, CrownFade>();
  /** Houppiers vus à cette image (réutilisé d'une image à l'autre). */
  private readonly crownSeen = new Set<number>();
  private readonly time = { value: 0 };
  private readonly glass: Material & { emissiveIntensity: number };
  private readonly fadeBase: FadeMaterial;
  /** Rendu encré: carte du sol du lieu (`null` dans l'ancien rendu). */
  readonly groundMap: Texture | null;
  /** Rendu encré: limites de sol adoucies du lieu (décalage du point lu), `null` sans relief. */
  readonly groundShift: Texture | null;
  /** Rendu encré: relief du sol du lieu (`null` dans l'ancien rendu: sol plan). */
  readonly relief: Relief | null;
  /** Lampes et fenêtres du dehors; refait quand un bâtiment change d'état (ses baies changent). */
  private built: PlaceLights;
  /** Fenêtres des bâtiments provisoires (sans modèle livré): elles ne changent jamais. */
  private readonly provisionalWindows: WindowLight[] = [];
  /** Lampes du dehors du lieu: portes des bâtiments provisoires, repères qui éclairent. */
  private readonly outdoorLamps: Lamp[] = [];
  /** Bâtiments livrés, par identifiant: leur éclairage se fond vers ce que dit la vie du bourg. */
  private readonly lit = new Map<string, LitBuilding>();
  private litOnce = false;
  /** Part allumée de chaque commerce tenu en ville, en fondu (`lightBuildings`). */
  private readonly houseShares = new Map<string, number>();
  private readonly probe = { x: 0, y: 0, z: 0 };
  private buildMs = 0;
  private maxStepMs = 0;
  /** Bascule du chemin de la végétation vue à la dernière image (`vegetationRevision`). */
  private pathSeen = vegetationRevision();
  /** L'hiver vu à la dernière image: les arbres semés changent de forme avec lui. */
  private winterSeen: boolean;
  /** Caméra de la vue, posée par le moteur: les maillages fusionnés ne dessinent que ce qu'elle voit. */
  readonly eye: Eye = { camera: null };
  /**
   * Version du décor dessiné: elle change quand une tuile arrive ou part, ou qu'une pièce se
   * montre (la carte d'abri du rendu encré se redessine alors).
   */
  revision = 0;

  constructor(
    readonly map: MapDef,
    private readonly settings: TileSettings = TILE_SETTINGS,
    /** Rendu encré (ADR 0023): ses matériaux remplacent les matériaux standard. */
    ink: InkKit | null = null,
    /** Pièces du lieu (rendu encré: sol, murs, fenêtres, lampes; voir `pieces.ts`). */
    private readonly rooms: readonly RoomDef[] = [],
    /** Bâtiments livrés du lieu (rendu encré): ils remplacent les volumes provisoires. */
    delivered: { readonly place: string; readonly source: BuildingSource } | null = null,
    /** Meubles du lieu (emprises et hauteurs): une fenêtre ne s'ouvre pas derrière une armoire. */
    private readonly obstacles: readonly RoomObstacle[] = [],
    /** Modèles livrés de la végétation semée (rendu encré); `null`: troncs et boules. */
    plants: TilePlants | null = null,
    /** Vrai si le lieu pose les clôtures de la voie en modèles livrés: les tuiles n'en font pas. */
    modelledFences = false,
    /** Ce que le rendu montre de la végétation semée (par défaut celui du jeu). */
    look: HarvestLookSettings = HARVEST_LOOK,
    /** Ce que la vie du lieu change à ses bâtiments (rendu encré). */
    private readonly life: PlaceLife = QUIET,
  ) {
    this.ink = ink;
    this.delivered = delivered;
    this.root.name = 'grand-lieu';
    this.outside.name = 'dehors';
    this.root.add(this.outside);
    this.field = placeGroundField(map, settings);
    // Le relief est une affaire du rendu encré: l'ancien rendu garde son sol plan.
    this.relief = ink === null ? null : createRelief(this.field, map);
    const t = this.tracker;
    const standard = (roughness: number): MeshStandardMaterial =>
      new MeshStandardMaterial({ vertexColors: true, roughness });
    const ground = t.track(ink?.material() ?? standard(0.95));
    this.fadeBase = ground;
    // Encre: la lueur des vitres vient de l'ambiance de l'heure, pas d'un émissif.
    this.glass = t.track(
      ink?.material() ??
        new MeshStandardMaterial({
          vertexColors: true,
          roughness: 0.4,
          emissive: new Color(settings.building.glowColor),
          emissiveIntensity: 0,
        }),
    );
    let water: Material;
    if (ink === null) {
      const plain = new MeshStandardMaterial({
        color: settings.water.color,
        roughness: settings.water.roughness,
        metalness: 0,
      });
      this.animateWater(plain);
      water = t.track(plain);
    } else {
      const inked = ink.material();
      inked.color.set(settings.water.color);
      water = t.track(inked);
    }
    this.groundMap =
      ink === null
        ? null
        : t.track(
            createGroundMap(
              this.field,
              settings.ground.bankColor,
              rooms,
              settings.interior.floorColor,
            ),
          );
    this.groundShift =
      this.relief === null
        ? null
        : t.track(
            createEdgeMap(
              this.relief.groundShiftBytes(),
              this.relief.edges.columns,
              this.relief.edges.rows,
            ),
          );
    const buildings = buildingsByTile(map, settings, life.houses);
    for (const [tile, list] of buildings)
      buildings.set(
        tile,
        list.map((shape) => withDoorLamps(shape, map)),
      );
    // Sol en relief: une plateforme (le quai, et le quai de ville déclaré, monté à sa hauteur par
    // le relief) est faite de dalles et de bordures, plus d'une boîte.
    if (this.relief !== null)
      for (const [tile, list] of buildings)
        buildings.set(
          tile,
          list
            .filter((shape) => shape.doorSide !== null && shape.landmark !== 'quai')
            .map((shape) => this.relief?.base?.raise(shape) ?? shape),
        );
    // Tout ce qui se dresse sur ses tuiles: les volumes provisoires, puis les modèles livrés, plus
    // hauts parfois que le volume qu'ils remplacent (un clocher); un quai est du relief.
    const standing = [...buildings];
    const heights = new Map<string, number>();
    const models = new Map<number, ModeledBuilding[]>();
    const sheets = delivered === null ? null : gameLightSheets(delivered.place);
    if (ink !== null && delivered !== null)
      for (const [tile, list] of buildings) {
        const kept: BuildingShape[] = [];
        for (const shape of list) {
          const model = delivered.source.model(delivered.place, shape.id);
          if (model === null) {
            kept.push(shape);
            continue;
          }
          const base = this.relief?.base?.seat(shape.id) ?? 0;
          heights.set(shape.id, base + model.height);
          const { rect } = shape;
          const tileModels = models.get(tile) ?? [];
          // Éteint tant que rien ne l'éclaire; l'étage commence au-dessus du rez-de-chaussée
          // (un bâtiment d'un seul niveau n'en a pas: ses grandes baies sont au rez-de-chaussée).
          const levels = sheets?.get(shape.id)?.levels ?? 2;
          const split = levels < 2 ? 1e6 : INK_SETTINGS.buildingLights.upperFrom + base;
          const inner = new Vector4(1, 0, 0, split);
          const hearth: InkHearth = { value: 0 };
          const modeled: ModeledBuilding = {
            id: shape.id,
            geometry: model.geometry,
            base,
            height: model.height,
            rect,
            inner,
            hearth,
          };
          tileModels.push(modeled);
          models.set(tile, tileModels);
          const windows = placeWindows(model.windows, modeled);
          // Flaque du foyer devant sa baie, déclarée par la fiche: une lampe du dehors de plus,
          // éteinte tant qu'on n'y travaille pas (aucun emplacement de lampe pris).
          const pool = sheets?.get(shape.id)?.pool ?? null;
          const pools =
            pool === null
              ? []
              : windows
                  .filter((w) => w.hearth === true)
                  .map((w) => hearthLamp(w, pool, rect.x + rect.w / 2, rect.y + rect.h / 2, base));
          this.outdoorLamps.push(...pools);
          // La baie du foyer: le nuanceur peint l'atelier derrière elle (`hearthRoom`).
          const bay = windows.find((w) => w.hearth === true);
          if (bay !== undefined)
            hearth.bay = {
              x: bay.x,
              z: bay.z,
              halfWidth: bay.width / 2,
              sill: bay.sill,
              height: bay.height,
            };
          this.lit.set(shape.id, {
            inner,
            hearth,
            windows,
            model,
            modeled,
            wall: `${shape.id}-murs`,
            state: null,
            dark: false,
            pools,
            sheet: sheets?.get(shape.id),
          });
        }
        buildings.set(tile, kept);
      }
    this.ring = new TileRing(
      map,
      settings.ring,
      new Map(
        standing.map(([tile, list]) => [
          tile,
          list.map(({ id, rect, wallHeight, roof, walls, roofBoxes }) => ({
            ...rect,
            height: Math.max(
              wallHeight + (roof?.ridge ?? 0),
              heights.get(id) ?? 0,
              ...[...walls, ...(roofBoxes ?? [])].map((box) => box.base + box.h),
            ),
          })),
        ]),
      ),
    );
    for (const list of buildings.values())
      for (const b of list) this.provisionalWindows.push(...b.windows);
    const lamp = INK_SETTINGS.lights;
    // Dehors, aucune lampe ne porte d'ombre locale (budget: les flaques seules).
    for (const list of buildings.values())
      for (const b of list)
        for (const l of b.lamps)
          this.outdoorLamps.push({ ...l, radius: lamp.lampRadius, shadow: false });
    this.built = { lamps: this.outdoorLamps, windows: this.allWindows() };
    const blob = mergeVertices(new IcosahedronGeometry(1, 1));
    blob.computeVertexNormals();
    // Rendu encré: haies, talus et rangs en modules livrés, repères en modèles (sortes dont tous
    // les modèles sont chargés; les autres gardent leurs volumes provisoires).
    const has = (model: string): boolean => (plants?.geometryOf(model) ?? null) !== null;
    const runs =
      ink === null || plants === null
        ? null
        : layRuns(
            this.field,
            Object.fromEntries(
              Object.entries(RUN_SORTS).filter(([, sort]) => sortAvailable(sort, has)),
            ),
          );
    this.landmarkPoses = ink === null || plants === null ? [] : landmarkPoses(map, this.field, has);
    const beds =
      ink === null || plants === null
        ? null
        : layTrackBeds(
            map,
            this.field,
            has,
            undefined,
            undefined,
            this.landmarkPoses.map((pose) => pose.footprint),
            wallTest(map),
          );
    this.plants = ink === null ? null : plants;
    this.winterSeen = this.plants?.winter?.() === true;
    const kept: Footprint[] = [
      ...(runs?.footprints() ?? []),
      ...(beds?.footprints() ?? []),
      ...this.landmarkPoses.map((pose) => pose.footprint),
    ];
    this.kit = {
      map,
      field: this.field,
      settings,
      buildings,
      models,
      relief: this.relief,
      plants: ink === null ? null : plants,
      look,
      fences: !(ink !== null && modelledFences),
      runs,
      beds,
      eye: this.eye,
      // Rien ne se sème dans un meuble (un potager en est un), un repère ou un bâtiment, ni au
      // pas d'une porte.
      keepOut:
        ink === null
          ? null
          : new KeepOut(
              this.field,
              [
                ...obstacles,
                ...kept,
                ...Object.values(map.buildings ?? {}).map(({ rect }) => ({
                  x0: rect.x,
                  z0: rect.y,
                  x1: rect.x + rect.w,
                  z1: rect.y + rect.h,
                })),
                ...Object.values(map.buildings ?? {}).flatMap(({ door }) =>
                  door === null ? [] : [doorstep(door, settings.semis.doorstep)],
                ),
              ],
              Math.max(...Object.values(settings.semis.clear)),
            ),
      materials: {
        ground,
        water,
        instanced: t.track(ink?.material() ?? standard(0.9)),
        batched: t.track(ink?.material() ?? standard(0.9)),
        glass: this.glass,
        // Façades peintes (ADR 0027): un programme et un atlas de plus, seulement si le lieu a
        // des immeubles de ville.
        ...(ink !== null && Object.values(map.buildings ?? {}).some((b) => b.form !== undefined)
          ? { facade: t.track(ink.facadeMaterial(signsOf(map, life.houses))) }
          : {}),
      },
      shapes: {
        box: t.track(inkUnit(white(new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), LAYER.plain)),
        trunk: t.track(
          inkUnit(white(new CylinderGeometry(1, 1, 1, 6, 1).translate(0, 0.5, 0)), LAYER.bark),
        ),
        blob: t.track(inkUnit(white(blob), LAYER.leaf, KIND.leaf)),
        ...(ink === null
          ? {}
          : {
              pebble: t.track(inkUnit(white(pebbleShape()), LAYER.face)),
              tuft: t.track(
                inkUnit(
                  white(new ConeGeometry(1, 1, 5, 1, true).translate(0, 0.5, 0)),
                  LAYER.plain,
                  KIND.stem,
                ),
              ),
            }),
      },
    };
    this.primers.name = 'amorces';
    this.primers.visible = false;
    this.root.add(this.primers);
    this.addPrimer(this.kit.materials.instanced, 'instances', true);
    // Un volume effacé (arbre, maison, meuble) est transparent: pour Three.js, un autre programme.
    const fadedCopy = <T extends Material>(source: T): T => {
      const copy = t.track(source.clone());
      copy.transparent = true;
      copy.depthWrite = false;
      return copy;
    };
    this.addPrimer(fadedCopy(ground), 'volumes-effaces', false);
    const { facade } = this.kit.materials;
    if (facade !== undefined) {
      this.addPrimer(facade, 'facades', false);
      this.addPrimer(fadedCopy(facade), 'facades-effacees', false);
    }
    if (ink !== null && life.crowd)
      this.addPrimer(t.track(ink.material({ variant: 'crowd' })), 'foule', true, false);
    this.far = this.buildFar();
    this.buildLandmarks();
  }

  /** Une amorce: les mêmes attributs d'instance que ce qu'elle annonce, donc le même programme. */
  private addPrimer(material: Material, name: string, instanced: boolean, tinted = true): void {
    const { box } = this.kit.shapes;
    const mesh = instanced ? new InstancedMesh(box, material, 1) : new Mesh(box, material);
    if (mesh instanceof InstancedMesh) {
      mesh.setMatrixAt(0, new Matrix4().makeScale(0, 0, 0));
      if (tinted) mesh.setColorAt(0, new Color('#ffffff'));
    } else mesh.scale.setScalar(0);
    mesh.name = `amorce-${name}`;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.primers.add(mesh);
  }

  /** Surface de l'eau: ondulation par la normale, calculée dans le nuanceur (aucun coût au processeur). */
  private animateWater(material: MeshStandardMaterial): void {
    const { ripple, speed } = this.settings.water;
    material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms): void => {
      shader.uniforms.uWaterTime = this.time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWaterPos;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vWaterPos;\nuniform float uWaterTime;',
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          float wt = uWaterTime * ${speed.toFixed(3)};
          float wa = sin(vWaterPos.x * 1.3 + wt * 1.7) + sin(vWaterPos.z * 1.7 - wt * 1.3);
          float wb = cos(vWaterPos.x * 0.9 - vWaterPos.z * 1.1 + wt);
          vec3 wn = normalize(vec3(wa * ${ripple.toFixed(3)}, 1.0, wb * ${ripple.toFixed(3)}));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
          diffuseColor.rgb *= 0.94 + 0.06 * wa;`,
        );
    };
    material.customProgramCacheKey = (): string => 'eau-tuiles';
  }

  /** Sol lointain: une case de `far.cell` m par nature majoritaire, une plage d'index par tuile. */
  private buildFar(): Mesh | null {
    const { field, settings, map } = this;
    const step = settings.far.cell;
    const builder = new GeometryBuilder();
    builder.setInk(LAYER.grass, KIND.ground);
    const { cols, rows } = tileGrid(map);
    const counts = new Map<number, number>();
    const c = new Color();
    for (let tile = 0; tile < cols * rows; tile++) {
      builder.begin(String(tile));
      const { x0, y0, x1, y1 } = tileRect(map, tile);
      for (let y = y0; y < y1; y += step)
        for (let x = x0; x < x1; x += step) {
          counts.clear();
          let wild = 0;
          for (let dy = 0; dy < step && y + dy < y1; dy++)
            for (let dx = 0; dx < step && x + dx < x1; dx++) {
              const i = (y + dy) * field.width + x + dx;
              const code = field.cells[i] ?? 0;
              counts.set(code, (counts.get(code) ?? 0) + 1);
              wild += Math.min(12, field.wild[i] ?? 0);
            }
          let best = 0;
          let most = -1;
          for (const [code, n] of counts)
            if (n > most) {
              most = n;
              best = code;
            }
          const look = field.looks[best];
          if (look === undefined || look.hidden === true) continue;
          c.set(look.water === true ? settings.water.color : look.color);
          // Un bois vu de loin: nature hors du couloir, ou nature boisée loin de tout aménagement.
          const dense =
            look.outside === true ||
            ((look.trees?.wild ?? 0) > 0 && wild / (step * step) > settings.decor.wildFull - 3);
          if (dense) c.multiplyScalar(settings.far.woodShade);
          const level =
            look.water !== true
              ? 0
              : (this.relief?.settings.water.level ?? settings.ground.waterLevel);
          const xe = Math.min(x1, x + step);
          const ye = Math.min(y1, y + step);
          builder.quad(
            [
              [x, level, y],
              [x, level, ye],
              [xe, level, ye],
              [xe, level, y],
            ],
            [0, 1, 0],
            [c],
          );
        }
      builder.end();
    }
    for (const [id, range] of builder.ranges) this.farRanges.set(Number(id), range);
    const geometry = builder.build();
    if (geometry === null) return null;
    const mesh = new Mesh(this.tracker.track(geometry), [this.kit.materials.ground]);
    mesh.name = 'lointain';
    mesh.receiveShadow = true;
    this.outside.add(mesh);
    return mesh;
  }

  /**
   * Construit une pièce à sa première visite: son plan (murs, vides, appliques) tiré des données,
   * puis ses maillages. Sol, quatre murs (entier ou coupé, un seul des deux dessiné), nappe du
   * fond et coque d'ombre: sept appels de dessin au plus.
   */
  private buildRoom(room: RoomDef): RoomView | null {
    const ink = this.ink;
    if (ink === null) return null;
    const sills = doorSills(this.map, DOORS.width);
    if (this.facades === null) {
      const { delivered } = this;
      this.facades = roomFacades(this.map, this.rooms, sills, (id) =>
        delivered === null ? null : (delivered.source.sheet?.(delivered.place, id) ?? null),
      );
    }
    const plan = roomPlan(
      room,
      Object.values(sills),
      this.facades.get(room.id) ?? null,
      this.obstacles,
    );
    const built = buildRoom(plan);
    const group = new Group();
    group.name = `piece-${room.id}`;
    const material = this.kit.materials.ground;
    const add = (geometry: BufferGeometry, name: string, look: Material = material): Mesh => {
      const mesh = new Mesh(this.tracker.track(geometry), look);
      mesh.name = `${group.name}-${name}`;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };
    add(built.floor, 'sol');
    add(built.backdrop, 'fond', ink.backdrop);
    const shell = add(built.shell, 'coque');
    shell.castShadow = true;
    shell.userData[SHADOW_ONLY] = true;
    const inner: InkInner = new Vector4(INNER_SCALED, 1, 0, 1);
    const walls = built.walls.map((wall) => {
      const full = add(wall.full, `mur-${wall.side}`);
      const stub = add(wall.stub, `mur-coupe-${wall.side}`);
      full.userData[INK_INNER] = inner;
      stub.userData[INK_INNER] = inner;
      stub.visible = false;
      return { nx: wall.nx, nz: wall.nz, full, stub, front: false };
    });
    group.visible = false;
    this.root.add(group);
    const view: RoomView = {
      group,
      walls,
      lights: {
        lamps: plan.lamps,
        windows: this.daylight(room.id),
      },
      blind: plan.walls.every((wall) => wall.openings.every((o) => o.kind !== 'window')),
      inner,
    };
    this.roomViews.set(room.id, view);
    return view;
  }

  /**
   * Dessine le dehors (`null`) ou la seule pièce `room`: une pièce est un monde clos, on n'en
   * voit ni le dehors ni les pièces rangées à côté d'elle sur la grille.
   */
  showRoom(room: string | null): void {
    if (room === this.shownRoom) return;
    if (room !== null && !this.roomViews.has(room)) {
      const def = this.rooms.find((r) => r.id === room);
      if (def !== undefined) this.buildRoom(def);
    }
    for (const [id, view] of this.roomViews) view.group.visible = id === room;
    this.outside.visible = room === null;
    this.shownRoom = room;
    this.revision += 1;
  }

  /**
   * Murs de la pièce affichée selon la caméra: ceux qui lui tournent le dos sont entiers (murs du
   * fond), ceux qui sont entre elle et la pièce sont coupés bas. `toCamera`: du sol vers la caméra.
   */
  viewRoom(toCamera: { readonly x: number; readonly z: number }): void {
    const view = this.shownRoom === null ? undefined : this.roomViews.get(this.shownRoom);
    if (view === undefined) return;
    const s = ROOM_SETTINGS;
    const flat = Math.hypot(toCamera.x, toCamera.z) || 1;
    for (const wall of view.walls) {
      const facing = (wall.nx * toCamera.x + wall.nz * toCamera.z) / flat;
      // L'écart garde le mur dans son état tant que la vue reste dans son axe.
      const limit = s.frontDot + (wall.front ? -s.frontHysteresis : s.frontHysteresis);
      wall.front = facing > limit;
      wall.full.visible = !wall.front;
      wall.stub.visible = wall.front;
    }
  }

  /** Repères (`landmarks`), toujours affichés: tour carrée à toit en pointe, ou grand arbre s'il est en pleine nature. */
  private buildLandmarks(): void {
    const s = this.settings;
    const builder = new GeometryBuilder();
    for (const [id, mark] of Object.entries(this.map.landmarks ?? {})) {
      // Le repère a déjà son volume dans le lieu (le Vieux Chêne est un arbre de la carte, le
      // clocher fait partie de l'église livrée): le volume provisoire le doublerait.
      if (this.landmarkShown(mark.x, mark.y)) continue;
      const pose = this.landmarkPoses.find((p) => p.id === id);
      if (pose !== undefined && this.placeLandmark(pose)) continue;
      const i = Math.floor(mark.y) * this.field.width + Math.floor(mark.x);
      const wild = this.field.wild[i] ?? 0;
      // Le pied du repère part d'un peu sous le sol en relief: il ne flotte sur aucune pente.
      const foot = this.heightAt(mark.x, mark.y) - (this.relief?.settings.mesh.bury ?? 0);
      if (wild >= s.landmark.treeWildCells) {
        builder.box({
          x: mark.x,
          z: mark.y,
          base: foot,
          w: 0.9,
          h: mark.height * 0.55,
          d: 0.9,
          yaw: 0.4,
          color: s.decor.trunkColor,
        });
        // Houppier en trois masses, plus large que tout le bois alentour.
        for (const [dx, dz, k] of [
          [0, 0, 1],
          [1.2, 0.6, 0.75],
          [-1, -0.8, 0.7],
        ] as const)
          this.blobInto(
            builder,
            mark.x + dx,
            foot + mark.height * (0.62 + 0.1 * k),
            mark.y + dz,
            mark.height * 0.28 * k,
            mark.height * 0.24 * k,
            s.decor.crownColors[0],
          );
      } else {
        const side = Math.max(2, Math.min(4, mark.height / 4));
        const shaft = mark.height * 0.78;
        builder.box({
          x: mark.x,
          z: mark.y,
          base: foot,
          w: side,
          h: shaft,
          d: side,
          yaw: 0,
          color: s.landmark.towerColor,
        });
        // Deux pans croisés: un toit en pointe.
        for (const alongX of [true, false])
          builder.gable({
            cx: mark.x,
            cz: mark.y,
            w: side + 0.5,
            d: side + 0.5,
            base: foot + shaft,
            ridge: mark.height - shaft,
            alongX,
            color: s.landmark.towerRoofColor,
          });
      }
    }
    const geometry = builder.build();
    if (geometry === null) return;
    const mesh = new Mesh(this.tracker.track(geometry), this.kit.materials.ground);
    mesh.name = 'reperes';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.outside.add(mesh);
    this.landmarkTriangles += (geometry.index?.count ?? 0) / 3;
    this.landmarkCalls += 1;
  }

  /**
   * Un repère en modèle livré (`files.ts`): posé au point du repère, sur le sol en relief, tourné
   * selon sa nature; il s'efface devant le joueur comme un bâtiment (boîte du modèle posé). La
   * géométrie reste à la source des décors.
   */
  private placeLandmark(pose: LandmarkPose): boolean {
    const shared = this.plants?.geometryOf(pose.model) ?? null;
    if (shared === null) return false;
    const base = this.heightAt(pose.x, pose.z);
    const geometry =
      pose.drape === undefined || this.relief === null
        ? shared
        : this.tracker.track(drapeOnGround(shared, pose, base, (x, y) => this.heightAt(x, y)));
    const mesh = new Mesh(geometry, this.kit.materials.ground);
    mesh.name = `repere-${pose.id}`;
    const bury = this.relief?.settings.mesh.bury ?? 0;
    mesh.position.set(pose.x, base - bury - pose.sink, pose.z);
    mesh.rotation.y = pose.yaw;
    mesh.scale.setScalar(pose.scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.outside.add(mesh);
    mesh.updateMatrixWorld(true);
    const box = new Box3().setFromObject(mesh);
    const id = mesh.name;
    // Un grand repère (le coteau du tunnel) ne remplit pas sa boîte: il ne s'efface que si le
    // rayon du joueur vers la caméra passe sous lui, d'après le relevé de ses hauteurs.
    const { minSpan, cell } = RENDER_SETTINGS.occlusion.profile;
    const large = box.max.x - box.min.x >= minSpan && box.max.z - box.min.z >= minSpan;
    if (
      this.occlusion.add({
        id,
        min: box.min.clone(),
        max: box.max.clone(),
        ...(large ? { profile: landmarkProfile(mesh, cell) } : {}),
      })
    )
      this.landmarkFades.set(id, new Fadable(mesh, new Color(0, 0, 0)));
    // Repère qui éclaire (le feu du sémaphore): sa lampe, et son verre allumé avec elle.
    const light = DECOR_MANIFEST.models[pose.model]?.light;
    if (light !== undefined) {
      const glass = new Vector4(2, 0, 0, 0);
      mesh.userData[INK_INNER] = glass;
      this.outdoorLamps.push(
        modelLamp(
          id,
          light,
          { x: pose.x, z: pose.z, ground: mesh.position.y, yaw: pose.yaw, scale: pose.scale },
          { outdoor: true, glassOf: () => glass },
        ),
      );
    }
    const count = geometry.index?.count ?? geometry.getAttribute('position').count;
    this.landmarkTriangles += count / 3;
    this.landmarkCalls += 1;
    return true;
  }

  /** Un meuble de la carte ou un bâtiment livré tient-il déjà la place de ce repère ? */
  private landmarkShown(x: number, y: number): boolean {
    const reach = this.settings.landmark.sameAs;
    for (const o of this.obstacles)
      if (x > o.x0 - reach && x < o.x1 + reach && y > o.z0 - reach && y < o.z1 + reach) return true;
    // Un bâtiment de ville déclaré (tour d'horloge, immeuble) dessine déjà son volume.
    for (const building of Object.values(this.map.buildings ?? {})) {
      const { rect } = building;
      if (building.form !== undefined && x >= rect.x && x <= rect.x + rect.w)
        if (y >= rect.y && y <= rect.y + rect.h) return true;
    }
    const delivered = this.delivered;
    if (this.ink === null || delivered === null) return false;
    for (const [id, building] of Object.entries(this.map.buildings ?? {})) {
      const { rect } = building;
      if (x < rect.x || x > rect.x + rect.w || y < rect.y || y > rect.y + rect.h) continue;
      if (delivered.source.model(delivered.place, id) !== null) return true;
    }
    return false;
  }

  private blobInto(
    builder: GeometryBuilder,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    colorHex: string,
  ): void {
    // Boule basse en facettes (8 côtés, 4 étages): moins de 100 triangles.
    const c = new Color(colorHex);
    const ring = (k: number): [number, number] => {
      const a = (k / 4) * Math.PI - Math.PI / 2;
      return [Math.cos(a) * r, Math.sin(a) * h];
    };
    for (let k = 0; k < 4; k++) {
      const [r0, y0] = ring(k);
      const [r1, y1] = ring(k + 1);
      for (let j = 0; j < 8; j++) {
        const a0 = (j / 8) * Math.PI * 2;
        const a1 = ((j + 1) / 8) * Math.PI * 2;
        const mid = (a0 + a1) / 2;
        const ny = (y0 + y1) / 2 / Math.max(0.01, h);
        builder.quad(
          [
            [x + Math.cos(a0) * r1, y + y1, z + Math.sin(a0) * r1],
            [x + Math.cos(a0) * r0, y + y0, z + Math.sin(a0) * r0],
            [x + Math.cos(a1) * r0, y + y0, z + Math.sin(a1) * r0],
            [x + Math.cos(a1) * r1, y + y1, z + Math.sin(a1) * r1],
          ],
          [Math.cos(mid), ny, Math.sin(mid)],
          [c],
        );
      }
    }
  }

  /**
   * Rendu encré: lampes de porte et fenêtres de tous les bâtiments du lieu, ou, dans une pièce,
   * ses seules appliques (rien ne traverse les murs, ni du dehors ni d'une pièce voisine).
   */
  lights(room: string | null = null): PlaceLights {
    if (room === null) return this.built;
    return this.roomViews.get(room)?.lights ?? NO_LIGHTS;
  }

  /**
   * Éclaire les bâtiments livrés selon `targets` (`eclairage.ts`; absent de la table: éteint):
   * vitres et rectangles de lumière se fondent en `fadeSeconds`, d'un coup à la première image.
   */
  lightBuildings(
    targets: ReadonlyMap<string, BuildingLight>,
    dt: number,
    open: ReadonlySet<string> = NONE,
  ): void {
    const step = this.litOnce
      ? dt / Math.max(0.01, INK_SETTINGS.buildingLights.fadeSeconds)
      : Number.POSITIVE_INFINITY;
    this.litOnce = true;
    const toward = (from: number, to: number): number =>
      to > from ? Math.min(to, from + step) : Math.max(to, from - step);
    // Commerces tenus en ville: vitrines, enseigne et lanternes suivent la même part, en fondu.
    for (const [id, { slot }] of this.life.houses) {
      const share = toward(this.houseShares.get(id) ?? 0, open.has(id) ? 1 : 0);
      this.houseShares.set(id, share);
      if (slot >= 0) this.ink?.houses.setComponent(slot, share);
    }
    for (const [id, entry] of this.lit) {
      const goal = entry.dark ? DARK : (targets.get(id) ?? DARK);
      const { inner } = entry;
      inner.y = toward(inner.y, goal.ground);
      inner.z = toward(inner.z, goal.upper);
      // Une seule horloge du feu, dedans et dehors: travail au foyer, sinon braise couverte.
      const hearth = toward(
        entry.hearth.value,
        hearthGoal(targets.get(id), entry.sheet, entry.dark),
      );
      entry.hearth.value = hearth;
      for (const w of entry.windows) w.power = w.hearth === true ? hearth : inner.y;
      for (const pool of entry.pools) {
        const look = hearthPoolLook(hearth, pool.full);
        pool.share = look.share;
        pool.radius = look.radius;
      }
    }
  }

  /** Fenêtres de tous les bâtiments du dehors: livrés (selon leur état), puis provisoires. */
  private allWindows(): WindowLight[] {
    const out: WindowLight[] = [];
    for (const entry of this.lit.values()) out.push(...entry.windows);
    out.push(...this.provisionalWindows);
    return out;
  }

  /**
   * États montrés des bâtiments livrés (`presents.ts`, `buildingStates`; absent: le modèle de
   * base). Seuls ceux qui changent sont touchés: le maillage garde sa place et son matériau, sa
   * géométrie devient celle de la variante (aucun appel de dessin de plus), ses baies éclairées
   * aussi. Rend vrai si un bâtiment a changé (les lampes du dehors sont alors à relire).
   */
  setBuildingStates(states: ReadonlyMap<string, string>): boolean {
    let changed = false;
    for (const [id, entry] of this.lit) {
      const wanted = states.get(id) ?? null;
      const look = wanted === null ? null : (entry.model.states.get(wanted) ?? null);
      // État inconnu du manifeste (variante absente): le modèle de base, rien ne disparaît.
      const state = look === null ? null : wanted;
      if (state === entry.state) continue;
      const shown = look ?? entry.model;
      entry.state = state;
      entry.dark = shown.dark;
      entry.modeled.geometry = shown.geometry;
      entry.windows = placeWindows(shown.windows, entry.modeled);
      // L'éclairage repart de la part déjà atteinte: le fondu continue sans saut.
      for (const w of entry.windows)
        w.power = w.hearth === true ? entry.hearth.value : entry.inner.y;
      for (const view of this.views.values()) {
        const mesh = view.buildingMeshes.get(id);
        if (mesh === undefined) continue;
        view.triangles += trianglesOf(shown.geometry) - trianglesOf(mesh.geometry);
        mesh.geometry = shown.geometry;
      }
      changed = true;
    }
    if (changed) {
      this.built = { lamps: this.outdoorLamps, windows: this.allWindows() };
      // Le décor a changé de forme: la carte d'abri se redessine.
      this.revision += 1;
    }
    return changed;
  }

  /**
   * Verrous levés parmi ceux dont l'obstacle est le sol (`openGroundLocks` de `verrous.ts`: le
   * gué emporté). La brèche de leur emprise se referme (ou se rouvre) dans le relief, et les
   * tuiles qui la couvrent se refont: l'ancienne reste montrée jusqu'à ce que la nouvelle soit
   * prête. Rien ne change d'une image à l'autre tant que les verrous ne bougent pas.
   */
  setOpenLocks(open: ReadonlySet<string>): void {
    const relief = this.relief;
    if (relief === null) return;
    const locks = this.map.locks ?? {};
    for (const id in locks) {
      const lock = locks[id];
      if (lock?.look?.model !== null || !relief.openBreach(lock.rects, open.has(id))) continue;
      // Une pierre appartient à la tuile où elle commence: une de plus de chaque côté suffit.
      const touches = (tile: number): boolean => {
        const t = tileRect(this.map, tile);
        return lock.rects.some(
          (r) => r.x - 1 < t.x1 && r.x + r.w + 1 > t.x0 && r.y - 1 < t.y1 && r.y + r.h + 1 > t.y0,
        );
      };
      for (const [tile, work] of this.pending)
        if (touches(tile)) {
          work.return(new TileView(tile));
          this.pending.set(tile, buildTile(this.kit, tile));
        }
      for (const tile of this.views.keys())
        if (touches(tile) && !this.pending.has(tile)) {
          this.pending.set(tile, buildTile(this.kit, tile));
          this.queue.push(tile);
        }
    }
  }

  /**
   * Conduits qui peuvent fumer des bâtiments livrés, dans le repère du lieu (x, hauteur, z):
   * la fumée (`fumees.ts`) ne connaît que les bâtiments dont le modèle est là.
   */
  chimneys(): {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
  }[] {
    const out: { id: string; x: number; y: number; z: number }[] = [];
    for (const [id, entry] of this.lit) {
      const { rect, base } = entry.modeled;
      for (const c of entry.model.chimneys)
        out.push({ id, x: c.x + rect.x + rect.w / 2, y: c.y + base, z: c.z + rect.y + rect.h / 2 });
    }
    return out;
  }

  /** Opacité d'un bâtiment livré (il s'efface devant le joueur): sa fumée s'efface avec lui. */
  buildingOpacity(id: string): number {
    const entry = this.lit.get(id);
    return entry === undefined ? 1 : this.occlusion.opacity(entry.wall);
  }

  /** Part d'allumage des appliques de la pièce `room` (0: éteintes), portée par leurs globes. */
  lightRoomWalls(room: string, share: number): void {
    const view = this.roomViews.get(room);
    if (view !== undefined) view.inner.y = share;
  }

  /** Part éclairée du rez-de-chaussée d'un bâtiment (lanterne de sa porte); inconnu: 1. */
  buildingShare(id: string): number {
    return this.houseShares.get(id) ?? this.lit.get(id)?.inner.y ?? 1;
  }

  /** La pièce affichée n'a aucune fenêtre: le jour n'y entre pas. */
  roomIsBlind(): boolean {
    return this.shownRoom !== null && this.roomViews.get(this.shownRoom)?.blind === true;
  }

  /** Nature dessinée et surface entendue sous un point (son des pas). */
  surfaceAt(x: number, y: number): SurfaceKind {
    return surfaceAt(this.field, x, y);
  }

  kindAt(x: number, y: number): string | null {
    return kindAt(this.field, x, y);
  }

  /** Hauteur du sol affiché sous un point de la carte (m); 0 sans relief. */
  heightAt(x: number, y: number): number {
    return this.relief?.heightAt(x, y) ?? 0;
  }

  /**
   * Hauteur de la surface de l'eau sur la case d'un point (m), celle de la nappe dessinée
   * (`waterOf` de `tuile.ts`); `null` hors d'une case d'eau. Un décor flottant s'y pose.
   */
  waterSurfaceAt(x: number, y: number): number | null {
    const { field } = this;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= field.width || cy >= field.height) return null;
    if (field.looks[field.cells[cy * field.width + cx] ?? 0]?.water !== true) return null;
    const level = this.relief?.settings.water.level ?? this.settings.ground.waterLevel;
    return level + (this.relief?.base?.standAt(x, y) ?? 0);
  }

  /**
   * Construit d'avance, dans la limite de temps par image, les tuiles autour de `spots` (le quai
   * d'arrivée pendant le trajet, les sorties de la pièce où l'on est): la première image dehors
   * n'a plus à les construire d'un bloc. Rien n'en est montré avant `update`. Vrai si cette image
   * y a passé du temps: l'appelant garde alors ses autres travaux pour la suivante.
   */
  prepare(spots: readonly Spot[], viewRadius: number): boolean {
    this.primers.visible = true;
    this.followPlants();
    const ready = this.readyFor;
    if (this.queue.length === 0 && ready?.spots === spots && ready.viewRadius === viewRadius)
      return false;
    this.readyFor = { spots, viewRadius };
    const near = (tile: number): number =>
      Math.min(...spots.map(({ x, y }) => this.ring.distance(tile, x, y)));
    const reach = viewRadius + this.settings.ring.loadMargin;
    const wanted = new Set(spots.flatMap(({ x, y }) => [...this.ring.around(x, y, reach)]));
    for (const tile of this.prepared)
      if (!wanted.has(tile)) {
        this.prepared.delete(tile);
        this.unload(tile);
      }
    for (const tile of wanted) {
      if (this.views.has(tile) || this.pending.has(tile)) continue;
      this.prepared.add(tile);
      this.pending.set(tile, buildTile(this.kit, tile));
      this.queue.push(tile);
    }
    if (this.queue.length === 0) return false;
    this.queue.sort((a, b) => near(a) - near(b));
    this.build(() => false);
    return true;
  }

  /** Retour dehors: ce qui a été préparé et sert se montre, le reste est rendu. */
  private takePrepared(): void {
    for (const tile of this.prepared) {
      const view = this.views.get(tile);
      if (!this.ring.has(tile)) this.unload(tile);
      else if (view !== undefined) view.group.visible = true;
    }
    this.prepared.clear();
  }

  /**
   * Une image: position du joueur local (m), rayon de vue, part de nuit (0 à 1), personnages à
   * garder visibles et direction vers la caméra. Vrai si l'image a servi à construire: l'appelant
   * garde alors ses autres travaux pour la suivante.
   */
  update(
    dt: number,
    x: number,
    y: number,
    viewRadius: number,
    night: number,
    subjects: readonly Vec3[],
    toCamera: Vec3,
  ): boolean {
    this.primers.visible = this.dark;
    this.readyFor = null;
    this.ring.tilt(toCamera);
    const change = this.ring.update(x, y, viewRadius);
    for (const tile of change.unload) this.unload(tile);
    this.followPlants();
    if (this.prepared.size > 0) this.takePrepared();
    for (const tile of change.load) {
      if (this.views.has(tile) || this.pending.has(tile)) continue;
      this.pending.set(tile, buildTile(this.kit, tile));
      this.queue.push(tile);
    }
    const busy = this.queue.length > 0;
    this.buildMs = 0;
    if (busy) {
      // Ce que l'écran montre d'abord, d'un bloc (un trou sinon); le reste dans la limite de temps:
      // une tuile refaite garde l'ancienne à l'écran.
      const seen = new Set(
        this.queue.filter(
          (tile) => !this.views.has(tile) && this.ring.sees(tile, x, y, viewRadius + SEEN_MARGIN),
        ),
      );
      const rank = (tile: number): number =>
        (seen.has(tile) ? 0 : 1e6) + this.ring.distance(tile, x, y);
      this.queue.sort((a, b) => rank(a) - rank(b));
      this.build((tile) => seen.has(tile));
    }
    if (this.farDirty) this.regroupFar();
    // Le sol lointain bouche les trous des tuiles qui se construisent; toutes prêtes, elles couvrent
    // plus que la vue, et lui n'est plus nulle part à l'écran.
    if (this.far !== null) this.far.visible = this.queue.length > 0;
    for (const [tile, view] of this.views) {
      const cast = this.ring.distance(tile, x, y) <= viewRadius + this.settings.ring.shadowMargin;
      if (this.shadowed.get(tile) !== cast) {
        this.shadowed.set(tile, cast);
        view.setShadows(cast);
      }
    }
    this.time.value += dt;
    this.glass.emissiveIntensity = night * this.settings.building.glowNight;
    const faded = RENDER_SETTINGS.occlusion.fadedOpacity;
    for (const id of this.occlusion.update(dt, subjects, toCamera)) {
      const view = this.views.get(this.partTile.get(id) ?? -1);
      const opacity = this.occlusion.opacity(id);
      this.landmarkFades.get(id)?.apply(opacity, 0);
      if (view === undefined) continue;
      view.models.get(id)?.apply(opacity, 0);
      // Immeuble de ville: murs et toit s'effacent ensemble (le plus effacé des deux), et les
      // souches du toit s'en vont tout à fait plutôt que de rester en fantôme sur lui.
      const linked = view.linkedParts.get(id);
      const shown =
        linked === undefined ? opacity : Math.min(opacity, this.occlusion.opacity(linked));
      const left = Math.max(0, (shown - faded) / Math.max(1e-3, 1 - faded));
      for (const part of linked === undefined ? [id] : [id, linked]) {
        const stack = view.roofStacks.get(part);
        // Le toit d'un immeuble de ville (celui qui a ses souches à part) s'en va tout à fait
        // comme elles: à demi effacé, il voilait la rue derrière l'immeuble d'un film gris rayé
        // de joints de zinc (la rue « en fantôme »). Effacés, les murs restent seuls en fondu,
        // devant le fond sombre de l'emprise.
        for (const mesh of view.fading) mesh.setOpacity(part, stack === undefined ? shown : left);
        if (stack === undefined) continue;
        for (const mesh of view.fading) mesh.setOpacity(stack, left);
      }
    }
    this.updateCrowns(dt, subjects, toCamera);
    return busy;
  }

  /** `urgent`: une tuile déjà dans la vue passe la limite de temps (un trou à l'écran sinon). */
  private build(urgent: (tile: number) => boolean): void {
    const started = performance.now();
    while (this.queue.length > 0) {
      const tile = this.queue[0] ?? -1;
      if (!urgent(tile) && performance.now() - started > this.settings.ring.buildMsPerFrame) break;
      const work = this.pending.get(tile);
      if (work === undefined) {
        this.queue.shift();
        continue;
      }
      const before = performance.now();
      let step: IteratorResult<void, TileView>;
      try {
        step = work.next();
      } catch (error) {
        // Une tuile qui ne se construit pas reste vide, sans être recommencée à chaque image ni
        // casser les suivantes (sa végétation seule qui échoue est attrapée dans `buildTile`).
        step = { done: true, value: new TileView(tile) };
        // eslint-disable-next-line no-console -- vraie panne, relevée par le carnet du SDK
        console.error(
          `Tuile ${String(tile)} non construite: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      this.maxStepMs = Math.max(this.maxStepMs, performance.now() - before);
      if (step.done !== true) continue;
      this.queue.shift();
      this.pending.delete(tile);
      this.attach(step.value);
    }
    this.buildMs = performance.now() - started;
  }

  /**
   * Végétation à refaire: autre chemin (outil de mesure), ou l'hiver qui vient ou s'en va. Chaque
   * tuile qui en a est refaite; l'ancienne reste montrée jusqu'à ce que la nouvelle soit prête.
   */
  private followPlants(): void {
    const winter = this.plants?.winter?.() === true;
    if (this.pathSeen === vegetationRevision() && this.winterSeen === winter) return;
    this.pathSeen = vegetationRevision();
    this.winterSeen = winter;
    this.rebuildPlants();
  }

  private rebuildPlants(): void {
    // Commencée avant: sa végétation serait celle d'avant.
    for (const [tile, work] of this.pending) {
      work.return(new TileView(tile));
      this.pending.set(tile, buildTile(this.kit, tile));
    }
    for (const [tile, view] of this.views) {
      if (view.path === null || this.pending.has(tile)) continue;
      this.pending.set(tile, buildTile(this.kit, tile));
      this.queue.push(tile);
    }
  }

  private attach(view: TileView): void {
    // Tuile refaite (bascule de la végétation): l'ancienne part au moment où la nouvelle arrive.
    if (this.views.has(view.tile)) this.detach(view.tile);
    this.views.set(view.tile, view);
    if (this.prepared.has(view.tile)) view.group.visible = false;
    this.outside.add(view.group);
    for (const box of view.occluders) {
      if (this.occlusion.add(box)) this.partTile.set(box.id, view.tile);
    }
    this.farDirty = true;
    this.revision += 1;
  }

  private unload(tile: number): void {
    const work = this.pending.get(tile);
    if (work !== undefined) {
      work.return(new TileView(tile));
      this.pending.delete(tile);
      this.queue = this.queue.filter((t) => t !== tile);
    }
    this.detach(tile);
  }

  /** Retire et libère la tuile construite (occultation, fondus, ressources). */
  private detach(tile: number): void {
    const view = this.views.get(tile);
    if (view === undefined) return;
    for (const box of view.occluders) {
      this.occlusion.remove(box.id);
      this.partTile.delete(box.id);
    }
    for (const [key, fade] of this.crownFades)
      if (fade.view === view) this.dropCrownFade(key, fade);
    view.dispose();
    this.views.delete(tile);
    this.shadowed.delete(tile);
    this.farDirty = true;
    this.revision += 1;
  }

  /** Le sol lointain ne se dessine que sous les tuiles non construites (groupes d'index). */
  private regroupFar(): void {
    this.farDirty = false;
    const far = this.far;
    if (far === null) return;
    const geometry = far.geometry;
    geometry.clearGroups();
    let open: { start: number; count: number } | null = null;
    let triangles = 0;
    const { cols, rows } = tileGrid(this.map);
    for (let tile = 0; tile < cols * rows; tile++) {
      const range = this.farRanges.get(tile);
      if (range === undefined || this.views.has(tile)) continue;
      triangles += range.count / 3;
      if (open !== null && open.start + open.count === range.start) open.count += range.count;
      else {
        if (open !== null) geometry.addGroup(open.start, open.count, 0);
        open = { ...range };
      }
    }
    if (open !== null) geometry.addGroup(open.start, open.count, 0);
    this.farTriangles = triangles;
  }

  /** Houppiers entre la caméra et le joueur: l'instance se cache, une copie transparente la remplace. */
  private updateCrowns(dt: number, subjects: readonly Vec3[], toCamera: Vec3): void {
    const s = RENDER_SETTINGS.occlusion;
    const reach = 10;
    const seen = this.crownSeen;
    seen.clear();
    for (const feet of subjects) {
      for (const view of this.views.values()) {
        if (view.crownSlots.length === 0) continue;
        const { x0, y0, x1, y1 } = tileRect(this.map, view.tile);
        if (
          feet.x < x0 - reach ||
          feet.x > x1 + reach ||
          feet.z < y0 - reach ||
          feet.z > y1 + reach
        )
          continue;
        const boxes = view.crownBoxes;
        for (let index = 0; index < boxes.length; index += 1) {
          const box = boxes[index];
          if (box === undefined) continue;
          if (Math.abs(box.min.x - feet.x) > reach || Math.abs(box.min.z - feet.z) > reach)
            continue;
          const key = view.tile * CROWN_KEY + index;
          const fade = this.crownFades.get(key);
          const margin = fade?.hidden === true ? s.margin + s.hysteresis : s.margin;
          let hit = false;
          for (const height of s.probeHeights) {
            this.probe.x = feet.x;
            this.probe.y = feet.y + height;
            this.probe.z = feet.z;
            if (box.max.y > this.probe.y && rayHitsBox(this.probe, toCamera, box, margin)) {
              hit = true;
              break;
            }
          }
          // Plusieurs sujets (le joueur, et le point qu'une scène regarde): l'arbre qui cache l'un
          // d'eux s'efface, quoi qu'en disent les autres. Écrit après eux tous, plus bas.
          if (hit) seen.add(key);
          if (hit && fade === undefined) this.startCrownFade(key, view, index);
        }
      }
    }
    for (const [key, fade] of this.crownFades) {
      // Arbre abattu pendant son fondu: sa copie part tout de suite, rien ne le remontre.
      if (fade.slot.removed) {
        this.dropCrownFade(key, fade);
        continue;
      }
      fade.hidden = seen.has(key);
      const goal = fade.hidden ? s.fadedOpacity : 1;
      const seconds = fade.hidden ? s.fadeOutSeconds : s.fadeInSeconds;
      const stepSize = ((1 - s.fadedOpacity) * dt) / Math.max(0.01, seconds);
      fade.opacity =
        goal < fade.opacity
          ? Math.max(goal, fade.opacity - stepSize)
          : Math.min(goal, fade.opacity + stepSize);
      fade.material.opacity = fade.opacity;
      if (fade.opacity >= 1 && !fade.hidden) this.dropCrownFade(key, fade);
    }
  }

  private startCrownFade(key: number, view: TileView, index: number): void {
    const part = view.crownSlots[index];
    if (part === undefined || part.slot.removed) return;
    const material = this.fadeBase.clone();
    material.color.set(part.color);
    material.transparent = true;
    material.depthWrite = false;
    material.opacity = 1;
    // La copie partage la géométrie de l'instance (boule ou modèle livré) et prend sa pose.
    const mesh = new Mesh(part.geometry, material);
    part.pose.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.name = 'houppier-fondu';
    view.group.add(mesh);
    part.slot.show(false);
    this.crownFades.set(key, {
      view,
      slot: part.slot,
      mesh,
      material,
      opacity: 1,
      hidden: true,
    });
  }

  private dropCrownFade(key: number, fade: CrownFade): void {
    fade.slot.show(true);
    fade.mesh.removeFromParent();
    fade.material.dispose();
    this.crownFades.delete(key);
  }

  /** Tuiles construites (index) et tuiles tenues par l'anneau. */
  loadedTiles(): number[] {
    return [...this.views.keys()].sort((a, b) => a - b);
  }

  /** Une tuile construite (contrôle: houppiers, arbres retirés), `undefined` hors de l'anneau. */
  tileView(tile: number): TileView | undefined {
    return this.views.get(tile);
  }

  stats(): TileStats {
    let triangles = 0;
    let calls = 0;
    let worstTriangles = 0;
    let worstCalls = 0;
    let fading = this.crownFades.size;
    for (const fade of this.landmarkFades.values()) fading += fade.copies;
    let geometries = 0;
    let shadowTriangles = 0;
    let shadowCalls = 0;
    let worstShadowTriangles = 0;
    let worstDriverCalls = 0;
    const paths = new Set<string>();
    const tiles: TileStats['tiles'][number][] = [];
    for (const view of this.views.values()) {
      triangles += view.triangles;
      calls += view.calls;
      worstTriangles = Math.max(worstTriangles, view.triangles);
      worstCalls = Math.max(worstCalls, view.calls);
      shadowTriangles += view.shadowTriangles;
      shadowCalls += view.shadowCalls;
      worstShadowTriangles = Math.max(worstShadowTriangles, view.shadowTriangles);
      fading += view.fadedCount();
      // Un maillage regroupé tient sa propre géométrie, hors du `tracker` (revue de code, M4).
      geometries += view.tracker.size + view.batched.length;
      const driver = view.driverCalls();
      worstDriverCalls = Math.max(worstDriverCalls, driver.main);
      if (view.path !== null) paths.add(view.path);
      tiles.push({
        tile: view.tile,
        triangles: Math.round(view.triangles),
        calls: view.calls,
        shadowTriangles: Math.round(view.shadowTriangles),
        shadowCalls: view.shadowCalls,
        driverCalls: driver.main,
        driverShadowCalls: driver.shadow,
      });
    }
    tiles.sort((a, b) => a.tile - b.tile);
    return {
      loaded: this.views.size,
      pending: this.pending.size,
      triangles: Math.round(triangles),
      calls,
      worstTriangles: Math.round(worstTriangles),
      worstCalls,
      shadowTriangles: Math.round(shadowTriangles),
      shadowCalls,
      worstShadowTriangles: Math.round(worstShadowTriangles),
      worstDriverCalls,
      vegetation: [...paths].sort().join(', '),
      farTriangles: Math.round(this.farTriangles + this.landmarkTriangles),
      farCalls: (this.far?.geometry.groups.length ?? 0) + this.landmarkCalls,
      fading,
      tiles,
      buildMs: this.buildMs,
      maxStepMs: this.maxStepMs,
      geometries,
    };
  }

  dispose(): void {
    for (const mesh of this.primers.children) if (mesh instanceof InstancedMesh) mesh.dispose();
    for (const fade of this.landmarkFades.values()) fade.dispose();
    this.landmarkFades.clear();
    for (const tile of [...this.views.keys()]) this.unload(tile);
    for (const tile of [...this.pending.keys()]) this.unload(tile);
    this.ring.clear();
    this.occlusion.clear();
    this.root.removeFromParent();
    this.root.clear();
    this.tracker.dispose();
  }
}

/**
 * Copie de la géométrie d'un repère dont le pied suit le relief: chaque sommet bas reçoit l'écart
 * entre le sol sous lui et le sol au pied du repère (pleinement au ras du sol, plus du tout à
 * `drape` m), dans le repère du modèle (cap et échelle de la pose).
 */
function drapeOnGround(
  source: BufferGeometry,
  pose: LandmarkPose,
  base: number,
  heightAt: (x: number, y: number) => number,
): BufferGeometry {
  const geometry = source.clone();
  const position = geometry.getAttribute('position');
  const drape = pose.drape ?? 0;
  const cos = Math.cos(pose.yaw);
  const sin = Math.sin(pose.yaw);
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) * pose.scale;
    const weight = drape > 0 ? Math.min(1, Math.max(0, 1 - y / drape)) : 0;
    if (weight === 0) continue;
    const lx = position.getX(i) * pose.scale;
    const lz = position.getZ(i) * pose.scale;
    // Même sens que `rotation.y`: x' = x cos + z sin, z' = -x sin + z cos.
    const wx = pose.x + lx * cos + lz * sin;
    const wz = pose.z - lx * sin + lz * cos;
    position.setY(i, position.getY(i) + (weight * (heightAt(wx, wz) - base)) / pose.scale);
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}
