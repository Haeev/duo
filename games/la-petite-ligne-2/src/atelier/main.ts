/**
 * L'Atelier (outil A1 de `docs/production/atelier.md`): une page de développement qui montre
 * n'importe quel lieu ou intérieur avec le vrai moteur du jeu (rendu encré, mêmes modèles, mêmes
 * lumières), à un moment choisi, sous quatre caméras, avec des calques de diagnostic par-dessus.
 * Tout se commande par `window.atelier` (types: `types.ts`); le pilote `outils/atelier/` en fait
 * des commandes (`pnpm atelier voir maison-rdc`). Le panneau de côté n'est qu'un confort.
 *
 * Servie par `vite` en développement (`/atelier.html`), jamais fabriquée: `vite build` ne part que
 * de `index.html`.
 *
 * Paramètres d'URL: `pilote=1` (pas de boucle d'images ni de panneau: une image par demande),
 * `qualite` (`high` par défaut), `echelle` (netteté du rendu encré, 1 par défaut).
 */
import { type Content, loadContent, type PlaceContent } from '../donnees/charger';
import {
  ALL_DATA_FILES,
  INCOMPLETE_PLACES,
  LOT_FAULTS,
  STALE_PLACES,
} from '../donnees/fichiers-outils';
import { floorExtent } from '../rendu/cadrage';
import { INK_SETTINGS } from '../rendu/encre/reglages';
import { createRenderer, gameDecorModels, type GameRenderer } from '../rendu/index';
import { DECOR_MANIFEST } from '../rendu/lieu/decors-manifeste';
import { loadCityCode } from '../rendu/lieu/atlas-facades';
import { loadStoreys } from '../rendu/lieu/porte-etages';
import { gameCameraSettings, type ViewOverride } from '../rendu/moteur';
import { DEFAULT_GRAPHICS_OPTIONS, type GraphicsPreset } from '../rendu/options';
import { lyingOn } from '../rendu/personnages/allonge';
import {
  assembledCharacters,
  type CharacterLibrary,
  CHARACTER_SETTINGS,
  defaultPlayerLook,
  loadCharacterLibrary,
} from '../rendu/personnages/index';
import { type HeldToolLibrary, loadHeldTools } from '../rendu/personnages/outils-en-main';
import type { GameInterface } from '../interface/index';
import type { GameView } from '../session';
import { aimOf } from '../simulation/briques/visee';
import { isObjectPresent } from '../simulation/lieux/presents';
import { boxOf, snap } from '../simulation/logement/pose';
import { footprintOf } from '../simulation/noyau/obstacles';
import {
  arrivalSpot,
  captionOf,
  type LayerContext,
  layerOf,
  LAYERS,
  type SpaceObject,
} from './calques';
import {
  applyOperations,
  openableContent,
  AtelierError,
  type Files,
  interiorAt,
  objectSources,
  openSpace,
  type OpenSpace,
  piecesOf,
  relationObjects,
  replayOperations,
  resolveSpace,
  round,
  sheetOf,
} from './donnees';
import {
  type BuiltWorld,
  buildWorld,
  DEFAULT_MOMENT,
  mergeMoment,
  type Moment,
  momentReport,
  type Witness,
} from './monde';
import {
  CATALOGUE,
  cellAim,
  COLORS,
  commonScale,
  describe,
  drawCaption,
  drawHeaderRuler,
  drawKey,
  drawMarks,
  extentOf,
  type ShowSlot,
  showroom,
  standingSpot,
} from './catalogue';
import { keepSaved, readSaved, reasonQuestion } from './enregistre';
import { creerVeille } from './veille';
import { findPlaces } from './places';
import { drawLegend, drawTitle, PLANCHE, plancheViews, type Slot } from './planche';
import {
  type ApplyReport,
  type AtelierApi,
  type CameraOptions,
  type CatalogueReport,
  type CatalogueRequest,
  type ChangeLine,
  type CoherenceNote,
  type CompareReport,
  type Diagnostic,
  type FramedObject,
  type ImageFormat,
  type LayerParams,
  type LayerReport,
  type MomentOptions,
  type ObjectSheet,
  type ObjectSource,
  type Operation,
  type PlacesOptions,
  type PlacesReport,
  type PlancheOptions,
  type Point,
  type Quarter,
  type SourceOperation,
  type StateReport,
  VIEW_KINDS,
  type ViewKind,
  type ViewOptions,
  type WitnessOptions,
  type WitnessReport,
} from './types';
import {
  type Box,
  EYE_HEIGHT,
  type Framing,
  groundFrame,
  intersect,
  type Projection,
  projection,
  viewPose,
} from './vue';

/** Réglages de l'outil (aucun ne touche au jeu). */
const ATELIER = {
  size: { largeur: 960, hauteur: 540, min: 160, max: 2400 },
  playerColors: ['#d9654f', '#4f8fd9'] as const,
  settle: {
    /** Temps de jeu par image de stabilisation (s): fondus et lissages finis en peu d'images. */
    dt: 0.5,
    /** Images après un changement, puis images calmes d'affilée (rien qui se charge ni ne fond). */
    minFrames: 3,
    calmFrames: 2,
    /** Images au moins après un rechargement des données (opération, enregistrement). */
    afterReload: 6,
    maxFrames: 240,
    maxMs: 30_000,
    /** Vue figée: images données à l'horloge une fois tout chargé, toujours le même nombre. */
    frozenFrames: 24,
    /** Et plus longtemps pour tout charger: une grande ville demande une minute en rendu logiciel. */
    frozenMaxMs: 150_000,
    /** On rend la main au navigateur au moins tous les (ms): décodage des textures, messages. */
    yieldMs: 60,
  },
  room: { height: 2.6 },
  eye: {
    /** L'œil est devant le corps du témoin, pour qu'il ne se voie pas lui-même (m). */
    ahead: 0.45,
    /** Hauteur des yeux au-dessus d'une assise (m). */
    seated: 0.72,
  },
  diagnostic: { maxObjects: 60, maxAlerts: 24, reachWithoutGround: 14 },
  /** Hauteur d'un meuble sans modèle mesuré, pour le cliquer (m). */
  pickHeight: 0.9,
  webpQuality: 0.9,
  /** Images de l'interface (`voir --interface`) avant la capture: bulles posées, entrées finies. */
  interfaceFrames: 15,
} as const;

const RANGED: Witness = { pose: 'range' };
const WITNESS_POSES: readonly string[] = ['debout', 'assis', 'couche', 'a-bord', 'range'];
const DEG = Math.PI / 180;

const params = new URLSearchParams(window.location.search);
const PILOT = params.get('pilote') === '1';
// Netteté pleine et fixe: une capture ne dépend pas de la vitesse de la machine (rendu logiciel).
if (!params.has(INK_SETTINGS.resolution.param)) {
  params.set(INK_SETTINGS.resolution.param, '1');
  window.history.replaceState(null, '', `?${params.toString()}`);
}

function element<T extends HTMLElement>(id: string, kind: new () => T): T {
  const found = document.getElementById(id);
  if (!(found instanceof kind)) throw new Error(`page de l'Atelier incomplète: #${id}`);
  return found;
}

const stage = element('cadre', HTMLDivElement);
const scene = element('scene', HTMLCanvasElement);
const overlay = element('calques', HTMLCanvasElement);
const panel = element('panneau', HTMLElement);
const snapshot = document.createElement('canvas');

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = canvas.getContext('2d');
  if (g === null) throw new Error('canevas 2D indisponible');
  return g;
}

// ---------------------------------------------------------------------------------------------
// État de la page

const opened = openableContent(ALL_DATA_FILES, { ...INCOMPLETE_PLACES, ...STALE_PLACES });
const base: Readonly<Files> = opened.files;
let files: Files = { ...base };
/** Lieux qui ne s'ouvrent pas, et ce qu'il faut lancer. */
const closedPlaces = { ...INCOMPLETE_PLACES, ...opened.refus };
/** Relit des données retouchées; les lieux mis de côté à l'ouverture le restent. */
const reread = (given: Readonly<Files>): Content =>
  loadContent(given, new Set(Object.keys(opened.content.awaited)));
/** Les données du dépôt, telles que la page les a chargées: « avant » de `comparer`. */
const baseContent: Content = opened.content;
let content: Content = baseContent;
/**
 * Un contenu neuf tiré des données du dépôt: le moteur garde des ressources par contenu et les
 * libère avec le lieu; montrer à nouveau un contenu déjà quitté donnerait une image vide.
 */
function freshBase(): Content {
  return reread(base);
}
let operations: SourceOperation[] = [];
let space: OpenSpace | null = null;
let moment: Moment = DEFAULT_MOMENT;
let witnesses: [Witness, Witness] = [RANGED, RANGED];
/** Instant (s) où les gestes des témoins sont figés: une image montre un temps précis du clip. */
let heldGesture = 0;
let camera: CameraOptions = { vue: 'jeu' };
/** Cadrage imposé (planche d'un endroit du dehors): remplace celui de l'espace ouvert. */
let framing: Framing | null = null;
/** Hauteur de visée imposée (m, catalogue): le milieu du meuble au milieu de l'image. */
let focusOverride: number | null = null;
let layers: string[] = ['cartouche'];
let layerParams: LayerParams = {};
let selected: string | null = null;
let size: { largeur: number; hauteur: number } = {
  largeur: ATELIER.size.largeur,
  hauteur: ATELIER.size.hauteur,
};

let built: BuiltWorld | null = null;
let objects: SpaceObject[] = [];
let sources = new Map<string, ObjectSource>();
/** L'interface du jeu est demandée (`voir --interface`): les habitants sont posés pour ses bulles. */
let interfaceWanted = false;
/** Le monde est à refaire (moment, témoins, données ou habitants changés). */
let worldStale = true;
/** Les données ont changé depuis que le moteur a construit le lieu. */
let placeStale = false;
/** Quelque chose a changé depuis la dernière image stabilisée. */
let dirty = true;
let renderer: GameRenderer | null = null;
let webglMissing = false;
let lastProjection: Projection | null = null;
/** Une demande (`pret`) est en cours: la boucle d'images du panneau attend. */
let working = 0;

const view: GameView = {
  get content() {
    return content;
  },
  role: 'host',
  world: () => built?.world ?? null,
  frame: () => built?.world ?? null,
  aim: () => null,
  localIndex: () => 0,
  send: () => undefined,
  onEvent: () => () => undefined,
};

