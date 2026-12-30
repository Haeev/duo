/** Brasserie du Terminus à midi, pour les tests du service: une partie posée à l'étape du visa. */
import type { Content } from '../src/donnees/charger';
import { createPlaceState } from '../src/simulation/noyau/monde';
import type { Sim } from '../src/simulation/noyau/pas';
import { markLookRevealed } from '../src/simulation/regles/apparence';
import { remember } from '../src/simulation/regles/memoire';
import { newSim } from './aides';
import { HAUTEFONTE, QUEST } from './aides-hautefonte';
import { act, contextOf, wait } from './aides-l3';
import { enterBrasserie, standAt } from './aides-service';

export const SERVICE_ID = 'midi-pile';
export const HOOKS = { salle: 'brasserie-crochet-salle', cuisine: 'brasserie-crochet-cuisine' };
const TUESDAY = 9;
/** Services réussis qu'il faut pour chaque étoile (1 à 5). */
export const STARS_AT = { 1: 0, 2: 2, 3: 4, 4: 7, 5: 11 } as const;
export type Stars = keyof typeof STARS_AT;

/**
 * Hautefonte dont il ne reste que les meubles autour de la brasserie: même carte, mêmes habitants,
 * même salle, cinq fois moins de calcul. Pour un service dont personne ne sort; qu'il s'y joue à
 * l'identique est gardé par `service-brasserie-seule.test.ts`.
 */
export function brasserieOnly(content: Content): Content {
  const place = content.places[HAUTEFONTE];
  const pass = place?.map.objects.find((o) => o.id === place.services[SERVICE_ID]?.room.pass);
  if (place === undefined || pass === undefined) throw new Error('brasserie absente');
  const objects = place.map.objects.filter((o) => Math.hypot(o.x - pass.x, o.y - pass.y) < 30);
  const map = { ...place.map, objects };
  return { ...content, places: { ...content.places, [HAUTEFONTE]: { ...place, map } } };
}

/**
 * Hautefonte un mardi à cette heure, les quatre premières étapes de la suite franchies, l'étape du
 * visa ouverte, les deux joueurs dans la brasserie. `briefed`: Léonce a déjà donné sa consigne.
 */
export function brasserieAt(
  content: Content,
  minutes: number,
  options: {
    readonly briefed?: boolean;
    readonly seed?: number;
    /** Faux: Corbière n'a pas encore été vu, l'étape `escalier` est ouverte à côté des visas. */
    readonly climbed?: boolean;
    /** Services déjà réussis: ce sont eux qui ouvrent les étoiles (`STARS_AT`). */
    readonly wins?: number;
    /** Jour de jeu (un mardi sans précision). */
    readonly day?: number;
  } = {},
): Sim {
  const place = content.places[HAUTEFONTE];
  const at = place?.map.points[place.def.station.arrival];
  if (place === undefined || at === undefined) throw new Error('Hautefonte absente');
  const sim = newSim(content, options.seed ?? 7);
  const { world } = sim;
  world.places[HAUTEFONTE] = createPlaceState(content, place);
  world.common.place = HAUTEFONTE;
  world.common.day = options.day ?? TUESDAY;
  world.minutes = minutes;
  world.progress.opened.push(HAUTEFONTE);
  const facts: Record<string, string> = {
    'hautefonte.acte1.visa-brasserie': 'ouvert',
    ...(options.briefed === false ? {} : { 'hautefonte.acte1.leonce-consigne': 'fait' }),
  };
  const passed = ['arrivee', 'kiosque', 'guichet', 'visas'];
  // Des services déjà faits: le visa est donné depuis longtemps, sa scène ne vient plus.
  const licensed = (options.wins ?? 0) > 0;
  if (licensed) {
    facts['hautefonte.acte1.visa-brasserie'] = 'fait';
    facts['hautefonte.acte1.leonce-visa'] = 'fait';
    passed.push('visa-brasserie');
  }
  if (options.climbed === false) facts['hautefonte.acte1.escalier'] = 'ouvert';
  else passed.push('escalier');
  for (const step of passed) facts[`hautefonte.acte1.${step}`] = 'fait';
  for (const [key, value] of Object.entries(facts)) remember(contextOf(sim), key, value, 'duo');
  if (options.wins !== undefined)
    for (const key of ['faits', 'reussis'])
      remember(contextOf(sim), `services.${SERVICE_ID}.${key}`, options.wins, 'duo');
  world.progress.quests = {
    [QUEST]: {
      chapter: 'quatre-visas',
      step: options.climbed === false ? 'escalier' : licensed ? 'visas-restants' : 'visa-brasserie',
      done: false,
      passed,
    },
  };
  world.common.story = { tracked: [QUEST, QUEST], scene: null, queue: [] };
  world.players.forEach((player, i) => {
    Object.assign(player.body, { x: at.x + i, y: at.y });
    markLookRevealed(world, i === 0 ? 0 : 1);
  });
  enterBrasserie(sim, 0);
  enterBrasserie(sim, 1);
  wait(sim, 0.2);
  return sim;
}

/** Chacun va à son crochet et prend son tablier, à la touche d'action: le service commence. */
export function takeAprons(sim: Sim, salle: 0 | 1 = 0): void {
  const cuisine = salle === 0 ? 1 : 0;
  standAt(sim, salle, HOOKS.salle);
  standAt(sim, cuisine, HOOKS.cuisine);
  act(sim, salle, { type: 'act' });
  act(sim, cuisine, { type: 'act' });
}
