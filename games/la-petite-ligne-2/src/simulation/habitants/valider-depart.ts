/**
 * Contrôle des départs (`leaves`) au chargement: une année de calendrier est parcourue, et chaque
 * fois que l'habitant doit partir, il lui faut une rame à quai, avec le temps d'y monter, ou un
 * congé à pied (`leavesOnFoot`). Sans cela il annoncerait un train qui n'existe pas. Ce que le
 * calendrier ne dit pas (histoire, amitié, météo) est tenu pour propice au départ.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { Condition } from '../../donnees/schemas/regles';
import type { CalendarEventDef } from '../../donnees/schemas/temps';
import type { VillagerLife } from '../../donnees/schemas/vie-habitant';
import { calendarOf, inHours, minutesSinceDawn, occursOn } from '../monde/calendrier';
import { dwellOf, trainMoment } from '../monde/trains';
import { MINUTES_PER_DAY } from '../noyau/constantes';
import { VILLAGERS } from './reglages';

interface Moment {
  readonly day: number;
  readonly minutes: number;
  readonly facts: ReadonlyMap<string, unknown>;
}

/** Heures nommées par ces conditions (`time_is`, `event_is`): rien ne change entre elles. */
function hoursOf(list: readonly Condition[], events: readonly CalendarEventDef[]): number[] {
  return list.flatMap((c) => {
    if (c.type === 'all' || c.type === 'any') return hoursOf(c.conditions, events);
    if (c.type === 'not') return hoursOf([c.condition], events);
    if (c.type === 'time_is') return [c.from, c.to];
    if (c.type !== 'event_is') return [];
    return events.filter((e) => c.events.includes(e.id)).flatMap((e) => [e.hours.from, e.hours.to]);
  });
}

function holds(
  content: Content,
  events: readonly CalendarEventDef[],
  at: Moment,
  c: Condition,
  /** Réponse pour ce que le calendrier ne sait pas: faux sous un `not`, pour rester propice. */
  unknown = true,
): boolean {
  const test = (x: Condition): boolean => holds(content, events, at, x, unknown);
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- le reste est inconnu du calendrier
  switch (c.type) {
    case 'all':
      return c.conditions.every(test);
    case 'any':
      return c.conditions.some(test);
    case 'not':
      return !holds(content, events, at, c.condition, !unknown);
    case 'remembered': {
      if (!at.facts.has(c.key)) return unknown;
      const value = at.facts.get(c.key);
      return c.equals === undefined ? value !== undefined : value === c.equals;
    }
    case 'time_is':
      return inHours(c, at.minutes);
    case 'weekday_is':
      return c.weekdays.includes(calendarOf(content, at.day).weekday);
    case 'season_is':
      return c.seasons.includes(calendarOf(content, at.day).season);
    case 'event_is':
      return events.some((e) => {
        if (!c.events.includes(e.id)) return false;
        if (c.when === 'tomorrow') return occursOn(content, e, at.day + 1);
        if (!occursOn(content, e, at.day)) return false;
        if (c.when === 'today') return true;
        if (c.when === 'on') return inHours(e.hours, at.minutes);
        return minutesSinceDawn(content, at.minutes) >= minutesSinceDawn(content, e.hours.from);
      });
    default:
      return unknown;
  }
}

/** Minutes avant que la rame à quai reparte, `null`: aucune rame à quai ni en approche. */
function trainLeavesIn(
  content: Content,
  events: readonly CalendarEventDef[],
  at: Moment,
): number | null {
  for (const event of events) {
    if (event.train === undefined || !occursOn(content, event, at.day)) continue;
    const moment = trainMoment(event, event.train, at.minutes, { phase: 'stopped', run: 0 });
    if (moment === null || moment.phase === 'leaving') continue;
    if (moment.phase === 'arriving') return dwellOf(event);
    return (event.hours.to - at.minutes + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  }
  return null;
}

/** La première faute de départ de cet habitant, `null`: aucune (ou aucun train dans ce lieu). */
export function checkDeparture(
  content: Content,
  place: PlaceContent,
  life: VillagerLife,
): string | null {
  const events = content.time.events[place.def.id] ?? [];
  const { leaves } = life;
  if (leaves === null || !events.some((e) => e.train !== undefined)) return null;
  const facts = new Map<string, unknown>();
  const { arrives } = life;
  const hours = new Set(
    [
      content.settings.clock.dayStart,
      ...hoursOf([...leaves, ...(arrives ?? [])], events),
      ...events.filter((e) => e.activates.facts.length > 0).map((e) => e.hours.from),
    ].map((m) => m % MINUTES_PER_DAY),
  );
  const order = [...hours].sort(
    (a, b) => minutesSinceDawn(content, a) - minutesSinceDawn(content, b),
  );
  let present = false;
  const year = content.settings.clock.seasonDays * 4;
  for (let day = 1; day <= year; day++)
    for (const minutes of order) {
      for (const e of events)
        if (e.hours.from % MINUTES_PER_DAY === minutes && occursOn(content, e, day))
          for (const fact of e.activates.facts) facts.set(fact.key, fact.value);
      const at: Moment = { day, minutes, facts };
      if (!leaves.every((c) => holds(content, events, at, c))) {
        present ||= arrives === null || arrives.every((c) => holds(content, events, at, c));
        continue;
      }
      if (!present) continue;
      present = false;
      const left = trainLeavesIn(content, events, at);
      const when = `jour ${String(day)} à ${String(Math.floor(minutes / 60))} h ${String(minutes % 60).padStart(2, '0')}`;
      if (left === null && life.leavesOnFoot === undefined)
        return `il part le ${when} sans rame à quai: donne-lui un congé à pied (leavesOnFoot), ou appelle-le quand une rame l'attend`;
      if (left !== null && left < VILLAGERS.boardingMinutes)
        return `il part le ${when}, ${String(left)} min avant sa rame: il lui en faut ${String(VILLAGERS.boardingMinutes)} pour y monter`;
    }
  return null;
}