const library = loadCharacterLibrary(content.catalogue, content.morphologies);
/** Outils tenus dans un geste; illisibles, il se joue mains nues, comme dans le jeu. */
const tools = loadHeldTools().catch(() => null);
/** Ce qui est déjà chargé, donné tel quel au moteur: une promesse, même tenue, attend une image. */
let cast: [CharacterLibrary, HeldToolLibrary | null] | null = null;
/** Décor, bâtiments, personnages et outils en main chargés: rien ne s'affiche en forme provisoire. */
const assets = Promise.all([
  Promise.all([library, tools]),
  gameDecorModels().ready,
  loadCityCode(),
  loadStoreys(),
]).then(([loaded]) => {
  cast = loaded;
});

function requireSpace(): OpenSpace {
  if (space === null)
    throw new AtelierError('rien n’est ouvert: commence par ouvrir un lieu ou un intérieur');
  return space;
}

function requirePlace(open: OpenSpace): PlaceContent {
  const place = content.places[open.place];
  if (place === undefined) throw new AtelierError(`lieu inconnu: ${open.place}`);
  return place;
}

function spaceBox(open: OpenSpace): Box {
  const r = open.rect;
  return { x0: r.x, y0: r.y, x1: r.x + r.w, y1: r.y + r.h };
}

function inSpace(open: OpenSpace, place: PlaceContent, x: number, y: number): boolean {
  if (open.interior === null) return interiorAt(place, x, y) === null;
  return interiorAt(place, x, y) === open.interior;
}

interface Scene {
  readonly open: OpenSpace;
  readonly place: PlaceContent;
  readonly built: BuiltWorld;
}

/** Le monde du moment, refait seulement si quelque chose a changé. */
function ensureWorld(): Scene {
  const open = requireSpace();
  const place = requirePlace(open);
  if (built === null || worldStale) {
    const looks = ([0, 1] as const).map((index) =>
      defaultPlayerLook(
        index,
        null,
        content.settings.start.shapes,
        ATELIER.playerColors[index],
        content.catalogue,
      ),
    );
    const [first, second] = looks;
    if (first === undefined || second === undefined) throw new Error('looks des témoins absents');
    built = buildWorld(content, {
      place: open.place,
      moment,
      witnesses,
      looks: [first, second],
      // L'interface montre les bulles des habitants: ils sont là dès qu'elle est demandée.
      villagers: layers.includes('habitants') || interfaceWanted,
    });
    worldStale = false;
    dirty = true;
    sources = objectSources(files, content, open.place);
    const look = { content, world: built.world };
    objects = [];
    for (const object of place.map.objects) {
      if (!inSpace(open, place, object.x, object.y)) continue;
      objects.push({
        ...object,
        def: content.props[object.type],
        present: isObjectPresent(look, object),
        authored: sources.has(object.id),
      });
    }
    for (const placed of built.state.placed) {
      if (!inSpace(open, place, placed.x, placed.y)) continue;
      objects.push({
        ...placed,
        def: content.props[placed.type],
        present: true,
        authored: sources.has(placed.id),
      });
    }
  }
  return { open, place, built };
}

function sheet(scene: Scene, object: SpaceObject): ObjectSheet {
  return sheetOf(
    content,
    scene.place,
    scene.open,
    object,
    sources.get(object.id) ?? null,
    object.present,
  );
}

// ---------------------------------------------------------------------------------------------
// Caméra

function seatHeight(object: SpaceObject): number | null {
  const def = object.def;
  if (def === undefined) return null;
  for (const brick of def.bricks)
    if (brick.brick === 'sit')
      return (
        brick.height ??
        (CHARACTER_SETTINGS.seat.byModel[def.model] ?? CHARACTER_SETTINGS.seat.standIn).height
      );
  return null;
}

function seatOf(
  scene: Scene,
  index: 0 | 1,
): { object: SpaceObject; seat: number; kind: 'sit' | 'sleep' } | null {
  for (const object of objects) {
    const states = scene.built.state.objects[object.id];
    for (const kind of ['sit', 'sleep'] as const) {
      const seat = states?.[kind]?.indexOf(index) ?? -1;
      if (seat >= 0) return { object, seat, kind };
    }
  }
  return null;
}

function targetOf(scene: Scene): Point {
  const { open, place } = scene;
  if (camera.objet !== undefined) {
    const object =
      objects.find((o) => o.id === camera.objet) ??
      place.map.objects.find((o) => o.id === camera.objet);
    if (object === undefined)
      throw new AtelierError(`caméra: objet inconnu « ${camera.objet} » dans ${open.place}`);
    return { x: object.x, y: object.y };
  }
  if (camera.cible !== undefined)
    return { x: camera.cible.x + open.origin.x, y: camera.cible.y + open.origin.y };
  const r = open.rect;
  if (open.interior !== null) return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  return arrivalSpot(place, open) ?? { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}

function currentPose(scene: Scene): { pose: ViewOverride; kind: ViewKind; target: Point } {
  const { open, place } = scene;
  const kind = camera.vue ?? 'jeu';
  if (!VIEW_KINDS.includes(kind))
    throw new AtelierError(`vue inconnue: « ${kind} » (${VIEW_KINDS.join(', ')})`);
  const settings = gameCameraSettings('encre');
  const r = open.rect;
  let target = targetOf(scene);
  let yawDeg = camera.lacet ?? null;
  let eyeHeight: number | null = null;
  if (kind === 'oeil' && camera.temoin !== undefined) {
    // Le regard du témoin: l'œil devant son corps, tourné comme lui, à sa hauteur (assis: plus bas).
    const body = scene.built.world.players[camera.temoin].body;
    const seat = seatOf(scene, camera.temoin);
    target = {
      x: body.x + Math.cos(body.facing) * ATELIER.eye.ahead,
      y: body.y + Math.sin(body.facing) * ATELIER.eye.ahead,
    };
    yawDeg ??= body.facing / DEG + 90;
    if (seat?.kind === 'sit') eyeHeight = (seatHeight(seat.object) ?? 0.45) + ATELIER.eye.seated;
  }
  const closed =
    place.def.ambience?.indoor === true && place.map.floor !== undefined
      ? floorExtent(place.map.floor, place.map.width, place.map.height)
      : null;
  const pose = viewPose({
    kind,
    target,
    yawDeg,
    pitchDeg: camera.hauteur ?? null,
    width: camera.largeur ?? null,
    bounds: { x: r.x, y: r.y, width: r.w, height: r.h },
    framing:
      framing ??
      (open.interior === null ? null : { box: spaceBox(open), height: ATELIER.room.height }),
    closedExtent: closed,
    closedShare: INK_SETTINGS.camera.closedShare,
    aspect: size.largeur / size.hauteur,
    settings,
    hidePlayers: [witnesses[0].pose === 'range', witnesses[1].pose === 'range'],
  });
  const focus = eyeHeight ?? (kind === 'jeu' ? null : focusOverride);
  return {
    pose: focus === null ? pose : { ...pose, focusHeight: focus },
    kind,
    target,
  };
}

// ---------------------------------------------------------------------------------------------
// Rendu

function applySize(): void {
  const width = PILOT ? size.largeur : Math.max(ATELIER.size.min, stage.clientWidth);
  const height = PILOT ? size.hauteur : Math.max(ATELIER.size.min, stage.clientHeight);
  if (PILOT) {
    stage.style.width = `${String(width)}px`;
    stage.style.height = `${String(height)}px`;
  } else size = { largeur: width, hauteur: height };
  for (const canvas of [overlay, snapshot])
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      dirty = true;
    }
}

function ensureRenderer(): GameRenderer {
  if (renderer !== null) return renderer;
  if (webglMissing) throw new AtelierError('WebGL2 indisponible: pas de rendu');
  const presets: readonly GraphicsPreset[] = ['high', 'medium', 'low'];
  const preset = presets.find((p) => p === params.get('qualite')) ?? 'high';
  renderer = createRenderer({
    canvas: scene,
    view,
    playerColors: ATELIER.playerColors,
    style: 'encre',
    characters: assembledCharacters({
      view,
      library: () => cast?.[0] ?? library,
      tools: () => (cast === null ? loadHeldTools() : cast[1]),
      gestureTime: () => heldGesture,
    }),
    graphics: { ...DEFAULT_GRAPHICS_OPTIONS, preset, neverReduce: true },
    // Vues à hauteur d'œil et vues libres basses: le dessous des houppiers doit se voir.
    allFaces: true,
  });
  if (renderer === null) {
    webglMissing = true;
    throw new AtelierError('WebGL2 indisponible: pas de rendu');
  }
  return renderer;
}

function pause(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/** Écart (points) entre la projection des calques et celle du moteur, sur quelques points. */
function alignment(r: GameRenderer, proj: Projection, target: Point): number {
  const rect = scene.getBoundingClientRect();
  let worst = 0;
  for (const [dx, dy, h] of [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 1],
    [-1, -1, 2],
  ] as const) {
    const engine = r.projectToScreen(target.x + dx, target.y + dy, h);
    if (engine === null) continue;
    const mine = proj.toScreen(target.x + dx, target.y + dy, h);
    worst = Math.max(
      worst,
      Math.hypot(engine.x - rect.left - mine.x, engine.y - rect.top - mine.y),
    );
  }
  return round(worst);
}

interface Drawn {
  readonly proj: Projection;
  readonly seen: Box;
  readonly reports: Record<string, LayerReport>;
  readonly alerts: string[];
}

/** Trace les calques allumés sur le canevas du dessus et rend leurs rapports. */
function drawLayers(scene: Scene, pose: ViewOverride, kind: ViewKind, target: Point): Drawn {
  const { open, place } = scene;
  const r = renderer;
  // Dans une pièce le sol est plat; dehors, le relief du grand lieu soulève ce qu'on trace.
  const groundAt =
    r === null || open.interior !== null
      ? (): number => 0
      : (x: number, y: number): number => r.groundHeightAt(x, y);
  const proj = projection(
    pose,
    gameCameraSettings('encre').focusHeight,
    overlay.width,
    overlay.height,
    groundAt,
    place.map.altitude === undefined ? 0 : groundAt(pose.x, pose.y),
  );
  const reachBox = ATELIER.diagnostic.reachWithoutGround;
  const frame = groundFrame(proj) ?? {
    x0: target.x - reachBox,
    y0: target.y - reachBox,
    x1: target.x + reachBox,
    y1: target.y + reachBox,
  };
  const seen = intersect(frame, spaceBox(open));
  const g = context2d(overlay);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, overlay.width, overlay.height);
  const reports: Record<string, LayerReport> = {};
  const alerts: string[] = [];
  const ctx: LayerContext = {
    g,
    proj,
    content,
    place,
    state: scene.built.state,
    world: scene.built.world,
    space: open,
    seen,
    objects,
    params: layerParams,
    target,
    selected,
    caption: captionOf(content, open, scene.built.world, moment.weather, `vue ${kind}`),
    taken: [],
  };
  if (seen.x1 > seen.x0 && seen.y1 > seen.y0)
    for (const layer of LAYERS) {
      if (!layers.includes(layer.id)) continue;
      g.save();
      const { alertes, ...rest } = layer.draw(ctx);
      g.restore();
      reports[layer.id] = rest;
      for (const alert of alertes ?? []) alerts.push(`${layer.id}: ${alert}`);
    }
  lastProjection = proj;
  const stale = staleNote();
  if (stale !== null) alerts.unshift(stale);
  return { proj, seen, reports, alerts };
}

