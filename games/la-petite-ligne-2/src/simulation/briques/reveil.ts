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
import { feastUnfinished } from '../quetes/fetes';
import { STORY } from '../quetes/reglages';
import { playerFactKey, recall, remember } from '../regles/memoire';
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

/** Pas où chaque joueur s'est couché, et où l'on vient de couper le réveil. */
const lainAt = new WeakMap<object, [number, number]>();
const cutAt = new WeakMap<object, number>();

export function noteLying(sim: SimContext, player: PlayerIndex): void {
  const at = lainAt.get(sim.world) ?? [-Infinity, -Infinity];
  at[player] = sim.world.tick;
  lainAt.set(sim.world, at);
  // Un refus dit plus tôt ne décide pas pour qui se couche à l'instant: la question se repose.
  const other: PlayerIndex = player === 0 ? 1 : 0;
  if (alarmAnswer(sim) === false && lying(sim, other) !== null)
    remember(sim, ALARM_KEY, ALARM_ANSWERS.none, 'duo');
}

function justLain(
  sim: SimContext,
  player: PlayerIndex,
  seconds: number = STORY.alarmGuardSeconds,
): boolean {
  const at = lainAt.get(sim.world)?.[player] ?? -Infinity;
  return sim.world.tick - at < seconds * SIM_HZ;
}

/** Une scène ou une étape de fête reste à jouer et le second vient de se coucher: le temps de le lire. */
export function feastStillRead(sim: SimContext): boolean {
  const { feastReadSeconds } = STORY;
  if (!justLain(sim, 0, feastReadSeconds) && !justLain(sim, 1, feastReadSeconds)) return false;
  return feastUnfinished(sim.world, sim.content);
}

/** L'appui qui couche ou qui coupe le réveil, ou son double, ne répond pas à la question. */
function justAsked(sim: SimContext, player: PlayerIndex): boolean {
  const cut = cutAt.get(sim.world) ?? -Infinity;
  return justLain(sim, player) || sim.world.tick - cut < STORY.alarmGuardSeconds * SIM_HZ;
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
  if (minutes === null || justAsked(sim, player)) return;
  remember(sim, ALARM_KEY, value, player);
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
  if (!alarmIsSet(sim)) return;
  answer(sim, player, bed, ALARM_ANSWERS.none, 'off');
  if (!alarmIsSet(sim)) cutAt.set(sim.world, sim.world.tick);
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

/** Il était au lit quand l'heure du réveil est venue: il a dormi, et non veillé jusque-là. */
function wasAsleep(sim: SimContext, minutes: number, player: PlayerIndex): boolean {
  const { secondsPerHour } = sim.content.settings.clock;
  const since = ((sim.world.minutes - minutes) * secondsPerHour) / 60;
  return !justLain(sim, player, since);
}

/** Qui a dit « sans réveil » s'est relevé: son refus part avec lui, même si l'autre dort encore. */
function refusalLeft(sim: SimContext): boolean {
  if (alarmAnswer(sim) !== false) return false;
  const by = recall(sim.world, ALARM_KEY)?.by;
  return (by === 0 || by === 1) && lying(sim, by) === null;
}

/**
 * Le réveil sonne à son heure, mis ou resté sans réponse, même si l'autre a veillé (la nuit n'a pas
 * sauté): qui est couché se lève, et les deux le lisent. Les deux au lit: c'est la nuit entière qui
 * passe (`sleepThroughNight`: sommeil, fondu, sauvegarde), et un seul avis pour eux deux. Plus
 * personne au lit: la réponse ne vaut plus, elle était pour ce coucher.
 */
export function tendAlarm(sim: SimContext): void {
  const beds = ([0, 1] as const).flatMap((player) => {
    const bed = lying(sim, player);
    return bed === null ? [] : [{ player, bed }];
  });
  const [first, second] = beds;
  if (first === undefined) {
    if (alarmAnswer(sim) !== null) remember(sim, ALARM_KEY, ALARM_ANSWERS.none, 'duo');
    return;
  }
  if (refusalLeft(sim)) remember(sim, ALARM_KEY, ALARM_ANSWERS.none, 'duo');
  const minutes = alarmDue(sim);
  if (minutes === null || beds.some(({ player }) => stillAsking(sim, minutes, player))) return;
  if (second !== undefined) {
    remember(sim, ALARM_KEY, ALARM_ANSWERS.set, 'duo');
    sim.emit({ type: 'alarm_set', player: 0, target: first.bed, answer: 'both', minutes });
    return;
  }
  const { player, bed } = first;
  const slept = wasAsleep(sim, minutes, player);
  remember(sim, ALARM_KEY, ALARM_ANSWERS.none, 'duo');
  standUp(sim, player);
  // Son réveil a sonné, une fois. Il a dormi: l'aube qui vient n'est pas pour lui une nuit blanche.
  remember(sim, playerFactKey(EARLY_WAKE_KEY, player), slept, player);
  sim.touch('players');
  sim.emit({ type: 'alarm_set', player, target: bed, answer: 'rings', minutes });
}
