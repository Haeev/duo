/**
 * Moteur du rendu 3D (lot L4): il lit l'état par `GameView` et n'y écrit jamais. Un seul lieu est
 * affiché à la fois: quand `common.place` change, l'ancien lieu est libéré en entier et le nouveau
 * construit depuis ses données (ADR 0018). Le moteur ne nomme aucun contenu: tout vient des
 * données et des réglages.
 */
import { LATE_DECORS } from './lieu/decors-manifeste';
import type { Mesh } from 'three';
import {
  ACESFilmicToneMapping,
  AgXToneMapping,
  Color,
  Fog,
  type Material,
  MeshStandardMaterial,
  NeutralToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  SRGBColorSpace,
  Scene,
  type ToneMapping,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Content, PlaceContent } from '../donnees/charger';
import type { Body } from '../etat/joueur';
import type { PlaceState } from '../etat/lieu';
import type { DeepReadonly, ReadonlyWorld } from '../etat/monde';
import type { GameView } from '../session';
import { evaluateAll } from '../simulation/regles/conditions';
import { SIM_HZ } from '../simulation/noyau/constantes';
import { seasonOf } from '../simulation/outils/saison';
import { tripLength, tripSeconds } from '../simulation/voyage/index';
import {
  type CharacterLayer,
  type CharacterLayerFactory,
  createStandInCharacters,
} from './bonshommes';
import {
  type CameraInput,
  type CameraPose,
  type CameraSettings,
  type MapBounds,
  CameraRig,
  towardCamera,
  viewRadius,
} from './camera';
import { type Aimable, TargetHighlight } from './cible';
import { DecoLayer } from './deco/couche';
import { PoseEffects, type PoseSpot } from './deco/pose-fx';
import { GestureFeedbackLayer, type GestureStage } from './gestes/couche';
import { StreetLayer, type StreetStage } from './rue/couche';
import { SignLayer, type SignStage } from './signes/couche';
import type { DecoMark } from './deco/geometrie';
import { DECO_VIEW } from './deco/reglages';
import { jumped, PassageFade } from './passage';
import {
  INK_SETTINGS,
  InkKit,
  inkContext,
  inkSupported,
  type InkFrame,
  type InkLights,
  type Lamp,
  type RenderStyle,
} from './encre/index';
import { type LampHost, placeLights } from './encre/lumieres';
import { Falots } from './falots';
import { beyondVolumes } from './lieu/hors-carte';
import { passageDaylight } from './lieu/jour-des-passages';
import {
  describeDynamic,
  describePlace,
  dynamicSignature,
  footprint,
  heldSignature,
  type HeldDraw,
  type SceneVolume,
} from './lieu/description';
import type { BuildingSource } from './lieu/batiments';
import { Spaces } from './lieu/espaces';
import {
  type BuildingLight,
  buildingFinder,
  buildingLights,
  clockMinute,
  fadeStep,
  gameLightSheets,
  isRoomUnlit,
  lampHosts,
  roomHearth,
  type LitSpot,
  openHouses,
  type TradingHouse,
  tradingHouses,
} from './lieu/eclairage';
import { type TileStats, TiledPlace } from './lieu/grand-lieu';
import { type ModelSource, PlaceScene } from './lieu/lieu';
import { ChimneySmoke, smokeSources } from './lieu/fumees';
import { FishShadows } from './lieu/ombres-de-poissons';
import { ShopSlateLayer } from './lieu/ardoises-dessin';
import { buildingStates, mapSignature, mapStates } from './lieu/presents';
import { outdoorExits, type Spot } from './lieu/sorties';
import { openGroundLocks } from './lieu/verrous';
import { gameClocks } from './lieu/aiguilles';
import { cityCodeReady } from './lieu/atlas-facades';
import { storeysReady } from './lieu/porte-etages';
import { LockTransitions } from './lieu/verrous-transition';
import {
  fenceVolumes,
  fieldVolumes,
  harvestSignature,
  markerVolumes,
  placeStates,
} from './lieu/recoltes';
import { fenceRuns, placeGroundField } from './lieu/terrain-rendu';
import { ROOM_SETTINGS } from './lieu/reglages-pieces';
import { RELIEF_SETTINGS } from './lieu/reglages-relief';
import { TrainLayer, type TrainStats } from './lieu/trains';
import { CrowdLayer, type CrowdStats } from './foule/couche';
import { RailVehicleLayer } from './lieu/vehicules';
import { BarrierLayer } from './lieu/barrieres';
import { BeastLayer } from './lieu/betes';
import type { TilePlants } from './lieu/tuile';
import { HARVEST_LOOK } from './lieu/reglages-recoltes';
import { TILE_SETTINGS, type SurfaceKind } from './lieu/reglages-tuiles';
import { Daylight, nightShare } from './lumiere';
import { DEFAULT_GRAPHICS_OPTIONS, type GraphicsOptions } from './options';
import { QualityGovernor, sizeSettingsOf, type RenderProfile } from './options-graphiques';
import { type DisplaySurface, renderPixelSize, usefulResolutionSteps } from './qualite';
import { closedViewWidth, floorExtent } from './cadrage';
import { occlusionSubject, occlusionSubjects } from './occultation';
import { RENDER_SETTINGS } from './reglages';
import { createTable } from './table';
import { Cut } from './voyage/coupure';
import { TRIP_SETTINGS } from './voyage/reglages';
import {
  type CrowdYield,
  loadTramRender,
  type RideScene,
  type TramLayer,
  type TramRender,
  type TramStats,
} from './tramway/index';
import { TripScene } from './voyage/scene';
import { withClients } from './service/clients';
import { ServiceLayer } from './service/couche';
import { SkittlesLayer } from './quilles/couche';
import type { SkittlesTable } from '../simulation/quilles/table';
import { laneToWorld } from '../simulation/quilles/index';
import { SKITTLES } from '../simulation/quilles/reglages';
import { rideOf } from '../simulation/tramway/places';
import { createTripFrame, tripFrame, type TripActor } from './voyage/sequence';

export interface RenderOptions {
  readonly canvas: HTMLCanvasElement;
  readonly view: GameView;
  /** Couleurs des deux joueurs (profils Duo), dans l'ordre des personnages 0 et 1. */
  readonly playerColors: readonly [string, string];
  /**
   * Style du rendu (ADR 0023): `encre` par défaut; `aplats` garde l'ancien rendu le temps de la
   * transition.
   */
  readonly style?: RenderStyle;
  /** Options graphiques de la machine au départ (Auto par défaut). */
  readonly graphics?: GraphicsOptions;
  /** Animations réduites (réglage de Duo ou de l'ordinateur): ni rebond ni brillance qui passe. */
  readonly reducedMotion?: boolean;
  /** Modèles livrés; sans eux, tout s'affiche en formes provisoires. */
  readonly models?: ModelSource;
  /** Bâtiments livrés des lieux (rendu encré); sans eux, les volumes provisoires. */
  readonly buildings?: BuildingSource;
  /** Couche des personnages (lot L6); par défaut, les bonshommes provisoires. */
  readonly characters?: CharacterLayerFactory;
  /** Volumes ajoutés à un lieu par l'appelant (page de démonstration), par identifiant de lieu. */
  readonly extras?: (placeId: string) => readonly SceneVolume[];
  /** Prévenu quand le filet de sécurité baisse la qualité d'un cran. */
  readonly onReduced?: (options: GraphicsOptions) => void;
  /** Partie de quilles vue de cette machine (quilles, boule, fanion, caméra de la partie). */
  readonly skittles?: SkittlesTable;
  /**
   * Vrai: la végétation semée garde toutes ses faces, même celles que la caméra du jeu ne voit
   * jamais (`semis.minPitchDeg`): un outil qui regarde à hauteur d'œil (l'Atelier) en a besoin.
   */
  readonly allFaces?: boolean;
}

/**
 * Vue imposée par un outil de conception (l'Atelier, `src/atelier/`): la caméra ne suit plus le
 * joueur local, elle prend cette pose telle quelle. Le point visé remplace le joueur pour le choix
 * de l'espace dessiné (dehors ou pièce) et des tuiles chargées. Inerte en jeu: personne n'y appelle
 * `setViewOverride`.
 */
export interface ViewOverride extends CameraPose {
  /** Hauteur du point visé (m); absente: celle de la caméra du jeu. */
  readonly focusHeight?: number;
  /** Rayon de sol tenu chargé et ombré autour du point visé (m); absent: celui de la vue. */
  readonly reach?: number;
  /**
   * Coupe devant le point visé (m): rien de plus près de la caméra n'est dessiné (vue à hauteur
   * d'œil: ce qui est derrière l'œil ne cache pas la scène). Absente: le plan proche du jeu.
   */
  readonly clipBefore?: number;
  /** Joueurs cachés (un outil pose ou range ses personnages témoins). */
  readonly hidePlayers?: readonly [boolean, boolean];
  /**
   * Vrai: brume du bord du champ et découpe du décor devant le point visé, comme en jeu. Faux ou
   * absent: rien ne s'efface (vue de plan, vue libre).
   */
  readonly asInGame?: boolean;
}

/** Réglages de la caméra du jeu pour un style de rendu: ceux que le moteur donne à son `CameraRig`. */
export function gameCameraSettings(style: RenderStyle): CameraSettings {
  return style === 'encre'
    ? { ...RENDER_SETTINGS.camera, ...INK_SETTINGS.camera }
    : RENDER_SETTINGS.camera;
}

/** Compteurs d'une image, pour la mesure et le contrôle de fuite. */
export interface RenderStats {
  readonly place: string | null;
  readonly style: RenderStyle;
  /** Mémoire vidéo ajoutée par le rendu encré (octets): couches, ombres, cibles; 0 en aplats. */
  readonly inkTextureBytes: number;
  /** Appels de dessin et triangles de la dernière image, passe d'ombre comprise. */
  readonly calls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
  readonly programs: number;
  readonly volumes: number;
  readonly standIns: number;
  readonly fading: number;
  /** Taille du tampon de rendu (pixels) et ombres actives. */
  readonly width: number;
  readonly height: number;
  readonly shadows: boolean;
  /** Moyenne glissante de la durée d'une image (ms). */
  readonly frameMs: number;
  /**
   * Faux tant que la mise en route étalée du rendu encré (`StageSort`) retient des maillages: une
   * capture attend ce signal, sinon il lui manque des familles entières du décor.
   */
  readonly warm: boolean;
  /** Exposition des fondus à cette image: 0 au noir, 1 en plein jour. */
  readonly fade: number;
  /** Grand lieu rendu par tuiles (ADR 0022): compteurs par tuile et au total, `null` sinon. */
  readonly tiles: TileStats | null;
  /** Trains des événements à l'écran (`lieu/trains.ts`), `null` dans un lieu sans train. */
  readonly trains: TrainStats | null;
  /** Rames du tramway à l'écran (`tramway/`), `null` sans réseau. */
  readonly trams: TramStats | null;
  /** Foule d'ambiance (`foule/couche.ts`, ADR 0026), `null` dans un lieu sans foule. */
  readonly crowd: CrowdStats | null;
}

/**
 * Ce que le mode déco (`interface/deco/`) demande au rendu tant qu'il est ouvert: la caméra au-dessus
 * de la pièce (plus haute et plus plongeante que celle du jeu, murs proches coupés bas par la
 * pièce), le meuble tenu par ce joueur à la place de sa souris, la grille et les contours au sol,
 * et le meuble survolé (liseré de la cible).
 */
export interface DecoScene {
  /** Point visé et largeur de vue (m): le morceau du logement montré. */
  readonly focus: { readonly x: number; readonly y: number };
  readonly width: number;
  /** Meuble tenu par ce joueur, en avance sur l'état reçu; `null`: rien en main. */
  readonly ghost: {
    readonly prop: string | null;
    readonly type: string;
    readonly x: number;
    readonly y: number;
    readonly rotation: 0 | 1 | 2 | 3;
  } | null;
  /** Centre de la grille de pose (le meuble tenu), `null`: pas de grille. */
  readonly grid: { readonly x: number; readonly y: number } | null;
  /** Contours au sol; une nouvelle liste seulement quand ils changent. */
  readonly marks: readonly DecoMark[];
  /** Meuble survolé ou choisi au clavier, `null`: aucun. */
  readonly hover: string | null;
  /** Sol montré (repère de la carte): la grille et les contours n'en sortent pas. */
  readonly clip: {
    readonly x0: number;
    readonly y0: number;
    readonly x1: number;
    readonly y1: number;
  } | null;
}

