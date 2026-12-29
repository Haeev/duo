/**
 * Quand une scène manquée revient. Une seule formule, « rendez-vous le 13 de l'hiver, à 10 h », lue
 * partout où on le dit: le dernier appel, l'annonce d'arrêt et le carnet. La date vient toujours
 * du calendrier, jamais d'un texte.
 */
import type { Content } from '../../donnees/charger';
import type { Season } from '../../donnees/schemas/temps';
import type { SceneDef } from '../../donnees/schemas/scene';
import { calendarOf, occursOn } from '../monde/calendrier';

export interface SceneReturn {
  /** Son prochain jour, `null`: elle peut se jouer n'importe quel jour. */
  readonly date: { readonly day: number; readonly season: Season } | null;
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

/**
 * Le prochain rendez-vous de cette scène après le jour `day`. Une clôture ne se lance pas sans son
 * ouverture: c'est à l'heure de l'ouverture qu'il faut venir. `null`: aucune heure ne la rejoue.
 */
export function returnOf(
  content: Content,
  placeId: string,
  sceneId: string,
  day: number,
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
  const events = (content.time.events[placeId] ?? []).filter((e) => names.includes(e.id));
  if (events.length === 0 || events.some((e) => e.when.type !== 'date'))
    return { date: null, minute, opens };
  const year = content.settings.clock.seasonDays * 4;
  for (let next = day + 1; next <= day + year; next++)
    if (events.some((e) => occursOn(content, e, next))) {
      const at = calendarOf(content, next);
      return { date: { day: at.dayOfSeason, season: at.season }, minute, opens };
    }
  return null;
}

const SEASON_OF: Readonly<Record<Season, string>> = {
  spring: 'du printemps',
  summer: 'de l’été',
  autumn: 'de l’automne',
  winter: 'de l’hiver',
};

/** « 5 h 12 », « 23 h »: l'heure de jeu d'une minute du jour. */
function hourText(minute: number): string {
  const rest = minute % 60;
  const tail = rest === 0 ? '' : `\u00a0${String(rest).padStart(2, '0')}`;
  return `${String(Math.floor(minute / 60) % 24)}\u00a0h${tail}`;
}

/** « rendez-vous le 13 de l'hiver, à 10 h », « rendez-vous à 5 h 12 ». */
export function returnText({ date, minute }: SceneReturn): string {
  const on = date === null ? '' : ` le\u00a0${String(date.day)} ${SEASON_OF[date.season]},`;
  return `rendez-vous${on} à\u00a0${hourText(minute)}`;
}
