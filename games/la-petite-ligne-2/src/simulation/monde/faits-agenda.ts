/**
 * Faits du calendrier (`activates.facts`). Quand plusieurs événements écrivent le même fait, le
 * dernier commencé l'emporte, quel que soit l'ordre des fichiers. Un événement passé sans qu'on le
 * voie commencer (nuit dormie, absence du lieu, partie fermée) pose quand même les siens, une fois:
 * sinon la rame du samedi resterait « en gare » une semaine. Un fait que l'histoire a récrit
 * depuis n'est pas touché.
 */
import type { CalendarEventDef } from '../../donnees/schemas/temps';
import type { SimContext } from '../noyau/systemes';
import { evaluateAll } from '../regles/conditions';
import { remember } from '../regles/memoire';
import { eventDayKey, inHours, minutesSinceDawn, occurrenceDay, occursOn } from './calendrier';

interface Occurrence {
  readonly event: CalendarEventDef;
  readonly day: number;
  /** Minutes entre l'aube et son début. */
  readonly start: number;
}

/** La dernière fois que cet événement a commencé, `null`: jamais depuis `LOOKBACK_DAYS`. */
const LOOKBACK_DAYS = 7;
function lastStart(sim: SimContext, event: CalendarEventDef): Occurrence | null {
  const { world, content } = sim;
  const { day } = world.common;
  const start = minutesSinceDawn(content, event.hours.from);
  for (
    let d = occurrenceDay(content, event, day, world.minutes);
    d >= 1 && d >= day - LOOKBACK_DAYS;
    d--
  )
    if (occursOn(content, event, d)) return { event, day: d, start };
  return null;
}

/** Pour chaque fait du lieu courant, l'événement commencé le dernier. */
export function latestWriters(sim: SimContext): Map<string, Occurrence> {
  const { world, content } = sim;
  const latest = new Map<string, Occurrence>();
  for (const event of content.time.events[world.common.place] ?? []) {
    if (event.activates.facts.length === 0) continue;
    if (!evaluateAll({ world, content, actor: null }, event.conditions)) continue;
    const last = lastStart(sim, event);
    if (last === null) continue;
    for (const { key } of event.activates.facts) {
      const known = latest.get(key);
      if (
        known === undefined ||
        last.day > known.day ||
        (last.day === known.day && last.start > known.start)
      )
        latest.set(key, last);
    }
  }
  return latest;
}

/** Pose les faits d'un événement qui commence, sauf ceux qu'un autre a repris depuis. */
export function writeFacts(sim: SimContext, event: CalendarEventDef): void {
  const latest = latestWriters(sim);
  for (const fact of event.activates.facts)
    if ((latest.get(fact.key)?.event ?? event) === event)
      remember(sim, fact.key, fact.value, 'duo');
}

/** À la reprise, au retour dans le lieu ou après un saut d'heure: les événements finis sans nous. */
export function settleFacts(sim: SimContext): void {
  const { world } = sim;
  const { place, day } = world.common;
  const { memory } = world.progress;
  for (const [key, last] of latestWriters(sim)) {
    // En cours: il commence au même pas, comme les autres.
    if (last.day === day && inHours(last.event.hours, world.minutes)) continue;
    const agenda = eventDayKey(place, last.event.id);
    const applied = memory[agenda]?.v;
    if (typeof applied === 'number' && applied >= last.day) continue;
    const fact = last.event.activates.facts.find((f) => f.key === key);
    if (fact === undefined) continue;
    // Marqué même si rien n'est à récrire: ce que l'histoire écrira ensuite, le même jour, restera.
    remember(sim, agenda, last.day, 'duo');
    const entry = memory[key];
    if (entry !== undefined && (entry.day > last.day || entry.v === fact.value)) continue;
    remember(sim, key, fact.value, 'duo');
  }
}
