/**
 * Démonstration de l'interface seule, sur une vraie partie neuve et un état factice choisi par
 * l'ancre de l'adresse (`#repos`, `#bulle`, `#coup-d-oeil`, `#dialogue-ecriture`,
 * `#dialogue-choix`, `#dialogue-decision` (décision à deux, `-rappel`: après un Espace), `#endurance`, `#endurance-renfort`, `#endurance-essouffle`,
 * `#carnet-sans-sac`, `#carnet-sac`, `#rangement`, et un onglet du carnet:
 * `#carnet-quetes`, `-habitants`, `-collections`, `-carte`, `-tenues`, `-reglages`, chacun avec le
 * suffixe `-long` pour un contenu très long; le sac en objet: `#carnet-sac-equiper`, `-refus`,
 * `-malle`; l'écoute d'un air: `#carnet-collections-ecouter`; l'annonce d'une fête: `#annonce-veille`
 * (le soir, avis), `#annonce-coup-d-oeil` (G), `#annonce-carnet` (onglet Quêtes); `?joueur=1`:
 * l'écran de l'autre joueur). Sert aux captures.
 * Les onglets lisent un état factice (`carnet/fictif.ts`) et le vrai plan d'Aubrune.
 */
import { loadContent } from '../../donnees/charger';
import { ALL_DATA_FILES } from '../../donnees/fichiers-outils';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { WorldState } from '../../etat/monde';
import type { Aim } from '../../simulation/briques/types';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { createWorld } from '../../simulation/noyau/monde';
import { dummySources, stressSources } from '../carnet/fictif';
import { parsePlan } from '../carnet/plan';
import { memoryFollow } from '../carnet/quetes';
import { worldSources } from '../carnet/lectures';
import { createInterface } from '../index';
import { remapKeys } from '../touches';
import { histoireFiles, setupHistoire } from './histoire';
import planAubrune from '../../../donnees/lieux/aubrune/plan.json';
import { loadPortraits } from '../portrait';

// Thème sombre validé par le client, posé comme dans `main.ts`; `?interface=ancien`: l'habillage clair.
if (new URLSearchParams(location.search).get('interface') !== 'ancien')
  document.documentElement.dataset.lplStyle = 'encre';

// Portraits dessinés: lot à part, attendu avant toute interface (comme `main.ts`).
await loadPortraits();

const content = loadContent({ ...ALL_DATA_FILES, ...histoireFiles() });
const world: WorldState = createWorld(content, 7, [
  { id: 'a', name: 'Camille' },
  { id: 'b', name: 'Sacha' },
]);
const state = location.hash.slice(1) || 'repos';
/** `?joueur=1`: le même état vu par l'autre joueur (Sacha). */
const localPlayer: PlayerIndex = new URLSearchParams(location.search).get('joueur') === '1' ? 1 : 0;
// Annonce: la veille au soir de la Nuit des lumignons, l'état partagé l'annonce pour demain.
const agendaDemo = /^annonce-(veille|coup-d-oeil|carnet)$/.exec(state)?.[1];
if (agendaDemo !== undefined) {
  world.common.place = 'aubrune';
  world.common.outlook = { weather: 'clear', events: ['nuit-des-lumignons'] };
}
const listenDemo = state === 'carnet-collections-ecouter';
const me = world.players[0];
const other = world.players[1];
world.minutes = 10 * 60 + 40;
me.money = 21_450;
world.common.chest = 5_000;
me.toolbar[0] = { item: 'hache-forgee', count: 1, wear: 6 };
me.toolbar[1] = { item: 'hache', count: 1 };
me.toolbar[2] = { item: 'pain', count: 2 };
me.selected = 0;
me.body.x = 10;
me.body.y = 10;
other.body.x = 22;
other.body.y = 4;
const TABS_DEMO = ['quetes', 'habitants', 'collections', 'carte', 'tenues', 'reglages'] as const;
// Suffixe `-long`: contenu très long pour vérifier le défilement (banc des petites fenêtres).
const longContent = state.endsWith('-long');
// `#carnet-quetes-histoire`: les vraies suites d'Aubrune (deux actes, `-3`: trois), lues dans l'état.
const sagaDemo = /^carnet-quetes-histoire(-3)?$/.exec(state);
const tabName = longContent
  ? state.slice(0, -'-long'.length)
  : listenDemo
    ? 'carnet-collections'
    : agendaDemo === 'carnet'
      ? 'carnet-quetes'
      : sagaDemo === null
        ? state
        : 'carnet-quetes';
