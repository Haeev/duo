/**
 * Page d'essai d'un fiacre qui roule (plan 5.7 d'Hautefonte), hors histoire: une rue nue rendue par
 * le vrai moteur. Le modèle est celui du jeu; les roues et les jambes sont posées par
 * `rendu/circulation/allure.ts` pour la distance demandée, avant de le dessiner.
 * `pnpm dev`, puis `http://localhost:5173/src/rendu/demo-circulation/index.html`.
 *
 * Paramètres d'URL: `distance` (m parcourus, 0 par défaut), `trot` (0 arrêté, 1 en marche),
 * `fiacres` (0 à 5, 1 par défaut), `minute` (heure du jeu), `lacet`, `largeur`.
 */
import { loadContent } from '../../donnees/charger';
import { ALL_DATA_FILES } from '../../donnees/fichiers-outils';
import type { GameView } from '../../session';
import { createPlaceState, createWorld } from '../../simulation/noyau/monde';
import { CAB_GAIT, gaitParts, writeGait } from '../circulation/allure';
import { createRenderer, gameDecorModels, type RenderStats, type SceneVolume } from '../index';
import { DEFAULT_GRAPHICS_OPTIONS } from '../options';

const PLACE = 'essai-circulation';

declare global {
  interface Window {
    demoCirculation: { ready: boolean; stats: RenderStats | null };
  }
}
const api: Window['demoCirculation'] = { ready: false, stats: null };
window.demoCirculation = api;

const canvas = document.getElementById('scene');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('page incomplète');
const params = new URLSearchParams(window.location.search);
const numberParam = (name: string, fallback: number): number => {
  const raw = params.get(name);
  const value = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(value) ? value : fallback;
};
const distance = numberParam('distance', 0);

const files: Record<string, unknown> = { ...ALL_DATA_FILES };
files[`lieux/${PLACE}/lieu.json`] = {
  schema: 1,
  id: PLACE,
  name: 'Rue d’essai',
  station: { arrival: 'descente', platform: 'quai', platformRadius: 2 },
  links: [],
  activities: [],
  music: null,
  pourquoi: 'Lieu d’essai de la page de la circulation: une rue, rien d’autre.',
};
files[`lieux/${PLACE}/carte.json`] = {
  schema: 1,
  width: 32,
  height: 24,
  blocked: [],
  points: { descente: { x: 4, y: 20 }, quai: { x: 4, y: 21 } },
  objects: [],
  groundItems: [],
  graph: {
    nodes: { ouest: { x: 2, y: 12 }, est: { x: 30, y: 12 } },
    edges: [{ a: 'ouest', b: 'est', kind: 'rue', lock: null }],
  },
};

const content = loadContent(files);
const world = createWorld(content, 7, [
  { id: 'demo-a', name: 'Joueur 1' },
  { id: 'demo-b', name: 'Joueur 2' },
]);
const place = content.places[PLACE];
if (place === undefined) throw new Error('lieu d’essai absent');
world.places[PLACE] = createPlaceState(content, place);
world.common.place = PLACE;
world.players[0].body = { x: 16, y: 15, facing: Math.PI, speed: 0 };
world.players[1].body = { x: 4, y: 21, facing: 0, speed: 0 };
world.minutes = numberParam('minute', 735);

const view: GameView = {
  content,
  role: 'host',
  world: () => world,
  frame: () => world,
  aim: () => null,
  localIndex: () => 0,
  send: () => undefined,
  onEvent: () => () => undefined,
};

const models = gameDecorModels();
await models.need(['ville-mobilier.glb']);
await models.ready;
const geometry = models.geometryOf('hackney-cab');
if (geometry === null) throw new Error('fiacre absent');
const positions = geometry.getAttribute('position').array;
const normals = geometry.getAttribute('normal').array;
if (!(positions instanceof Float32Array) || !(normals instanceof Float32Array))
  throw new Error('fiacre: attributs inattendus');
const rest = { positions: positions.slice(), normals: normals.slice() };
const parts = gaitParts(rest.positions, CAB_GAIT);
writeGait(rest, parts, CAB_GAIT, distance, numberParam('trot', 1), positions, normals);

/** Des fiacres qui se suivent vers l'est, avancés de `distance`. */
const cabs = Array.from(
  { length: Math.min(5, numberParam('fiacres', 1)) },
  (_, i): SceneVolume => ({
    id: `fiacre-${String(i)}`,
    model: 'hackney-cab',
    x: 15.5 - i * 6.4 + distance,
    y: 12.6,
    w: 2,
    h: 6,
    rotation: 1,
    base: 0,
    height: 2.2,
    shape: 'box',
    occludes: false,
    aimable: false,
  }),
);
const renderer = createRenderer({
  canvas,
  view,
  playerColors: ['#d9654f', '#4f8fd9'],
  graphics: { ...DEFAULT_GRAPHICS_OPTIONS, preset: 'auto' },
  extras: (placeId) => (placeId === PLACE ? cabs : []),
});
if (renderer !== null) {
  renderer.setCamera(numberParam('lacet', 45), numberParam('largeur', 14));
  for (let i = 0; i < 30; i++) renderer.frame(1 / 60);
  api.stats = renderer.stats();
}
api.ready = true;
