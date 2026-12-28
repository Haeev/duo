/**
 * L'horloge du jeu. Une seule heure pour tous les lieux; la nuit se joue comme le jour et le
 * lendemain arrive seul à l'aube, où que l'on soit. Dormir à deux saute au matin (brique `sleep`), ou
 * à l'heure du réveil quand une scène attend le duo avant l'aube.
 * Rythme et bornes dans `reglages.json` (`clock`): à 125 s par heure de jeu, le jour (6 h à
 * 20 h 30) dure 30 min 12 s réelles et la nuit 19 min 48 s.
 */
import type { Settings } from '../../donnees/schemas/reglages';
import { standUp } from '../briques/postures';
import { remember } from '../regles/memoire';
import { ALARM_KEY, alarmIsSet, earlyWake } from '../scenes/reveil';
import { MINUTES_PER_DAY } from './constantes';
import type { SimContext } from './systemes';

type Clock = Settings['clock'];

export function isNight(clock: Clock, minutes: number): boolean {
  return minutes >= clock.nightStart || minutes < clock.dayStart;
}

/** Heure où dormir à deux fait passer au lendemain: de `sleepFrom` jusqu'à l'aube. */
export function canSkipNight(clock: Clock, minutes: number): boolean {
  return minutes >= clock.sleepFrom || minutes < clock.dayStart;
}

function startDay(sim: SimContext, slept: boolean): void {
  sim.world.common.day += 1;
  sim.touch('common');
  sim.emit({ type: 'day_started', day: sim.world.common.day, slept });
}

/** Avance l'heure de `minutes` minutes de jeu; chaque aube franchie ouvre un nouveau jour. */
export function addMinutes(sim: SimContext, minutes: number): void {
  const { world } = sim;
  const { dayStart } = sim.content.settings.clock;
  const before = world.minutes;
  const after = before + minutes;
  const dawns =
    Math.floor((after - dayStart) / MINUTES_PER_DAY) -
    Math.floor((before - dayStart) / MINUTES_PER_DAY);
  world.minutes = after % MINUTES_PER_DAY;
  for (let i = 0; i < dawns; i++) startDay(sim, false);
}

/** Le temps passe, sauf dans le wagon (le trajet ajoute ses heures d'un coup à l'arrivée). */
export function advanceClock(sim: SimContext): void {
  if (sim.world.common.phase === 'travel') return;
  addMinutes(sim, (sim.dt * 60) / sim.content.settings.clock.secondsPerHour);
}

/** Fait daté du jour où le réveil a sonné avant l'aube: la nuit a été dormie, elle n'est pas blanche. */
export const EARLY_WAKE_KEY = 'sommeil.reveil-tot';

/**
 * Les deux joueurs dorment: réveil à l'aube du lendemain, ou plus tôt si une scène les attend avant
 * elle (`scenes/reveil.ts`). Le réveil sonne: ils se lèvent, et le jour suivant viendra à l'aube.
 * L'événement est celui d'une nuit dormie (fondu, sauvegarde), au jour en cours.
 */
export function skipToMorning(sim: SimContext): void {
  const early = earlyWake(sim);
  // Un réveil mis vaut pour une nuit: le lendemain soir, on choisit à nouveau.
  if (alarmIsSet(sim)) remember(sim, ALARM_KEY, false, 'duo');
  if (early === null) {
    sim.world.minutes = sim.content.settings.clock.dayStart;
    startDay(sim, true);
    return;
  }
  sim.world.minutes = early;
  for (const player of [0, 1] as const) standUp(sim, player);
  remember(sim, EARLY_WAKE_KEY, true, 'duo');
  sim.touch('players');
  sim.emit({ type: 'day_started', day: sim.world.common.day, slept: true });
}