function witnessReport(scene: Scene, index: 0 | 1): WitnessReport {
  const witness = witnesses[index];
  const prefix = `témoin ${String(index)}:`;
  const alertes = scene.built.alerts.filter((alert) => alert.startsWith(prefix));
  if (witness.pose === 'range')
    return {
      temoin: index,
      pose: 'range',
      x: null,
      y: null,
      cap: null,
      objet: null,
      place: null,
      assise: null,
      alertes,
    };
  const body = scene.built.world.players[index].body;
  const seat = seatOf(scene, index);
  let height: number | null = null;
  if (seat?.kind === 'sit') height = seatHeight(seat.object);
  else if (seat?.kind === 'sleep')
    height =
      lyingOn(
        content,
        scene.built.world,
        scene.built.state,
        seat.object.id,
        seat.seat,
        EYE_HEIGHT,
        CHARACTER_SETTINGS.lie.fallback,
        { x: 0, y: 0, facing: 0, height: 0 },
      )?.height ?? null;
  return {
    temoin: index,
    pose: seat === null ? 'debout' : seat.kind === 'sit' ? 'assis' : 'couche',
    x: round(body.x - scene.open.origin.x),
    y: round(body.y - scene.open.origin.y),
    cap: round(body.facing / DEG),
    objet: seat?.object.id ?? null,
    place: seat?.seat ?? null,
    assise: height,
    alertes,
  };
}

/** Stabilise l'image (lieu construit, tuiles de la vue, fondus finis), trace les calques, la garde. */
async function ready(frozen = false): Promise<Diagnostic> {
  working += 1;
  try {
    const started = performance.now();
    await assets;
    // Le délai ne compte que la stabilisation: un chargement lent ne rend pas une image noire.
    const loaded = performance.now();
    const scn = ensureWorld();
    const r = ensureRenderer();
    applySize();
    const { pose, kind, target } = currentPose(scn);
    r.setViewOverride(pose);
    const reloaded = placeStale && r.placeId() === scn.open.place;
    if (reloaded) r.reloadPlace();
    placeStale = false;
    const alerts = scn.built.alerts.filter((alert) => !alert.startsWith('témoin '));
    const s = ATELIER.settle;
    const need = frozen ? s.frozenFrames : reloaded ? s.afterReload : dirty ? s.minFrames : 1;
    let frames = 0;
    let calm = 0;
    let yielded = performance.now();
    for (;;) {
      // Figée, l'horloge attend que tout soit chargé: le nombre d'images d'ici là varie.
      r.frame(frames === 0 || (frozen && calm === 0) ? 0 : s.dt);
      frames += 1;
      // Les fondus (décor devant la cible, lumières) durent moins qu'une image de stabilisation:
      // seuls font attendre le lieu pas encore construit et la mise en route étalée des programmes
      // (une famille de maillages par image).
      // Dans un grand lieu, les tuiles se construisent sur plusieurs images (un intérieur de
      // l'annexe aussi, après un rechargement des données): on attend qu'aucune ne soit en route.
      const stats = r.stats();
      const busy = r.placeId() !== scn.open.place || !stats.warm || (stats.tiles?.pending ?? 0) > 0;
      calm = busy ? 0 : calm + 1;
      if (frames >= need && calm >= (frozen ? need : Math.min(need, s.calmFrames))) break;
      const now = performance.now();
      if (
        (!frozen && frames >= s.maxFrames) ||
        now - loaded > (frozen ? s.frozenMaxMs : s.maxMs)
      ) {
        alerts.push(
          `image pas stabilisée après ${String(frames)} images: elle peut montrer un fondu en cours`,
        );
        break;
      }
      // Après un rechargement, une partie du décor se monte hors de l'image (tâches du navigateur):
      // on lui rend la main entre deux images. Jamais entre la dernière image et sa copie: le
      // tampon WebGL n'est gardé que jusqu'à la fin de la tâche.
      if (reloaded || now - yielded > s.yieldMs) {
        await pause();
        yielded = performance.now();
      }
    }
    dirty = false;
    // La copie se fait dans la foulée de la dernière image: le tampon WebGL n'est gardé que jusque-là.
    const drawn = drawLayers(scn, pose, kind, target);
    const g = context2d(snapshot);
    g.drawImage(scene, 0, 0, snapshot.width, snapshot.height);
    g.drawImage(overlay, 0, 0);
    const calage = alignment(r, drawn.proj, target);
    if (calage > 1.5)
      alerts.push(
        `calques décalés du rendu de ${String(calage)} points: ne pas se fier aux tracés`,
      );

    const origin = scn.open.origin;
    const framed: (FramedObject & { d: number })[] = [];
    for (const object of objects) {
      const p = drawn.proj.toScreen(object.x, object.y, 0);
      if (p.x < 0 || p.y < 0 || p.x > overlay.width || p.y > overlay.height) continue;
      framed.push({
        id: object.id,
        type: object.type,
        x: round(object.x - origin.x),
        y: round(object.y - origin.y),
        rot: object.rotation,
        d: Math.hypot(object.x - target.x, object.y - target.y),
      });
    }
    framed.sort((a, b) => a.d - b.d);
    const all = [...alerts, ...drawn.alerts];
    const max = ATELIER.diagnostic.maxAlerts;
    return {
      lieu: scn.open.place,
      interieur: scn.open.interior,
      origine: origin,
      moment: momentReport(content, moment),
      camera: {
        vue: kind,
        cible: { x: round(target.x - origin.x), y: round(target.y - origin.y) },
        lacet: round(pose.yaw / DEG),
        hauteur: round(pose.pitch / DEG),
        largeur: round(pose.width),
        pxParMetre: round(drawn.proj.pxPerMetre),
        cadre: {
          x0: round(drawn.seen.x0 - origin.x),
          y0: round(drawn.seen.y0 - origin.y),
          x1: round(drawn.seen.x1 - origin.x),
          y1: round(drawn.seen.y1 - origin.y),
        },
      },
      calques: drawn.reports,
      objets: framed
        .slice(0, ATELIER.diagnostic.maxObjects)
        .map(({ id, type, x, y, rot }) => ({ id, type, x, y, rot })),
      objetsHorsListe: Math.max(0, framed.length - ATELIER.diagnostic.maxObjects),
      temoins: ([0, 1] as const)
        .filter((index) => witnesses[index].pose !== 'range')
        .map((index) => witnessReport(scn, index)),
      alertes:
        all.length > max
          ? [...all.slice(0, max), `et ${String(all.length - max)} autre(s) alerte(s)`]
          : all,
      operations: operations.length,
      calage,
      images: frames,
      duree: Math.round(performance.now() - started),
    };
  } finally {
    working -= 1;
  }
}

// ---------------------------------------------------------------------------------------------
// API

/**
 * Ce qu'il faut savoir de ce qui est ouvert: un lieu périmé, montré tel que fabriqué la dernière
 * fois, et les ressources mal réservées.
 */
function staleNote(): string | null {
  const faults = LOT_FAULTS.length === 0 ? null : LOT_FAULTS.join('; ');
  if (space === null) return faults;
  const stale = STALE_PLACES[space.place];
  const partly = opened.avis[space.place];
  if (stale === undefined) return faults;
  return `${faults === null ? '' : `${faults}; `}${partly === undefined ? '' : `${partly}; `}${stale}; en attendant, tu vois sa dernière fabrication. S'il refuse de se refabriquer, corrige-le ici puis enregistre`;
}

function stateReport(): StateReport {
  return {
    pret: renderer !== null && !dirty && !worldStale,
    lieu: space?.place ?? null,
    interieur: space?.interior ?? null,
    moment: space === null ? null : momentReport(content, moment),
    camera,
    calques: layers,
    taille: size,
    operations: operations.length,
    avis: staleNote(),
    lieux: Object.values(content.places).map((place) => ({
      id: place.def.id,
      interieurs: place.interiors.map((room) => room.id),
    })),
    calquesConnus: LAYERS.map((layer) => ({ id: layer.id, titre: layer.titre })),
  };
}

function open(id: string, options: MomentOptions = {}): StateReport {
  const next = openSpace(content, id, closedPlaces);
  const nextMoment = mergeMoment(content, DEFAULT_MOMENT, options);
  const changed = space?.place !== next.place || space.interior !== next.interior;
  if (changed) {
    witnesses = [RANGED, RANGED];
    selected = null;
    camera = { vue: 'jeu' };
    framing = null;
  }
  // Le même endroit au même moment: le monde reste (témoins posés, relevés des calques).
  if (changed || JSON.stringify(nextMoment) !== JSON.stringify(moment)) {
    worldStale = true;
    dirty = true;
  }
  space = next;
  moment = nextMoment;
  refreshPanel();
  return stateReport();
}

function setLayers(names: readonly string[], reglages?: LayerParams): readonly string[] {
  const unknown = names.filter((name) => layerOf(name) === undefined);
  if (unknown.length > 0)
    throw new AtelierError(
      `calque(s) inconnu(s): ${unknown.join(', ')}. Connus: ${LAYERS.map((l) => l.id).join(', ')}`,
    );
  if (reglages?.poseType !== undefined && content.props[reglages.poseType] === undefined)
    throw new AtelierError(`calque pose: type de meuble inconnu « ${reglages.poseType} »`);
  // Les habitants ne sont dans le monde que si leur calque est allumé.
  if (names.includes('habitants') !== layers.includes('habitants')) worldStale = true;
  layers = LAYERS.map((layer) => layer.id).filter((id) => names.includes(id));
  if (reglages !== undefined) layerParams = reglages;
  dirty = true;
  return layers;
}

