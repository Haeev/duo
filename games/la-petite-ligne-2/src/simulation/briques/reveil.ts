/**
 * Brique `alarm`: couché dans ce lit, mettre ou couper le réveil d'une scène d'avant l'aube que
 * l'étape laisse au choix (`scenes/reveil.ts`). Le premier couché choisit, les deux joueurs le
 * lisent; le second s'allonge quand ils sont d'accord (à deux au lit, la nuit passe).
 */
import type { Brick } from '../../donnees/schemas/briques';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { canSkipNight } from '../noyau/horloge';
import { remember } from '../regles/memoire';
import { ALARM_KEY, alarmIsSet, offeredAlarm } from '../scenes/reveil';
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
    sim.emit({ type: 'alarm_set', player, target: target.id, on, minutes });
  },
};
