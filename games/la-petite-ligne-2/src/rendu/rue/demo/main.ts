/**
 * Page d'essai du rendu des briques de la rue, sur une vraie simulation (gare d'essai), rendue par
 * le vrai moteur: trois meubles d'essai tirés des données (aucun code par meuble), une bouche
 * d'égout où picorent les pigeons (`feed`), un banc d'abri (`wait` et `sit`: on attend assis) et un poteau d'horaire
 * (`wait` seul: on attend debout). `pnpm dev`, puis
 * `http://localhost:5173/src/rendu/rue/demo/index.html#nourrir` (ou `#attendre`).
 *
 * Paramètres d'URL: `lacet` (degrés), `largeur` (m, 14 par défaut), `joue=0` (temps arrêté: la
 * page n'avance que par `demoRue.advance`), `panneau=0`.
 */
import { loadContent } from '../../../donnees/charger';
import { ALL_DATA_FILES } from '../../../donnees/fichiers-outils';
import type { PlayerIndex } from '../../../donnees/schemas/communs';
import type { GameView } from '../../../session';
import { aimOf } from '../../../simulation/briques/visee';
import { SIM_DT } from '../../../simulation/noyau/constantes';
import { idleInput, type Intent } from '../../../simulation/noyau/entrees';
import type { GameEvent } from '../../../simulation/noyau/evenements';
import { createWorld } from '../../../simulation/noyau/monde';
import { createSim, step } from '../../../simulation/noyau/pas';
import { addItem } from '../../../simulation/sac/inventaire';
import { createRenderer, gameDecorModels } from '../../index';
import { DEFAULT_GRAPHICS_OPTIONS } from '../../options';

const PLAYER_COLORS = ['#d9654f', '#4f8fd9'] as const;

export interface StreetDemoApi {
  ready: boolean;
  fallback: boolean;
  /** Avance de `frames` images de `dt` secondes (la simulation suit à son pas). */
  advance(frames: number, dt: number): string;
}

declare global {
  interface Window {
    demoRue: StreetDemoApi;
  }
}

const api: StreetDemoApi = { ready: false, fallback: false, advance: () => '' };
window.demoRue = api;

const canvas = document.getElementById('scene');
const panel = document.getElementById('panneau');
if (!(canvas instanceof HTMLCanvasElement) || panel === null) throw new Error('page incomplète');
const params = new URLSearchParams(window.location.search);
const numberParam = (name: string): number | null => {
  const raw = params.get(name);
  const value = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(value) ? value : null;
};
const scene = window.location.hash.slice(1) || 'nourrir';

type Json = Record<string, unknown>;
const ROW_Y = 27.5;
/** Les meubles d'essai: un modèle de la série « ville » et des briques de la rue, rien d'autre. */
const PROPS: Record<string, { x: number; model: string; w: number; bricks: Json[] }> = {
  'pigeons-du-caniveau': {
    x: 17,
    model: 'storm-drain',
    w: 1,
    bricks: [
      {
        brick: 'feed',
        verb: 'Émietter du pain',
        clip: 'reach',
        seconds: 0.5,
        accepts: ['pain'],
        flock: 'pigeons',
      },
    ],
  },
  'banc-d-abri': {
    x: 21,
    model: 'city-bench',
    w: 2,
    bricks: [
      { brick: 'wait', what: 'la rame', every: 12, from: 360, to: 1320 },
      { brick: 'sit', seats: 2, restPerMinute: 2 },
    ],
  },
  'poteau-d-horaire': {
    x: 24.5,
    model: 'fingerpost',
    w: 1,
    bricks: [{ brick: 'wait', what: 'le tram', every: 7, from: 360, to: 1320 }],
  },
};