function setWitness(options: WitnessOptions): WitnessReport {
  const open = requireSpace();
  // Entrée venue du dehors (pilote, console): les types ne garantissent rien à l'exécution.
  const index = [0, 1].find((n): n is 0 | 1 => n === (options.temoin ?? 0));
  if (index === undefined) throw new AtelierError('témoin: 0 ou 1');
  if (!WITNESS_POSES.includes(options.pose))
    throw new AtelierError(`témoin: pose attendue parmi ${WITNESS_POSES.join(', ')}`);
  let next: Witness;
  if (options.pose === 'range') next = RANGED;
  else if (options.pose === 'debout') {
    if (!Number.isFinite(options.x) || !Number.isFinite(options.y))
      throw new AtelierError('témoin debout: il faut un point x,y');
    next = {
      pose: 'debout',
      x: options.x + open.origin.x,
      y: options.y + open.origin.y,
      facing: (options.cap ?? 90) * DEG,
      ...(options.geste === undefined ? {} : { gesture: options.geste }),
      ...(options.enMain === undefined ? {} : { inHand: options.enMain }),
      ...(options.vitesse === undefined ? {} : { speed: options.vitesse }),
    };
    if (options.geste !== undefined) {
      const at = options.instant ?? 0;
      if (typeof options.geste !== 'string' || !Number.isFinite(at) || at < 0)
        throw new AtelierError(
          'témoin debout: geste (nom de clip) et instant (s, positif) attendus',
        );
      heldGesture = at;
    }
  } else if (options.pose === 'a-bord')
    next = { pose: 'a-bord', vehicle: options.objet, seat: options.place === 1 ? 1 : 0 };
  else next = { pose: options.pose, object: options.objet, seat: options.place ?? null };
  const before = witnesses;
  witnesses = index === 0 ? [next, witnesses[1]] : [witnesses[0], next];
  worldStale = true;
  dirty = true;
  const report = witnessReport(ensureWorld(), index);
  const refusal = report.alertes[0];
  if (refusal !== undefined) {
    // Une pose impossible (objet inconnu, place prise) ne laisse pas un témoin posé n'importe où.
    witnesses = before;
    worldStale = true;
    throw new AtelierError(refusal);
  }
  return report;
}

function pick(px: number, py: number): SpaceObject | null {
  const proj = lastProjection;
  if (proj === null) throw new AtelierError('sélection par un point: demande d’abord une image');
  let best: SpaceObject | null = null;
  let bestArea = Number.POSITIVE_INFINITY;
  for (const object of objects) {
    if (object.def === undefined || !object.present) continue;
    const box = boxOf(object.def, object);
    const height = DECOR_MANIFEST.models[object.def.model]?.size.h ?? ATELIER.pickHeight;
    let x0 = Number.POSITIVE_INFINITY;
    let y0 = Number.POSITIVE_INFINITY;
    let x1 = Number.NEGATIVE_INFINITY;
    let y1 = Number.NEGATIVE_INFINITY;
    for (const h of [0, height])
      for (const [x, y] of [
        [box.x0, box.y0],
        [box.x1, box.y0],
        [box.x1, box.y1],
        [box.x0, box.y1],
      ] as const) {
        const p = proj.toScreen(x, y, h);
        x0 = Math.min(x0, p.x);
        y0 = Math.min(y0, p.y);
        x1 = Math.max(x1, p.x);
        y1 = Math.max(y1, p.y);
      }
    if (px < x0 || px > x1 || py < y0 || py > y1) continue;
    // Le plus petit à l'écran l'emporte: un bol sur une table, une chaise devant un tapis.
    const area = (x1 - x0) * (y1 - y0);
    if (area < bestArea) {
      best = object;
      bestArea = area;
    }
  }
  return best;
}

function select(
  target: string | { readonly px: number; readonly py: number } | null,
): ObjectSheet | null {
  if (target === null) {
    selected = null;
    dirty = true;
    return null;
  }
  const scn = ensureWorld();
  const object =
    typeof target === 'string'
      ? (objects.find((o) => o.id === target) ?? null)
      : pick(target.px, target.py);
  if (typeof target === 'string' && object === null)
    throw new AtelierError(`sélection: objet inconnu « ${target} » dans l'espace ouvert`);
  selected = object?.id ?? null;
  dirty = true;
  return object === null ? null : sheet(scn, object);
}

function listObjects(filter?: {
  readonly pres?: Point & { readonly r: number };
}): readonly ObjectSheet[] {
  const scn = ensureWorld();
  const near = filter?.pres;
  return objects
    .map((object) => sheet(scn, object))
    .filter((s) => near === undefined || Math.hypot(s.x - near.x, s.y - near.y) <= near.r);
}

/** Les données ont changé: le monde et le lieu affiché sont à refaire, l'espace à relire. */
function contentChanged(): void {
  if (space !== null)
    space = resolveSpace(
      content,
      space.interior === null ? space.place : `${space.place}/${space.interior}`,
    );
  worldStale = true;
  placeStale = true;
  dirty = true;
}

function apply(list: readonly Operation[]): ApplyReport {
  const open = requireSpace();
  const given: unknown = list;
  if (!Array.isArray(given))
    throw new AtelierError('appliquer: une liste d’opérations est attendue');
  const result = applyOperations(files, base, content, open, list);
  files = result.files;
  content = result.content;
  operations = [...operations, ...result.applied];
  contentChanged();
  const scn = ensureWorld();
  const touched = [...new Set(list.map((op) => op.id))];
  // Les contrôles des calques sur le résultat, sans rien tracer: seules les alertes qui nomment
  // un objet touché sont rendues ici (les autres étaient déjà là).
  const scratch = document.createElement('canvas');
  const identity = projection(
    { x: 0, y: 0, yaw: 0, pitch: Math.PI / 2, width: 1 },
    0,
    1,
    1,
    () => 0,
  );
  const ctx: LayerContext = {
    g: context2d(scratch),
    proj: identity,
    content,
    place: scn.place,
    state: scn.built.state,
    world: scn.built.world,
    space: scn.open,
    seen: spaceBox(scn.open),
    objects,
    params: layerParams,
    target: { x: scn.open.rect.x, y: scn.open.rect.y },
    selected: null,
    caption: '',
    taken: [],
  };
  const alerts: string[] = [];
  for (const id of ['emprises', 'assises', 'portees', 'portes']) {
    for (const alert of layerOf(id)?.draw(ctx).alertes ?? [])
      if (touched.some((name) => alert.includes(name))) alerts.push(`${id}: ${alert}`);
  }
  for (const report of result.resolutions)
    for (const alert of report.alertes) alerts.push(`place: ${alert}`);
  for (const op of list)
    if (op.op === 'poser' && (op.pourquoi === undefined || op.pourquoi.trim() === ''))
      alerts.push(`pourquoi: ${op.id} n'a pas de « pourquoi »: l'enregistrement le refusera`);
  refreshPanel();
  return {
    appliquees: result.applied,
    total: operations.length,
    objets: touched.map((id) => {
      const object = objects.find((o) => o.id === id);
      return object === undefined ? { id, retire: true as const } : sheet(scn, object);
    }),
    alertes: alerts,
    resolutions: result.resolutions,
  };
}

function undo(): { operations: number; defaite: SourceOperation | null } {
  const last = operations.at(-1) ?? null;
  if (last === null) return { operations: 0, defaite: null };
  replay(operations.slice(0, -1));
  refreshPanel();
  return { operations: operations.length, defaite: last };
}

/** Mise en page des images de `places` et `comparer` (points). */
const SHEETS = {
  places: { largeur: 1100, hauteur: 760 },
  compare: { panel: { w: 780, h: 600 }, legend: 300 },
  layers: {
    places: ['emprises', 'portes', 'places', 'cartouche'],
    compare: ['emprises', 'portes', 'changements', 'cartouche'],
  },
} as const;

async function placesView(
  options: PlacesOptions,
  format?: ImageFormat,
): Promise<{ diagnostic: PlacesReport; image: string }> {
  const started = performance.now();
  const given: unknown = options;
  if (typeof given !== 'object' || given === null || typeof options.type !== 'string')
    throw new AtelierError('places: { type, rotation?, piece?, pour? } attendu');
  const scn = ensureWorld();
  const found = findPlaces({
    content,
    place: scn.place,
    state: scn.built.state,
    world: scn.built.world,
    space: scn.open,
    pieces: piecesOf(files, scn.open),
    options,
  });
  const kept = { camera, layers, layerParams, selected, size };
  try {
    size = { ...SHEETS.places };
    camera = { vue: 'dessus', lacet: 0 };
    selected = options.pour ?? null;
    setLayers([...SHEETS.layers.places, ...(options.pour === undefined ? [] : ['selection'])], {
      ...layerParams,
      places: { type: options.type, liste: found.onMap },
    });
    await ready();
    return {
      diagnostic: { ...found.report, duree: Math.round(performance.now() - started) },
      image: capture(format),
    };
  } finally {
    ({ camera, layerParams, selected, size } = kept);
    layers = kept.layers;
    dirty = true;
  }
}

interface Known {
  readonly id: string;
  readonly type: string;
  readonly x: number;
  readonly y: number;
  readonly rotation: Quarter;
  readonly pourquoi: string | undefined;
  readonly box: { x0: number; y0: number; x1: number; y1: number };
  readonly interior: string | null;
}

/** Tous les meubles d'un lieu (carte et meubles de départ), par identifiant. */
function knownObjects(of: Content, placeId: string): Map<string, Known> {
  const place = of.places[placeId];
  const out = new Map<string, Known>();
  if (place === undefined) return out;
  const everywhere: OpenSpace = {
    place: placeId,
    interior: null,
    origin: { x: 0, y: 0 },
    rect: { x: 0, y: 0, w: place.map.width, h: place.map.height },
  };
  const pourquoi = new Map(place.map.objects.map((o) => [o.id, o.pourquoi]));
  const all = [
    ...relationObjects(of, everywhere),
    ...place.interiors.flatMap((room) => relationObjects(of, { ...everywhere, interior: room.id })),
  ];
  for (const o of all) {
    const def = of.props[o.type];
    const box =
      def === undefined
        ? { x0: o.x - 0.5, y0: o.y - 0.5, x1: o.x + 0.5, y1: o.y + 0.5 }
        : boxOf(def, o);
    out.set(o.id, {
      id: o.id,
      type: o.type,
      x: o.x,
      y: o.y,
      rotation: o.rotation,
      pourquoi: pourquoi.get(o.id),
      box,
      interior: interiorAt(place, o.x, o.y),
    });
  }
  return out;
}