const tabStep = TABS_DEMO.findIndex((t) => tabName === `carnet-${t}`) + 1;
if (tabStep > 0) {
  // Les joueurs au quai d'Aubrune, en mètres du plan.
  me.body.x = 140;
  me.body.y = 104;
  other.body.x = 168;
  other.body.y = 116;
}

let aim: Aim | null = null;
if (state === 'bulle') {
  me.needs.hunger = 12;
  me.tiers.hunger = 'low';
  aim = {
    kind: 'ground',
    id: 'sol-1',
    action: 'pickup',
    verb: 'Ramasser',
    refusal: 'pockets-full',
    x: 0,
    y: 0,
  };
} else if (state !== 'repos') {
  aim = {
    kind: 'prop',
    id: 'pommier',
    action: 'gather',
    verb: 'Cueillir',
    refusal: null,
    x: 0,
    y: 0,
  };
}
const histoire = setupHistoire(state, world);
if (histoire.noAim) aim = null;
if (sagaDemo !== null) {
  const all = (ids: readonly string[]): string[] => [...ids];
  world.progress.quests['le-train-de-5h12'] = {
    chapter: 'logement-fourni',
    step: 'reponse',
    done: true,
    passed: all([
      'quai',
      'lettre',
      'maison',
      'pension',
      'pompe',
      'souper',
      'nuit-pension',
      'outils',
      'debroussailler',
      'abattre',
      'besaces',
      'toit',
      'graines',
      'potager',
      'poules',
      'vente-odette',
      'vente-achille',
      'premiere-nuit',
      'reponse',
    ]),
  };
  const third = sagaDemo[1] !== undefined;
  world.progress.quests['la-minute-d-ecart'] = third
    ? { chapter: 'le-premier-train', step: 'farce', done: true, passed: [] }
    : {
        chapter: 'la-halte-en-service',
        step: 'tranchee',
        done: false,
        passed: ['occupation', 'cuisine', 'article-7'],
      };
  if (third)
    world.progress.quests['ceux-qui-partent'] = {
      chapter: 'la-lueur',
      step: 'lucie',
      done: false,
      passed: ['chambre', 'coupe', 'trappe', 'registre'],
    };
}
// L'annonce de la veille paraît le soir (`AGENDA_UI.eveFrom`).
if (agendaDemo !== undefined) world.minutes = 18 * 60 + 20;
if (state === 'coup-d-oeil') {
  me.needs.sleep = 82;
  me.tiers.sleep = 'bonus';
  me.needs.hygiene = 44;
}
// `#endurance`: jauge à moitié; `#endurance-renfort`: après un pot-au-feu (capacité et recharge);
// `#endurance-essouffle`: vidée, le souffle revient.
if (state === 'endurance') me.stamina = 0.5;
if (state === 'endurance-essouffle') {
  me.stamina = 0.12;
  me.staminaMods.winded = true;
}
if (state === 'endurance-renfort') {
  me.stamina = 0.9;
  me.staminaMods.capacity = { extra: 0.5, until: world.tick + 10_000 };
  me.staminaMods.recovery = { factor: 1.5, until: world.tick + 10_000 };
}
// La cheffe de gare et son accueil sont à la gare d'essai (la partie neuve part du train de nuit).
if (state === 'dialogue-ecriture' || state === 'dialogue-choix') world.common.place = 'essai-gare';
if (state === 'dialogue-ecriture')
  me.talk = { villager: 'cheffe-de-gare', dialogue: 'accueil', node: 'bonjour' };
