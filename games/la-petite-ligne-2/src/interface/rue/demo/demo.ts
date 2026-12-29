/**
 * Démonstration des briques de la rue sur une vraie simulation, à la gare d'essai, sans rendu
 * 3D: cinq meubles d'essai ajoutés aux données (une colonne, un musicien, des pigeons, un abri,
 * une vitrine). États par l'ancre: `#lire`, `#ecouter`, `#nourrir`, `#attendre` (les deux
 * joueurs à l'abri: l'heure file), `#vitrine` (une envie notée par chacun), `#carnet` (l'un lit,
 * l'autre écoute, chacun note une envie, puis l'onglet Flâneries du carnet).
 * `?joueur=1` montre l'écran de l'invité; `?interface=ancien` le thème clair.
 */
import { loadContent } from '../../../donnees/charger';
import { ALL_DATA_FILES } from '../../../donnees/fichiers-outils';
import type { PlayerIndex } from '../../../donnees/schemas/communs';
import { aimOf } from '../../../simulation/briques/visee';
import { idleInput, type Intent } from '../../../simulation/noyau/entrees';
import type { GameEvent } from '../../../simulation/noyau/evenements';
import { createWorld } from '../../../simulation/noyau/monde';
import { createSim, step } from '../../../simulation/noyau/pas';
import { addItem } from '../../../simulation/sac/inventaire';
import { createInterface } from '../../index';
import { loadPortraits } from '../../portrait';

await loadPortraits();

const params = new URLSearchParams(location.search);
if (params.get('interface') !== 'ancien') document.documentElement.dataset.lplStyle = 'encre';
const local: PlayerIndex = params.get('joueur') === '1' ? 1 : 0;
const other: PlayerIndex = local === 0 ? 1 : 0;
const state = location.hash.slice(1) || 'lire';

type Json = Record<string, unknown>;
const ROW_Y = 27.5;
const PROPS: Record<string, { x: number; bricks: Json[] }> = {
  'colonne-demo': {
    x: 15.5,
    bricks: [
      {
        brick: 'read',
        title: 'Colonne d’affichage',
        texts: [
          'Cabaret du Pont-Tournant, jeudi à 21 h : « Les Aiguilleurs chantent ». Entrée libre, chapeau à la sortie.',
          'Avis de la Compagnie : le tram de la ligne 3 passe toutes les douze minutes, de 6 h à 22 h.',
        ],
        rotation: 'week',
        notebook: 'demo.colonne.lue',
      },
    ],
  },
  'musicien-demo': {
    x: 18.5,
    bricks: [{ brick: 'listen', entry: 'air-valse-de-la-minute', hours: null }],
  },
  'pigeons-demo': {
    x: 21.5,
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
  'abri-demo': {
    x: 24.5,
    bricks: [
      { brick: 'wait', what: 'la rame', every: 12, from: 360, to: 1320 },
      { brick: 'sit', seats: 2, restPerMinute: 2 },
    ],
  },
  'vitrine-demo': {
    x: 27.5,
    bricks: [{ brick: 'browse', shop: 'buvette-de-la-gare' }],
  },
};

const files: Record<string, unknown> = { ...ALL_DATA_FILES };
const settings = files['commun/reglages.json'] as { start: Json };
files['commun/reglages.json'] = {
  ...settings,
  start: { ...settings.start, place: 'essai-gare', minute: 600 },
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
    model: 'essai',
    size: { w: 1, h: 1 },
    solid: true,
    placeable: false,
    series: null,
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

function tick(): void {
  step(sim, [idleInput(world.tick), idleInput(world.tick)], queue.splice(0));
  for (const event of sim.events) for (const listener of listeners) listener(event);
}
const NORTH = -Math.PI / 2;
function stand(player: PlayerIndex, id: string, shift = 0): void {
  world.players[player].body = {
    x: (PROPS[id]?.x ?? 0) + shift,
    y: ROW_Y + 1.1,
    facing: NORTH,
    speed: 0,
  };
}
addItem(content, world.players[0], 'pain', 2);
addItem(content, world.players[1], 'pain', 2);
const target: Readonly<Record<string, string>> = {
  lire: 'colonne-demo',
  ecouter: 'musicien-demo',
  nourrir: 'pigeons-demo',
  attendre: 'abri-demo',
  vitrine: 'vitrine-demo',
  carnet: 'colonne-demo',
};
const here = target[state] ?? 'colonne-demo';
stand(local, here);
stand(other, here, 0.4);
tick();

const root = document.getElementById('ui');
if (!(root instanceof HTMLElement)) throw new Error('#ui absent');
const ui = createInterface({
  storage: null,
  root,
  view: {
    content,
    world: () => world,
    localIndex: (): PlayerIndex => local,
    aim: (player) => aimOf({ content, world }, player),
    onEvent(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  },
  send(intent) {
    queue.push({ player: local, intent });
  },
  cameraYaw: () => 0,
  editorAtStart: false,
});

let last = performance.now();
function loop(t: number): void {
  tick();
  ui.frame((t - last) / 1000);
  last = t;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

const press = (code: string): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }));
};
const act = (player: PlayerIndex) => (): void => {
  queue.push({ player, intent: { type: 'act' } });
};
type Beat = string | (() => void);
const scripts: Readonly<Record<string, readonly Beat[]>> = {
  lire: [act(local)],
  ecouter: [act(local)],
  nourrir: [act(other), act(local)],
  attendre: [act(other), act(local)],
  carnet: [
    act(other),
    () => {
      stand(local, 'musicien-demo');
    },
    act(local),
    () => {
      stand(local, 'vitrine-demo');
      stand(other, 'vitrine-demo', 0.4);
    },
    () => {
      queue.push({
        player: other,
        intent: { type: 'wish_note', target: 'vitrine-demo', item: 'pain' },
      });
      queue.push({
        player: local,
        intent: { type: 'wish_note', target: 'vitrine-demo', item: 'pain' },
      });
    },
    () => {
      queue.push({
        player: local,
        intent: { type: 'wish_note', target: 'vitrine-demo', item: 'hache-forgee' },
      });
    },
    'KeyC',
    'KeyE',
    'KeyE',
    'KeyE',
    'KeyE',
  ],
  vitrine: [
    () => {
      queue.push({
        player: other,
        intent: { type: 'wish_note', target: 'vitrine-demo', item: 'pain' },
      });
    },
    act(local),
    'ArrowDown',
    'Space',
  ],
};
let delay = 600;
for (const beat of scripts[state] ?? []) {
  setTimeout(() => {
    if (typeof beat === 'string') press(beat);
    else beat();
  }, delay);
  delay += 500;
}
setTimeout(() => {
  document.body.dataset.ready = 'oui';
}, delay + 600);