/** Rayon de visée sous le pointeur, dans le repère de la carte (x est, y sud, z en hauteur). */
export interface PointerRay {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly dx: number;
  readonly dy: number;
  readonly dz: number;
}

export interface GameRenderer {
  /**
   * Une image: `dt` secondes depuis la précédente, `alpha` l'avancement entre deux pas
   * (`FrameInfo` de la boucle du SDK). Le moteur dessine `view.frame(alpha)`.
   */
  frame(dt: number, alpha?: number): void;
  /**
   * L'image est au noir (ouverture, départ, arrivée): rien ne se voit, donc ce joueur ne doit ni
   * marcher, ni agir, ni lire (`main.ts`). Propre à chaque machine.
   */
  veiled(): boolean;
  /**
   * Le lot de code du tram n'a pas pu être lu: un voyageur ne verra pas sa rame tant qu'il ne se lit
   * pas. Un modèle de rame manquant ne compte pas: la rame se montre alors en forme simple.
   */
  rideFailed(): boolean;
  /**
   * Le joueur ne voit pas ce que ses touches viseraient: au noir (`veiled`), ou pendant qu'une porte
   * ou la nuit change la vue (`passing`). L'interface, elle, ne se ferme que sur `veiled`.
   */
  blind(): boolean;
  passing(): boolean;
  /** Tout fondu est fini: l'image est éclairée à plein. */
  lit(): boolean;
  /** Lieu construit et affiché (`null`: aucun), pour annoncer `place_loaded` à l'hôte. */
  placeId(): string | null;
  /**
   * Commandes de caméra, à donner à chaque pas ou à chaque image: `turn` et `zoom` sont tenues
   * (la dernière valeur compte), `dragPixels` et `wheel` s'ajoutent jusqu'à la prochaine image.
   */
  pushCameraInput(input: CameraInput): void;
  /** Lacet affiché de la caméra (radians, 0: l'écran regarde au nord, sens horaire). */
  cameraYaw(): number;
  /**
   * Déplacement relatif à l'écran vers le repère de la carte: `right` et `up` de -1 à 1. Le
   * résultat se donne tel quel à `StepInput.moveX` et `moveY`.
   */
  moveToWorld(right: number, up: number): { x: number; y: number };
  /**
   * Position du monde (x vers l'est, y vers le sud, `height` en mètres au-dessus du sol) vers les
   * pixels CSS de la fenêtre, pour accrocher l'interface à un objet. `null` hors du champ. Valable
   * après `frame`. Le résultat est réutilisé d'un appel à l'autre: à lire tout de suite.
   */
  projectToScreen(x: number, y: number, height?: number): { x: number; y: number } | null;
  /** Cadrage imposé (démonstration, captures): lacet en degrés, largeur de vue en mètres. */
  setCamera(yawDeg: number, width: number): void;
  /**
   * Vue haute de contrôle (démonstration, mesure): largeur en mètres, vue plongeante; le
   * chargement des tuiles suit toujours la vue de jeu. `null`: retour à la vue de jeu.
   */
  setOverview(width: number | null): void;
  /** Vue imposée par un outil de conception (`ViewOverride`); `null`: retour à la caméra du jeu. */
  setViewOverride(view: ViewOverride | null): void;
  /** Mode déco (`DecoScene`), à redonner à chaque image tant qu'il est ouvert; `null`: fermé. */
  setDeco(scene: DecoScene | null): void;
  /**
   * Rayon sous un point de la fenêtre (pixels CSS), d'après la caméra de la dernière image: le mode
   * déco y cherche le meuble pointé. `null` avant la première image.
   */
  pointerRay(clientX: number, clientY: number): PointerRay | null;
  /**
   * Reconstruit le lieu affiché depuis le contenu de la vue (outil de conception: ses données
   * viennent de changer en mémoire). Sans effet si aucun lieu n'est affiché.
   */
  reloadPlace(): void;
  /** Hauteur du sol affiché en (x, y) (relief d'un grand lieu, m); 0 ailleurs et dans une pièce. */
  groundHeightAt(x: number, y: number): number;
  /** Ce qu'on entend sous ses pas en (x, y) dans un grand lieu (son des pas), `null` sinon. */
  surfaceAt(x: number, y: number): SurfaceKind | null;
  graphics(): GraphicsOptions;
  setGraphics(options: GraphicsOptions): void;
  stats(): RenderStats;
  dispose(): void;
}

function toneMappingOf(name: (typeof RENDER_SETTINGS.renderer)['toneMapping']): ToneMapping {
  switch (name) {
    case 'neutral':
      return NeutralToneMapping;
    case 'agx':
      return AgXToneMapping;
    case 'aces':
      return ACESFilmicToneMapping;
  }
}

