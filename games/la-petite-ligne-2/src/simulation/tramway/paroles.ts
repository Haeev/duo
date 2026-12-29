/**
 * Ce qui se dit à bord, en pur calcul: qui conduit cette course, et la phrase du moment. Un tronçon
 * a trois temps: la conductrice annonce le départ, un voyageur glisse son mot (ou elle montre ce
 * qui passe), elle annonce l'arrivée. Une phrase liée à un décor ne se dit que quand il se voit;
 * `valider.ts` refuse celle qui ne se dirait jamais.
 */
import type { Said, Scenery, TramCrew, TramLineDef } from '../../donnees/schemas/tramway';
import type { DeepReadonly } from '../../etat/monde';
import type { TramRide } from '../../etat/tramway';
import type { Look } from '../briques/types';
import { calendarOf } from '../monde/calendrier';
import { isNumbered } from './horaires';
import type { RideView } from './lecture';

/** Celle qui conduit cette course: à cette heure, et sur la bonne rame. */
export function crewOf(
  line: TramLineDef,
  call: { readonly service: TramLineDef['services'][number]; readonly departure: number },
): TramCrew | null {
  const fits = (c: TramCrew): boolean => c.numbered !== true || isNumbered(line, call);
  const { departure } = call;
  return (
    line.crew.find((c) => departure >= c.from && departure < c.to && fits(c)) ??
    line.crew.find(fits) ??
    null
  );
}

/**
 * Où un décor se voit sur un tronçon (parts): la rue des deux arrêts en prend les bouts, les décors
 * se partagent le reste, et la vue dépasse de part et d'autre (`rendu/tramway/voyage-sequence.ts`,
 * accord gardé par `tests/tramway-paroles.test.ts`).
 */
const WAY = { ends: 0.25, sight: 0.15 } as const;

export function sceneryShows(all: readonly Scenery[], name: Scenery, progress: number): boolean {
  const width = (1 - 2 * WAY.ends) / Math.max(1, all.length);
  return all.some((scenery, i) => {
    const from = WAY.ends + i * width;
    return scenery === name && progress >= from - WAY.sight && progress <= from + width + WAY.sight;
  });
}

/** Les trois temps d'un tronçon: jusqu'où, et les instants où un décor annoncé doit se voir. */
export const TALK = [
  { until: 0.4, looks: [] },
  { until: 0.72, looks: [0.4, 0.56] },
  { until: 1, looks: [0.72, 0.86] },
] as const;

/** Une phrase du trajet, et qui la dit (`null`: un voyageur). */
export interface RideLine {
  readonly speaker: string | null;
  readonly text: string;
}

const textOf = (said: Said): string => (typeof said === 'string' ? said : said.text);
const tieOf = (said: Said): Scenery | undefined =>
  typeof said === 'string' ? undefined : said.scenery;

/** Ce qui peut se dire à ce temps du tronçon, quand on a quitté l'arrêt à `minutes`. */
export function sayable(
  beat: number,
  scenery: readonly Scenery[],
  crew: readonly Said[],
  riders: readonly Said[],
  minutes: number,
): { readonly said: Said; readonly rider: boolean }[] {
  const looks = TALK[beat]?.looks ?? [];
  const now = (said: Said): boolean => {
    if (typeof said === 'string') return true;
    if (minutes < (said.from ?? 0) || minutes > (said.to ?? 1440)) return false;
    const tie = said.scenery;
    // On quitte la rue de l'arrêt: aucun décor ne passe encore.
    return (
      tie === undefined || (looks.length > 0 && looks.every((at) => sceneryShows(scenery, tie, at)))
    );
  };
  const own = crew.filter(
    (said, i) =>
      now(said) &&
      // Au milieu, elle ne parle que de ce qui passe; « départ » ne se dit pas à l'arrivée.
      (beat === 1 ? tieOf(said) !== undefined : beat === 0 || i > 0),
  );
  const theirs = beat === 1 ? riders.filter(now) : [];
  return [
    ...theirs.map((said) => ({ said, rider: true })),
    ...own.map((said) => ({ said, rider: false })),
  ];
}

/** Ce qui se dit à bord en ce moment; les phrases tournent avec le jour et l'heure de départ. */
export function rideLine(
  look: Look,
  ride: DeepReadonly<TramRide>,
  view: RideView,
): RideLine | null {
  const crew = crewOf(view.line, { service: view.service, departure: ride.departure });
  if (crew === null) return null;
  const turn = ride.day + Math.floor(ride.departure / Math.max(1, view.service.every));
  const say = (text: string | undefined): RideLine | null =>
    text === undefined ? null : { speaker: crew.name, text };
  if (view.phase === 'terminus') return say(crew.terminus.replaceAll('{arret}', view.stop.name));
  if (view.phase === 'waiting') {
    const { weekday } = calendarOf(look.content, ride.day);
    if (crew.weekday?.day === weekday) return say(crew.weekday.line);
    return say(crew.punch[turn % crew.punch.length]);
  }
  if (view.phase === 'stopped') return view.stop.closed === null ? null : say(view.stop.closed);
  const leg = view.service.calls[view.rank]?.leg;
  const own = crew.towards[view.stop.id] ?? [];
  const beat = TALK.findIndex(({ until }) => view.progress < until);
  const at = (rank: number, not: Said | undefined): ReturnType<typeof sayable>[number] | null => {
    const all = sayable(rank, leg?.scenery ?? [], own, leg?.riders ?? [], view.at - view.minutes);
    const fresh = all.filter(({ said }) => said !== not);
    const list = fresh.length > 0 ? fresh : all;
    return list[(turn + rank) % Math.max(1, list.length)] ?? null;
  };
  const first = at(0, undefined);
  const now = beat === 0 ? first : at(beat < 0 ? 2 : beat, first?.said);
  if (now === null) return null;
  return { speaker: now.rider ? null : crew.name, text: textOf(now.said) };
}
