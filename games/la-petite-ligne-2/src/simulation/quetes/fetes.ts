/**
 * Ce que le duo peut encore perdre d'une fête: sa scène d'ouverture, puis sa clôture et la récompense.
 * Lectures pures, pareilles sur les deux machines: l'avis du coucher, l'annonce de ce qui est perdu.
 */
import type { Content } from '../../donnees/charger';
import type { SceneDef } from '../../donnees/schemas/scene';
import type { CalendarEventDef } from '../../donnees/schemas/temps';
import type { ReadonlyWorld } from '../../etat/monde';
import { minutesSinceDawn } from '../monde/calendrier';
import { sceneSeenOn } from './faits';
import { feastOpenToDuo, sceneStillToday, stepsToday } from './lecture';
import { closingOf, openingOf } from './retour';

export interface FeastScene {
  readonly event: CalendarEventDef;
  readonly scene: SceneDef;
  /** L'ouverture (sans elle, rien d'autre), ou la clôture. */
  readonly opens: boolean;
}

/** La scène de cette fête que le duo peut encore jouer aujourd'hui et n'a pas vue; `null`: aucune. */
export function feastSceneLeft(
  world: ReadonlyWorld,
  content: Content,
  event: CalendarEventDef,
  place: string,
): FeastScene | null {
  const opening = openingOf(content, place, event);
  if (opening === null || !feastOpenToDuo(world, content, event, place)) return null;
  const seen = (scene: SceneDef): boolean =>
    sceneSeenOn(world, place, scene.id) === world.common.day;
  const opens = !seen(opening);
  const scene = opens ? opening : closingOf(content, place, opening);
  if (scene === null || seen(scene) || !sceneStillToday(world, content, scene)) return null;
  return { event, scene, opens };
}

/** Ce que le duo perdrait en passant au lendemain, là où il est; `null`: rien. */
export function feastAtStake(world: ReadonlyWorld, content: Content): FeastScene | null {
  const { place } = world.common;
  for (const event of content.time.events[place] ?? []) {
    const left = feastSceneLeft(world, content, event, place);
    if (left !== null) return left;
  }
  return null;
}

/** La fête dont la clôture est vue et dont une étape (bouquet, vote) reste à faire; `null`: aucune. */
export function feastStepLeft(world: ReadonlyWorld, content: Content): CalendarEventDef | null {
  const { place, day } = world.common;
  for (const event of content.time.events[place] ?? []) {
    const opening = openingOf(content, place, event);
    const closing = opening === null ? null : closingOf(content, place, opening);
    if (closing === null || sceneSeenOn(world, place, closing.id) !== day) continue;
    const line = Object.values(content.places[place]?.quests ?? {}).find((q) =>
      q.requires.some((c) => c.type === 'event_is' && c.events.includes(event.id)),
    );
    if (line !== undefined && stepsToday(world, content, line.id).length > 0) return event;
  }
  return null;
}

/** Dormir maintenant coûterait-il au duo une scène ou la récompense de la fête ? */
export function feastUnfinished(world: ReadonlyWorld, content: Content): boolean {
  return feastAtStake(world, content) !== null || feastStepLeft(world, content) !== null;
}

/** La fête dont cette scène est l'ouverture ou la clôture, `null`: une scène ordinaire. */
export function feastOfScene(
  content: Content,
  place: string,
  scene: string,
): CalendarEventDef | null {
  for (const event of content.time.events[place] ?? []) {
    const opening = openingOf(content, place, event);
    if (opening === null) continue;
    if (opening.id === scene || closingOf(content, place, opening)?.id === scene) return event;
  }
  return null;
}

/** Ses heures (minutes du jour), et si elles ont commencé. */
export function hoursOf(
  world: ReadonlyWorld,
  content: Content,
  scene: SceneDef,
): { readonly from: number; readonly to: number; readonly started: boolean } | null {
  const c = scene.trigger?.when.find((x) => x.type === 'time_is');
  if (c?.type !== 'time_is') return null;
  const started = minutesSinceDawn(content, world.minutes) >= minutesSinceDawn(content, c.from);
  return { from: c.from, to: c.to, started };
}
