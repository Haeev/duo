/**
 * Démonstration des quilles de la Halte: la vraie simulation d'hôte à Aubrune, le vrai rendu et
 * la vraie interface, une machine montrée (`joueur`), l'autre jouée par un robot. Servie par
 * `pnpm dev` à `/src/interface/quilles/demo/index.html`. Paramètre `ecran`:
 * - `lanceur`: partie à deux, je lance (jauge tenue, visée un peu à droite), l'autre annonce;
 * - `guetteur`: partie à deux, l'autre lance et dose, je vois la trace et j'annonce;
 * - `fin`: six boules jouées d'un trait, puis la carte de fin;
 * - `piste` (défaut): pas de partie, la piste au tonneau.
 * `window.quilles.ready` passe à vrai quand l'écran demandé est en place (captures).
 */
import manifest from '../../../../duo-game.json';
import type { GameAction } from '../../../actions';
import { loadContent } from '../../../donnees/charger';
import { ALL_DATA_FILES } from '../../../donnees/fichiers-outils';
import type { PlayerIndex } from '../../../donnees/schemas/communs';
import { createRenderer, gameDecorModels } from '../../../rendu/index';
import type { GameView } from '../../../session';
import { aimOf } from '../../../simulation/briques/visee';
import { SIM_DT } from '../../../simulation/noyau/constantes';
import { idleInput, type Intent } from '../../../simulation/noyau/entrees';
import type { GameEvent } from '../../../simulation/noyau/evenements';
import { createPlaceState, createWorld } from '../../../simulation/noyau/monde';
import { createSim, step, type AuthoredIntent } from '../../../simulation/noyau/pas';
import { createSkittlesTable } from '../../../simulation/quilles/table';
import { azertyLabel, createInterface } from '../../index';

interface DemoApi {
  ready: boolean;
  phase: string;
}
declare global {
  interface Window {
    quilles: DemoApi;
  }
}
const api: DemoApi = { ready: false, phase: 'chargement' };
window.quilles = api;
document.documentElement.dataset.lplStyle = 'encre';

const params = new URLSearchParams(location.search);
const screen = params.get('ecran') ?? 'piste';
const local: PlayerIndex = screen === 'guetteur' ? 1 : 0;
const other: PlayerIndex = local === 0 ? 1 : 0;

const content = loadContent(ALL_DATA_FILES);
const world = createWorld(content, 7, [
  { id: 'a', name: 'Camille' },
  { id: 'b', name: 'Sacha' },
]);
const aubrune = content.places.aubrune;
if (aubrune === undefined) throw new Error('Aubrune absente');
world.places.aubrune = createPlaceState(content, aubrune);
world.common.place = 'aubrune';
world.common.day = 3;
world.common.weather = 'clear';
world.minutes = 15 * 60;
world.progress.memory['aubrune.acte2.train'] = { v: true, by: 'duo', day: 1 };
// Une première partie déjà jouée: pas le bandeau d'objectif, la consigne du rôle.
world.progress.memory['quilles.quilles-de-la-halte.parties'] = { v: 2, by: 'duo', day: 2 };
const spots: [number, number][] = [
  [256.0, 112.2],
  [257.0, 112.6],
];
for (const p of [0, 1] as const) {
  const state = world.players[p];
  state.money = 1500;
  state.body = { x: spots[p]?.[0] ?? 0, y: spots[p]?.[1] ?? 0, facing: Math.PI, speed: 0 };
}
// Colette à son comptoir (la démonstration ne rejoue pas sa journée).
const colette = world.places.aubrune.villagers.colette;
const schedule = aubrune.villagers.find((v) => v.id === 'colette')?.life?.schedule ?? [];
const entry = schedule.findIndex((line) => line.activity === 'tenir-le-cafe');
if (colette?.life !== undefined && entry >= 0) {
  colette.life.presence = 'here';
  colette.life.entry = entry;
  colette.life.activity = 'tenir-le-cafe';
}