const files: Record<string, unknown> = { ...ALL_DATA_FILES };
const settings = files['commun/reglages.json'] as { start: Json };
files['commun/reglages.json'] = {
  ...settings,
  start: { ...settings.start, place: 'essai-gare', minute: 601 },
};
const map = files['lieux/essai-gare/carte.json'] as { objects: Json[] };
files['lieux/essai-gare/carte.json'] = {
  ...map,
  objects: [
    ...map.objects,
    ...Object.entries(PROPS).map(([id, p]) => ({ id, type: id, x: p.x, y: ROW_Y, rotation: 0 })),
  ],
};
for (const [id, p] of Object.entries(PROPS))
  files[`commun/meubles/${id}.json`] = {
    schema: 1,
    id,
    name: 'Élément de rue',
    model: p.model,
    size: { w: p.w, h: 1 },
    solid: true,
    placeable: false,
    series: 'ville',
    bricks: p.bricks,
  };
const content = loadContent(files);
const world = createWorld(content, 7, [
  { id: 'a', name: 'Camille' },
  { id: 'b', name: 'Sacha' },
]);
const sim = createSim(content, world);
const queue: { player: PlayerIndex; intent: Intent }[] = [];
const listeners = new Set<(event: GameEvent) => void>();
const NORTH = -Math.PI / 2;

function stand(player: PlayerIndex, id: string, shift = 0): void {
  world.players[player].body = {
    x: (PROPS[id]?.x ?? 0) + shift,
    y: ROW_Y + 1.1,
    facing: NORTH,
    speed: 0,
  };
}
function tick(): void {
  step(sim, [idleInput(world.tick), idleInput(world.tick)], queue.splice(0));
  for (const event of sim.events) for (const listener of listeners) listener(event);
}
addItem(content, world.players[0], 'pain', 2);
addItem(content, world.players[1], 'pain', 2);
if (scene === 'attendre') {
  stand(0, 'banc-d-abri', -0.4);
  stand(1, 'poteau-d-horaire');
} else {
  stand(0, 'pigeons-du-caniveau', -0.5);
  stand(1, 'pigeons-du-caniveau', 0.6);
}
tick();

const view: GameView = {
  content,
  role: 'host',
  world: () => world,
  frame: () => world,
  aim: (player) => aimOf({ content, world }, player),
  localIndex: () => 0,
  send: (intent) => {
    queue.push({ player: 0, intent });
  },
  onEvent(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

await gameDecorModels().ready;
const renderer = createRenderer({
  canvas,
  view,
  playerColors: PLAYER_COLORS,
  graphics: { ...DEFAULT_GRAPHICS_OPTIONS, preset: 'auto' },
});

if (renderer === null) {
  api.fallback = true;
  api.ready = true;
  panel.textContent = 'WebGL2 indisponible.';
} else {
  renderer.setCamera(numberParam('lacet') ?? 0, numberParam('largeur') ?? 14);
  if (params.get('panneau') === '0') panel.hidden = true;
  let pending = 0;
  let elapsed = 0;
  // Les deux joueurs agissent à une demi-seconde d'écart: nourrir ensemble, attendre chacun.
  const beats: { at: number; player: PlayerIndex; done: boolean }[] = [
    { at: 0.4, player: 1, done: false },
    { at: 0.9, player: 0, done: false },
  ];
  const frame = (dt: number): void => {
    elapsed += dt;
    for (const beat of beats)
      if (!beat.done && elapsed >= beat.at) {
        beat.done = true;
        queue.push({ player: beat.player, intent: { type: 'act' } });
      }
    pending += dt;
    while (pending >= SIM_DT) {
      pending -= SIM_DT;
      tick();
    }
    renderer.frame(dt);
  };
  const describe = (): string => {
    const stats = renderer.stats();
    const minutes = world.minutes;
    return [
      `${scene}: ${String(stats.calls)} appels, ${String(stats.triangles)} triangles`,
      `${String(Math.floor(minutes / 60))} h ${String(Math.floor(minutes % 60)).padStart(2, '0')}`,
    ].join('\n');
  };
  api.advance = (frames, dt) => {
    for (let i = 0; i < frames; i++) frame(dt);
    if (!panel.hidden) panel.textContent = describe();
    return describe();
  };
  if (params.get('joue') === '0') {
    api.advance(10, 1 / 60);
    api.ready = true;
  } else {
    let last = performance.now();
    let frames = 0;
    const loop = (now: number): void => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      frame(dt);
      frames += 1;
      if (!panel.hidden && frames % 10 === 0) panel.textContent = describe();
      if (frames === 30) api.ready = true;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
}
