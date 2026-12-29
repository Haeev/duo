/**
 * Brique `alarm`: couché dans ce lit, mettre ou couper le réveil d'une scène d'avant l'aube que
 * l'étape laisse au choix (`scenes/reveil.ts`). La question se pose à chaque joueur couché: mettre le
 * réveil (touche d'action) ou dormir jusqu'au matin (touche de validation). À deux au lit, la nuit
 * attend la première réponse; les deux joueurs la lisent.
 */
import type { Brick } from '../../donnees/schemas/briques';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { SIM_HZ } from '../noyau/constantes';
import { canSkipNight, EARLY_WAKE_KEY } from '../noyau/horloge';
import { STORY } from '../quetes/reglages';
import { playerFactKey, remember } from '../regles/memoire';
import {
  ALARM_ANSWERS,
  ALARM_KEY,
  alarmAnswer,
  alarmDue,
  alarmIsSet,
  offeredAlarm,
} from '../scenes/reveil';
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

/** Pas où chaque joueur s'est couché: l'appui qui couche, ou son double, ne répond pas à la question. */
const lainAt = new WeakMap<object, [number, number]>();

export function noteLying(sim: SimContext, player: PlayerIndex): void {
  const at = lainAt.get(sim.world) ?? [-Infinity, -Infinity];
  at[player] = sim.world.tick;
  lainAt.set(sim.world, at);
}

function justLain(
  sim: SimContext,
  player: PlayerIndex,
  seconds: number = STORY.alarmGuardSeconds,
): boolean {
  const at = lainAt.get(sim.world)?.[player] ?? -Infinity;
  return sim.world.tick - at < seconds * SIM_HZ;
}

/** Retient la réponse et la dit aux deux; sans effet si la question n'est plus posée. */
function answer(
  sim: SimContext,
  player: PlayerIndex,
  bed: string,
  value: string,
  said: 'set' | 'off' | 'sleep',
): void {
  const minutes = offeredAlarm(sim);
  if (minutes === null || justLain(sim, player)) return;
  remember(sim, ALARM_KEY, value, 'duo');
  sim.emit({ type: 'alarm_set', player, target: bed, answer: said, minutes });
}

/** La touche d'action met le réveil, elle ne le coupe jamais: deux appuis ensemble le laissent mis. */
export const alarmBehaviour: BrickBehaviour<AlarmBrick> = {
  verb: 'Mettre le réveil',
  verbOf: (look, _player, target) =>
    alarmIsSet(look) ? target.params.stopVerb : target.params.verb,
  inert,
  refuse: (look, player, target) => (inert(look, player, target) ? 'gone' : null),
  use(sim, player, target) {
    if (!alarmIsSet(sim)) answer(sim, player, target.id, ALARM_ANSWERS.set, 'set');
  },
};

/** L'autre réponse, tant que personne n'a répondu: dormir jusqu'au matin. */
export function sleepVerb(look: Look, params: AlarmBrick): string | null {
  return alarmAnswer(look) === null ? params.sleepVerb : null;
}

/** Sans réponse encore: dormir jusqu'au matin. Une réponse déjà donnée par l'autre reste. */
export function declineAlarm(sim: SimContext, player: PlayerIndex, bed: string): void {
  if (alarmAnswer(sim) === null) answer(sim, player, bed, ALARM_ANSWERS.sleep, 'sleep');
}

/** Coupe le réveil mis: la question se repose. */
export function cutAlarm(sim: SimContext, player: PlayerIndex, bed: string): void {
  if (alarmIsSet(sim)) answer(sim, player, bed, ALARM_ANSWERS.none, 'off');
}

function lying(sim: SimContext, player: PlayerIndex): string | null {
  const place = sim.world.places[sim.world.common.place];
  const posture = place === undefined ? null : postureOf(place, player);
  return posture?.kind === 'sleep' ? posture.object : null;
}

/** Second couché, question sans réponse: les deux lisent que la nuit attend. */
export function sayNightWaits(sim: SimContext, player: PlayerIndex): void {
  const bed = lying(sim, player);
  if (bed === null || lying(sim, player === 0 ? 1 : 0) === null) return;
  const minutes = offeredAlarm(sim);
  if (minutes === null || alarmAnswer(sim) !== null) return;
  if (!canSkipNight(sim.content.settings.clock, sim.world.minutes)) return;
  sim.emit({ type: 'alarm_set', player, target: bed, answer: 'waits', minutes });
}

/** Couché après l'heure du réveil, sans réponse encore: le temps de répondre, tant que la scène attend. */
function stillAsking(sim: SimContext, minutes: number, player: PlayerIndex): boolean {
  if (alarmIsSet(sim) || sim.world.minutes >= minutes + STORY.wakeBeforeMinutes - 1) return false;
  return justLain(sim, player, STORY.alarmLateSeconds);
}

/**
 * Le réveil sonne à son heure, mis ou resté sans réponse, même si l'autre a veillé (la nuit n'a pas
 * sauté): qui est couché se lève, et les deux le lisent. Plus personne au lit: la réponse ne vaut plus, elle était pour ce coucher.
 */
export function tendAlarm(sim: SimContext): void {
  const beds = ([0, 1] as const).flatMap((player) => {
    const bed = lying(sim, player);
    return bed === null ? [] : [{ player, bed }];
  });
  const minutes = beds.length === 0 ? null : alarmDue(sim);
  if (minutes !== null && beds.some(({ player }) => stillAsking(sim, minutes, player))) return;
  if (minutes === null && (beds.length > 0 || alarmAnswer(sim) === null)) return;
  remember(sim, ALARM_KEY, ALARM_ANSWERS.none, 'duo');
  if (minutes === null) return;
  for (const { player, bed } of beds) {
    standUp(sim, player);
    // Il a dormi: l'aube qui vient n'est pas pour lui une nuit blanche (`regles/souvenirs.ts`).
    remember(sim, playerFactKey(EARLY_WAKE_KEY, player), true, player);
    sim.touch('players');
    sim.emit({ type: 'alarm_set', player, target: bed, answer: 'rings', minutes });
  }
}
