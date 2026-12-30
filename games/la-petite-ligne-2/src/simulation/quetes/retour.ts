/**
 * Quand une scène manquée revient. Une seule formule, « rendez-vous l'an prochain, le 13 de
 * l'hiver (jour 111), à 10 h », lue partout où on le dit: le dernier appel, l'annonce d'arrêt et le
 * carnet. La date vient toujours du calendrier, jamais d'un texte.
 */
import type { Content } from '../../donnees/charger';
import type { CalendarEventDef, Season } from '../../donnees/schemas/temps';
import type { StepCondition } from '../../donnees/schemas/quete';
import type { SceneDef } from '../../donnees/schemas/scene';
import type { ReadonlyWorld } from '../../etat/monde';
import { calendarOf, occursOn } from '../monde/calendrier';
import { evaluateAll } from '../regles/conditions';

export interface SceneReturn {
  /** Son prochain jour, `null`: elle peut se jouer n'importe quel jour. */
  readonly date: {
    /** Jour de la saison, et numéro du jour, celui que l'horloge affiche. */
    readonly day: number;
    readonly season: Season;
    readonly count: number;
    /** Après la fin de l'année en cours. */
    readonly nextYear: boolean;
  } | null;
  /** Minute du jour où se présenter. */
  readonly minute: number;
  /** Elle ouvre une fête: sans elle, ni vote, ni clôture, ni récompense. */
  readonly opens: boolean;
}

/** La scène du même jour qu'il faut avoir vue avant celle-ci. */
function before(scene: SceneDef): string | null {
  const c = (scene.trigger?.when ?? []).find((x) => x.type === 'scene_seen' && x.today === true);
  return c?.type === 'scene_seen' ? c.scene : null;
}

/** La scène d'ouverture de cette fête: datée, et d'autres scènes du jour l'attendent; `null`: aucune. */
export function openingOf(
  content: Content,
  placeId: string,
  event: Pick<CalendarEventDef, 'id' | 'when'>,
): SceneDef | null {
  if (event.when.type !== 'date') return null;
  const scenes = Object.values(content.places[placeId]?.scenes ?? {});
  const found = scenes.find(
    (s) =>
      before(s) === null &&
      s.trigger?.when.some((c) => c.type === 'event_is' && c.events.includes(event.id)) === true &&
      scenes.some((other) => before(other) === s.id),
  );
  return found ?? null;
}

/** La scène du soir qui attend cette ouverture, `null`: aucune. */
export function closingOf(content: Content, placeId: string, opening: SceneDef): SceneDef | null {
  const scenes = Object.values(content.places[placeId]?.scenes ?? {});
  return scenes.find((s) => before(s) === opening.id) ?? null;
}

/** Les événements dont le jour même empêche une scène (`not`, `event_is`, `today`). */
function silencers(conditions: readonly StepCondition[]): readonly string[] {
  return conditions.flatMap((c) =>
    c.type === 'not' && c.condition.type === 'event_is' && c.condition.when === 'today'
      ? c.condition.events
      : [],
  );
}

/**
 * Le prochain rendez-vous de cette scène après le jour `day`. Une clôture ne se lance pas sans son
 * ouverture: c'est à l'heure de l'ouverture qu'il faut venir. Un soir où une fête la fait taire est
 * sauté (`world`: si le duo a déjà ouvert cette fête). `null`: aucune heure ne la rejoue.
 */
export function returnOf(
  content: Content,
  placeId: string,
  sceneId: string,
  day: number,
  world?: ReadonlyWorld,
): SceneReturn | null {
  const scenes = content.places[placeId]?.scenes ?? {};
  let scene = scenes[sceneId];
  if (scene === undefined) return null;
  const opens = Object.values(scenes).some((s) => before(s) === sceneId);
  for (
    let first = before(scene);
    first !== null;
    first = scene === undefined ? null : before(scene)
  )
    scene = scenes[first];
  const when = scene?.trigger?.when ?? [];
  const minute = scene?.trigger?.at ?? when.find((c) => c.type === 'time_is')?.from;
  if (minute === undefined) return null;
  const names = when.flatMap((c) => (c.type === 'event_is' ? c.events : []));
  const listed = content.time.events[placeId] ?? [];
  const events = listed.filter((e) => names.includes(e.id));
  const silent = silencers([...when, ...events.flatMap((e) => e.conditions)]);
  const feasts = listed.filter(
    (e) =>
      silent.includes(e.id) &&
      (world === undefined || evaluateAll({ world, content, actor: null }, e.conditions)),
  );
  const quiet = (on: number): boolean => feasts.some((e) => occursOn(content, e, on));
  const dated = events.length > 0 && events.every((e) => e.when.type === 'date');
  if (!dated && !quiet(day + 1)) return { date: null, minute, opens };
  const year = content.settings.clock.seasonDays * 4;
  for (let next = day + 1; next <= day + year; next++)
    if (!quiet(next) && (events.length === 0 || events.some((e) => occursOn(content, e, next)))) {
      const at = calendarOf(content, next);
      const nextYear = Math.ceil(next / year) > Math.ceil(day / year);
      const date = { day: at.dayOfSeason, season: at.season, count: next, nextYear };
      return { date, minute, opens };
    }
  return null;
}

const SEASON_OF: Readonly<Record<Season, string>> = {
  spring: 'du printemps',
  summer: 'de l’été',
  autumn: 'de l’automne',
  winter: 'de l’hiver',
};

/** « 5 h 12 », « 23 h », « minuit »: l'heure de jeu d'une minute du jour. */
export function hourText(minute: number): string {
  if (minute % 1440 === 0) return 'minuit';
  const rest = minute % 60;
  const tail = rest === 0 ? '' : `\u00a0${String(rest).padStart(2, '0')}`;
  return `${String(Math.floor(minute / 60) % 24)}\u00a0h${tail}`;
}

/** « le 13 de l'hiver »: ce jour, en toutes lettres. */
export function dateText(content: Content, day: number): string {
  const { dayOfSeason, season } = calendarOf(content, day);
  return seasonDay(dayOfSeason, season);
}

function seasonDay(day: number, season: Season): string {
  return `le\u00a0${String(day)} ${SEASON_OF[season]}`;
}

/**
 * « rendez-vous l'an prochain, le 13 de l'hiver (jour 111), à 10 h », « rendez-vous à 5 h 12 ». Le
 * numéro du jour est le seul repère que l'horloge affiche.
 */
export function returnText({ date, minute }: SceneReturn): string {
  const on =
    date === null
      ? ''
      : `${date.nextYear ? ' l’an prochain,' : ''} ${seasonDay(date.day, date.season)} (jour\u00a0${String(date.count)}),`;
  return `rendez-vous${on} à\u00a0${hourText(minute)}`;
}
