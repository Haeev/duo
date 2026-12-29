/**
 * Rame appelée par une scène (temps `train`): elle entre en gare quand l'histoire le dit, et non à
 * l'heure d'un calendrier. La rame est celle d'un événement (`train`): même modèle, même voie, même
 * arrêt, donc le même objet à l'écran. L'état (`common.story.train`) ne garde que ses deux heures;
 * la position s'en déduit, chez l'hôte comme chez l'invité. Lectures pures.
 */
import type { StoryState } from '../../donnees/schemas/scene';
import type { TrainDef } from '../../donnees/schemas/temps';
import type { Look } from '../briques/types';
import { MINUTES_PER_DAY } from '../noyau/constantes';
import type { TrainMoment } from './trains';

export type CalledTrain = NonNullable<StoryState['train']>;

/** Minutes de jeu depuis l'aube du premier jour (le jour de jeu change à l'aube, pas à minuit). */
export function gameTime(day: number, minutes: number, dawn: number): number {
  return (day - 1) * MINUTES_PER_DAY + ((minutes - dawn + MINUTES_PER_DAY) % MINUTES_PER_DAY);
}

/** L'inverse: le jour et l'heure de ce temps. */
export function dayAndMinutes(time: number, dawn: number): { day: number; minutes: number } {
  const day = Math.floor(time / MINUTES_PER_DAY) + 1;
  return { day, minutes: (time - (day - 1) * MINUTES_PER_DAY + dawn) % MINUTES_PER_DAY };
}

export function gameMinutes(look: Look): number {
  const { world, content } = look;
  return gameTime(world.common.day, world.minutes, content.settings.clock.dayStart);
}

/** Le même temps, à l'heure `minutes` affichée (lissée par le rendu, à quelques minutes de l'état). */
export function gameMinutesAt(look: Look, minutes: number): number {
  let gap = minutes - look.world.minutes;
  if (gap > MINUTES_PER_DAY / 2) gap -= MINUTES_PER_DAY;
  if (gap < -MINUTES_PER_DAY / 2) gap += MINUTES_PER_DAY;
  return gameMinutes(look) + gap;
}

/** La rame appelée dans ce lieu, `null`: aucune. */
export function calledTrain(look: Look, placeId: string): CalledTrain | null {
  const train = look.world.common.story?.train;
  return train?.place === placeId ? train : null;
}

/** Où en est la rame appelée à ce temps; `null`: pas encore en vue, ou repartie. */
export function calledMoment(
  called: Pick<CalledTrain, 'from' | 'to'>,
  train: TrainDef,
  now: number,
): TrainMoment | null {
  const wait = called.from - now;
  if (wait > train.arrival.minutes) return null;
  if (wait > 0) {
    const left = wait / train.arrival.minutes;
    return { phase: 'arriving', run: train.arrival.distance * left * left };
  }
  if (called.to === null || now < called.to) return { phase: 'stopped', run: 0 };
  const done = (now - called.to) / train.departure.minutes;
  return done >= 1 ? null : { phase: 'leaving', run: train.departure.distance * done * done };
}

/**
 * La même rame, appelée et au calendrier (un concert le samedi du train): une seule se montre. À
 * quai l'emporte sur en route; en route tous les deux, le calendrier l'emporte.
 */
export function mergeMoments(
  calendar: TrainMoment | null,
  called: TrainMoment | null,
): TrainMoment | null {
  if (called === null || calendar?.phase === 'stopped') return calendar;
  return calendar === null || called.phase === 'stopped' ? called : calendar;
}