/** Ce qui change entre deux états d'un lieu, objet par objet, dans le repère de son espace. */
function changeLines(before: Content, after: Content, placeId: string): ChangeLine[] {
  const a = knownObjects(before, placeId);
  const b = knownObjects(after, placeId);
  const place = after.places[placeId] ?? before.places[placeId];
  const originOf = (interior: string | null): Point => {
    const room = interior === null ? undefined : place?.interiors.find((r) => r.id === interior);
    return room === undefined ? { x: 0, y: 0 } : room.at;
  };
  const at = (o: Known): string => {
    const origin = originOf(o.interior);
    return `(${String(round(o.x - origin.x))}, ${String(round(o.y - origin.y))}) rot ${String(o.rotation)}`;
  };
  const lines: ChangeLine[] = [];
  for (const [id, now] of b) {
    const was = a.get(id);
    if (was === undefined) {
      lines.push({
        id,
        genre: 'pose',
        texte: `${id} (${now.type}) posé en ${at(now)}`,
        espace: now.interior,
      });
      continue;
    }
    if (was.x !== now.x || was.y !== now.y)
      lines.push({
        id,
        genre: 'deplace',
        texte: `${id} déplacé de ${at(was)} à ${at(now)}`,
        espace: now.interior,
      });
    else if (was.rotation !== now.rotation)
      lines.push({
        id,
        genre: 'tourne',
        texte: `${id} tourné de ${String(was.rotation)} à ${String(now.rotation)}`,
        espace: now.interior,
      });
    if (was.pourquoi !== now.pourquoi)
      lines.push({
        id,
        genre: 'pourquoi',
        texte: `${id}: pourquoi « ${now.pourquoi ?? ''} »`,
        espace: now.interior,
      });
  }
  for (const [id, was] of a)
    if (!b.has(id))
      lines.push({
        id,
        genre: 'retire',
        texte: `${id} (${was.type}) retiré de ${at(was)}`,
        espace: was.interior,
      });
  return lines;
}

async function compareView(
  checked: readonly CoherenceNote[] = [],
  format?: ImageFormat,
): Promise<{ diagnostic: CompareReport; image: string }> {
  const said = staleNote();
  const controle: readonly CoherenceNote[] =
    said === null ? checked : [{ niveau: 'alerte', message: said }, ...checked];
  const started = performance.now();
  const open = requireSpace();
  const lines = changeLines(baseContent, content, open.place);
  const here = lines.filter((line) => line.espace === open.interior);
  const before = knownObjects(baseContent, open.place);
  const kept = { files, content, camera, layers, layerParams, selected, size };
  const { panel, legend } = SHEETS.compare;
  const sheetCanvas = document.createElement('canvas');
  sheetCanvas.width = panel.w * 2;
  sheetCanvas.height = panel.h + legend;
  const g = context2d(sheetCanvas);
  try {
    size = { largeur: panel.w, hauteur: panel.h };
    camera = { vue: 'dessus', lacet: 0 };
    selected = null;
    const parts = [
      {
        titre: `avant (dépôt): ${String(here.length)} changement(s) ici`,
        files: { ...base },
        content: freshBase(),
        changes: {
          ids: here.filter((l) => l.genre !== 'pose').map((l) => l.id),
          anciennes: [],
        },
      },
      {
        titre: `après (${String(operations.length)} opération(s) en attente)`,
        files: kept.files,
        // Le contenu en mémoire a quitté le moteur pendant la vue d'avant: on le relit à neuf.
        content: reread(kept.files),
        changes: {
          ids: here.filter((l) => l.genre !== 'retire').map((l) => l.id),
          anciennes: here.flatMap((l) => {
            const was = before.get(l.id);
            return l.genre === 'deplace' || l.genre === 'tourne' || l.genre === 'retire'
              ? was === undefined
                ? []
                : [{ id: l.id, ...was.box }]
              : [];
          }),
        },
      },
    ];
    for (const [index, part] of parts.entries()) {
      files = part.files;
      content = part.content;
      contentChanged();
      setLayers(SHEETS.layers.compare, { ...kept.layerParams, changements: part.changes });
      await ready();
      const slot = { x: index * panel.w, y: 0, w: panel.w, h: panel.h };
      g.drawImage(snapshot, slot.x, slot.y);
      drawTitle(g, slot, part.titre);
    }
    const name = open.interior === null ? open.place : `${open.place} / ${open.interior}`;
    const errors = controle.filter((c) => c.niveau === 'erreur').length;
    drawLegend(
      g,
      {
        titre: `Comparer: ${name}`,
        lignes: [
          lines.length === 0
            ? 'Aucun changement en attente.'
            : `${String(lines.length)} changement(s) en attente${lines.length > here.length ? ` (dont ${String(lines.length - here.length)} hors de cet espace)` : ''}:`,
          ...lines.map(
            (l) => `- ${l.espace === open.interior ? '' : `[${l.espace ?? 'dehors'}] `}${l.texte}`,
          ),
          `Contrôle de cohérence: ${controle.length === 0 ? 'rien à signaler (ou contrôle absent).' : `${String(errors)} erreur(s), ${String(controle.length - errors)} alerte(s).`}`,
        ],
        alertes: controle.map(
          (c) => `${c.niveau}${c.meuble === undefined ? '' : ` (${c.meuble})`}: ${c.message}`,
        ),
        vide: 'Aucune erreur ni alerte du contrôle de cohérence.',
      },
      { x: 0, y: panel.h, w: panel.w * 2, h: legend },
    );
    return {
      diagnostic: {
        espace: name,
        changements: lines,
        controle,
        operations: operations.length,
        duree: Math.round(performance.now() - started),
      },
      image: encode(sheetCanvas, format),
    };
  } finally {
    // La dernière vue montre déjà l'état en mémoire (relu à neuf): on le garde. Après une erreur,
    // on relit les fichiers en mémoire et le lieu est à refaire.
    const shown = files === kept.files ? content : null;
    ({ camera, layerParams, selected, size } = kept);
    files = kept.files;
    layers = kept.layers;
    if (shown !== null) {
      content = shown;
      dirty = true;
    } else {
      content = reread(kept.files);
      contentChanged();
    }
  }
}

function setSize(largeur: number, hauteur: number): void {
  const { min, max } = ATELIER.size;
  if (!(largeur >= min && largeur <= max && hauteur >= min && hauteur <= max))
    throw new AtelierError(`taille hors bornes (${String(min)} à ${String(max)} points de côté)`);
  if (size.largeur !== Math.round(largeur) || size.hauteur !== Math.round(hauteur)) dirty = true;
  size = { largeur: Math.round(largeur), hauteur: Math.round(hauteur) };
}

function encode(canvas: HTMLCanvasElement, format: ImageFormat = 'png'): string {
  return format === 'webp'
    ? canvas.toDataURL('image/webp', ATELIER.webpQuality)
    : canvas.toDataURL('image/png');
}

function capture(format?: ImageFormat): string {
  return encode(snapshot, format);
}

async function see(
  options: ViewOptions,
  format?: ImageFormat,
): Promise<{ diagnostic: Diagnostic; image: string }> {
  if (options.taille !== undefined) setSize(options.taille.largeur, options.taille.hauteur);
  if (options.lieu !== undefined) open(options.lieu, options.moment);
  else if (options.moment !== undefined) api.moment(options.moment);
  if (options.camera !== undefined) api.camera(options.camera);
  if (options.calques !== undefined) setLayers(options.calques, options.reglages);
  if (interfaceWanted !== (options.interface === true)) {
    interfaceWanted = options.interface === true;
    worldStale = true;
  }
  const diagnostic = await ready(options.fige === true);
  await showInterface(interfaceWanted);
  return { diagnostic, image: capture(format) };
}

/** Interface du jeu posée sur l'image (`voir --interface`), `null`: aucune. */
let hud: { readonly ui: GameInterface; readonly layer: HTMLElement } | null = null;

/**
 * Pose la vraie interface du jeu (HUD, bulles, barre) par-dessus la scène, au moment ouvert, vue
 * par le témoin 0, ou l'ôte. Le canevas ne la contient pas: le serveur de l'Atelier prend alors
 * une capture de la page (`serveur.ts`). Chargée à la demande: les autres vues n'en paient rien.
 */
async function showInterface(on: boolean): Promise<void> {
  if (!on) {
    hud?.ui.dispose();
    hud?.layer.remove();
    hud = null;
    return;
  }
  const r = renderer;
  const world = built?.world;
  if (r === null || world === undefined) return;
  if (hud === null) {
    const { createInterface } = await import('../interface/index');
    const layer = document.createElement('div');
    layer.className = 'atelier-interface';
    layer.dataset.lplStyle = 'encre';
    layer.style.cssText = 'position:absolute;inset:0;overflow:hidden;pointer-events:none';
    stage.append(layer);
    const ui = createInterface({
      storage: null,
      root: layer,
      view: {
        get content() {
          return content;
        },
        world: () => built?.world ?? world,
        localIndex: () => 0,
        aim: () => {
          const shown = built?.world;
          return shown === undefined ? null : aimOf({ content, world: shown }, 0);
        },
        onEvent: () => () => undefined,
      },
      send: () => undefined,
      cameraYaw: () => r.cameraYaw(),
      projectToScreen: (x, y, height) => {
        const at = r.projectToScreen(x, y, height);
        const rect = stage.getBoundingClientRect();
        return at === null ? null : { x: at.x - rect.left, y: at.y - rect.top };
      },
      editorAtStart: false,
    });
    hud = { ui, layer };
  }
  // Quelques images: les bulles se posent, leurs animations d'entrée finissent.
  for (let i = 0; i < ATELIER.interfaceFrames; i++) {
    hud.ui.frame(1 / 30);
    await new Promise((resolve) => setTimeout(resolve, 1000 / 30));
  }
}

