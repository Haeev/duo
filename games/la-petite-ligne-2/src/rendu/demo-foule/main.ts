/**
 * Page d'essai de la foule d'ambiance (ADR 0026), hors histoire: une rue de 14 m, 40 passants,
 * rendue par le vrai moteur (rendu encré), sans réseau ni simulation. Le lieu d'essai n'existe
 * que dans cette page: ses fichiers sont ajoutés en mémoire aux données du jeu.
 * `pnpm dev`, puis `http://localhost:5173/src/rendu/demo-foule/index.html`.
 *
 * Paramètres d'URL: `foule=0` (même rue sans foule: comparer les appels), `minute` (heure du
 * jeu, 735 par défaut), `lacet` (degrés), `largeur` (m, 18 par défaut: le zoom de jeu),
 * `joue=0` (temps arrêté: la page n'avance que par `demoFoule.advance`), `mesure=1` (outil de
 * mesure ouvert: appels par passe dans `demoFoule.passes()`), `panneau=0`.
 */
import { loadContent } from '../../donnees/charger';
import { ALL_DATA_FILES } from '../../donnees/fichiers-outils';
import type { WorldState } from '../../etat/monde';
import type { GameView } from '../../session';
import { createPlaceState, createWorld } from '../../simulation/noyau/monde';
import { createRenderer, gameDecorModels, type RenderStats, type SceneVolume } from '../index';
import { DEFAULT_GRAPHICS_OPTIONS } from '../options';

const SEED = 7;
const PLACE = 'essai-foule';
const PLAYER_COLORS = ['#d9654f', '#4f8fd9'] as const;

/** Ce que l'outil de mesure ouvre dans la page (`?mesure=1`). */
interface PassProbe {
  passes(): readonly { calls: number; triangles: number }[];
}

export interface CrowdDemoApi {
  ready: boolean;
  fallback: boolean;
  stats(): RenderStats | null;
  /** Avance de `frames` images de `dt` secondes (l'heure du jeu suit). */
  advance(frames: number, dt: number): RenderStats | null;
  /** Appels et triangles par passe (ombre du soleil, ombre de la lampe, scène, contour). */
  passes(): readonly { calls: number; triangles: number }[] | null;
}

declare global {
  interface Window {
    demoFoule: CrowdDemoApi;
    __lplMesure?: PassProbe;
  }
}

const api: CrowdDemoApi = {
  ready: false,
  fallback: false,
  stats: () => null,
  advance: () => null,
  passes: () => window.__lplMesure?.passes() ?? null,
};
window.demoFoule = api;

const canvas = document.getElementById('scene');
const panel = document.getElementById('panneau');
if (!(canvas instanceof HTMLCanvasElement) || panel === null) throw new Error('page incomplète');
const params = new URLSearchParams(window.location.search);
const numberParam = (name: string): number | null => {
  const raw = params.get(name);
  const value = raw === null ? Number.NaN : Number(raw);
  return Number.isFinite(value) ? value : null;
};
const withCrowd = params.get('foule') !== '0';

/**
 * La rue d'essai: 24 m sur 18, une rue est-ouest de 14 m (nœuds du graphe à x 5 et 19), large de
 * 5 m, bordée au nord d'une rangée de façades basses. Densité 1 toute la journée, vingt passants
 * par sens: 40 à la fois.
 */
function streetFiles(): Record<string, unknown> {
  const files: Record<string, unknown> = { ...ALL_DATA_FILES };
  files[`lieux/${PLACE}/lieu.json`] = {
    schema: 1,
    id: PLACE,
    name: 'Rue d’essai',
    station: { arrival: 'descente', platform: 'quai', platformRadius: 2 },
    links: [],
    activities: [],
    music: null,
    pourquoi: 'Lieu d’essai de la page de la foule: une rue de 14 m, rien d’autre.',
  };
  files[`lieux/${PLACE}/carte.json`] = {
    schema: 1,
    width: 24,
    height: 18,
    blocked: [],
    points: { descente: { x: 4, y: 14 }, quai: { x: 4, y: 15 } },
    objects: [],
    groundItems: [],
    graph: {
      nodes: { 'rue-ouest': { x: 5, y: 8 }, 'rue-est': { x: 19, y: 8 } },
      edges: [{ a: 'rue-ouest', b: 'rue-est', kind: 'rue', lock: null }],
    },
  };
  if (withCrowd)
    files[`lieux/${PLACE}/foule.json`] = {
      schema: 1,
      pourquoi: 'Mesure: 40 passants sur une rue de 14 m.',
      cap: 48,
      zones: {
        rue: { keys: [{ minute: 0, density: 1 }], pourquoi: 'Pleine à toute heure: la mesure.' },
      },
      corridors: {
        rue: {
          zone: 'rue',
          nodes: ['rue-ouest', 'rue-est'],
          width: 5,
          capacity: 20,
          ends: { from: 'Bord ouest de la page.', to: 'Bord est de la page.' },
          pourquoi: 'La rue mesurée.',
        },
      },
    };
  return files;
}