/** WebGL2 disponible ? Essai sur un canevas à part: celui du jeu reste libre pour le repli en 2D. */
export function webglAvailable(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (gl === null) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

type Mutable<T> = { -readonly [K in keyof T]-?: T[K] };

/** Coordonnée d'écran (points CSS) de ce qui ne doit pas se voir pendant un passage. */
const OFF_SCREEN = -100_000;

interface LastBody {
  x: number;
  y: number;
  known: boolean;
}

/**
 * Le monde vu par la couche des personnages pendant le trajet: les deux joueurs aux places de la
 * scène du train (corps réécrits à chaque image), sans meuble ni habitant autour d'eux.
 */
interface TripCast {
  readonly world: ReadonlyWorld;
  readonly place: DeepReadonly<PlaceState>;
  readonly bodies: readonly [Body, Body];
  /** Où était chacun à l'image précédente: un changement le pose d'un coup (montée, descente). */
  readonly where: [TripActor['where'] | null, TripActor['where'] | null];
}

const PLAYER_INDICES = [0, 1] as const;
const TAU = Math.PI * 2;

/** Place d'un meuble tenu, réécrite à chaque image (`Engine.collectHeld`). */
interface HeldSlot extends Mutable<HeldDraw> {
  active: boolean;
}

function heldSlot(player: 0 | 1): HeldSlot {
  return { player, prop: null, type: '', x: 0, y: 0, rotation: 0, active: false };
}

function fillHeld(
  slot: HeldSlot | undefined,
  player: 0 | 1,
  from: {
    readonly prop: string | null;
    readonly type: string;
    readonly x: number;
    readonly y: number;
    readonly rotation: 0 | 1 | 2 | 3;
  },
): void {
  if (slot === undefined) return;
  slot.active = true;
  slot.player = player;
  slot.prop = from.prop;
  slot.type = from.type;
  slot.x = from.x;
  slot.y = from.y;
  slot.rotation = from.rotation;
}

/** Plongée au-delà de laquelle le haut du monde ne dit plus où est le haut de l'écran (radians). */
const VERTICAL_PITCH = (80 * Math.PI) / 180;
/** Vue imposée: ni fondu ni image retenue, tout se pose d'un coup. */
const NO_PASSAGE = { exposure: 1, hold: false, cut: false } as const;
/** Dans une pièce, le sol est plat. */
const FLAT = (): number => 0;

function tripCast(world: ReadonlyWorld, place: DeepReadonly<PlaceState>): TripCast {
  const bodies: [Body, Body] = [
    { x: 0, y: 0, facing: 0, speed: 0 },
    { x: 0, y: 0, facing: 0, speed: 0 },
  ];
  const [a, b] = world.players;
  return {
    world: {
      ...world,
      players: [
        { ...a, body: bodies[0], gesture: null, talk: null },
        { ...b, body: bodies[1], gesture: null, talk: null },
      ],
    },
    place: { ...place, objects: {}, villagers: {} },
    bodies,
    where: [null, null],
  };
}

/** Un lot du tramway qui ne s'est pas lu se redemande après ces secondes. */
const TRAM_RETRY_SECONDS = 5;

class Engine implements GameRenderer {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera();
  private readonly rig: CameraRig;
  private readonly cameraSettings: CameraSettings;
  /** Rendu encré (ADR 0023), `null` dans l'ancien rendu en aplats. */
  private readonly ink: InkKit | null;
  private lights: InkLights | null = null;
  /** La vue a été cadrée sur un petit lieu clos (`frameClosedPlace`). */
  private framed = false;
  /** Bâtiments éclairés de l'intérieur: recalculés quand la minute du jeu change. */
  private litBuildings: ReadonlyMap<string, BuildingLight> = new Map();
  private litMinute = Number.NaN;
  /** Pièce et minute dont l'allumage des lampes a été relu (`lightRoom`), et leur liste. */
  private roomLitKey = '';
  private roomLitLamps: readonly Lamp[] | null = null;
  private litFinder: ((x: number, y: number) => LitSpot | null) | null = null;
  private lampHosts: readonly LampHost[] = [];
  private houses: ReadonlyMap<string, TradingHouse> = new Map();
  private openHouses: ReadonlySet<string> = new Set();
  private indoor = false;
  private readonly daylight: Daylight;
  private readonly highlight: TargetHighlight;
  private readonly characters: CharacterLayer;
  private readonly governor: QualityGovernor;
  private readonly groundMaterial: Material;
  private readonly standInMaterial: Material;
  private readonly tableMaterial: Material;
  private readonly tableColor: Color | null;
  private readonly table: Mesh;
  private place: PlaceScene | null = null;
  private tiled: TiledPlace | null = null;
  /** Trains des événements du lieu (grand lieu dont un événement amène un train), `null` sinon. */
  private trains: TrainLayer | null = null;
  /** Tramway du lieu (`tramway/`, lot chargé à l'entrée), et la scène du voyage de ce joueur. */
  private trams: TramLayer | null = null;
  private tramsLoading = false;
  private tramsFailed = false;
  /** Secondes avant de redemander un lot qui ne s'est pas lu. */
  private tramsRetry = Infinity;
  private tramKit: TramRender | null = null;
  private ride: RideScene | null = null;
  /** Passants arrêtés au bord de la voie quand une rame roule. */
  private crowdYield: CrowdYield | null = null;
  /** Foule d'ambiance du lieu (ADR 0026): seulement s'il la déclare (`foule.json`). */
  private crowd: CrowdLayer | null = null;
  /** Pieds affichés des deux joueurs, relus à chaque image pour le pas de côté de la foule. */
  private readonly crowdPlayers: ({ readonly x: number; readonly y: number } | null)[] = [
    null,
    null,
  ];
  /** Fumée des cheminées du lieu (rendu encré), `null` sans cheminée qui fume. */
  private smoke: ChimneySmoke | null = null;
  /** Ombres des poissons dans les coins de pêche du lieu (rendu encré), `null` s'il n'en a pas. */
  private fish: FishShadows | null = null;
  /** Ardoises de boutique du lieu (rendu encré), `null` s'il n'en a pas. */
  private slates: ShopSlateLayer | null = null;
  /** Option des effets: la fumée est-elle dessinée ? */
  private smokeOn = true;
  /** Opacité d'un bâtiment livré (effacé devant le joueur): sa fumée suit. Créée une fois. */
  private readonly smokeOpacity = (id: string): number => this.tiled?.buildingOpacity(id) ?? 1;
  /** Véhicules de voie des joueurs (`lieu/vehicules.ts`), `null` dans un lieu qui n'en a pas. */
  private vehicles: RailVehicleLayer | null = null;
  private skittles: SkittlesLayer | null = null;
  /** Assiettes d'un service de restaurant: seulement dans un lieu qui en a un. */
  private service: ServiceLayer | null = null;
  /** Caméra de la partie de quilles: part du glissement (0 à 1), cadrage d'avant et cadrage visé. */
  private skittlesBlend = 0;
  private skittlesSaved: { yaw: number; width: number } | null = null;
  private skittlesGoal: { x: number; y: number; yaw: number; width: number } | null = null;
  /** Barrières de passage à niveau du lieu (`lieu/barrieres.ts`), `null` s'il n'en a pas. */
  private barriers: BarrierLayer | null = null;
  private beasts: BeastLayer | null = null;
  private readonly fog = new Fog(0x000000, 1e4, 2e4);
  private overview: number | null = null;
  /** Vue imposée par un outil de conception, `null` en jeu. */
  private imposed: ViewOverride | null = null;
  /** Dernier état dessiné sous une vue imposée (son remplacement repose les personnages). */
  private imposedWorld: ReadonlyWorld | null = null;
  /** Mode déco: scène demandée, part du glissement de caméra (0 à 1), lacet et pose visés. */
  private deco: DecoScene | null = null;
  private decoBlend = 0;
  private decoYaw = 0;
  private readonly decoGoal: Mutable<CameraPose> = { x: 0, y: 0, yaw: 0, pitch: 0, width: 1 };
  private readonly decoPose: Mutable<CameraPose> = { x: 0, y: 0, yaw: 0, pitch: 0, width: 1 };
  private readonly decoLayer: DecoLayer;
  /** Rebond et poussière à la pose d'un meuble (événement `deco_changed`), chez les deux joueurs. */
  private readonly poseFx: PoseEffects;
  /** Obstacles des verrous: affaissement et montée des restes à l'ouverture (`lieu/verrous.ts`). */
  private readonly lockFx: LockTransitions;
  private readonly poseSpot: { -readonly [K in keyof PoseSpot]: PoseSpot[K] } = {
    x: 0,
    y: 0,
    halfW: 0,
    halfH: 0,
    dust: false,
  };
  private poseState: DeepReadonly<PlaceState> | null = null;
  private pixelsPerMetre = 1;
  /** Où est ce meuble posé, pour l'effet de pose (`null` tant que l'état ne le montre pas). */
  private readonly poseSpotOf = (id: string): PoseSpot | null => {
    const placed = this.poseState?.placed.find((p) => p.id === id);
    const def = placed === undefined ? undefined : this.options.view.content.props[placed.type];
    if (placed === undefined || def === undefined) return null;
    const size = placed.rotation % 2 === 0 ? def.size : { w: def.size.h, h: def.size.w };
    const spot = this.poseSpot;
    spot.x = placed.x;
    spot.y = placed.y;
    spot.halfW = size.w / 2;
    spot.halfH = size.h / 2;
    spot.dust = (def.deco?.layer ?? 'floor') === 'floor' || def.deco?.layer === 'rug';
    return spot;
  };
  private readonly poseBounce = (id: string): number => this.poseFx.bounceOf(id);
  /** Réaction de l'objet touché et particules quand un geste porte (`gestes/`), chez les deux joueurs. */
  private readonly gestureFx: GestureFeedbackLayer;
  /** Onomatopées au-dessus de la tête des habitants (« pff »), lues dans l'état partagé. */
  private readonly signs: SignLayer;
  private readonly signStage: SignStage = {
    groundAt: (x, y) => this.groundAt(x, y),
    visibleAt: (x, y) => this.visibleAt(x, y),
  };
  /** Briques de la rue: oiseaux nourris qui accourent, cadran de qui attend un passage. */
  private readonly street: StreetLayer;
  private readonly streetStage: StreetStage = {
    groundAt: (x, y) => this.groundAt(x, y),
    playerPosition: (index) => this.characters.playerPosition(index),
    visibleAt: (x, y) => this.visibleAt(x, y),
  };
  private readonly gestureStage: GestureStage = {
    objectOf: (id) => this.place?.lend(id) ?? null,
    groundAt: (x, y) => this.groundAt(x, y),
    playerPosition: (index) => this.characters.playerPosition(index),
  };
  /** Meubles tenus au mode déco, tels qu'on les dessine (relus à chaque image, sans allocation). */
  private readonly decoHeld: HeldSlot[] = [heldSlot(0), heldSlot(1)];
  private readonly heldShown: HeldSlot[] = [];
  private readonly rayPoint = new Vector3();
  private readonly rayDir = new Vector3();
  private readonly ray: Mutable<PointerRay> = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 };
  private signature = Number.NaN;
  private heldSig = Number.NaN;
  /** Empreinte de ce que montrent les récoltables (`recoltes.ts`), lue à chaque image. */
  private harvested = Number.NaN;
  /** Empreinte des meubles absents et des portes fermées (`presents.ts`), lue à chaque image. */
  private mapped = Number.NaN;
  /** Contenu et monde de l'image, relus par les récoltables (gardé: aucune allocation par image). */
  private harvestLook: { content: Content; world: ReadonlyWorld } | null = null;
  private resolutionStep = 0;
  private adaptiveLight = false;
  private surface: DisplaySurface = {
    cssWidth: 1,
    cssHeight: 1,
    devicePixelRatio: 1,
    devicePixels: null,
  };
  private bufferWidth = 0;
  private bufferHeight = 0;
  private aspect = 1;
  /** Objets réutilisés d'une image à l'autre: aucune allocation dans `frame`. */
  private readonly input: Mutable<CameraInput> = { turn: 0, zoom: 0, dragPixels: 0, wheel: 0 };
  private readonly target = { x: 0, y: 0, speed: 0, facing: 0 };
  private readonly projected = new Vector3();
  private readonly screenPoint = { x: 0, y: 0 };
  /** Hauteur du sol affiché sous un point de la carte (relief d'un grand lieu), 0 ailleurs. */
  /** Altitude de base sous le point visé (m); 0 dans un lieu sans étage. */
  private rise = 0;
  private readonly groundAt = (x: number, y: number): number => this.tiled?.heightAt(x, y) ?? 0;
  private readonly waterAt = (x: number, y: number): number | null =>
    this.tiled?.waterSurfaceAt(x, y) ?? null;
  /** Sous un voyageur debout dans une rame, le plancher; ailleurs, le sol. */
  private readonly standAt = (x: number, y: number): number =>
    this.trams?.floorAt(x, y) ?? this.groundAt(x, y);
  private readonly resolveAim = (id: string): Aimable | null =>
    this.place?.aimable(id) ??
    this.trams?.aimable(id) ??
    this.vehicles?.aimable(id) ??
    this.characters.aimable(id);
  private frameMs = 0;
  private readonly subjects: { x: number; y: number; z: number }[] = [];
  private readonly toCamera = { x: 0, y: 1, z: 0 };
  private readonly background = new Color();
  /** Exposition des fondus au noir (sommeil, train), de 0 à 1. */
  private fade = 1;
  private readonly inkFrame: Mutable<InkFrame> = {
    dt: 0,
    minutes: 0,
    sheet: null,
    weather: null,
    indoor: false,
    place: null,
    focusX: 0,
    focusZ: 0,
    focusY: 0,
    rise: 0,
    viewRadius: 1,
    shelterRevision: 0,
    toCamera: this.toCamera,
    lights: null,
    exposure: 1,
    width: 1,
    height: 1,
    backdrop: null,
    room: false,
    blind: false,
    steady: false,
  };
  /** Temps restant du fondu de sommeil (s), 0: aucun. */
  private sleepFade = 0;
  /** Lumière du fondu de sommeil à cette image (0 à 1). */
  private sleepLight = 1;
  /** Espaces du lieu (le dehors et ses pièces), `null` pour un lieu sans pièce. */
  private spaces: Spaces | null = null;
  /** Espace dessiné: la pièce du joueur local, `null` dehors; `undefined`: pas encore posé. */
  private room: string | null | undefined = undefined;
  /** Portes du dehors où mène la pièce affichée: les tuiles s'y construisent d'avance. */
  private exits: readonly Spot[] = [];
  private bounds: MapBounds = { width: 1, height: 1 };
  /** Fondu des passages de porte: le joueur local déplacé d'un coup. */
  private readonly passage = new PassageFade();
  /** Position de chaque joueur à l'image passée, pour reconnaître un déplacement d'un coup. */
  private readonly lastBodies: readonly [LastBody, LastBody] = [
    { x: 0, y: 0, known: false },
    { x: 0, y: 0, known: false },
  ];
  /** Joueur caché pour cette image: l'autre, en plein passage (ni à la porte ni arrivé). */
  private readonly hidden: [boolean, boolean] = [false, false];
  /** Ce que montrait la dernière image, redessiné tel quel pendant que le noir tombe. */
  private readonly held = { x: 0, y: 0, radius: 1, valid: false };
  /** Vrai pendant ces images retenues: l'état est déjà ailleurs, rien ne s'accroche à l'écran. */
  private holding = false;
  private readonly visibleAt = (x: number, y: number): boolean =>
    this.spaces === null || this.spaces.at(x, y) === (this.room ?? null);
  private readonly volumeShown = (volume: SceneVolume): boolean =>
    this.spaces === null || this.spaces.shows(this.room ?? null, volume.x, volume.y);
  /** Scène du trajet, construite à l'entrée dans le train et libérée à l'arrivée. */
  private trip: TripScene | null = null;
  private tripCast: TripCast | null = null;
  /** Temps de la scène affiché (s): suit celui de l'état, sans à-coups chez l'invité. */
  private tripClock = 0;
  private readonly tripFrame = createTripFrame();
  /** Lanternes que portent les joueurs, dans un lieu qui en déclare. */
  private readonly falots = new Falots();
  private readonly tripLights: { lamps: InkLights['lamps']; windows: InkLights['windows'] } = {
    lamps: [],
    windows: [],
  };
  private readonly tripPose: Mutable<CameraPose> = { x: 0, y: 0, yaw: 0, pitch: 0, width: 1 };
  private readonly cut = new Cut();
  private readonly offEvent: () => void;
  private disposed = false;

  constructor(private readonly options: RenderOptions) {
    const settings = RENDER_SETTINGS.renderer;
    const wanted = options.style ?? INK_SETTINGS.style;
    // Sans les extensions du rendu encré (cible à virgule): l'ancien rendu, plutôt qu'un écran noir.
    const style: RenderStyle = wanted === 'encre' && !inkSupported() ? 'aplats' : wanted;
    this.renderer = new WebGLRenderer({
      canvas: options.canvas,
      ...(style === 'encre' ? { context: inkContext(options.canvas) } : {}),
      // En encre, seul un triangle plein écran atteint le canevas (ADR 0023): l'anticrénelage du
      // canevas n'y lisse rien et coûte sa mémoire et sa résolution à chaque image.
      antialias: settings.antialias && style !== 'encre',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = toneMappingOf(settings.toneMapping);
    this.renderer.toneMappingExposure = settings.exposure;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.ink =
      style === 'encre'
        ? new InkKit(undefined, { reducedMotion: options.reducedMotion ?? false })
        : null;
    this.cameraSettings = gameCameraSettings(this.ink === null ? 'aplats' : 'encre');
    this.rig = new CameraRig(this.cameraSettings, options.reducedMotion === true);
    if (this.ink === null) {
      this.groundMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
      this.standInMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
      const table = new MeshStandardMaterial({ roughness: 1 });
      this.tableMaterial = table;
      this.tableColor = table.color;
    } else {
      // Un seul matériau pour le sol, les formes provisoires et la table: un seul programme.
      this.groundMaterial = this.ink.volume;
      this.standInMaterial = this.ink.volume;
      this.tableMaterial = this.ink.volume;
      this.tableColor = null;
      this.scene.add(this.ink.air);
      this.scene.add(this.ink.precipitation);
    }
    this.scene.background = this.background;
    // Brume toujours présente (un seul jeu de programmes), sans effet hors des grands lieux.
    this.scene.fog = this.fog;

    this.table = createTable(this.tableMaterial, this.ink !== null);
    this.scene.add(this.table);

    this.daylight = new Daylight(this.scene);
    this.highlight = new TargetHighlight(
      options.reducedMotion ?? false,
      RENDER_SETTINGS.target,
      this.ink === null ? null : { kit: this.ink, groundAt: this.groundAt },
    );
    this.decoLayer = new DecoLayer(this.ink);
    this.scene.add(this.decoLayer.root);
    this.poseFx = new PoseEffects(this.ink !== null);
    this.scene.add(this.poseFx.points);
    this.gestureFx = new GestureFeedbackLayer(options.view, this.scene, this.ink !== null);
    this.signs = new SignLayer(this.scene, this.ink !== null);
    this.street = new StreetLayer(
      options.view,
      this.scene,
      this.standInMaterial,
      this.ink !== null,
    );
    this.lockFx = new LockTransitions(options.reducedMotion === true);
    this.characters = (options.characters ?? createStandInCharacters)({
      root: this.scene,
      playerColors: options.playerColors,
      ink: this.ink,
    });
    this.governor = new QualityGovernor(options.graphics ?? DEFAULT_GRAPHICS_OPTIONS, () =>
      usefulResolutionSteps(
        this.surface,
        RENDER_SETTINGS.dynamicResolution.steps,
        sizeSettingsOf(this.governor.currentProfile().resolution),
      ),
    );
    this.applyProfile(this.governor.currentProfile());
    this.offEvent = options.view.onEvent((event) => {
      if (event.type === 'unstuck') this.characters.snap(event.player);
      else if (event.type === 'vehicle_stroke') {
        // Le balancier bascule au pas même du coup, sans attendre l'état du lieu.
        if (event.kind === 'push' || event.kind === 'jam')
          this.vehicles?.stroke(event.vehicle, event.player);
      } else if (event.type === 'deco_changed' && event.action === 'drop' && event.prop !== null)
        this.poseFx.begin(event.prop);
      else if (event.type === 'day_started' && event.slept)
        this.sleepFade = RENDER_SETTINGS.sleepFade.seconds;
    });
  }

  /** Exposition du fondu de sommeil: 1 hors fondu, descend à 0, tient, puis remonte. */
  private fadeExposure(dt: number): number {
    this.sleepFade = Math.max(0, this.sleepFade - dt);
    const { seconds, holdPart } = RENDER_SETTINGS.sleepFade;
    const progress = 1 - this.sleepFade / seconds;
    const ramp = (1 - holdPart) / 2;
    // Descend, tient, remonte: la plus claire des deux pentes, jamais sous 0.
    this.sleepLight = Math.max(0, 1 - progress / ramp, (progress - ramp - holdPart) / ramp);
    return this.sleepLight;
  }

  /** Passe au noir dès cette image, même si son exposition est déjà calculée. */
  private startCut(): void {
    this.cut.start();
    this.ink?.expectScene();
    this.fade = 0;
    this.renderer.toneMappingExposure = 0;
  }

  /**
   * Une image du trajet: le lieu d'arrivée se construit derrière (il est caché), le train et les
   * deux personnages se dessinent à sa place. Tout se déduit du temps de la scène (`tripSeconds`):
   * l'hôte et l'invité voient la même chose.
   */
  private drawTrip(dt: number, alpha: number, world: ReadonlyWorld): boolean {
    const state = world.places[world.common.place];
    if (this.trip === null) {
      if (state === undefined) return false;
      this.trip = new TripScene(
        this.standInMaterial,
        TRIP_SETTINGS,
        this.ink !== null,
        this.options.models ?? null,
      );
      this.scene.add(this.trip.root);
      this.tripCast = tripCast(world, state);
      this.tripClock = tripSeconds({ world });
      this.characters.reset();
      this.highlight.release();
      this.startCut();
    }
    const cast = this.tripCast;
    if (cast === null) return false;
    if (this.place !== null) this.place.root.visible = false;
    if (this.trains !== null) this.trains.root.visible = false;
    if (this.crowd !== null) this.crowd.mesh.visible = false;
    if (this.vehicles !== null) this.vehicles.root.visible = false;
    if (this.skittles !== null) this.skittles.root.visible = false;
    if (this.service !== null) this.service.root.visible = false;
    this.table.visible = false;
    this.trip.root.visible = true;

    // Horloge de la scène: elle avance à l'image et se recale doucement sur celle de l'état.
    // Suspendue tant qu'un joueur est au noir: le train attend, sans trembler.
    const held = world.common.travel?.heldAt !== undefined;
    const wanted = tripSeconds({ world }) + (held ? 0 : alpha / SIM_HZ);
    if (!held) this.tripClock += dt;
    const gap = wanted - this.tripClock;
    if (Math.abs(gap) > 0.3) this.tripClock = wanted;
    else this.tripClock += gap * 0.1;
    const arrival = world.common.travel?.arrival;
    const frame = tripFrame(
      this.tripClock,
      tripLength(this.options.view.content.settings.travel, arrival),
      this.tripFrame,
      TRIP_SETTINGS,
      arrival?.berthed === true,
    );
    this.trip.apply(frame);
    for (const index of PLAYER_INDICES) {
      const actor = frame.players[index];
      const body = cast.bodies[index];
      body.x = actor.x;
      body.y = actor.y;
      body.facing = actor.facing;
      body.speed = actor.speed;
      if (cast.where[index] !== actor.where) this.characters.snap(index);
      cast.where[index] = actor.where;
    }
    const c = TRIP_SETTINGS.camera;
    const pose = this.tripPose;
    pose.x = c.x;
    pose.y = c.y;
    pose.yaw = (c.yawDeg * Math.PI) / 180;
    pose.pitch = (c.pitchDeg * Math.PI) / 180;
    pose.width = frame.cameraWidth;
    this.characters.update({ dt, world: cast.world, place: cast.place, cameraYaw: pose.yaw });
    this.poseCamera(pose);
    this.trip.fade(dt, frame.players, this.toCamera);
    // Le bourg se construit derrière, autour du quai où l'on descendra: rien ne fige à l'arrivée.
    const landing = world.players[this.options.view.localIndex() ?? 0].body;
    if (!this.prepareOutside([landing])) this.place?.regroup();
    this.highlight.update(dt, null, this.resolveAim);
    this.daylight.update(world.minutes, pose.x, pose.y, viewRadius(pose, this.aspect));
    this.background.copy(this.daylight.tableColor);
    this.indoor = false;
    this.forgetPassage();
    // La lampe de l'autorail: ses vitres et sa flaque la nuit, rien d'autre n'éclaire la scène.
    this.tripLights.lamps = this.trip.lamps;
    this.draw(dt, world, pose.x, pose.y, viewRadius(pose, this.aspect), this.tripLights);
    this.measure(dt);
    return true;
  }

  /** Construit d'avance, un peu par image, les tuiles de la première image dehors; vrai si occupé. */
  private prepareOutside(spots: readonly Spot[]): boolean {
    if (spots.length === 0 || this.tiled === null) return false;
    return this.tiled.prepare(spots, viewRadius(this.rig.pose(), this.aspect));
  }

  /** Arrivée: le train disparaît, le lieu revient, les personnages se posent au quai d'arrivée. */
  private endTrip(): void {
    if (this.trip === null) return;
    this.trip.dispose();
    this.trip = null;
    this.tripCast = null;
    if (this.place !== null) this.place.root.visible = true;
    this.characters.reset();
    this.startCut();
  }

  /** Redemande le lot du tramway après un échec, si l'on est toujours dans un lieu qui a un réseau. */
  private retryTrams(dt: number, id: string | null): void {
    if (this.tramsRetry === Infinity) return;
    this.tramsRetry -= dt;
    const place = this.options.view.content.places[id ?? ''];
    if (this.tramsRetry > 0 || id === null || place === undefined) return;
    this.tramsRetry = Infinity;
    if (this.options.view.content.time.trams[id] !== undefined) this.loadTrams(id, place);
  }

  /** Demande le lot du tramway, puis pose ses rames si l'on est toujours dans ce lieu. */
  private loadTrams(id: string, place: PlaceContent): void {
    if (this.tramKit !== null) {
      this.placeTrams(this.tramKit, place);
      return;
    }
    this.tramsLoading = true;
    const models = this.options.models?.need?.(LATE_DECORS);
    void Promise.all([loadTramRender(), models]).then(
      ([kit]) => {
        this.tramsLoading = false;
        this.tramsRetry = Infinity;
        this.tramsFailed = false;
        this.tramKit = kit;
        if (this.disposed || this.place?.description.id !== id || this.trams !== null) return;
        this.placeTrams(kit, place);
        this.refreshLights(this.place);
      },
      () => {
        // Le lot ne s'est pas lu: la partie continue sans ses rames, et on le redemande.
        this.tramsLoading = false;
        this.tramsRetry = TRAM_RETRY_SECONDS;
        this.tramsFailed = true;
      },
    );
  }

  private placeTrams(kit: TramRender, place: PlaceContent): void {
    this.trams = new kit.TramLayer(
      place,
      this.options.view.content,
      this.options.models ?? null,
      { standIn: this.standInMaterial, ink: this.ink?.volume ?? null },
      this.groundAt,
    );
    this.crowdYield = new kit.CrowdYield(place);
    this.scene.add(this.trams.root, this.trams.shelter);
    this.shelterStreet();
  }

  private dropTrams(): void {
    this.endRide();
    this.trams?.dispose();
    this.trams = null;
    this.crowdYield = null;
  }

  /** Un voyageur parti hors de la vue ne se dessine pas. */
  private hiddenPlayers(): readonly [boolean, boolean] {
    const away = this.trams?.away;
    if (away === undefined) return this.hidden;
    return [this.hidden[0] || away[0], this.hidden[1] || away[1]];
  }

  /**
   * Ce joueur est en tram entre deux quartiers: la ville défile à la place de la rue (l'autre
   * joueur, resté à quai, voit toujours la sienne).
   */
  private drawRide(dt: number, world: ReadonlyWorld, local: 0 | 1): boolean {
    const kit = this.tramKit;
    const state = world.places[world.common.place];
    const { content } = this.options.view;
    const moment =
      kit === null || this.trams === null || this.imposed !== null
        ? null
        : kit.rideMoment(content, world, this.trams, local);
    if (kit === null || moment === null || state === undefined) {
      this.endRide();
      return false;
    }
    if (this.ride === null) {
      const line = content.time.trams[world.common.place]?.lines[moment.line];
      this.ride = new kit.RideScene(
        this.standInMaterial,
        this.ink !== null,
        this.options.models ?? null,
        line?.consist ?? [],
      );
      this.ride.showLine(line?.letter ?? 'A');
      this.scene.add(this.ride.root, this.ride.shelter);
      this.ink?.setShelterRoots([this.ride.shelter]);
      this.tripCast = tripCast(world, state);
      this.characters.reset();
      this.highlight.release();
      this.startCut();
    }
    const cast = this.tripCast;
    if (cast === null) return false;
    this.showStreet(false);
    const frame = this.ride.apply(moment, dt, this.trams?.minutes ?? world.minutes);
    for (const index of PLAYER_INDICES) {
      const actor = frame.players[index];
      const body = cast.bodies[index];
      body.x = actor.x;
      body.y = actor.y;
      body.facing = actor.facing;
      body.speed = actor.speed;
    }
    const floor = frame.players[local].z ?? 0;
    const pose = this.tripPose;
    Object.assign(pose, frame.camera);
    this.characters.update({
      dt,
      world: cast.world,
      place: cast.place,
      cameraYaw: pose.yaw,
      hidden: [!frame.players[0].visible, !frame.players[1].visible],
      ground: () => floor,
    });
    this.poseCamera(pose);
    this.ride.fade(dt, frame.players, this.toCamera);
    this.highlight.update(dt, null, this.resolveAim);
    const radius = viewRadius(pose, this.aspect);
    this.daylight.update(world.minutes, pose.x, pose.y, radius);
    this.background.copy(this.daylight.tableColor);
    this.indoor = false;
    this.forgetPassage();
    // La ville continue de se bâtir, cachée, là où il descendra.
    const ahead = kit.rideAhead(content, world, local);
    this.tiled?.update(dt, ahead.x, ahead.y, radius, 0, [], this.toCamera);
    this.tripLights.lamps = this.ride.lamps;
    this.draw(dt, world, pose.x, pose.y, radius, this.tripLights);
    this.measure(dt);
    return true;
  }

  /** Montre ou cache tout ce qui est dans la rue. */
  private showStreet(shown: boolean): void {
    if (this.place !== null) this.place.root.visible = shown;
    if (this.tiled !== null) this.tiled.root.visible = shown;
    if (this.trains !== null) this.trains.root.visible = shown;
    if (this.smoke !== null) this.smoke.mesh.visible = shown && this.smokeOn;
    if (this.fish !== null) this.fish.mesh.visible = shown;
    if (this.trams !== null) this.trams.root.visible = shown;
    if (this.crowd !== null) this.crowd.mesh.visible = shown;
    if (this.vehicles !== null) this.vehicles.root.visible = shown;
    if (this.skittles !== null) this.skittles.root.visible = shown;
    if (this.service !== null) this.service.root.visible = shown;
    this.table.visible = shown;
  }

  private endRide(): void {
    if (this.ride === null) return;
    this.ride.dispose();
    this.ride = null;
    this.shelterStreet();
    this.tripCast = null;
    this.showStreet(true);
    this.characters.reset();
    this.rig.detach();
    this.startCut();
  }

  /** Ce qui abrite de la pluie et de la neige dans la rue: le décor fixe, et la rame où l'on voit. */
  private shelterStreet(): void {
    this.ink?.setShelterRoots([
      ...(this.tiled === null ? [] : [this.tiled.root]),
      ...(this.place === null ? [] : [this.place.root]),
      ...(this.trams === null ? [] : [this.trams.shelter]),
    ]);
  }

  /** Arrivée dans un lieu, scène du train: aucun saut à fondre, aucune image à retenir. */
  private forgetPassage(): void {
    this.passage.reset();
    this.held.valid = false;
    this.holding = false;
    for (const last of this.lastBodies) last.known = false;
    this.hidden[0] = false;
    this.hidden[1] = false;
  }

  /** Dessine le dehors ou la seule pièce `room`, et y borne la vue. */
  private showSpace(room: string | null, place: PlaceScene): void {
    this.room = room;
    this.bounds = this.spaces?.bounds(room) ?? place.description;
    const map = this.options.view.content.places[place.description.id]?.map;
    this.exits =
      room === null || this.spaces === null || map === undefined
        ? []
        : outdoorExits(map, this.spaces, room);
    place.showWhere(this.spaces === null ? null : this.volumeShown);
    this.tiled?.showRoom(room);
    this.refreshLights(place);
  }

  /**
   * Lampes de l'espace affiché (rendu encré): celles de ses meubles et, dans une pièce, ses
   * appliques. Rien n'éclaire à travers un mur, ni du dehors ni d'une pièce voisine.
   */
  private refreshLights(place: PlaceScene): void {
    if (this.ink === null) return;
    const volumes =
      this.spaces === null ? place.volumes() : [...place.volumes()].filter(this.volumeShown);
    const outdoor = this.tiled !== null && (this.room ?? null) === null;
    this.lights = placeLights(
      volumes,
      this.tiled?.lights(this.room ?? null) ?? null,
      undefined,
      undefined,
      {
        outdoor,
        heightAt: (this.tiled?.relief ?? null) === null ? null : this.groundAt,
        hosts: outdoor ? this.lampHosts : [],
        glassOf: (volume) => place.glassOf(volume),
      },
    );
    // Dehors, les lampes des trains (éteintes tant que leur véhicule n'est pas là) suivent leur caisse.
    if (outdoor && this.trains !== null && this.trains.lamps.length > 0)
      this.lights = {
        lamps: [...this.lights.lamps, ...this.trains.lamps],
        windows: this.lights.windows,
      };
    if (outdoor && this.trams !== null && this.trams.lamps.length > 0)
      this.lights = {
        lamps: [...this.lights.lamps, ...this.trams.lamps],
        windows: this.lights.windows,
      };
    // Falots des joueurs, dans un lieu qui en déclare: ils suivent leur porteur (`falots.ts`).
    this.falots.setPlace(this.options.view.content.places[place.description.id]?.def.lantern);
    if (outdoor && this.falots.lamps.length > 0)
      this.lights = {
        lamps: [...this.lights.lamps, ...this.falots.lamps],
        windows: this.lights.windows,
      };
  }

  /** Minute continue de l'horloge du jeu (`clockMinute`), clé du fondu et des lampes de pièce. */
  private lightMinute(world: ReadonlyWorld): number {
    return clockMinute(
      world.minutes,
      world.common.day,
      this.options.view.content.settings.clock.dayStart,
    );
  }

  /**
   * Fenêtres et lanternes de porte selon la vie du lieu (`lieu/eclairage.ts`): la table des
   * bâtiments éclairés est refaite quand la minute du jeu change, le fondu se fait à chaque image.
   */
  private lightBuildings(dt: number, world: ReadonlyWorld, place: PlaceContent | undefined): void {
    const tiled = this.tiled;
    if (tiled === null || this.ink === null || place === undefined) return;
    const minute = this.lightMinute(world);
    // Après un saut du temps, l'éclairage prend tout de suite son état (`fadeStep`).
    const step = fadeStep(this.litMinute, minute, dt);
    if (minute !== this.litMinute) {
      this.litMinute = minute;
      this.litFinder ??= buildingFinder(place);
      this.litBuildings = buildingLights(
        { content: this.options.view.content, world },
        place,
        gameLightSheets(place.def.id),
        undefined,
        this.litFinder,
      );
      this.openHouses = openHouses(
        { content: this.options.view.content, world },
        place,
        this.houses,
      );
    }
    tiled.lightBuildings(this.litBuildings, step, this.openHouses);
    for (const lamp of this.lights?.lamps ?? [])
      if (lamp.follows !== undefined) lamp.share = tiled.buildingShare(lamp.follows);
  }

  /**
   * Lampes de la pièce affichée: éteintes si la pièce ne s'éclaire pas (`isRoomUnlit`: pas encore
   * bâtie, ou toutes ses entrées fermées). Relu quand la minute du jeu ou la pièce change.
   */
  private lightRoom(room: string, world: ReadonlyWorld, place: PlaceContent | undefined): void {
    const lamps = this.lights?.lamps;
    if (place === undefined || lamps === undefined) return;
    const key = `${room}@${String(this.lightMinute(world))}`;
    if (key === this.roomLitKey && lamps === this.roomLitLamps) return;
    this.roomLitKey = key;
    this.roomLitLamps = lamps;
    const look = { content: this.options.view.content, world };
    const share = isRoomUnlit(look, place, room) ? 0 : 1;
    // Le feu d'un foyer suit la même horloge que sa baie vue de la rue (`roomHearth`): braise
    // couverte la nuit. Une pièce sans foyer garde ses braises telles quelles.
    this.litFinder ??= buildingFinder(place);
    const hearth = roomHearth(
      look,
      place,
      gameLightSheets(place.def.id),
      room,
      undefined,
      this.litFinder,
    );
    for (const lamp of lamps) {
      const burn = lamp.embers === true && hearth !== null ? hearth : 1;
      lamp.share = share * burn;
      if (lamp.embers === true) lamp.burn = burn;
    }
    this.tiled?.lightRoomWalls(room, share);
  }

  /**
   * Suit les déplacements d'un coup (porte, replacement). Rend vrai pour celui du joueur local:
   * le fondu s'en charge. L'autre joueur se pose sans glisser, caché le temps du saut: chez
   * l'invité, sa position est interpolée entre le départ et l'arrivée pendant une image ou deux.
   */
  private trackJumps(world: ReadonlyWorld, local: 0 | 1): boolean {
    let mine = false;
    for (const index of PLAYER_INDICES) {
      const body = world.players[index].body;
      const last = this.lastBodies[index];
      const jump = jumped(last.known ? last : null, body);
      last.x = body.x;
      last.y = body.y;
      last.known = true;
      if (index === local) mine = jump;
      else {
        this.hidden[index] = jump;
        if (jump) this.characters.snap(index);
      }
    }
    this.hidden[local] = false;
    return mine;
  }

  private applyProfile(profile: RenderProfile): void {
    // En encre, les ombres sont celles du rendu encré (un seul niveau): celles de Three.js dorment.
    const shadows = this.ink === null && profile.shadows.enabled && !this.adaptiveLight;
    this.renderer.shadowMap.enabled = shadows;
    this.daylight.setShadows(shadows, profile.shadows.mapSize);
    this.ink?.setPrecipitationShare(profile.precipitationShare);
    this.smokeOn = profile.smoke;
    this.smoke?.setEnabled(profile.smoke);
    // Le rebond du meuble est un mouvement: l'option « animations réduites » le coupe aussi.
    this.poseFx.setEnabled(profile.placeFx && this.options.reducedMotion !== true);
    this.gestureFx.setEnabled(profile.placeFx && this.options.reducedMotion !== true);
    this.street.setEnabled(this.options.reducedMotion !== true);
    // La taille du tampon est recalculée à la prochaine image.
    this.bufferWidth = 0;
  }

  private resize(): void {
    const canvas = this.options.canvas;
    const cssWidth = canvas.clientWidth;
    const cssHeight = canvas.clientHeight;
    const ratio = window.devicePixelRatio;
    if (
      this.bufferWidth !== 0 &&
      cssWidth === this.surface.cssWidth &&
      cssHeight === this.surface.cssHeight &&
      ratio === this.surface.devicePixelRatio
    )
      return;
    this.surface = { cssWidth, cssHeight, devicePixelRatio: ratio, devicePixels: null };
    const profile = this.governor.currentProfile();
    const steps = RENDER_SETTINGS.dynamicResolution.steps;
    const scale = profile.resolution.scale * (steps[this.resolutionStep] ?? 1);
    const size = renderPixelSize(this.surface, scale, false, sizeSettingsOf(profile.resolution));
    this.bufferWidth = size.width;
    this.bufferHeight = size.height;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size.width, size.height, false);
    this.aspect = Math.max(1, cssWidth) / Math.max(1, cssHeight);
  }

  /** La végétation semée des grands lieux en modèles livrés, si la source des décors les fournit. */
  private plants(): TilePlants | null {
    const models = this.options.models;
    if (models?.geometryOf === undefined) return null;
    const { content } = this.options.view;
    return {
      geometryOf: (model) => models.geometryOf?.(model) ?? null,
      winter: () => {
        const day = this.options.view.world()?.common.day;
        return day !== undefined && seasonOf(content.settings.clock, day) === 'winter';
      },
    };
  }

  private loadPlace(id: string): void {
    this.highlight.release();
    this.gestureFx.release();
    this.street.release();
    this.place?.dispose();
    this.place = null;
    this.tiled?.dispose();
    this.tiled = null;
    this.dropTrams();
    this.trains?.dispose();
    this.trains = null;
    this.crowd?.dispose();
    this.crowd = null;
    this.vehicles?.dispose();
    this.vehicles = null;
    this.skittles?.dispose();
    this.skittles = null;
    this.service?.dispose();
    this.service = null;
    this.smoke?.dispose();
    this.smoke = null;
    this.fish?.dispose();
    this.fish = null;
    this.slates?.dispose();
    this.slates = null;
    this.barriers = null;
    this.beasts = null;
    this.signature = Number.NaN;
    this.harvested = Number.NaN;
    this.mapped = Number.NaN;
    // Le contenu peut avoir changé (`reloadPlace`): rien de lui n'est gardé d'un lieu à l'autre.
    this.harvestLook = null;
    this.lights = null;
    this.litMinute = Number.NaN;
    this.litFinder = null;
    this.litBuildings = new Map();
    this.lampHosts = lampHosts(this.options.view.content, id);
    for (const [building, { clock }] of gameLightSheets(id))
      if (clock !== null) gameClocks.setPace(`${id}/${building}`, clock);
    this.spaces = null;
    this.room = undefined;
    this.exits = [];
    this.forgetPassage();
    this.ink?.setGround(null, 1, 1);
    this.ink?.setShelterRoots([]);
    const content = this.options.view.content;
    const place = content.places[id];
    if (place === undefined) return;
    if (place.interiors.length > 0) this.spaces = new Spaces(place.map, place.interiors);
    // Grand lieu (carte à terrain): sol, décor et bâtiments par tuiles; ses zones pleines ne
    // deviennent pas des dalles (haies, berges, murs les montrent déjà).
    const tiled = place.map.terrain !== undefined;
    // Clôtures de la voie en modèles livrés (rendu encré), si la source des décors en a le modèle.
    const fences =
      tiled &&
      this.ink !== null &&
      (this.options.models?.instantiate(TILE_SETTINGS.decor.fenceModel) ?? null) !== null
        ? fenceVolumes(fenceRuns(placeGroundField(place.map, TILE_SETTINGS)))
        : [];
    const description = describePlace(
      content,
      place,
      // Repères des coins de pêche et des zones à insectes: fixes, tirés des données du lieu.
      [
        ...markerVolumes(content, id),
        ...beyondVolumes(place),
        ...fences,
        ...(this.options.extras?.(id) ?? []),
      ],
      undefined,
      !tiled,
    );
    // Le grand lieu d'abord: son relief donne la hauteur du sol à ce qui se pose dessus.
    if (tiled) {
      const buildings = this.options.buildings;
      this.houses = tradingHouses(this.options.view.content, place);
      this.tiled = new TiledPlace(
        place.map,
        TILE_SETTINGS,
        this.ink,
        place.interiors,
        buildings === undefined ? null : { place: id, source: buildings },
        description.volumes
          .filter((volume) => volume.shape === 'box' && volume.model !== null)
          .map((volume) => {
            const size = footprint(volume);
            return {
              x0: volume.x - size.w / 2,
              z0: volume.y - size.h / 2,
              x1: volume.x + size.w / 2,
              z1: volume.y + size.h / 2,
              height: volume.base + volume.height,
            };
          }),
        this.plants(),
        fences.length > 0,
        this.options.allFaces === true
          ? { ...HARVEST_LOOK, semis: { ...HARVEST_LOOK.semis, minPitchDeg: null } }
          : HARVEST_LOOK,
        {
          crowd: CrowdLayer.wanted(place),
          houses: this.houses,
        },
      );
      this.tiled.eye.camera = this.camera;
      this.tiled.daylight = (room) => passageDaylight(place, content.props, room);
      this.scene.add(this.tiled.root);
    }
    this.place = new PlaceScene(
      description,
      {
        ground: this.groundMaterial,
        standIn: this.standInMaterial,
        ink: this.ink?.volume ?? null,
        outside: place.def.ambience?.outside ?? null,
      },
      this.options.models ?? null,
      !tiled,
      // Meubles et objets se posent sur le sol tel qu'il est affiché (relief d'un grand lieu).
      (this.tiled?.relief ?? null) === null ? null : this.groundAt,
      // Un décor flottant (nénuphars) se pose à la surface de l'eau de sa case.
      this.tiled === null ? null : this.waterAt,
    );
    this.scene.add(this.place.root);
    if (this.ink !== null && this.tiled !== null) {
      const { spaces } = this;
      this.place.groupFixed(this.tiled.eye, (v) => spaces?.shows(null, v.x, v.y) ?? true);
    }
    if (this.ink !== null) {
      const slates = new ShopSlateLayer(content, id, this.ink.uniforms);
      this.slates = slates.size > 0 ? slates : null;
    }
    const barriers = new BarrierLayer(content, place);
    this.barriers = barriers.size > 0 ? barriers : null;
    const beasts = new BeastLayer(content, place);
    this.beasts = beasts.size > 0 ? beasts : null;
    if (tiled && TrainLayer.wanted(content, id)) {
      this.trains = new TrainLayer(
        place,
        content,
        this.options.models ?? null,
        { standIn: this.standInMaterial, ink: this.ink?.volume ?? null },
        this.groundAt,
      );
      this.scene.add(this.trains.root);
    }
    if (tiled && content.time.trams[id] !== undefined) this.loadTrams(id, place);
    // Foule d'ambiance (rendu encré): un lieu sans `foule.json` n'en crée rien.
    if (this.ink !== null && CrowdLayer.wanted(place)) {
      this.crowd = new CrowdLayer(place, content, this.ink, this.groundAt);
      this.scene.add(this.crowd.mesh);
    }
    if (RailVehicleLayer.wanted(place)) {
      this.vehicles = new RailVehicleLayer(
        place,
        this.options.models ?? null,
        { standIn: this.standInMaterial, ink: this.ink?.volume ?? null },
        this.groundAt,
      );
      this.scene.add(this.vehicles.root);
    }
    // Fumée des cheminées (rendu encré): les conduits des bâtiments livrés qui ont une fumée déclarée.
    if (this.ink !== null && this.tiled !== null) {
      const sources = smokeSources(place, this.tiled.chimneys());
      if (sources.length > 0) {
        this.smoke = new ChimneySmoke(sources, this.ink.uniforms);
        this.smoke.setEnabled(this.smokeOn);
        this.scene.add(this.smoke.mesh);
      }
    }
    if (this.ink !== null && this.tiled !== null && FishShadows.wanted(place)) {
      this.fish = new FishShadows(content, place, this.ink.uniforms, this.waterAt);
      this.scene.add(this.fish.mesh);
    }
    if (Object.keys(place.services).length > 0) {
      this.service = new ServiceLayer(content, this.standInMaterial, this.ink !== null);
      this.scene.add(this.service.root);
    }
    if (SkittlesLayer.wanted(place)) {
      this.skittles = new SkittlesLayer(
        place,
        this.options.models ?? null,
        this.standInMaterial,
        this.ink !== null,
        this.groundAt,
      );
      this.scene.add(this.skittles.root);
    }
    this.ink?.setGround(
      this.tiled?.groundMap ?? this.place.groundMap,
      place.map.width,
      place.map.height,
      this.tiled?.groundShift ?? null,
      this.tiled?.relief?.edges.steps ?? 1,
    );
    this.shelterStreet();
    this.characters.reset();
    this.rig.detach();
    this.frameClosedPlace(place.def.ambience?.indoor === true ? place.map : null);
  }

  /**
   * Rendu encré: un petit lieu clos à sol déclaré (le wagon) se cadre à l'arrivée pour remplir
   * `INK_SETTINGS.camera.closedShare` de l'écran; en le quittant, la vue reprend sa largeur de
   * jeu. Le joueur garde le zoom libre ensuite.
   */
  private frameClosedPlace(map: PlaceContent['map'] | null): void {
    if (this.ink === null) return;
    const s = this.cameraSettings;
    const yawDeg = (this.rig.yawAngle() * 180) / Math.PI;
    const extent = map?.floor === undefined ? null : floorExtent(map.floor, map.width, map.height);
    if (extent !== null) {
      const share = INK_SETTINGS.camera.closedShare;
      this.rig.set(
        yawDeg,
        closedViewWidth(extent, this.rig.yawAngle(), share, s.minWidth, s.defaultWidth),
      );
      this.framed = true;
    } else if (this.framed) {
      this.rig.set(yawDeg, s.defaultWidth);
      this.framed = false;
    }
  }

  /**
   * Caméra de la partie de quilles (conception, paragraphe 10): tant que le joueur local joue, la
   * vue glisse en `SKITTLES.camera.slideSeconds` vers le cadrage de la partie (lacet, largeur,
   * milieu de la piste), puis revient au cadrage d'avant à la fin.
   */
  private frameSkittles(dt: number, local: 0 | 1): void {
    const table = this.options.skittles;
    const game = table?.game ?? null;
    const on = table !== undefined && game !== null && table.holdsCamera(local);
    if (on) {
      const center = laneToWorld(game, SKITTLES.camera.focusU, 0);
      const c = SKITTLES.camera;
      this.skittlesGoal = { x: center.x, y: center.y, yaw: c.yawDeg, width: c.width };
      this.skittlesSaved ??= {
        yaw: (this.rig.yawAngle() * 180) / Math.PI,
        width: this.rig.pose().width,
      };
    }
    const saved = this.skittlesSaved;
    const goal = this.skittlesGoal;
    if (saved === null || goal === null) return;
    const speed = dt / SKITTLES.camera.slideSeconds;
    this.skittlesBlend = Math.max(0, Math.min(1, this.skittlesBlend + (on ? speed : -speed)));
    const e = this.skittlesBlend * this.skittlesBlend * (3 - 2 * this.skittlesBlend);
    // Le plus court chemin entre les deux lacets.
    const turn = ((((goal.yaw - saved.yaw) % 360) + 540) % 360) - 180;
    this.rig.set(saved.yaw + turn * e, saved.width + (goal.width - saved.width) * e);
    this.target.x += (goal.x - this.target.x) * e;
    this.target.y += (goal.y - this.target.y) * e;
    this.target.speed *= 1 - e;
    if (!on && this.skittlesBlend === 0) {
      this.skittlesSaved = null;
      this.skittlesGoal = null;
    }
  }

  /** `rise`: altitude de base du point visé (m); une scène de voyage n'en a pas. */
  private poseCamera(pose: CameraPose, imposed: ViewOverride | null = null, rise = 0): void {
    this.rise = rise;
    const s = this.cameraSettings;
    const dir = towardCamera(pose);
    const focusHeight = (imposed?.focusHeight ?? s.focusHeight) + rise;
    this.toCamera.x = dir.x;
    this.toCamera.y = dir.y;
    this.toCamera.z = dir.z;
    const halfWidth = pose.width / 2;
    const halfHeight = halfWidth / this.aspect;
    const camera = this.camera;
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.near =
      imposed?.clipBefore === undefined
        ? s.near
        : Math.max(s.near, s.distance - imposed.clipBefore);
    camera.far = s.far;
    camera.position.set(
      pose.x + dir.x * s.distance,
      focusHeight + dir.y * s.distance,
      pose.y + dir.z * s.distance,
    );
    // À la verticale (vue de plan d'un outil), le haut de l'écran est le cap du lacet; la plongée
    // du jeu (50 degrés au plus) garde le haut du monde.
    if (pose.pitch > VERTICAL_PITCH) camera.up.set(Math.sin(pose.yaw), 0, -Math.cos(pose.yaw));
    else camera.up.set(0, 1, 0);
    camera.lookAt(pose.x, focusHeight, pose.y);
    camera.updateProjectionMatrix();
  }

  veiled(): boolean {
    if (this.cut.dark || this.rideUnseen(this.options.view.world())) return true;
    // Le lieu où l'on est n'est pas encore construit: l'image qui va le charger fige la machine
    // plusieurs secondes, il faut l'avoir dit avant.
    const place = this.options.view.world()?.common.place;
    return place !== undefined && place !== (this.place?.description.id ?? null);
  }

  /**
   * Ce joueur est en tram et le lot du tramway n'est pas là (lecture longue, ou ratée et redemandée):
   * sans la rame ni la ville, on le verrait debout dans la rue. Le noir tient jusque-là, au plus tard
   * jusqu'à sa descente.
   */
  private rideUnseen(world: ReadonlyWorld | null): boolean {
    if (world === null || this.trams !== null || this.imposed !== null) return false;
    const { place } = world.common;
    if (this.options.view.content.time.trams[place] === undefined) return false;
    return rideOf(world.places[place], this.options.view.localIndex() ?? 0) !== null;
  }

  /**
   * Plus rien n'attend: un lieu à tramway n'est prêt qu'une fois ses rames posées. Sinon, une partie
   * reprise à bord s'ouvrirait sur la rue avant de passer au voyage.
   */
  private warm(): boolean {
    return (this.ink?.warm() ?? true) && !this.tramsLoading;
  }

  rideFailed(): boolean {
    return this.tramsFailed;
  }

  lit(): boolean {
    return !this.cut.running && !this.veiled() && !this.passage.running && this.sleepFade <= 0;
  }

  passing(): boolean {
    if (this.passage.blind) return true;
    // La nuit: seulement tant que l'image ne se lit pas (0,7 s sur 1,6).
    return this.sleepLight < RENDER_SETTINGS.sleepFade.readable;
  }

  blind(): boolean {
    return this.veiled() || this.passing();
  }

  frame(dt: number, alpha = 0): void {
    if (this.disposed) return;
    this.resize();
    const view = this.options.view;
    // L'état à dessiner (chez l'invité: les autres interpolés, soi-même prédit), pas l'état logique.
    const world = view.frame(alpha);
    this.fade = this.fadeExposure(dt) * this.cut.step(dt, this.warm());
    if (this.rideUnseen(world)) this.fade = 0;
    this.renderer.toneMappingExposure = RENDER_SETTINGS.renderer.exposure * this.fade;
    const placeId = world?.common.place ?? null;
    this.retryTrams(dt, placeId);
    const placeMap = this.options.view.content.places[placeId ?? '']?.map;
    if (
      placeId !== (this.place?.description.id ?? null) &&
      cityCodeReady(placeMap) &&
      storeysReady(placeMap)
    ) {
      if (placeId === null) {
        this.gestureFx.release();
        this.street.release();
        this.place?.dispose();
        this.place = null;
        this.tiled?.dispose();
        this.tiled = null;
        this.dropTrams();
        this.trains?.dispose();
        this.trains = null;
        this.crowd?.dispose();
        this.crowd = null;
        this.vehicles?.dispose();
        this.vehicles = null;
        this.skittles?.dispose();
        this.skittles = null;
        this.service?.dispose();
        this.service = null;
        this.smoke?.dispose();
        this.smoke = null;
        this.fish?.dispose();
        this.fish = null;
        this.slates?.dispose();
        this.slates = null;
        this.barriers = null;
        this.beasts = null;
      } else {
        // Une partie s'ouvre (ou reprend): pas de décor qui paraît morceau par morceau.
        if (this.place === null && this.imposed === null) this.startCut();
        this.loadPlace(placeId);
      }
    }
    // Dans le train: la scène du trajet à la place du lieu (qui se construit derrière).
    const travelling =
      world?.common.phase === 'travel' && (world.common.travel?.since ?? null) !== null;
    if (world !== null && travelling && this.drawTrip(dt, alpha, world)) return;
    this.endTrip();
    if (world !== null) {
      this.trams?.advance(dt, world);
      if (this.drawRide(dt, world, view.localIndex() ?? 0)) return;
    }
    // Le lieu voulu attend encore son code (`cityCodeReady`, `storeysReady`): l'ancien ne se montre pas à sa place.
    const place = this.place?.description.id === placeId ? this.place : null;
    const state = world === null || placeId === null ? undefined : world.places[placeId];
    if (world === null || place === null || state === undefined) {
      this.background.set(RENDER_SETTINGS.lightKeys[0]?.tableColor ?? '#000000');
      this.table.visible = false;
      if (this.ink === null) this.renderer.render(this.scene, this.camera);
      else {
        // Rien à montrer (avant le premier état): le fond, sans la passe encrée.
        this.renderer.setRenderTarget(null);
        this.renderer.setClearColor(this.background, 1);
        this.renderer.clear();
      }
      return;
    }
    this.table.visible = true;

    this.collectHeld(state, view.localIndex());
    this.poseState = state;
    this.poseFx.update(dt, this.poseSpotOf, this.pixelsPerMetre, this.groundAt);
    this.lockFx.update(dt);
    const signature = dynamicSignature(state);
    // Le meuble tenu et le rebond de pose changent sans que l'état bouge: signature à part, qui
    // ne refait que les volumes dynamiques (pas les états des récoltables ni des bâtiments).
    const heldSig = heldSignature(this.heldShown) + this.poseFx.signature();
    const placeContent = view.content.places[place.description.id];
    const look = (this.harvestLook ??= { content: view.content, world });
    look.world = world;
    const harvested = placeContent === undefined ? 0 : harvestSignature(look, placeContent, state);
    const local = view.localIndex() ?? 0;
    const mapped = placeContent === undefined ? 0 : mapSignature(look, placeContent, local);
    const stateChanged =
      signature !== this.signature || harvested !== this.harvested || mapped !== this.mapped;
    if (stateChanged || heldSig !== this.heldSig) {
      this.signature = signature;
      this.harvested = harvested;
      this.mapped = mapped;
      this.heldSig = heldSig;
      // États des récoltables (souche, buisson cueilli...), cases du potager, meubles que
      // l'histoire n'a pas encore posés et portes qu'elle tient fermées: lus dans l'état déjà
      // transmis, les mêmes chez l'hôte et chez l'invité.
      if (stateChanged && placeContent !== undefined) {
        this.lockFx.before(place, look, placeContent);
        place.setStates(
          mapStates(look, placeContent, local, placeStates(look, placeContent, state)),
        );
        this.lockFx.after(place);
        // Bâtiments à états (volets clos d'une maison vide...): même lecture de la progression.
        this.tiled?.setBuildingStates(buildingStates(look, placeContent));
        // Obstacle qui est le sol (le gué emporté): sa brèche se referme quand le verrou se lève.
        this.tiled?.setOpenLocks(openGroundLocks(look, placeContent));
        this.smoke?.refresh();
      }
      place.setDynamic([
        ...describeDynamic(
          view.content,
          state,
          undefined,
          placeContent,
          this.heldShown,
          this.poseBounce,
        ),
        ...(placeContent === undefined ? [] : fieldVolumes(view.content, placeContent, state)),
      ]);
      // Seuls les volumes qui changent sont refaits: la cible garde son liseré, sauf si c'est elle.
      this.highlight.releaseIfDetached();
      this.refreshLights(place);
    }

    // Ardoises de boutique: le besoin du jour lu dans l'état transmis, redessiné quand il change.
    this.slates?.update(place, look);
    // Barrières de passage à niveau: baissées tant que leur passage sonne (état déduit des trains).
    this.barriers?.update(dt, world, place);
    // Bêtes du pré: elles broutent à l'heure de l'état reçu, la même chez les deux joueurs.
    this.beasts?.update(dt, world.minutes, place);

    const body = world.players[local].body;
    const imposed = this.imposed;
    const jump = this.trackJumps(world, local);
    if (imposed !== null) {
      this.passage.reset();
      // Un outil remplace l'état d'un bloc (autre moment, autre pose): personne ne glisse depuis l'ancien.
      if (world !== this.imposedWorld) {
        this.imposedWorld = world;
        this.characters.reset();
      } else if (jump) this.characters.snap(local);
    }
    // Passage de porte: l'image d'avant reste et s'éteint, puis tout se pose d'un coup au noir.
    const step = imposed === null ? this.passage.update(dt, jump) : NO_PASSAGE;
    this.fade *= step.exposure;
    this.renderer.toneMappingExposure = RENDER_SETTINGS.renderer.exposure * this.fade;
    this.holding = step.hold && this.held.valid;
    if (this.holding) {
      this.draw(dt, world, this.held.x, this.held.y, this.held.radius, this.lights);
      this.measure(dt);
      return;
    }
    if (step.cut) {
      for (const index of PLAYER_INDICES) this.characters.snap(index);
      this.rig.detach();
    }
    const room = this.spaces?.at(imposed?.x ?? body.x, imposed?.y ?? body.y) ?? null;
    if (room !== this.room) this.showSpace(room, place);
    // En encre la table est le sol du dehors: une pièce a son plancher, et rien autour.
    this.table.visible = room === null;

    // Les véhicules de voie d'abord: qui est à bord se pose sur le véhicule tel qu'il est affiché.
    if (this.vehicles !== null) {
      this.vehicles.root.visible = room === null;
      this.vehicles.advance(dt, world);
    }
    if (this.trams !== null) {
      this.trams.root.visible = room === null;
    }
    if (this.skittles !== null) {
      this.skittles.root.visible = room === null;
      if (this.options.skittles !== undefined) this.skittles.update(this.options.skittles);
    }
    this.characters.update({
      dt,
      world,
      place: this.service === null ? state : withClients(view.content, world, state, local),
      cameraYaw: this.rig.yawAngle(),
      visibleAt: this.visibleAt,
      hidden: imposed?.hidePlayers ?? this.hiddenPlayers(),
      ground: (this.tiled?.relief ?? null) === null ? null : this.standAt,
      ...(this.vehicles === null ? {} : { riders: this.vehicles.riders }),
    });
    this.service?.update(world, local, (index) => this.characters.playerPosition(index));
    this.gestureFx.update(dt, world, this.gestureStage);
    this.street.update(dt, world, this.streetStage);
    this.signs.update(world, this.signStage);

    const shown = imposed ?? this.characters.playerPosition(local) ?? body;
    this.target.x = shown.x;
    this.target.y = shown.y;
    this.target.speed = imposed === null ? body.speed : 0;
    this.target.facing = body.facing;
    // À bord, la vue anticipe dans le sens de la voie, à la vitesse du véhicule.
    if (imposed === null) this.vehicles?.motion(local, this.target);
    if (imposed === null) this.frameSkittles(dt, local);
    const framed = this.service?.frame(
      world.common.place,
      this.room ?? null,
      this.bounds,
      this.rig.pose(),
    );
    this.rig.update(dt, this.input, this.target, framed ?? this.bounds);
    this.input.dragPixels = 0;
    this.input.wheel = 0;
    const pose = imposed ?? this.decoView(dt, this.rig.pose());
    // Lieu en étages (ADR 0028): la vue monte avec le sol, jamais avec le relief fin.
    this.poseCamera(
      pose,
      imposed,
      this.tiled?.relief?.base?.focus(imposed === null ? dt : Infinity, pose.x, pose.y),
    );
    // Ce qui s'efface se juge depuis un joueur (`occlusionSubject`). Sans sujet, rien ne s'efface:
    // une vue de plan montre les toits et les arbres.
    const feet = occlusionSubject(
      imposed,
      room !== null,
      shown,
      imposed === null ? null : this.characters.playerPosition(local),
      local,
    );
    // Une scène fait regarder ailleurs: ce qui cache ce point s'efface aussi.
    const subjects = occlusionSubjects(
      feet,
      imposed === null && room === null ? this.rig.gaze() : null,
      // Les pieds sont sur le sol affiché: un meuble bas le reste aussi sur un sol en relief.
      room === null ? this.groundAt : FLAT,
      this.subjects,
    );

    // En encre la table suit la vue: elle lit le sol dans la carte du lieu, où qu'elle soit.
    if (this.ink !== null) {
      this.table.position.x = pose.x;
      this.table.position.z = pose.y;
    }
    const onShow = imposed === null ? this.rig.shows() : null;
    place.occlusion.shown = onShow;
    if (this.tiled !== null) this.tiled.occlusion.shown = onShow;
    place.applyOcclusion(place.occlusion.update(dt, subjects, this.toCamera));
    const radius = imposed?.reach ?? viewRadius(pose, this.aspect);
    this.held.x = pose.x;
    this.held.y = pose.y;
    this.held.radius = radius;
    this.held.valid = true;
    // Dans une pièce, le dehors n'est pas dessiné: ses tuiles restent telles quelles.
    if (room !== null) {
      this.tiled?.viewRoom(this.toCamera);
      if (this.tiled !== null) place.cutDoors(this.toCamera, ROOM_SETTINGS.frontDot);
      this.lightRoom(room, world, placeContent);
      if (!this.prepareOutside(this.exits)) place.regroup();
    } else {
      if (this.tiled !== null) this.tiled.dark = this.cut.dark;
      const busy = this.tiled?.update(
        dt,
        shown.x,
        shown.y,
        radius,
        nightShare(world.minutes, RENDER_SETTINGS.lightKeys),
        subjects,
        this.toCamera,
      );
      if (busy !== true) place.regroup();
      this.lightBuildings(dt, world, placeContent);
      this.falots.update(
        imposed === null ? dt : Infinity,
        (player) => this.characters.playerPosition(player),
        this.groundAt,
        (actor, when) => evaluateAll({ world, content: view.content, actor }, when),
      );
    }
    if (this.trains !== null) {
      // Dehors seulement: dans une pièce, rien du dehors n'est dessiné.
      this.trains.root.visible = room === null;
      if (room === null) this.trains.update(dt, world, subjects, this.toCamera);
    }
    if (this.trams !== null && room === null) this.trams.update(dt, subjects, this.toCamera);
    if (this.crowd !== null) {
      // Dehors seulement, comme les trains.
      this.crowd.mesh.visible = room === null;
      if (room === null) {
        this.crowdPlayers[0] = this.characters.playerPosition(0);
        this.crowdPlayers[1] = this.characters.playerPosition(1);
        if (this.trams !== null) this.crowdYield?.begin(this.trams.current());
        this.crowd.update(dt, world, this.held, this.crowdPlayers, this.crowdYield);
      }
    }
    if (this.vehicles !== null && room === null)
      this.vehicles.occlude(dt, subjects, this.toCamera, this.vehicles.carrying(local));
    this.pixelsPerMetre = this.bufferWidth / Math.max(1, pose.width);
    this.fish?.update(dt, world, room === null ? this.held : null);
    // Fumée: les cheminées en vue qui fument, dans le budget de points du zoom (points du tampon).
    this.smoke?.update(
      look,
      this.camera,
      pose,
      this.bufferWidth / Math.max(1, pose.width),
      room === null,
      this.smokeOpacity,
    );
    this.updateFog(pose.width, imposed !== null && imposed.asInGame !== true);
    if (this.overview !== null) this.poseOverview(pose.x, pose.y, this.overview);

    this.highlight.update(
      dt,
      this.deco === null ? (view.aim(local)?.id ?? null) : this.deco.hover,
      this.resolveAim,
    );
    // La grille suit le sol au point visé (jardin en creux), sauf dans une pièce où le sol est à 0.
    const decoAt = this.deco?.grid ?? shown;
    this.decoLayer.update(this.deco, room === null ? this.groundAt(decoAt.x, decoAt.y) : 0);

    this.daylight.update(world.minutes, pose.x, pose.y, radius);
    this.background.copy(this.daylight.tableColor);
    this.fog.color.copy(this.daylight.tableColor);
    this.tableColor?.copy(this.daylight.tableColor);
    const outdoor = this.options.view.content.places[placeId ?? '']?.map.outdoor;
    this.indoor =
      outdoor !== undefined &&
      (shown.x < outdoor.x ||
        shown.y < outdoor.y ||
        shown.x > outdoor.x + outdoor.w ||
        shown.y > outdoor.y + outdoor.h);

    // Sur un sol en relief, la table (le sol hors des tuiles) passe sous les creux: chemins,
    // berges, fond de l'eau. Dans une pièce elle est cachée.
    if (this.ink !== null)
      this.table.position.y =
        (this.tiled?.relief ?? null) === null
          ? -INK_SETTINGS.ground.tableDrop
          : -RELIEF_SETTINGS.tableDrop;

    this.draw(dt, world, pose.x, pose.y, radius, this.lights);
    this.measure(dt);
  }

  /** Dessine l'image: rendu encré (ambiance, ombres, scène, contour) ou ancien rendu direct. */
  private draw(
    dt: number,
    world: ReadonlyWorld,
    focusX: number,
    focusZ: number,
    radius: number,
    lights: InkLights | null,
  ): void {
    const { memory } = world.progress;
    // Une vue d'outil montre l'heure finale, sans attendre l'aiguille qui file.
    const passed = this.imposed === null ? dt : Infinity;
    gameClocks.set(world.minutes, (key) => memory[key]?.v === true, passed);
    const ink = this.ink;
    if (ink === null) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const content = this.options.view.content;
    const season = seasonOf(content.settings.clock, world.common.day);
    const frame = this.inkFrame;
    frame.dt = dt;
    frame.minutes = world.minutes;
    frame.sheet = content.time.climates[world.common.place]?.seasons[season].ambience ?? null;
    frame.weather = world.common.weather;
    frame.indoor = this.indoor;
    frame.place = content.places[world.common.place]?.def.ambience ?? null;
    frame.focusX = focusX;
    frame.focusZ = focusZ;
    frame.focusY = this.groundAt(focusX, focusZ);
    frame.rise = this.rise;
    frame.viewRadius = radius;
    frame.shelterRevision =
      this.ride?.shelterRevision ??
      (this.tiled?.revision ?? 0) + (this.trams?.shelterRevision ?? 0);
    frame.lights = lights;
    frame.exposure = this.fade;
    frame.steady = this.imposed !== null;
    frame.room = typeof this.room === 'string' && this.tiled !== null;
    frame.blind = frame.room && this.tiled?.roomIsBlind() === true;
    frame.backdrop = frame.room ? ROOM_SETTINGS.backdrop.color : null;
    frame.width = this.bufferWidth;
    frame.height = this.bufferHeight;
    ink.frame(this.renderer, this.scene, this.camera, frame);
  }

  /**
   * Brume légère au bord du champ d'un grand lieu: elle commence un peu avant le haut de l'écran
   * (profondeur comptée le long de l'axe de vue de la caméra orthographique).
   */
  private poseOverview(x: number, y: number, width: number): void {
    const camera = this.camera;
    const half = width / 2;
    camera.left = -half;
    camera.right = half;
    camera.top = half / this.aspect;
    camera.bottom = -half / this.aspect;
    camera.far = 2000;
    camera.position.set(x, 300, y + 120);
    camera.lookAt(x, 0, y);
    camera.updateProjectionMatrix();
  }

  private updateFog(width: number, clear = false): void {
    if (this.tiled === null || this.overview !== null || clear) {
      this.fog.near = 1e4;
      this.fog.far = 2e4;
      return;
    }
    const s = this.cameraSettings;
    const halfHeight = width / 2 / this.aspect;
    // Le sol au bord haut de l'écran est plus loin que le point visé d'environ 1,4 demi-hauteur.
    const reach = halfHeight / Math.tan((s.pitchFarDeg * Math.PI) / 180);
    this.fog.near = s.distance + reach * TILE_SETTINGS.fog.start;
    this.fog.far = s.distance + reach * TILE_SETTINGS.fog.end;
  }

  private measure(dt: number): void {
    const ms = dt * 1000;
    this.frameMs = this.frameMs === 0 ? ms : this.frameMs + (ms - this.frameMs) * 0.05;
    // En encre, la finesse s'adapte dans le rendu encré lui-même (échelle interne, ADR 0023).
    if (this.ink !== null) return;
    const change = this.governor.sample(dt);
    if (change === null) return;
    if (change.kind === 'reduced') {
      this.applyProfile(this.governor.currentProfile());
      this.options.onReduced?.(change.options);
      return;
    }
    switch (change.change.kind) {
      case 'step':
        this.resolutionStep = change.change.step;
        break;
      case 'light':
        this.adaptiveLight = true;
        break;
      case 'normal':
        this.adaptiveLight = false;
        break;
    }
    this.applyProfile(this.governor.currentProfile());
  }

  pushCameraInput(input: CameraInput): void {
    this.input.turn = input.turn ?? 0;
    this.input.zoom = input.zoom ?? 0;
    this.input.dragPixels += input.dragPixels ?? 0;
    this.input.wheel += input.wheel ?? 0;
  }

  placeId(): string | null {
    return this.place?.description.id ?? null;
  }

  cameraYaw(): number {
    return this.rig.yawAngle();
  }

  /**
   * Meubles tenus à dessiner: ceux de l'état (les deux joueurs), celui du joueur local remplacé
   * par le fantôme du mode déco (sa souris, en avance sur l'état reçu).
   */
  private collectHeld(state: DeepReadonly<PlaceState>, local: 0 | 1 | null): void {
    this.heldShown.length = 0;
    for (const slot of this.decoHeld) slot.active = false;
    for (const housing of Object.values(state.housing ?? {}))
      for (const player of PLAYER_INDICES) {
        const hold = housing.held[player];
        if (hold === null) continue;
        fillHeld(this.decoHeld[player], player, hold);
      }
    const ghost = this.deco?.ghost ?? null;
    if (local !== null && this.deco !== null) {
      const slot = this.decoHeld[local];
      if (ghost === null) {
        if (slot !== undefined) slot.active = false;
      } else fillHeld(slot, local, ghost);
    }
    for (const slot of this.decoHeld) if (slot.active) this.heldShown.push(slot);
  }

  /**
   * Caméra du mode déco: elle glisse de la vue du jeu à la vue au-dessus de la pièce (et retour)
   * en `DECO_VIEW.blendSeconds`, lacet du jeu arrondi au quart de tour le plus proche (la grille
   * tombe droite à l'écran, les flèches poussent le meuble droit).
   */
  private decoView(dt: number, game: CameraPose): CameraPose {
    const scene = this.deco;
    const step = dt / Math.max(0.01, DECO_VIEW.blendSeconds);
    this.decoBlend = Math.max(0, Math.min(1, this.decoBlend + (scene === null ? -step : step)));
    if (this.decoBlend === 0) return game;
    const goal = this.decoGoal;
    if (scene !== null) {
      goal.x = scene.focus.x;
      goal.y = scene.focus.y;
      goal.width = scene.width;
    }
    goal.yaw = this.decoYaw;
    goal.pitch = (DECO_VIEW.pitchDeg * Math.PI) / 180;
    const t = this.decoBlend;
    const e = this.options.reducedMotion === true ? (t > 0 ? 1 : 0) : t * t * (3 - 2 * t);
    const turn = ((((goal.yaw - game.yaw) % TAU) + TAU * 1.5) % TAU) - Math.PI;
    const pose = this.decoPose;
    pose.x = game.x + (goal.x - game.x) * e;
    pose.y = game.y + (goal.y - game.y) * e;
    pose.yaw = game.yaw + turn * e;
    pose.pitch = game.pitch + (goal.pitch - game.pitch) * e;
    pose.width = game.width + (goal.width - game.width) * e;
    return pose;
  }

  setDeco(scene: DecoScene | null): void {
    if (scene !== null && this.deco === null && this.decoBlend === 0) {
      const quarter = Math.PI / 2;
      this.decoYaw = Math.round(this.rig.yawAngle() / quarter) * quarter;
    }
    this.deco = scene;
  }

  pointerRay(clientX: number, clientY: number): PointerRay | null {
    const rect = this.options.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = 1 - ((clientY - rect.top) / rect.height) * 2;
    this.camera.updateMatrixWorld();
    this.rayPoint.set(ndcX, ndcY, -1).unproject(this.camera);
    this.camera.getWorldDirection(this.rayDir);
    const ray = this.ray;
    ray.x = this.rayPoint.x;
    ray.y = this.rayPoint.z;
    ray.z = this.rayPoint.y;
    ray.dx = this.rayDir.x;
    ray.dy = this.rayDir.z;
    ray.dz = this.rayDir.y;
    return ray;
  }

  projectToScreen(x: number, y: number, height = 0): { x: number; y: number } | null {
    // Passage en cours: l'image montre encore le lieu d'avant, où rien du nouvel état ne doit
    // s'accrocher. Un point loin hors de l'écran, et non `null`: l'interface remettrait sinon sa
    // bulle à sa place par défaut, bien visible sur le noir qui tombe.
    if (this.holding) {
      this.screenPoint.x = OFF_SCREEN;
      this.screenPoint.y = OFF_SCREEN;
      return this.screenPoint;
    }
    const point = this.projected.set(x, height + this.groundAt(x, y), y);
    this.camera.updateMatrixWorld();
    point.project(this.camera);
    if (Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || point.z > 1) return null;
    const canvas = this.options.canvas;
    const rect = canvas.getBoundingClientRect();
    this.screenPoint.x = rect.left + ((point.x + 1) / 2) * rect.width;
    this.screenPoint.y = rect.top + ((1 - point.y) / 2) * rect.height;
    return this.screenPoint;
  }

  moveToWorld(right: number, up: number): { x: number; y: number } {
    return this.rig.steer(right, up);
  }

  setCamera(yawDeg: number, width: number): void {
    this.rig.set(yawDeg, width);
  }

  setOverview(width: number | null): void {
    this.overview = width;
  }

  setViewOverride(view: ViewOverride | null): void {
    this.imposed = view;
    if (view === null) this.imposedWorld = null;
  }

  reloadPlace(): void {
    const id = this.place?.description.id;
    if (id !== undefined) this.loadPlace(id);
  }

  groundHeightAt(x: number, y: number): number {
    return this.groundAt(x, y);
  }

  surfaceAt(x: number, y: number): SurfaceKind | null {
    return this.tiled?.surfaceAt(x, y) ?? null;
  }

  graphics(): GraphicsOptions {
    return this.governor.current();
  }

  setGraphics(options: GraphicsOptions): void {
    this.resolutionStep = 0;
    this.adaptiveLight = false;
    this.applyProfile(this.governor.set(options));
  }

  stats(): RenderStats {
    const info = this.renderer.info;
    const counts = this.place?.counts() ?? { volumes: 0, standIns: 0, fading: 0 };
    return {
      place: this.place?.description.id ?? null,
      style: this.ink === null ? 'aplats' : 'encre',
      inkTextureBytes: this.ink?.textureBytes(this.bufferWidth, this.bufferHeight) ?? 0,
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
      ...counts,
      width: this.bufferWidth,
      height: this.bufferHeight,
      shadows: this.renderer.shadowMap.enabled,
      frameMs: this.frameMs,
      warm: this.warm(),
      fade: this.fade,
      tiles: this.tiled?.stats() ?? null,
      trains: this.trains?.stats ?? null,
      trams: this.trams?.stats ?? null,
      crowd: this.crowd?.stats ?? null,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.offEvent();
    this.highlight.dispose();
    this.decoLayer.dispose();
    this.poseFx.dispose();
    this.gestureFx.dispose();
    this.street.dispose();
    this.signs.dispose();
    this.trip?.dispose();
    this.trip = null;
    this.place?.dispose();
    this.place = null;
    this.tiled?.dispose();
    this.tiled = null;
    this.dropTrams();
    this.trains?.dispose();
    this.trains = null;
    this.crowd?.dispose();
    this.crowd = null;
    this.vehicles?.dispose();
    this.vehicles = null;
    this.skittles?.dispose();
    this.skittles = null;
    this.service?.dispose();
    this.service = null;
    this.smoke?.dispose();
    this.smoke = null;
    this.fish?.dispose();
    this.fish = null;
    this.slates?.dispose();
    this.slates = null;
    this.characters.dispose();
    this.daylight.dispose();
    this.table.geometry.dispose();
    this.table.removeFromParent();
    this.groundMaterial.dispose();
    this.standInMaterial.dispose();
    this.tableMaterial.dispose();
    this.ink?.dispose();
    this.renderer.dispose();
  }
}

/**
 * Crée le rendu 3D sur le canevas du jeu. Rend `null` si WebGL2 manque: le canevas n'a pas été
 * touché, l'appelant peut y dessiner son écran de repli.
 */
export function createRenderer(options: RenderOptions): GameRenderer | null {
  if (!webglAvailable()) return null;
  try {
    return new Engine(options);
  } catch {
    return null;
  }
}
