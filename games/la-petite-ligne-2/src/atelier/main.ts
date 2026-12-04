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
import { DATA_FILES } from '../donnees/fichiers';
import { floorExtent } from '../rendu/cadrage';
import { INK_SETTINGS } from '../rendu/encre/reglages';
import { createRenderer, gameDecorModels, type GameRenderer } from '../rendu/index';
import { DECOR_MANIFEST } from '../rendu/lieu/decors-manifeste';
import { gameCameraSettings, type ViewOverride } from '../rendu/moteur';
import { DEFAULT_GRAPHICS_OPTIONS, type GraphicsPreset } from '../rendu/options';
import { lyingOn } from '../rendu/personnages/allonge';
import {
  assembledCharacters,
  CHARACTER_SETTINGS,
  defaultPlayerLook,
  loadCharacterLibrary,
} from '../rendu/personnages/index';
import type { GameView } from '../session';
import { isObjectPresent } from '../simulation/lieux/presents';
import { boxOf } from '../simulation/logement/pose';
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
  AtelierError,
  type Files,
  interiorAt,
  objectSources,
  type OpenSpace,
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
import { drawLegend, drawTitle, PLANCHE, plancheViews } from './planche';
import {
  type ApplyReport,
  type AtelierApi,
  type CameraOptions,
  type Diagnostic,
  type FramedObject,
  type ImageFormat,
  type LayerParams,
  type LayerReport,
  type MomentOptions,
  type ObjectSheet,
  type ObjectSource,
  type Operation,
  type PlancheOptions,
  type Point,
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
    maxFrames: 240,
    maxMs: 30_000,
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
} as const;

const RANGED: Witness = { pose: 'range' };
const WITNESS_POSES: readonly string[] = ['debout', 'assis', 'couche', 'range'];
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

const base: Readonly<Files> = DATA_FILES;
let files: Files = { ...base };
let content: Content = loadContent(base);
let operations: SourceOperation[] = [];
let space: OpenSpace | null = null;
let moment: Moment = DEFAULT_MOMENT;
let witnesses: [Witness, Witness] = [RANGED, RANGED];
let camera: CameraOptions = { vue: 'jeu' };
/** Cadrage imposé (planche d'un endroit du dehors): remplace celui de l'espace ouvert. */
let framing: Framing | null = null;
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
/** Modèles du décor, bâtiments et personnages chargés: rien ne s'affiche en forme provisoire. */
const assets = Promise.all([gameDecorModels().ready, library]).then(() => undefined);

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
      villagers: layers.includes('habitants'),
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
  return {
    pose: eyeHeight === null ? pose : { ...pose, focusHeight: eyeHeight },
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
    characters: assembledCharacters({ view, library: () => library }),
    graphics: { ...DEFAULT_GRAPHICS_OPTIONS, preset, neverReduce: true },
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
async function ready(): Promise<Diagnostic> {
  working += 1;
  try {
    const started = performance.now();
    await assets;
    const scn = ensureWorld();
    const r = ensureRenderer();
    applySize();
    const { pose, kind, target } = currentPose(scn);
    r.setViewOverride(pose);
    if (placeStale && r.placeId() === scn.open.place) r.reloadPlace();
    placeStale = false;
    const alerts = scn.built.alerts.filter((alert) => !alert.startsWith('témoin '));
    const s = ATELIER.settle;
    const need = dirty ? s.minFrames : 1;
    let frames = 0;
    let calm = 0;
    let yielded = performance.now();
    for (;;) {
      r.frame(frames === 0 ? 0 : s.dt);
      frames += 1;
      // Les fondus (décor devant la cible, lumières) durent moins qu'une image de stabilisation:
      // seuls font attendre le lieu pas encore construit et la mise en route étalée des programmes
      // (une famille de maillages par image).
      const busy = r.placeId() !== scn.open.place || !r.stats().warm;
      calm = busy ? 0 : calm + 1;
      if (frames >= need && calm >= Math.min(need, s.calmFrames)) break;
      const now = performance.now();
      if (frames >= s.maxFrames || now - started > s.maxMs) {
        alerts.push(
          `image pas stabilisée après ${String(frames)} images: elle peut montrer un fondu en cours`,
        );
        break;
      }
      if (now - yielded > s.yieldMs) {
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
    lieux: Object.values(content.places).map((place) => ({
      id: place.def.id,
      interieurs: place.interiors.map((room) => room.id),
    })),
    calquesConnus: LAYERS.map((layer) => ({ id: layer.id, titre: layer.titre })),
  };
}

function open(id: string, options: MomentOptions = {}): StateReport {
  const next = resolveSpace(content, id);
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
    };
  } else next = { pose: options.pose, object: options.objet, seat: options.place ?? null };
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
  refreshPanel();
  return {
    appliquees: result.applied,
    total: operations.length,
    objets: touched.map((id) => {
      const object = objects.find((o) => o.id === id);
      return object === undefined ? { id, retire: true as const } : sheet(scn, object);
    }),
    alertes: alerts,
  };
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
  const diagnostic = await ready();
  return { diagnostic, image: capture(format) };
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
  reinitialiser() {
    files = { ...base };
    content = loadContent(base);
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
  etat: stateReport,
};
window.atelier = api;

/**
 * Rejoue des opérations déjà résolues (le pilote, après un rechargement de la page): hors du
 * contrat `AtelierApi`, elle ne sert qu'à lui.
 */
function replay(list: readonly SourceOperation[]): number {
  const result = replayOperations(base, list);
  files = result.files;
  content = result.content;
  operations = [...list];
  contentChanged();
  return operations.length;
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
      : JSON.stringify(sheet(ensureWorld(), chosen), null, 1);

  const errors = document.createElement('pre');
  errors.className = 'erreur';
  errors.textContent = panelError;
  panelError = '';

  panel.replaceChildren(
    block('Atelier', places),
    block(`Heure: ${momentReport(content, moment).heure}`, hour),
    block('Vue', ...views),
    block('Calques', ...toggles),
    block('Sélection', details),
    errors,
  );
}

function bindMouse(): void {
  let drag: { x: number; y: number; moved: boolean } | null = null;
  overlay.addEventListener('pointerdown', (event) => {
    drag = { x: event.offsetX, y: event.offsetY, moved: false };
    overlay.setPointerCapture(event.pointerId);
  });
  overlay.addEventListener('pointermove', (event) => {
    const proj = lastProjection;
    if (drag === null || proj === null || space === null) return;
    const dx = event.offsetX - drag.x;
    const dy = event.offsetY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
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
    requestAnimationFrame(loop);
  });
}