/** Façades basses au nord de la rue: de quoi lire l'échelle et le trait. */
function facades(): readonly SceneVolume[] {
  const colors = ['#d8c7a8', '#c9b79a', '#e0d2b6'];
  return [0, 1, 2].map((i) => ({
    id: `facade-${String(i)}`,
    model: null,
    x: 6 + i * 6,
    y: 4.75,
    w: 5.6,
    h: 1.5,
    rotation: 0,
    base: 0,
    height: 3.2,
    shape: 'box',
    color: colors[i] ?? '#d8c7a8',
    occludes: true,
    aimable: false,
  }));
}

const content = loadContent(streetFiles());
const world: WorldState = createWorld(content, SEED, [
  { id: 'demo-a', name: 'Joueur 1' },
  { id: 'demo-b', name: 'Joueur 2' },
]);
const place = content.places[PLACE];
if (place === undefined) throw new Error('lieu d’essai absent');
world.places[PLACE] = createPlaceState(content, place);
world.common.place = PLACE;
// Un joueur sur le trottoir sud (les passants s'en écartent), l'autre au bord de la rue.
world.players[0].body = { x: 11, y: 9.3, facing: Math.PI / 2, speed: 0 };
world.players[1].body = { x: 15, y: 11.5, facing: -Math.PI / 2, speed: 0 };
world.minutes = numberParam('minute') ?? 735;
const secondsPerHour = content.settings.clock.secondsPerHour;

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

await gameDecorModels().ready;
const renderer = createRenderer({
  canvas,
  view,
  playerColors: PLAYER_COLORS,
  graphics: { ...DEFAULT_GRAPHICS_OPTIONS, preset: 'auto' },
  extras: (placeId) => (placeId === PLACE ? facades() : []),
});

if (renderer === null) {
  api.fallback = true;
  api.ready = true;
  panel.textContent = 'WebGL2 indisponible.';
} else {
  renderer.setCamera(numberParam('lacet') ?? 0, numberParam('largeur') ?? 18);
  if (params.get('panneau') === '0') panel.hidden = true;
  const step = (dt: number): void => {
    world.minutes = (world.minutes + (dt * 60) / secondsPerHour) % 1440;
    renderer.frame(dt);
  };
  const describe = (stats: RenderStats): string =>
    [
      `foule ${withCrowd ? 'oui' : 'non'}: ${String(stats.crowd?.shown ?? 0)} passants, ${String(stats.crowd?.triangles ?? 0)} triangles`,
      `${String(stats.calls)} appels (passes d'ombre comprises), ${String(stats.triangles)} triangles, ${String(stats.programs)} programmes`,
      `${String(Math.floor(world.minutes / 60))} h ${String(Math.floor(world.minutes % 60)).padStart(2, '0')}, ${stats.frameMs.toFixed(1)} ms par image`,
    ].join('\n');
  api.stats = () => renderer.stats();
  api.advance = (frames, dt) => {
    for (let i = 0; i < frames; i++) step(dt);
    const stats = renderer.stats();
    if (!panel.hidden) panel.textContent = describe(stats);
    return stats;
  };
  if (params.get('joue') === '0') {
    api.advance(30, 1 / 60);
    api.ready = true;
  } else {
    let last = performance.now();
    let frames = 0;
    const tick = (now: number): void => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      step(dt);
      frames += 1;
      if (!panel.hidden && frames % 10 === 0) panel.textContent = describe(renderer.stats());
      if (frames === 30) api.ready = true;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