async function sheetOfPlace(
  options: PlancheOptions,
  format?: ImageFormat,
): Promise<{ diagnostic: Diagnostic; image: string }> {
  if (options.lieu !== undefined) open(options.lieu, options.moment);
  else if (options.moment !== undefined) api.moment(options.moment);
  const kept = { size, camera, layers, layerParams, witnesses, framing };
  const started = performance.now();
  try {
    const scn = ensureWorld();
    const { open: where, place } = scn;
    const outdoor = where.interior === null;
    const radius = options.rayon ?? PLANCHE.defaultRadius;
    const centre =
      options.cible === undefined
        ? outdoor
          ? (arrivalSpot(place, where) ?? {
              x: where.rect.x + where.rect.w / 2,
              y: where.rect.y + where.rect.h / 2,
            })
          : { x: where.rect.x + where.rect.w / 2, y: where.rect.y + where.rect.h / 2 }
        : { x: options.cible.x + where.origin.x, y: options.cible.y + where.origin.y };
    const local = { x: centre.x - where.origin.x, y: centre.y - where.origin.y };
    framing = outdoor
      ? {
          box: {
            x0: centre.x - radius,
            y0: centre.y - radius,
            x1: centre.x + radius,
            y1: centre.y + radius,
          },
          height: PLANCHE.outdoorHeight,
        }
      : null;
    // Un témoin humain dans le cadre: s'il n'y en a pas, un debout là où l'on arrive.
    let scale = local;
    if (witnesses[0].pose === 'range' && witnesses[1].pose === 'range') {
      const spot = outdoor ? centre : (arrivalSpot(place, where) ?? centre);
      witnesses = [{ pose: 'debout', x: spot.x, y: spot.y, facing: Math.PI / 2 }, RANGED];
      worldStale = true;
      scale = { x: spot.x - where.origin.x, y: spot.y - where.origin.y };
    }
    const sheetCanvas = document.createElement('canvas');
    sheetCanvas.width = PLANCHE.width;
    sheetCanvas.height = PLANCHE.height;
    const g = context2d(sheetCanvas);
    let plan: Diagnostic | null = null;
    let frames = 0;
    for (const part of plancheViews()) {
      size = { largeur: part.slot.w, hauteur: part.slot.h };
      camera = { ...part.camera, cible: local };
      setLayers(part.calques, { ...kept.layerParams, silhouettes: [scale] });
      const diagnostic = await ready();
      frames += diagnostic.images;
      plan ??= diagnostic;
      g.drawImage(snapshot, part.slot.x, part.slot.y);
      drawTitle(g, part.slot, part.titre);
    }
    if (plan === null) throw new Error('planche sans vue');
    const r = where.rect;
    const name = where.interior === null ? where.place : `${where.place} / ${where.interior}`;
    const inFrame = plan.objets.length + plan.objetsHorsListe;
    drawLegend(g, {
      titre: `Planche: ${name}`,
      lignes: [
        outdoor
          ? `Dehors, autour de ${String(round(local.x))},${String(round(local.y))} sur ${String(radius)} m de rayon.`
          : `Pièce de ${String(r.w)} m sur ${String(r.h)} m (x vers l'est, y vers le sud, origine au coin nord-ouest).`,
        `Jour ${String(plan.moment.jour)} (${plan.moment.saison}), ${plan.moment.heure}, temps ${plan.moment.meteo}, acte ${String(plan.moment.acte)}.`,
        `${String(inFrame)} objet(s) dans le plan; ${String(operations.length)} opération(s) en mémoire.`,
        'Plan: emprises (trait plein au sol, tirets sur un meuble), flèche vers la façade, portes en bleu, assises en vert, silhouette rose de 1,75 m.',
        'Rotation: 0 façade au sud, 1 à l’est, 2 au nord, 3 à l’ouest.',
      ],
      alertes: plan.alertes,
    });
    return {
      diagnostic: { ...plan, images: frames, duree: Math.round(performance.now() - started) },
      image: encode(sheetCanvas, format),
    };
  } finally {
    ({ size, camera, layerParams, witnesses, framing } = kept);
    if (kept.layers.includes('habitants') !== layers.includes('habitants')) worldStale = true;
    layers = kept.layers;
    worldStale = true;
    dirty = true;
  }
}

// ---------------------------------------------------------------------------------------------
// Catalogue des meubles (outil C2)

type CatalogueCell = CatalogueReport['cases'][number];

interface CellView {
  readonly titre: string;
  readonly slot: Slot;
  readonly camera: CameraOptions;
  readonly focus: number | null;
  readonly top: boolean;
  readonly profile: boolean;
  /** Repères réduits (caméra du jeu: emprise, façade, assise), sans règles ni étiquettes. */
  readonly light?: boolean;
  /** Où se tient le témoin debout (carte du lieu éphémère); défaut: à l'est du meuble. */
  readonly stand?: Point;
}

/** Rend une vue d'un meuble exposé, la colle sur la planche et y trace ses repères. */
async function catalogueCell(
  g: CanvasRenderingContext2D,
  show: ShowSlot,
  view: CellView,
): Promise<{ cell: CatalogueCell; frames: number; alerts: readonly string[] }> {
  const { entry } = show;
  const seatKind = entry.assise !== null ? 'assis' : entry.couchage !== null ? 'couche' : null;
  const stand = view.stand ?? standingSpot(entry, show);
  witnesses = [
    seatKind === null ? RANGED : { pose: seatKind, object: show.id, seat: null },
    { pose: 'debout', x: stand.x, y: stand.y, facing: Math.PI / 2 },
  ];
  worldStale = true;
  size = { largeur: view.slot.w, hauteur: view.slot.h };
  camera = view.camera;
  focusOverride = view.focus;
  dirty = true;
  const diagnostic = await ready();
  const proj = lastProjection;
  if (proj === null) throw new Error('catalogue: vue sans projection');
  const { slot } = view;
  g.drawImage(snapshot, slot.x, slot.y);
  g.save();
  g.beginPath();
  g.rect(slot.x, slot.y, slot.w, slot.h);
  g.clip();
  g.translate(slot.x, slot.y);
  const marks = drawMarks(g, proj, entry, show, {
    top: view.top,
    taken: [],
    profile: view.profile,
    light: view.light === true,
  });
  g.restore();
  drawTitle(g, slot, view.titre);
  const shown = diagnostic.temoins.map(
    (w) => `${String(w.temoin)}: ${w.pose}${w.assise === null ? '' : ` à ${String(w.assise)} m`}`,
  );
  return {
    cell: {
      type: entry.type,
      vue: view.titre,
      cadre: slot,
      modele:
        marks.modele === null
          ? null
          : {
              x0: round(marks.modele.x0 + slot.x),
              y0: round(marks.modele.y0 + slot.y),
              x1: round(marks.modele.x1 + slot.x),
              y1: round(marks.modele.y1 + slot.y),
            },
      temoins: shown,
      ancres: marks.ancres,
      constats: entry.constats.length,
    },
    frames: diagnostic.images,
    alerts: [
      ...diagnostic.alertes.map((a) => `${entry.type}: ${a}`),
      ...diagnostic.temoins.flatMap((w) => w.alertes.map((a) => `${entry.type}: ${a}`)),
      ...(seatKind !== null && !diagnostic.temoins.some((w) => w.objet === show.id)
        ? [`${entry.type}: le témoin ne s'est pas ${seatKind === 'assis' ? 'assis' : 'couché'}`]
        : []),
    ],
  };
}

/** Une planche du catalogue: les meubles d'une famille côte à côte, ou la fiche d'un seul. */
async function catalogueView(
  demande: CatalogueRequest,
  format?: ImageFormat,
): Promise<{ diagnostic: CatalogueReport; image: string }> {
  const started = performance.now();
  const given: unknown = demande;
  if (
    typeof given !== 'object' ||
    given === null ||
    !Array.isArray(demande.entrees) ||
    demande.entrees.length === 0
  )
    throw new AtelierError('catalogue: { mode, titre, entrees: [...], humain } attendu');
  if (demande.mode === 'fiche' && demande.entrees.length !== 1)
    throw new AtelierError('catalogue: une fiche montre un seul meuble');
  const kept = {
    files,
    space,
    moment,
    witnesses,
    camera,
    layers,
    layerParams,
    selected,
    size,
    framing,
  };
  const human = demande.humain;
  const show = showroom(demande.entrees, kept.files);
  const sheetCanvas = document.createElement('canvas');
  const g = context2d(sheetCanvas);
  const cells: CatalogueCell[] = [];
  const alerts: string[] = [];
  let frames = 0;
  try {
    files = { ...kept.files, ...show.files };
    content = reread(files);
    space = resolveSpace(content, CATALOGUE.place);
    moment = DEFAULT_MOMENT;
    selected = null;
    framing = null;
    contentChanged();
    setLayers([]);
    const run = async (cell: ShowSlot, view: CellView): Promise<void> => {
      const done = await catalogueCell(g, cell, view);
      cells.push(done.cell);
      frames += done.frames;
      alerts.push(...done.alerts);
    };
    let px: number;
    let viewAngles: { lacet: number; hauteur: number };
    if (demande.mode === 'planche') {
      const L = CATALOGUE.sheet;
      const { yaw, pitch } = CATALOGUE.view;
      viewAngles = { lacet: yaw, hauteur: pitch };
      px = commonScale(demande.entrees, { w: L.cell, h: L.render }, pitch, human);
      const rows = Math.ceil(show.slots.length / L.columns);
      // Toujours la pleine largeur: l'en-tête tient, et deux planches se comparent case à case.
      sheetCanvas.width = L.columns * L.cell;
      sheetCanvas.height = L.header + rows * (L.render + L.caption);
      g.fillStyle = COLORS.dark;
      g.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);
      for (const [index, cell] of show.slots.entries()) {
        const x = (index % L.columns) * L.cell;
        const y = L.header + Math.floor(index / L.columns) * (L.render + L.caption);
        const aim = cellAim(cell.entry, cell, human, yaw);
        await run(cell, {
          titre: cell.entry.nom,
          slot: { x, y, w: L.cell, h: L.render },
          camera: {
            vue: 'libre',
            lacet: yaw,
            hauteur: pitch,
            largeur: L.cell / px,
            cible: aim.target,
          },
          focus: aim.focus,
          top: false,
          profile: false,
        });
        drawCaption(g, { x, y: y + L.render, w: L.cell, h: L.caption }, cell.entry);
      }
      drawCatalogueHeader(g, sheetCanvas.width, demande, px, viewAngles);
    } else {
      const [cell] = show.slots;
      if (cell === undefined) throw new Error('fiche sans meuble');
      const C = CATALOGUE.card;
      sheetCanvas.width = C.width;
      sheetCanvas.height = C.height;
      g.fillStyle = COLORS.dark;
      g.fillRect(0, 0, C.width, C.height);
      const e = extentOf(cell.entry);
      const clear = cell.entry.degagement;
      const across = e.w + CATALOGUE.rulerGap + CATALOGUE.labels + CATALOGUE.witnessGap + 0.7;
      const tall = Math.max(e.h, human + 0.15, CATALOGUE.minHeight) + 0.5;
      const deep = e.d + clear.front + clear.back + 1.6;
      const wide = e.w + clear.left + clear.right + 1.6;
      const best = Math.min(
        780 / Math.max(across, wide),
        520 / Math.max(tall, deep),
        520 / (e.d + 1.6),
      );
      px = CATALOGUE.ladder.find((step) => step <= best) ?? CATALOGUE.ladder.at(-1) ?? 16;
      viewAngles = { lacet: 0, hauteur: 5 };
      const focus = Math.max(e.h, human + 0.15, CATALOGUE.minHeight) / 2;
      const views: CellView[] = [
        {
          titre: `dessus à l’échelle (nord en haut), 1 m = ${String(px)} points`,
          slot: { x: 0, y: 0, w: 780, h: 520 },
          camera: {
            vue: 'dessus',
            lacet: 0,
            largeur: 780 / px,
            cible: { x: cell.x, y: cell.y + (clear.front - clear.back) / 2 },
          },
          focus: null,
          top: true,
          profile: false,
        },
        {
          titre: 'face (depuis le sud)',
          slot: { x: 780, y: 0, w: 780, h: 520 },
          camera: {
            vue: 'libre',
            lacet: 0,
            hauteur: 5,
            largeur: 780 / px,
            cible: cellAim(cell.entry, cell, human, 0).target,
          },
          focus,
          top: false,
          profile: false,
        },
        {
          titre: 'profil (depuis l’ouest, façade à droite)',
          slot: { x: 0, y: 520, w: 520, h: 520 },
          camera: {
            vue: 'libre',
            lacet: 90,
            hauteur: 5,
            largeur: 520 / px,
            cible: { x: cell.x, y: cell.y },
          },
          focus,
          top: false,
          profile: true,
          // De profil, le témoin se tient devant la façade (à droite), pas derrière le meuble.
          stand: { x: cell.x, y: cell.y + e.d / 2 + Math.max(clear.front, 0.3) + 0.4 },
        },
        {
          titre: 'trois quarts, caméra du jeu',
          slot: { x: 520, y: 520, w: 520, h: 520 },
          // Le zoom le plus serré du jeu: ce que voient les joueurs au plus près.
          camera: {
            vue: 'jeu',
            cible: { x: cell.x, y: cell.y },
            largeur: gameCameraSettings('encre').minWidth,
          },
          focus: null,
          top: false,
          profile: false,
          light: true,
        },
      ];
      for (const view of views) await run(cell, view);
      const entry = cell.entry;
      drawLegend(
        g,
        {
          titre: `${entry.nom} (${entry.type})`,
          lignes: [
            ...describe(entry),
            `Dessus, face et profil à la même échelle: 1 m = ${String(px)} points au sol; règles graduées tous les 10 cm. Témoins: personnages du jeu, debout à l’est du meuble${entry.assise !== null ? ', assis par la brique du jeu' : entry.couchage !== null ? ', couché par la brique du jeu' : ''}.`,
            'Repères: emprise orange, boîte du modèle en tirets blancs, façade jaune, assise verte, plateau doré, côtés d’usage bleus, dégagement rouge.',
          ],
          alertes: entry.constats.map((c) => `${c.gravite} ${c.regle}: ${c.message}`),
          vide: 'Aucun constat du contrôle des fiches.',
          intitule: 'constat(s) du contrôle des fiches',
        },
        { x: 1040, y: 520, w: 520, h: 520 },
      );
    }
    return {
      diagnostic: {
        titre: demande.titre,
        mode: demande.mode,
        pxParMetre: px,
        vue: viewAngles,
        taille: { largeur: sheetCanvas.width, hauteur: sheetCanvas.height },
        cases: cells,
        alertes: alerts,
        images: frames,
        duree: Math.round(performance.now() - started),
      },
      image: encode(sheetCanvas, format),
    };
  } finally {
    ({ space, moment, witnesses, camera, layerParams, selected, size, framing } = kept);
    files = kept.files;
    layers = kept.layers;
    focusOverride = null;
    // Le contenu de la salle a quitté le moteur: on relit les fichiers à neuf.
    content = reread(kept.files);
    contentChanged();
  }
}

