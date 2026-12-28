/**
 * Page d'essai du retour des gestes, dans le vrai moteur (style encre, modèles, personnages):
 * Aubrune à 10 h, un joueur devant le pommier du verger (`?scene=arbre`) ou devant le potager
 * (`?scene=terre`). Pas de boucle d'images: la capture avance le temps elle-même et lance les
 * événements comme les enverrait l'hôte. Servie par `vite` en développement seulement.
 *   pnpm exec vite --port 5181, puis http://localhost:5181/src/rendu/gestes/demo/index.html?scene=arbre
 * API: `window.gestes.ready`, `step(images, dt)`, `strike()` (geste porté), `stats()`.
 */
import { SEASONS } from '../../../donnees/schemas/prise';
import { loadContent } from '../../../donnees/charger';
import { ALL_DATA_FILES } from '../../../donnees/fichiers-outils';
import type { WorldState } from '../../../etat/monde';
import type { GameView } from '../../../session';
import type { GameEvent } from '../../../simulation/noyau/evenements';
import { createPlaceState, createWorld } from '../../../simulation/noyau/monde';
import { createRenderer, gameDecorModels } from '../../index';
import { INK_SETTINGS } from '../../encre/reglages';
import { DEFAULT_GRAPHICS_OPTIONS } from '../../options';
import {
  assembledCharacters,
  defaultPlayerLook,
  loadCharacterLibrary,
} from '../../personnages/index';

interface Scenario {
  readonly target: string;
  readonly clip: string;
  /** Joueur qui porte le coup (cap en degrés: 0 vers l'est, 90 vers le sud), et l'autre. */
  readonly player: { readonly x: number; readonly y: number; readonly facing: number };
  readonly second: { readonly x: number; readonly y: number };
  /** Point visé, lacet (degrés), largeur de vue (m). */
  readonly view: {
    readonly x: number;
    readonly y: number;
    readonly yaw: number;
    readonly width: number;
  };
  /** Cases du potager déjà bêchées. */
  readonly tilled: readonly number[];
}

const SCENARIOS: Readonly<Record<string, Scenario>> = {
  // Coin de cueillette au sud-est du pommier, côté caméra (`pourquoi` de la carte).
  arbre: {
    target: 'pommier-verger',
    clip: 'shake',
    player: { x: 310.5, y: 119.6, facing: -135 },
    second: { x: 312.6, y: 120.8 },
    view: { x: 310.2, y: 119.0, yaw: 45, width: 8 },
    tilled: [],
  },
  // Au bord est du potager, la bêche vers la case de l'angle, à côté de cases déjà bêchées.
  terre: {
    target: 'potager',
    clip: 'dig',
    player: { x: 177.75, y: 123.0, facing: 180 },
    second: { x: 178.4, y: 124.9 },
    view: { x: 176.9, y: 123.0, yaw: 45, width: 6 },
    tilled: [11, 16, 22, 23],
  },
};

const api: {
  ready: boolean;
  error: string | null;
  step: (frames: number, dt: number) => void;
  strike: () => void;
  stats: () => unknown;
} = {
  ready: false,
  error: null,
  step: () => undefined,
  strike: () => undefined,
  stats: () => null,
};
(window as unknown as { gestes: typeof api }).gestes = api;

const canvas = document.getElementById('scene');
if (!(canvas instanceof HTMLCanvasElement)) throw new Error('page incomplète');
const params = new URLSearchParams(window.location.search);
const scenario = SCENARIOS[params.get('scene') ?? 'arbre'] ?? SCENARIOS.arbre;
if (scenario === undefined) throw new Error('scène inconnue');

const content = loadContent(ALL_DATA_FILES);
const world: WorldState = createWorld(content, 7, [
  { id: 'essai-a', name: 'Joueur 1' },
  { id: 'essai-b', name: 'Joueur 2' },
]);
const aubrune = content.places.aubrune;
if (aubrune === undefined) throw new Error('aubrune absent');
const state = createPlaceState(content, aubrune);
world.places.aubrune = state;
world.common.place = 'aubrune';
world.minutes = 600;
// `?saison=spring|summer|autumn|winter`: premier jour de la saison (défaut: printemps).
const saison = SEASONS.indexOf((params.get('saison') ?? 'spring') as (typeof SEASONS)[number]);
world.common.day = 1 + Math.max(0, saison) * content.settings.clock.seasonDays;
const target = aubrune.map.objects.find((o) => o.id === scenario.target);
if (target === undefined) throw new Error(scenario.target);
const me = world.players[0];
me.body.x = scenario.player.x;
me.body.y = scenario.player.y;
me.body.facing = (scenario.player.facing * Math.PI) / 180;
me.gesture = { clip: scenario.clip, target: scenario.target, until: 1e9, long: true };
world.players[1].body.x = scenario.second.x;
world.players[1].body.y = scenario.second.y;
world.players[1].body.facing = Math.PI;
// Potager: la rangée du bas déjà bêchée, sauf la case visée (elle le sera au coup).
const potager = state.objects.potager;
if (potager !== undefined && scenario.tilled.length > 0) {
  const field = (potager.field ??= { cells: [], work: null });
  while (field.cells.length < 24) field.cells.push(null);
  for (const cell of scenario.tilled)
    field.cells[cell] = { crop: null, growth: 0, watered: false, days: 0, wet: 0, day: 1 };
}
// Les tenues par défaut des joueurs, comme l'Atelier.
for (const index of [0, 1] as const)
  world.players[index].look = defaultPlayerLook(
    index,
    null,
    content.settings.start.shapes,
    index === 0 ? '#d9654f' : '#4f8fd9',
    content.catalogue,
  );

const listeners = new Set<(event: GameEvent) => void>();
const view: GameView = {
  content,
  role: 'host',
  world: () => world,
  frame: () => world,
  aim: () => null,
  localIndex: () => 0,
  send: () => undefined,
  onEvent: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

try {
  const library = await loadCharacterLibrary(content.catalogue, content.morphologies);
  await gameDecorModels().ready;
  const renderer = createRenderer({
    canvas,
    view,
    playerColors: ['#d9654f', '#4f8fd9'],
    style: 'encre',
    characters: assembledCharacters({ view, library: () => library }),
    graphics: { ...DEFAULT_GRAPHICS_OPTIONS, preset: 'high', neverReduce: true },
  });
  if (renderer === null) throw new Error('WebGL2 indisponible');
  // Caméra du jeu (plongée de l'encre), sans l'effacement du décor devant le joueur: sous le
  // houppier, le pommier s'effacerait en jeu et cacherait la secousse qu'on veut regarder.
  const { x, y, yaw, width } = scenario.view;
  renderer.setViewOverride({
    x,
    y,
    yaw: (yaw * Math.PI) / 180,
    pitch: (INK_SETTINGS.camera.pitchNearDeg * Math.PI) / 180,
    width,
    asInGame: false,
  });
  api.step = (frames, dt) => {
    for (let i = 0; i < frames; i += 1) renderer.frame(dt);
  };
  api.strike = () => {
    // Le geste est joué par le personnage, puis le coup porte: l'événement de l'hôte.
    const event: GameEvent = {
      type: 'gesture_done',
      player: 0,
      clip: scenario.clip,
      target: scenario.target,
    };
    for (const listener of listeners) listener(event);
  };
  api.stats = () => renderer.stats();
  api.step(90, 1 / 30);
  api.ready = true;
} catch (error) {
  api.error = error instanceof Error ? error.message : String(error);
}
