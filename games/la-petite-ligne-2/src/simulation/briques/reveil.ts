/**
 * Brique `alarm`: couché dans ce lit, mettre ou couper le réveil d'une scène d'avant l'aube que
 * l'étape laisse au choix (`scenes/reveil.ts`). La question se pose à chaque joueur couché: mettre le
 * réveil (touche d'action) ou dormir jusqu'au matin (touche de validation). À deux au lit, la nuit
 * attend la première réponse; les deux joueurs la lisent.
 */
import type { Brick } from '../../donnees/schemas/briques';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { canSkipNight } from '../noyau/horloge';
import { remember } from '../regles/memoire';
import { ALARM_KEY, alarmAnswer, alarmDue, alarmIsSet, offeredAlarm } from '../scenes/reveil';
import type { SimContext } from '../noyau/systemes';
import { postureOf, standUp } from './postures';
import type { BrickBehaviour, BrickView, Look } from './types';

type AlarmBrick = Extract<Brick, { brick: 'alarm' }>;

/** Rien à régler: pas couché dans ce lit, pas encore l'heure du coucher, ou aucune scène au choix. */
function inert(look: Look, player: PlayerIndex, target: BrickView<AlarmBrick>): boolean {
  if (target.states.sleep?.includes(player) !== true) return true;
  if (!canSkipNight(look.content.settings.clock, look.world.minutes)) return true;
  return offeredAlarm(look) === null;
}

export const alarmBehaviour: BrickBehaviour<AlarmBrick> = {
  verb: 'Mettre le réveil',
  verbOf: (look, _player, target) =>
    alarmIsSet(look) ? target.params.stopVerb : target.params.verb,
  inert,
  refuse: (look, player, target) => (inert(look, player, target) ? 'gone' : null),
  use(sim, player, target) {
    const minutes = offeredAlarm(sim);
    if (minutes === null) return;
    const on = !alarmIsSet(sim);
    remember(sim, ALARM_KEY, on, 'duo');
    const answer = on ? 'set' : 'off';
    sim.emit({ type: 'alarm_set', player, target: target.id, answer, minutes });
  },
};

/** L'autre réponse, tant que personne n'a répondu ce soir: dormir jusqu'au matin. */
export function sleepVerb(look: Look, params: AlarmBrick): string | null {
  return alarmAnswer(look) === null ? params.sleepVerb : null;
}

/** Le joueur couché dans `bed` choisit de dormir jusqu'au matin. */
export function declineAlarm(sim: SimContext, player: PlayerIndex, bed: string): void {
  const minutes = offeredAlarm(sim);
  if (minutes === null || alarmAnswer(sim) !== null) return;
  remember(sim, ALARM_KEY, false, 'duo');
  sim.emit({ type: 'alarm_set', player, target: bed, answer: 'sleep', minutes });
}

/**
 * Le réveil mis sonne à son heure même si l'autre a veillé (la nuit n'a pas sauté): qui est couché se
 * lève, et les deux le lisent. Personne au lit: il se tait.
 */
export function ringAlarm(sim: SimContext): void {
  const minutes = alarmDue(sim);
  if (minutes === null) return;
  remember(sim, ALARM_KEY, false, 'duo');
  const place = sim.world.places[sim.world.common.place];
  if (place === undefined) return;
  for (const player of [0, 1] as const) {
    const posture = postureOf(place, player);
    if (posture?.kind !== 'sleep') continue;
    standUp(sim, player);
    sim.touch('players');
    sim.emit({ type: 'alarm_set', player, target: posture.object, answer: 'rings', minutes });
  }
}