if (state === 'dialogue-choix') {
  me.talk = { villager: 'cheffe-de-gare', dialogue: 'accueil', node: 'choix' };
  me.needs.hygiene = 8;
  me.tiers.hygiene = 'low';
}
// Décision à deux (la Baronne, chez Achille): Entrée seule la tranche; `-rappel`: un Espace donné.
if (state === 'dialogue-decision' || state === 'dialogue-decision-rappel') {
  world.common.place = 'aubrune';
  me.talk = { villager: 'achille', dialogue: 'achille-decision', node: 'n3' };
}
if (state === 'carnet-sac' || state === 'rangement') {
  me.bag = {
    id: 'sac-a-dos',
    slots: [
      { item: 'pomme', count: 4 },
      { item: 'buche', count: 5 },
      { item: 'planche', count: 3 },
      // Un instrument désaccordé: son mot (« faux ») sur la case et dans la fiche (cahier 4.5).
      { item: 'clarinette', count: 1, wear: 0 },
      null,
      null,
      null,
      null,
      null,
      null,
    ],
  };
}
// Sacs en objet: `-equiper` (une besace de 4 cases porte un sac de toile de 6: possible), `-refus`
// (un sac à dos de 10 cases porte un sac de toile de 6: refusé, expliqué), `-malle` (20 cases pleines).
const bagState = /^carnet-sac-(equiper|refus|malle)$/.exec(state)?.[1];
if (bagState !== undefined) {
  const total = bagState === 'malle' ? 20 : bagState === 'refus' ? 10 : 4;
  const slots: (null | { item: string; count: number })[] = Array.from(
    { length: total },
    () => null,
  );
  slots[0] = { item: 'sac-de-toile', count: 1 };
  if (bagState === 'malle')
    ['pomme', 'buche', 'planche', 'pain'].forEach((item, i) => {
      for (let k = 0; k < 4; k += 1) slots[1 + i * 4 + k] = { item, count: 2 + k };
    });
  me.bag = {
    id: bagState === 'malle' ? 'malle-a-bretelles' : bagState === 'refus' ? 'sac-a-dos' : 'besace',
    slots,
  };
}
const place = world.places[world.common.place];
if (state === 'rangement' && place !== undefined)
  place.objects['demo-coffre'] = {
    store: [
      { item: 'planche', count: 8 },
      { item: 'pain', count: 1 },
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ],
  };

let listening: string | null = null;
const listeners = new Set<(event: GameEvent) => void>();
const root = document.getElementById('ui');
if (!(root instanceof HTMLElement)) throw new Error('#ui absent');
const sent = document.getElementById('envoi');