/** L'en-tête d'une planche: titre, échelle, vue, légende des couleurs, règle graduée. */
function drawCatalogueHeader(
  g: CanvasRenderingContext2D,
  width: number,
  demande: CatalogueRequest,
  px: number,
  view: { lacet: number; hauteur: number },
): void {
  const H = CATALOGUE.sheet.header;
  g.fillStyle = COLORS.dark;
  g.fillRect(0, 0, width, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillStyle = COLORS.paper;
  g.font = '700 18px system-ui, "DejaVu Sans", sans-serif';
  g.fillText(`Catalogue des meubles: ${demande.titre}`, 12, 8);
  g.font = '12px system-ui, "DejaVu Sans", sans-serif';
  g.fillText(
    `Tous à la même échelle: 1 m = ${String(px)} points en travers de l’image. Vue de biais (lacet ${String(view.lacet)}°, plongée ${String(view.hauteur)}°), rendu encré du jeu, midi.`,
    12,
    34,
  );
  g.fillText(
    `Règles graduées tous les 10 cm dans chaque case. Témoins: personnages du jeu, debout à droite; assis sur un siège, couché sur un lit (brique du jeu). Humain de référence: ${String(demande.humain).replace('.', ',')} m.`,
    12,
    50,
  );
  drawKey(g, 12, 75, width - 260);
  const metresLong = px >= 100 ? 2 : px >= 40 ? 4 : 8;
  drawHeaderRuler(g, width - 24 - metresLong * px, 66, px, metresLong);
}

const api: AtelierApi = {
  version: 1,
  ouvrir: open,
  moment(options) {
    requireSpace();
    const next = mergeMoment(content, moment, options);
    if (JSON.stringify(next) !== JSON.stringify(moment)) {
      worldStale = true;
      dirty = true;
    }
    moment = next;
    return momentReport(content, moment);
  },
  camera(options) {
    if (options.vue !== undefined && !VIEW_KINDS.includes(options.vue))
      throw new AtelierError(`vue inconnue: « ${options.vue} » (${VIEW_KINDS.join(', ')})`);
    camera = options;
    dirty = true;
    return camera;
  },
  calques: setLayers,
  temoin: setWitness,
  selection: select,
  objets: listObjects,
  appliquer: apply,
  operations: () => operations,
  annuler: undo,
  places: placesView,
  comparer: compareView,
  reinitialiser() {
    files = { ...base };
    content = freshBase();
    operations = [];
    contentChanged();
    refreshPanel();
    return stateReport();
  },
  taille: setSize,
  pret: ready,
  capturer: capture,
  voir: see,
  planche: sheetOfPlace,
  catalogue: catalogueView,
  etat: stateReport,
};
window.atelier = api;

/**
 * Rejoue des opérations déjà résolues (le pilote, après un rechargement de la page): hors du
 * contrat `AtelierApi`, elle ne sert qu'à lui.
 */
function replay(
  list: readonly SourceOperation[],
): ReturnType<NonNullable<typeof window.atelierPilote>['rejouer']> {
  const result = replayOperations(base, list, opened.content);
  files = result.files;
  content = result.content;
  operations = [...result.kept];
  contentChanged();
  return {
    tombees: result.dropped,
  };
}
window.atelierPilote = {
  rejouer: replay,
  mesures() {
    const stats = renderer?.stats() ?? null;
    return stats === null
      ? null
      : {
          appels: stats.calls,
          triangles: stats.triangles,
          programmes: stats.programs,
          tuiles: stats.tiles?.loaded ?? 0,
          pret: stats.warm,
        };
  },
};

// ---------------------------------------------------------------------------------------------
// Panneau et souris (confort: tout ce qui compte passe par l'API)

function button(label: string, onClick: () => void, active = false): HTMLButtonElement {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  if (active) node.dataset.actif = 'oui';
  node.addEventListener('click', () => {
    try {
      onClick();
    } catch (error) {
      showError(error);
    }
    refreshPanel();
  });
  return node;
}

function block(title: string, ...children: Node[]): HTMLElement {
  const node = document.createElement('section');
  const heading = document.createElement('h2');
  heading.textContent = title;
  node.append(heading, ...children);
  return node;
}

let panelError = '';

function showError(error: unknown): void {
  panelError = error instanceof Error ? error.message : String(error);
}

function refreshPanel(): void {
  if (PILOT) return;
  const places = document.createElement('select');
  const none = document.createElement('option');
  none.textContent = 'Ouvrir...';
  none.value = '';
  places.append(none);
  for (const place of Object.values(content.places)) {
    for (const id of [
      place.def.id,
      ...place.interiors.map((room) => `${place.def.id}/${room.id}`),
    ]) {
      const option = document.createElement('option');
      option.value = id;
      option.textContent = id;
      option.selected =
        space !== null &&
        id === (space.interior === null ? space.place : `${space.place}/${space.interior}`);
      places.append(option);
    }
  }
  places.addEventListener('change', () => {
    try {
      if (places.value !== '') open(places.value, momentReport(content, moment));
    } catch (error) {
      showError(error);
      refreshPanel();
    }
  });

  const hour = document.createElement('input');
  hour.type = 'range';
  hour.min = '0';
  hour.max = '1439';
  hour.step = '15';
  hour.value = String(moment.minutes);
  hour.addEventListener('input', () => {
    if (space !== null) api.moment({ heure: Number(hour.value) });
  });

  const views = VIEW_KINDS.map((kind) =>
    button(kind, () => api.camera({ vue: kind }), (camera.vue ?? 'jeu') === kind),
  );
  const toggles = LAYERS.map((layer) => {
    const node = button(
      layer.id,
      () =>
        setLayers(
          layers.includes(layer.id)
            ? layers.filter((id) => id !== layer.id)
            : [...layers, layer.id],
        ),
      layers.includes(layer.id),
    );
    node.title = layer.titre;
    return node;
  });

  const details = document.createElement('pre');
  const chosen =
    selected === null || space === null ? null : objects.find((o) => o.id === selected);
  details.textContent =
    chosen === undefined || chosen === null
      ? 'Clic: fiche de l’objet. Glisser: déplacer la vue. Maj + glisser: tourner (vue libre). Molette: zoom.'
      : `Glisser l’objet: le déplacer (aimanté). R: tourner (Maj + R: dans l’autre sens). Suppr: retirer. Ctrl + Z: annuler. Échap: désélectionner.\n${JSON.stringify(sheet(ensureWorld(), chosen), null, 1)}`;

  const pending = document.createElement('p');
  pending.textContent = `${String(operations.length)} opération(s) en attente. ${saveStatus}${sessionNote === null ? '' : ` ${sessionNote}`}`;
  const editing = block(
    'Édition',
    pending,
    button('Annuler', () => undo()),
    button('Abandonner', () => api.reinitialiser()),
    button('Enregistrer', () => {
      void saveFromPage();
    }),
  );

  const said = staleNote();
  const note = said === null ? null : document.createElement('p');
  if (note !== null) note.textContent = said;

  const errors = document.createElement('pre');
  errors.className = 'erreur';
  errors.textContent = panelError;
  panelError = '';

  panel.replaceChildren(
    block('Atelier', places),
    ...(note === null ? [] : [block('À savoir', note)]),
    block(`Heure: ${momentReport(content, moment).heure}`, hour),
    block('Vue', ...views),
    block('Calques', ...toggles),
    block('Sélection', details),
    editing,
    errors,
  );
}

/** Ce que la session dit de cette page: branche, opérations gardées, session éteinte. */
let sessionNote: string | null = null;

/** Ce que le dernier enregistrement a dit (panneau). */
let saveStatus = readSaved(window.sessionStorage);

/**
 * Enregistre les opérations en attente par la session du pilote (`pnpm atelier page`), qui écrit
 * la source du plan et refabrique le lieu; puis la page se recharge sur l'état écrit.
 */
async function saveFromPage(malgre?: string): Promise<void> {
  if (operations.length === 0) {
    saveStatus = 'Rien à enregistrer.';
    refreshPanel();
    return;
  }
  saveStatus = 'Enregistrement...';
  refreshPanel();
  let answer: unknown;
  try {
    const response = await fetch(SAVE_ROUTE, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ page: PAGE, operations, ...(malgre === undefined ? {} : { malgre }) }),
    });
    if (response.status === 404) {
      saveStatus = 'Enregistrer passe par la session: ouvre la page par « pnpm atelier page ».';
      refreshPanel();
      return;
    }
    answer = await response.json();
  } catch (error) {
    saveStatus = `Enregistrement impossible: ${error instanceof Error ? error.message : String(error)}`;
    refreshPanel();
    return;
  }
  const reply = answer as {
    ok?: boolean;
    erreur?: string;
    resultat?: {
      enregistre?: boolean;
      raison?: string;
      fautes?: string[];
      controle?: CoherenceNote[];
      operations?: { page: number };
      avis?: string[];
    };
  };
  const result = reply.resultat;
  if (reply.ok !== true || result === undefined) {
    saveStatus = `Refusé: ${reply.erreur ?? 'réponse illisible'}`;
  } else if (result.enregistre === true) {
    // La page repart de l'espace ouvert, sur les données écrites; elle y dira ce qui a été remplacé.
    keepSaved(window.sessionStorage, result);
    if (space !== null)
      params.set(
        'lieu',
        space.interior === null ? space.place : `${space.place}/${space.interior}`,
      );
    operations = [];
    window.location.search = `?${params.toString()}`;
    return;
  } else if (result.raison === 'controle') {
    const reason = window.prompt(reasonQuestion(result));
    if (reason !== null && reason.trim() !== '') {
      await saveFromPage(reason);
      return;
    }
    saveStatus = 'Refusé par le contrôle de cohérence.';
  } else saveStatus = `Refusé: ${(result.fautes ?? []).join(' ; ')}`;
  refreshPanel();
}

