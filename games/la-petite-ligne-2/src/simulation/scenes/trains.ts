/**
 * Les rames que les scènes font entrer en gare (temps `train`). L'hôte écrit ses heures d'arrivée
 * et de départ dans `common.story.train`; `monde/trains.ts` en tire la position. Elle reste à quai
 * tant que sa scène se joue (ou attend), puis tant que son fait `while` est vrai, et repart.
 */
import type { SceneRun } from '../../donnees/schemas/scene';
import type { CalendarEventDef, TrainDef } from '../../donnees/schemas/temps';
import { someoneBoards } from '../habitants/depart';
import { calledMoment, calledTrain, gameMinutes, type CalledTrain } from '../monde/trains-appeles';
import { dwellOf, trainEvents, trainMoment, type TrainMoment } from '../monde/trains';
import { MINUTES_PER_DAY } from '../noyau/constantes';
import type { SimContext } from '../noyau/systemes';
import { storyOf } from '../quetes/faits';

interface Rame {
  readonly event: CalendarEventDef;
  readonly train: TrainDef;
}

function rameOf(sim: SimContext, id: string): Rame | null {
  const event = sim.content.time.events[sim.world.common.place]?.find((e) => e.id === id);
  return event?.train === undefined ? null : { event, train: event.train };
}

/** Où en est cette rame d'après le seul calendrier; `null`: elle n'y est pas. */
function onCalendar(sim: SimContext, { event, train }: Rame): TrainMoment | null {
  const { place, day } = sim.world.common;
  if (!trainEvents(sim, place, day).includes(event)) return null;
  return trainMoment(event, train, sim.world.minutes, { phase: 'stopped', run: 0 });
}

/** Minutes avant qu'une rame appelée maintenant soit à quai, d'après ce que fait celle du calendrier. */
function minutesToStop(sim: SimContext, rame: Rame): number {
  const { event, train } = rame;
  const now = onCalendar(sim, rame);
  if (now === null) return train.arrival.minutes;
  if (now.phase === 'stopped') return 0;
  const since = (sim.world.minutes - event.hours.from + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  if (now.phase === 'arriving') return MINUTES_PER_DAY - since;
  // Elle s'en va: elle finit de partir avant de revenir.
  return dwellOf(event) + train.departure.minutes - since + train.arrival.minutes;
}

/** Au centième de minute (0,02 s): la tranche « commun » est comptée à l'octet. */
function hundredth(minutes: number): number {
  return Math.round(minutes * 100) / 100;
}

/** Appelle la rame d'un événement. Sans effet si elle est déjà là ou en chemin. */
export function callTrain(
  sim: SimContext,
  run: SceneRun,
  event: string,
  whileFact: string | null,
): void {
  const rame = rameOf(sim, event);
  if (rame === null) return;
  const story = storyOf(sim.world);
  const known = calledTrain(sim, run.place);
  if (known?.event === event && known.to === null) return;
  story.train = {
    event,
    place: run.place,
    scene: run.id,
    from: hundredth(gameMinutes(sim) + minutesToStop(sim, rame)),
    to: null,
    ...(whileFact === null ? {} : { while: whileFact }),
  };
  sim.touch('common');
}

/** Remet à quai, maintenant, une rame qu'une ancienne sauvegarde ne connaissait pas (`reprise.ts`). */
export function restoreTrain(
  sim: SimContext,
  place: string,
  scene: string,
  event: string,
  whileFact: string | null,
): void {
  if (rameOf(sim, event) === null) return;
  storyOf(sim.world).train = {
    event,
    place,
    scene,
    from: hundredth(gameMinutes(sim)),
    to: null,
    ...(whileFact === null ? {} : { while: whileFact }),
  };
  sim.touch('common');
}

function forget(sim: SimContext): void {
  delete storyOf(sim.world).train;
  sim.touch('common');
}

/** Le calendrier amène-t-il cette rame dans moins de temps qu'il n'en faut pour repartir et revenir ? */
function dueSoon(sim: SimContext, { event, train }: Rame): boolean {
  const { place, day } = sim.world.common;
  if (!trainEvents(sim, place, day).includes(event)) return false;
  const wait = (event.hours.from - sim.world.minutes + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return wait > 0 && wait <= train.departure.minutes + train.arrival.minutes;
}

/** La rame appelée repart; celle que le calendrier tient à quai y reste. */
export function releaseTrain(sim: SimContext): void {
  const called = calledTrain(sim, sim.world.common.place);
  if (called?.to !== null) return;
  const rame = rameOf(sim, called.event);
  if (rame === null || onCalendar(sim, rame)?.phase === 'stopped') {
    forget(sim);
    return;
  }
  // La même rame est attendue avant d'avoir fini de repartir: elle reste à quai jusque-là.
  if (dueSoon(sim, rame)) return;
  called.to = Math.max(hundredth(gameMinutes(sim)), called.from);
  sim.touch('common');
}

/** La rame appelée est-elle à quai (ou n'y a-t-il rien à attendre) ? */
export function trainIsStopped(sim: SimContext): boolean {
  const called = calledTrain(sim, sim.world.common.place);
  return called === null || gameMinutes(sim) >= called.from;
}

/** Sa scène se joue, attend, ou son fait la retient encore. */
function held(sim: SimContext, called: CalledTrain): boolean {
  const story = storyOf(sim.world);
  const same = (run: SceneRun | null): boolean =>
    run !== null && run.id === called.scene && run.place === called.place;
  if (same(story.scene) || (story.paused ?? []).some(same)) return true;
  // Qui doit y monter (Rosalie, l'acte fini) n'est pas laissé à quai.
  if (called.while === undefined) return false;
  return sim.world.progress.memory[called.while]?.v === true || someoneBoards(sim);
}

/** Fait repartir la rame que plus rien ne retient, et l'oublie une fois partie. */
export function stepCalledTrain(sim: SimContext): void {
  const called = sim.world.common.story?.train;
  if (called === undefined) return;
  const rame = called.place === sim.world.common.place ? rameOf(sim, called.event) : null;
  if (rame === null) {
    forget(sim);
    return;
  }
  if (called.to === null) {
    if (!held(sim, called)) releaseTrain(sim);
    return;
  }
  const now = gameMinutes(sim);
  if (now >= called.from && calledMoment(called, rame.train, now) === null) forget(sim);
}