const sim = createSim(content, world);
const listeners = new Set<(event: GameEvent) => void>();
const queue: AuthoredIntent[] = [];
const view: GameView = {
  content,
  role: 'host',
  world: () => world,
  frame: () => world,
  localIndex: () => local,
  aim: (player) => aimOf({ content, world }, player),
  send: (intent) => {
    queue.push({ player: local, intent });
  },
  onEvent: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
function robot(intent: Intent, player: PlayerIndex = other): void {
  queue.push({ player, intent });
}

const held = new Set<GameAction>();
const keys = new Map<string, readonly string[]>(manifest.actions.map((a) => [a.id, a.keys]));
const input = {
  isDown: (action: GameAction) => held.has(action),
  keysOf: (action: GameAction) => keys.get(action) ?? [],
  pointer: { x: 0, y: 0, left: false },
};

await gameDecorModels().ready;
const canvas = document.getElementById('scene');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('canevas absent');
const table = createSkittlesTable(content, () => local);
const renderer = createRenderer({
  canvas,
  view,
  playerColors: ['#d9654f', '#4f8fd9'],
  skittles: table,
});
if (renderer === null) throw new Error('WebGL2 indisponible');
const ui = createInterface({
  storage: null,
  root: document.body,
  view,
  send: (intent) => {
    view.send(intent);
  },
  cameraYaw: () => renderer.cameraYaw(),
  projectToScreen: (x, y, h) => renderer.projectToScreen(x, y, h),
  keyLabel: azertyLabel,
  playerColors: ['#d9654f', '#4f8fd9'],
  editorAtStart: false,
  skittles: { table, input },
});

/** Le scénario: ce que font le joueur montré (touches) et le robot, selon le temps de la page. */
let clock = 0;
let begun = false;
let robotGauge = 0;
let thrown = 0;
let announced = false;
function script(dt: number): void {
  clock += dt;
  const role = table.roleOf(local);
  if (screen === 'piste') {
    if (clock > 4) api.ready = true;
    return;
  }
  if (!begun && clock > 0.5) {
    begun = true;
    robot({ type: 'skittles_start', game: 'quilles-de-la-halte', pair: true }, 0);
    robot({ type: 'skittles_join' }, 1);
    return;
  }
  if (!table.active() && screen !== 'fin') return;
  if (screen === 'lanceur' && role === 'thrower') {
    if (clock < 3) held.add('right');
    else held.delete('right');
    if (clock > 3.4) held.add('act');
    if (!announced) robot({ type: 'skittles_announce', pin: '3' });
    announced = true;
    api.phase = 'jauge';
    const force = table.gauge();
    if (force !== null && force > 0.62 && force < 0.8) api.ready = true;
  }
  if (screen === 'guetteur' && role === 'watcher') {
    robotGauge = Math.min(0.62, robotGauge + dt * 0.4);
    robot({ type: 'skittles_aim', aimTenths: -8, spin: 1, gauge: Math.round(robotGauge * 1000) });
    if (!announced) view.send({ type: 'skittles_announce', pin: '2' });
    announced = true;
    api.phase = 'trace';
    if (clock > 4.4) api.ready = true;
  }
  if (screen === 'fin') {
    if (table.ended() !== null) {
      api.phase = 'carte';
      if (clock > 1) api.ready = true;
      return;
    }
    if (!table.active() || !table.ready()) return;
    const thrower = table.thrower();
    if (thrower === null || thrown > table.ball()) return;
    thrown = table.ball() + 1;
    const t = { aimTenths: thrown % 3 === 0 ? -8 : 0, spin: 0, forceMilli: 720 };
    robot({ type: 'skittles_throw', ...t }, thrower);
    if (thrower === local) table.localThrow(t);
  }
}

let last = performance.now();
let acc = 0;
function frame(now: number): void {
  // Une fois l'écran en place, tout s'arrête: la capture montre ce moment-là.
  const dt = api.ready ? 0 : Math.min(0.25, (now - last) / 1000);
  last = now;
  script(dt);
  acc += dt * (screen === 'fin' ? 4 : 1);
  while (acc >= SIM_DT) {
    acc -= SIM_DT;
    step(sim, [idleInput(world.tick), idleInput(world.tick)], queue.splice(0));
    // Pas d'histoire ici: la scène d'arrivée et les conversations ne s'ouvrent pas.
    for (const p of [0, 1] as const) world.players[p].talk = null;
    const story = world.common.story;
    if (story !== undefined) {
      story.scene = null;
      story.queue.length = 0;
    }
    for (const event of sim.events) for (const listener of listeners) listener(event);
  }
  renderer?.frame(dt * (screen === 'fin' ? 4 : 1), 0);
  ui.frame(dt * (screen === 'fin' ? 4 : 1));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