const ui = createInterface({
  storage: null,
  root,
  view: {
    content,
    world: () => world,
    localIndex: (): PlayerIndex => localPlayer,
    aim: () => aim,
    onEvent(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  },
  send(intent) {
    if (sent !== null) sent.textContent = JSON.stringify(intent);
    // Illustration seulement: la vraie réponse vient de la simulation (`equip_bag`, testée à part).
    if (intent.type === 'equip_bag' && intent.from.area === 'bag') {
      const def = content.bags.bags.find((b) => b.id === content.items['sac-de-toile']?.bag);
      if (def === undefined || me.bag === null) return;
      const kept = me.bag.slots.filter((_, i) => i !== intent.from.index);
      me.bag = { id: def.id, slots: Array.from({ length: def.slots }, (_, i) => kept[i] ?? null) };
      setTimeout(() => {
        emit({ type: 'bag_changed', player: 0, bag: def.id });
      }, 50);
    }
  },
  cameraYaw: () => 0,
  // `?touches=act:KeyJ,back:KeyK`: réaffecte des actions pour la démonstration et les tests.
  keysOf: remapKeys(new URLSearchParams(location.search).get('touches')),
  notebook: {
    sources:
      sagaDemo === null
        ? (longContent ? stressSources : dummySources)(parsePlan(planAubrune), ['M', 'F', 'T', 'C'])
        : worldSources(content),
    follow: memoryFollow(sagaDemo === null ? 'histoire' : 'la-minute-d-ecart'),
    // Écoute factice: la régie de musique n'est pas chargée dans la démonstration.
    listen: {
      can: () => true,
      play: (id) => {
        listening = id;
      },
      stop: () => {
        listening = null;
      },
      current: () => listening,
      // `?cloche=1`: des coups de cloche sonnent, le bouton « Écouter » attend.
      waits: () => new URLSearchParams(location.search).get('cloche') === '1',
    },
  },
  ...(histoire.project
    ? {
        // Projection de la démonstration: le monde à 30 px par mètre autour du joueur.
        projectToScreen: (x: number, y: number) => ({
          x: window.innerWidth / 2 + (x - me.body.x) * 30,
          y: window.innerHeight * 0.5 + (y - me.body.y) * 30,
        }),
      }
    : {}),
  editorAtStart: false,
  // Menu du jeu (`#menu-jeu`): une plateforme factice qui note l'appel reçu dans `#envoi`.
  gameMenu: {
    requestPause: () => {
      note('requestPause');
    },
    openSettings: () => {
      note('openSettings');
    },
    leave: () => {
      note('leave');
    },
  },
});

function note(call: string): void {
  if (sent !== null) sent.textContent = call;
}

// Comme le SDK dans Duo: Échap n'arrive jamais aux écouteurs de l'interface, elle va à `escape()`.
window.addEventListener(
  'keydown',
  (event) => {
    if (event.code !== 'Escape') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!event.repeat) ui.escape();
  },
  true,
);

function emit(event: GameEvent): void {
  for (const listener of listeners) listener(event);
}

function press(code: string): void {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }));
}

let last = performance.now();
function loop(t: number): void {
  ui.frame((t - last) / 1000);
  last = t;
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Gestes qui amènent l'état voulu, une fois l'interface posée.
setTimeout(() => {
  if (state === 'bulle') {
    me.selected = 2;
    emit({ type: 'money_changed', who: 0, delta: 120 });
  }
  if (histoire.event !== null) emit(histoire.event);
  for (const { at, code } of histoire.keys ?? [])
    setTimeout(() => {
      press(code);
    }, at);
  const later = histoire.later;
  if (later !== undefined)
    setTimeout(() => {
      for (const event of later.apply()) emit(event);
    }, later.at);
  if (state === 'menu-jeu') press('Escape');
  if (state === 'coup-d-oeil') press('KeyG');
  if (agendaDemo === 'coup-d-oeil')
    setTimeout(() => {
      press('KeyG');
    }, 400);
  if (listenDemo)
    setTimeout(() => {
      // Famille des musiques (la huitième), puis Entrée: Écouter.
      for (let i = 0; i < 7; i += 1) press('Tab');
      press('Enter');
    }, 900);
  if (state === 'carnet-sans-sac' || state === 'carnet-sac' || bagState !== undefined)
    press('KeyC');
  if (bagState !== undefined)
    setTimeout(() => {
      // Un pas en bas: de la barre (une rangée de 5 cases) à la première case du sac.
      press('KeyS');
    }, 400);
  if (tabStep > 0) {
    press('KeyC');
    setTimeout(() => {
      for (let i = 0; i < tabStep + (tabStep >= 2 ? 1 : 0); i += 1) press('KeyE');
    }, 400);
  }
  if (state === 'carnet-sac')
    setTimeout(() => {
      press('KeyD');
    }, 400);
  if (state === 'rangement') emit({ type: 'store_opened', player: 0, target: 'demo-coffre' });
  if (state === 'dialogue-choix')
    setTimeout(() => {
      press('ArrowDown');
    }, 400);
  if (state === 'dialogue-decision-rappel')
    setTimeout(() => {
      press('Space');
    }, 1200);
}, 150);
