/**
 * Page d'essai du voyage en tramway, hors histoire: la scène `RideScene` et les vrais personnages,
 * au rendu encré, menés comme le fait le moteur, sans réseau ni simulation.
 * `pnpm dev`, puis `http://localhost:5173/src/rendu/demo-tramway/index.html`.
 *
 * Paramètres d'URL: `decors` (liste à virgules, tous par défaut), `minute` (heure du jeu, 735 par
 * défaut), `duree` (s, 21), `bord` (`11`, `10`, `01`, `00`: joueurs à bord), `modeles=0` (rame
 * provisoire), `temps` (`clear`, `rain`, `snow`...), `monde` (`night`, `calm`, `rush`), `lettre`
 * (girouette, `A` par défaut), `troncon` (`ceinture:port`: le vrai tronçon qui mène à cet arrêt, sa
 * durée, ses décors et ses deux arrêts lus dans les fiches; il l'emporte sur `duree`, `decors`, `de`
 * et `vers`), `de` et `vers` (les deux arrêts, `Nom:décor`), `croise=1` (une rame
 * en face sur l'ouvrage), `bande=1` (montre la bande de l'interface), `joue=0` (temps arrêté: la page n'avance
 * que par `demoTramway.show`).
 */
import '../tramway/emprunts';
import { OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { loadContent } from '../../donnees/charger';
import { DATA_FILES } from '../../donnees/fichiers';
import { createPlaceState, createWorld } from '../../simulation/noyau/monde';
import { markLookRevealed } from '../../simulation/regles/apparence';
import { towardCamera, viewRadius } from '../camera';
import { InkKit } from '../encre/index';
import { gameDecorModels } from '../lieu/decors';
import { LATE_DECORS } from '../lieu/decors-manifeste';
import { gameCharacters } from '../personnages/index';
import { RENDER_SETTINGS } from '../reglages';
import { type Load, seatsOf } from '../tramway/equipage';
import { RIDE_SETTINGS } from '../tramway/voyage-reglages';
import type { WorldState } from '../../etat/monde';
import {
  type RideMoment,
  RideScene,
  SCENERY,
  type Scenery,
  type StopLook,
} from '../tramway/voyage-scene';

export interface RideDemoStats {
  calls: number;
  triangles: number;
  built: number;
  buildMs: number;
  geometries: number;
}

export interface RideDemoApi {
  ready: boolean;
  /** Montre un instant: avancement, heure, arrêt; rend les compteurs de l'image. */
  show(
    state: Partial<RideMoment> & { minutes?: number; dt?: number; frames?: number },
  ): RideDemoStats;
  /** Compteurs de la scène seule (sans personnages ni ombres), puis avec tout. */
  measure(): { scene: number; triangles: number };
  /** Construit et libère la scène `times` fois: durées (ms) et géométries restées en mémoire. */
  rebuild(times: number): { ms: number[]; left: number };
}

declare global {
  interface Window {
    demoTramway: RideDemoApi;
  }
}

const canvas = document.getElementById('scene');
const band = document.getElementById('bande');
if (!(canvas instanceof HTMLCanvasElement) || band === null) throw new Error('page incomplète');
const params = new URLSearchParams(window.location.search);
const numberParam = (name: string, fallback: number): number => {
  const raw = params.get(name);
  const value = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(value) ? value : fallback;
};
band.hidden = params.get('bande') !== '1';

const wanted = (params.get('decors') ?? SCENERY.join(',')).split(',');
const scenery: readonly Scenery[] = SCENERY.filter((name) => wanted.includes(name)).sort(
  (a, b) => wanted.indexOf(a) - wanted.indexOf(b),
);
const aboard = params.get('bord') ?? '11';
/** Un arrêt donné par l'URL: `Nom:décor`. */
function stopParam(name: string, stop: string, look: Scenery): StopLook {
  const [title = stop, asked] = (params.get(name) ?? '').split(':').filter((part) => part !== '');
  return { name: title, scenery: SCENERY.find((one) => one === asked) ?? look };
}

interface LineSheet {
  readonly letter: string;
  readonly dwell: number;
  readonly services: readonly {
    readonly calls: readonly {
      readonly stop: string;
      readonly leg: {
        readonly minutes: number;
        readonly scenery: readonly Scenery[];
        readonly crosses?: boolean;
      } | null;
    }[];
  }[];
}
const SHEETS: Readonly<Record<string, unknown>> = import.meta.glob(
  '../../../donnees-src/lieux/hautefonte/tramway/*.json',
  { eager: true, import: 'default' },
);
const sheet = (id: string): unknown =>
  SHEETS[`../../../donnees-src/lieux/hautefonte/tramway/${id}.json`];

const content = loadContent(DATA_FILES);
/** Le vrai tronçon demandé (`ligne:arrêt atteint`), à la durée où il roule en jeu. */
function realLeg(name: string | null): Partial<RideMoment> & { letter?: string } {
  if (name === null) return {};
  const [id = '', stop = ''] = name.split(':');
  const line = sheet(id) as LineSheet | undefined;
  for (const { calls } of line?.services ?? [])
    for (const [rank, call] of calls.entries()) {
      const from = calls[rank - 1]?.stop;
      if (line === undefined || call.stop !== stop || call.leg === null || from === undefined)
        continue;
      const look = (one: string): StopLook => {
        const { name: title, scenery: around = 'rue' } = sheet(one) as Partial<StopLook>;
        return { name: title ?? one, scenery: around };
      };
      const minutes = call.leg.minutes - (rank === calls.length - 1 ? 0 : line.dwell);
      return {
        scenery: call.leg.scenery,
        seconds: (minutes * content.settings.clock.secondsPerHour) / 60,
        ends: [look(from), look(stop)],
        crosses: call.leg.crosses === true,
        letter: line.letter,
      };
    }
  throw new Error(`tronçon inconnu: ${name}`);
}
const { letter = params.get('lettre') ?? 'A', ...real } = realLeg(params.get('troncon'));
const world = createWorld(content, 7, [
  { id: 'demo-a', name: 'Joueur 1' },
  { id: 'demo-b', name: 'Joueur 2' },
]);
for (const player of [0, 1] as const) markLookRevealed(world, player);
const placeId = world.common.place;
const placeContent = content.places[placeId];
if (placeContent === undefined) throw new Error('lieu de départ absent');
const place = createPlaceState(content, placeContent);
place.villagers = {};
place.objects = {};

const models = gameDecorModels();
await models.need(LATE_DECORS);
await models.ready;
const renderer = new WebGLRenderer({ canvas, powerPreference: 'high-performance' });
const width = window.innerWidth;
const height = window.innerHeight;
renderer.setSize(width, height, false);
const ink = new InkKit(undefined, { meter: false });
const scene = new Scene();
scene.add(ink.air, ink.precipitation);
const camera = new OrthographicCamera();
const characters = gameCharacters({ content, onEvent: () => () => undefined })({
  root: scene,
  playerColors: ['#d9654f', '#4f8fd9'],
  ink,
});

const CONSIST = [
  { model: 'tram-city-motor', front: 3.3, back: 3.3 },
  { model: 'tram-city-trailer', front: 3.3, back: 3.3 },
];
const source = params.get('modeles') === '0' ? null : models;
const began = performance.now();
const ride = new RideScene(ink.volume, true, source, CONSIST);
const buildMs = performance.now() - began;
scene.add(ride.root, ride.shelter);
ink.setShelterRoots([ride.shelter]);
ride.showLine(letter);
const weather = (params.get('temps') ?? 'clear') as WorldState['common']['weather'];
const load = (params.get('monde') ?? 'calm') as Load;
const [driver] = RIDE_SETTINGS.riders.uniforms;

const moment: RideMoment = {
  leg: 'A/essai/1',
  scenery,
  progress: 0,
  seconds: numberParam('duree', 21),
  stopped: false,
  doorsOpen: false,
  stopName: 'Essai',
  seed: 42,
  aboard: [aboard.startsWith('1'), aboard.endsWith('1')],
  ends: [stopParam('de', 'Gare', 'tour'), stopParam('vers', 'Port', 'quai')],
  crosses: params.get('croise') === '1',
  cast: { key: load, driver, cars: seatsOf('essai', 1, CONSIST.length, load) },
  ...real,
};
let minutes = numberParam('minute', 735);
const toCamera = { x: 0, y: 1, z: 0 };

function draw(dt: number): void {
  const frame = ride.apply(moment, dt, minutes);
  const pose = frame.camera;
  const direction = towardCamera(pose);
  toCamera.x = direction.x;
  toCamera.y = direction.y;
  toCamera.z = direction.z;
  const settings = RENDER_SETTINGS.camera;
  const half = pose.width / 2;
  camera.left = -half;
  camera.right = half;
  camera.top = (half * height) / width;
  camera.bottom = -camera.top;
  camera.near = settings.near;
  camera.far = settings.far;
  const focus = settings.focusHeight;
  camera.position.set(
    pose.x + direction.x * settings.distance,
    focus + direction.y * settings.distance,
    pose.y + direction.z * settings.distance,
  );
  camera.lookAt(pose.x, focus, pose.y);
  camera.updateProjectionMatrix();
  const [a, b] = frame.players;
  for (const [player, actor] of [
    [world.players[0], a],
    [world.players[1], b],
  ] as const)
    player.body = { x: actor.x, y: actor.y, facing: actor.facing, speed: actor.speed };
  characters.update({
    dt,
    world,
    place,
    cameraYaw: pose.yaw,
    hidden: [!a.visible, !b.visible],
    ground: () => a.z ?? 0,
  });
  ride.fade(dt, frame.players, toCamera);
  ink.frame(renderer, scene, camera, {
    dt,
    minutes,
    sheet: null,
    weather,
    shelterRevision: ride.shelterRevision,
    indoor: false,
    place: null,
    focusX: pose.x,
    focusZ: pose.y,
    viewRadius: viewRadius(pose, width / height),
    toCamera,
    lights: { lamps: ride.lamps, windows: [] },
    exposure: 1,
    width,
    height,
    steady: true,
  });
}

const api: RideDemoApi = {
  ready: false,
  show({ minutes: at, dt = 1 / 60, frames = 1, ...state }) {
    Object.assign(moment, state);
    if (at !== undefined) minutes = at;
    for (let i = 0; i < frames; i += 1) draw(dt);
    return {
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      built: ride.triangles,
      buildMs,
      geometries: renderer.info.memory.geometries,
    };
  },
  measure() {
    // Une passe ordinaire, sans ombres ni contour: ce que la scène du voyage dessine elle-même.
    const children = scene.children.filter((child) => child !== ride.root && child.visible);
    for (const child of children) child.visible = false;
    renderer.info.reset();
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    const { calls, triangles } = renderer.info.render;
    for (const child of children) child.visible = true;
    return { scene: calls, triangles };
  },
  rebuild(times) {
    const ms: number[] = [];
    const before = renderer.info.memory.geometries;
    for (let i = 0; i < times; i += 1) {
      const start = performance.now();
      const other = new RideScene(ink.volume, true, source, CONSIST);
      ms.push(performance.now() - start);
      scene.add(other.root);
      other.apply(moment, 0, minutes);
      renderer.render(scene, camera);
      other.dispose();
    }
    return { ms, left: renderer.info.memory.geometries - before };
  },
};
window.demoTramway = api;

if (params.get('joue') === '0') {
  // La mise en route étalée des programmes et l'arrivée des personnages prennent quelques images.
  const warm = async (): Promise<void> => {
    for (let i = 0; i < 40; i += 1) {
      draw(1 / 30);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    api.ready = true;
  };
  void warm();
} else {
  let last = performance.now();
  let clock = 0;
  const pause = 4;
  const tick = (now: number): void => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    clock += dt;
    const cycle = moment.seconds + pause;
    const t = clock % cycle;
    moment.leg = `A/essai/${String(Math.floor(clock / cycle))}`;
    moment.progress = Math.min(1, t / moment.seconds);
    moment.stopped = t >= moment.seconds;
    moment.doorsOpen = moment.stopped && t < cycle - 1.2;
    minutes = (minutes + (dt * 60) / 124) % 1440;
    draw(dt);
    api.ready = true;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