/** Cette page, et celle que l'onglet montrait avant un rechargement: la session garde leurs opérations. */
const PAGE = crypto.randomUUID();

/** Se signale à la session, lui confie les opérations, et retient l'onglet qu'on fermerait trop tôt. */
function watchOver(): void {
  const before = window.sessionStorage.getItem(PAGE_KEY);
  window.sessionStorage.setItem(PAGE_KEY, PAGE);
  const veille = creerVeille({
    page: PAGE,
    avant: before,
    async envoyer(corps) {
      const response = await fetch(PAGE_ROUTE, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(corps),
      });
      return response.ok ? ((await response.json()) as unknown) : null;
    },
    operations: () => operations,
    rejouer(list) {
      replay(list);
      refreshPanel();
    },
    demander: (question) => window.confirm(question),
    dire(avis) {
      if (avis === sessionNote) return;
      sessionNote = avis;
      refreshPanel();
    },
    maintenant: () => performance.now(),
  });
  void veille.battre();
  window.setInterval(() => void veille.battre(), 1000);
  window.addEventListener('pagehide', () => {
    const last = veille.adieu();
    if (last !== null) navigator.sendBeacon(PAGE_ROUTE, JSON.stringify(last));
  });
  window.addEventListener('beforeunload', (event) => {
    if (operations.length > 0) event.preventDefault();
  });
}
const PAGE_KEY = 'atelier-page';
const PAGE_ROUTE = '/__atelier/page';

/** Adresse de l'enregistrement, servie par la session (`outils/atelier/serveur.ts`). */
const SAVE_ROUTE = '/__atelier/enregistrer';

/** Un objet que la souris emporte: sa place d'arrivée, aimantée à la demi-case (carte du lieu). */
let ghost: { id: string; x: number; y: number } | null = null;

function drawGhost(): void {
  const proj = lastProjection;
  if (ghost === null || proj === null) return;
  const object = objects.find((o) => o.id === ghost?.id);
  if (object?.def === undefined) return;
  const box = boxOf(object.def, { x: ghost.x, y: ghost.y, rotation: object.rotation });
  const g = context2d(overlay);
  g.save();
  g.strokeStyle = 'rgba(243, 156, 18, 0.98)';
  g.lineWidth = 3;
  g.setLineDash([6, 4]);
  g.beginPath();
  [
    [box.x0, box.y0],
    [box.x1, box.y0],
    [box.x1, box.y1],
    [box.x0, box.y1],
  ].forEach(([x = 0, y = 0], i) => {
    const p = proj.toScreen(x, y, 0);
    if (i === 0) g.moveTo(p.x, p.y);
    else g.lineTo(p.x, p.y);
  });
  g.closePath();
  g.stroke();
  g.restore();
}

/** Une opération lancée de la page: l'erreur va au panneau, jamais en exception perdue. */
function applyFromPage(op: Operation): void {
  try {
    apply([op]);
  } catch (error) {
    showError(error);
  }
  refreshPanel();
}

function bindKeys(): void {
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)
      return;
    // Raccourcis lus par la lettre (`key`): Ctrl + Z est sur la même lettre en AZERTY et en QWERTY.
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === 'z') {
      event.preventDefault();
      undo();
      return;
    }
    if (selected === null || space === null) return;
    if (key === 'r') applyFromPage({ op: 'tourner', id: selected, quarts: event.shiftKey ? 3 : 1 });
    else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      const id = selected;
      selected = null;
      applyFromPage({ op: 'retirer', id });
    } else if (event.key === 'Escape') {
      select(null);
      refreshPanel();
    }
  });
}

function bindMouse(): void {
  let drag: { x: number; y: number; moved: boolean } | null = null;
  /** L'objet sélectionné saisi à la souris: point de départ au sol et centre de départ. */
  let carry: { id: string; from: Point; centre: Point } | null = null;
  overlay.addEventListener('pointerdown', (event) => {
    drag = { x: event.offsetX, y: event.offsetY, moved: false };
    overlay.setPointerCapture(event.pointerId);
    const proj = lastProjection;
    const hit = selected === null || proj === null ? null : pick(event.offsetX, event.offsetY);
    const from = proj?.toGround(event.offsetX, event.offsetY) ?? null;
    carry =
      hit !== null && hit.id === selected && hit.authored && from !== null
        ? { id: hit.id, from, centre: { x: hit.x, y: hit.y } }
        : null;
  });
  overlay.addEventListener('pointermove', (event) => {
    const proj = lastProjection;
    if (drag === null || proj === null || space === null) return;
    const dx = event.offsetX - drag.x;
    const dy = event.offsetY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (carry !== null) {
      drag = { x: drag.x, y: drag.y, moved: true };
      const to = proj.toGround(event.offsetX, event.offsetY);
      const object = objects.find((o) => o.id === carry?.id);
      if (to === null || object?.def === undefined) return;
      const size = footprintOf(object.def, object.rotation);
      ghost = {
        id: carry.id,
        x: snap(carry.centre.x + to.x - carry.from.x, size.w),
        y: snap(carry.centre.y + to.y - carry.from.y, size.h),
      };
      return;
    }
    drag = { x: event.offsetX, y: event.offsetY, moved: true };
    if (event.shiftKey) {
      camera = {
        ...camera,
        vue: 'libre',
        lacet: proj.yaw / DEG + dx * 0.4,
        hauteur: Math.min(90, Math.max(5, proj.pitch / DEG + dy * 0.3)),
        largeur: proj.width / proj.pxPerMetre,
      };
    } else {
      const from = proj.toGround(drag.x - dx, drag.y - dy);
      const to = proj.toGround(drag.x, drag.y);
      const centre = proj.toGround(proj.width / 2, proj.height / 2);
      if (from === null || to === null || centre === null) return;
      // Viser un point libère la caméra de l'objet qu'elle suivait.
      const rest: { -readonly [K in keyof CameraOptions]: CameraOptions[K] } = { ...camera };
      delete rest.objet;
      camera = {
        ...rest,
        cible: {
          x: centre.x - (to.x - from.x) - space.origin.x,
          y: centre.y - (to.y - from.y) - space.origin.y,
        },
      };
    }
    dirty = true;
  });
  overlay.addEventListener('pointerup', (event) => {
    const moved = drag?.moved ?? true;
    drag = null;
    const dropped = ghost;
    ghost = null;
    carry = null;
    if (dropped !== null && space !== null) {
      // L'aimantation fine (murs, bords des voisins) est celle de la ligne de commande.
      applyFromPage({
        op: 'deplacer',
        id: dropped.id,
        x: dropped.x - space.origin.x,
        y: dropped.y - space.origin.y,
        place: {},
      });
      return;
    }
    if (moved) refreshPanel();
    if (moved || space === null) return;
    try {
      select({ px: event.offsetX, py: event.offsetY });
    } catch (error) {
      showError(error);
    }
    refreshPanel();
  });
  overlay.addEventListener(
    'wheel',
    (event) => {
      const proj = lastProjection;
      if (proj === null) return;
      event.preventDefault();
      const width = (proj.width / proj.pxPerMetre) * (event.deltaY > 0 ? 1.12 : 1 / 1.12);
      camera = { ...camera, largeur: Math.min(400, Math.max(2, width)) };
      dirty = true;
    },
    { passive: false },
  );
}

if (PILOT) {
  document.body.dataset.pilote = 'oui';
  applySize();
} else {
  bindMouse();
  bindKeys();
  refreshPanel();
  let last = performance.now();
  const loop = (now: number): void => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (working === 0 && space !== null && !webglMissing) {
      try {
        const scn = ensureWorld();
        const r = ensureRenderer();
        applySize();
        const { pose, kind, target } = currentPose(scn);
        r.setViewOverride(pose);
        if (placeStale && r.placeId() === scn.open.place) r.reloadPlace();
        placeStale = false;
        r.frame(dt);
        drawLayers(scn, pose, kind, target);
        drawGhost();
      } catch (error) {
        showError(error);
        space = null;
        refreshPanel();
      }
    }
    requestAnimationFrame(loop);
  };
  void assets.then(() => {
    const asked = params.get('lieu');
    if (asked !== null) {
      try {
        open(asked);
      } catch (error) {
        showError(error);
        refreshPanel();
      }
    }
    watchOver();
    requestAnimationFrame(loop);
  });
}
