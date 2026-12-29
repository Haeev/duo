/**
 * Ce qui se dit à bord, en pur calcul: qui conduit cette course, et la phrase du moment. Un tronçon
 * a trois temps: la conductrice annonce le départ, un voyageur glisse son mot (ou elle montre ce
 * qui passe), elle annonce l'arrivée. Une phrase liée à un décor ne se dit que quand il se voit;
 * `valider.ts` refuse celle qui ne se dirait jamais.
 */
import type { TramNetwork } from '../../donnees/charger-temps';
import type {
  Said,
  Scenery,
  TramCrew,
  TramLineDef,
  TramServiceDef,
} from '../../donnees/schemas/tramway';
import type { DeepReadonly } from '../../etat/monde';
import type { TramRide } from '../../etat/tramway';
import type { Look } from '../briques/types';
import { calendarOf } from '../monde/calendrier';
import { RULES } from '../regles/reglages';
import { isNumbered, rameRank } from './horaires';
import { recall } from '../regles/memoire';
import { sightKey, type RideView } from './lecture';
import { sceneryShows, sightWindow, type Stretch } from './parcours';
import { TRAMWAY } from './reglages';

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

/** Son nom dans cette rame-là: deux rames qui roulent ensemble n'ont jamais la même personne. */
export function nameOf(
  line: TramLineDef,
  crew: TramCrew,
  call: { readonly service: TramServiceDef; readonly departure: number },
): string {
  const { names } = crew;
  return names?.[rameRank(line, call) % names.length] ?? crew.name;
}

/** Une phrase du trajet, et qui la dit (`null`: un voyageur). */
export interface RideLine {
  readonly speaker: string | null;
  readonly text: string;
}

export const textOf = (said: Said): string => (typeof said === 'string' ? said : said.text);
const tieOf = (said: Said): Scenery | undefined =>
  typeof said === 'string' ? undefined : said.scenery;

/** Le tronçon qui mène à l'arrêt de rang `rank`, tel que la scène du voyage le montre. */
export function stretchOf(
  network: TramNetwork | null,
  service: TramServiceDef,
  rank: number,
  seconds: number,
): Stretch {
  const at = (i: number): Scenery => network?.stops[service.calls[i]?.stop ?? '']?.scenery ?? 'rue';
  const scenery = service.calls[rank]?.leg?.scenery ?? [];
  return { seconds, scenery, ends: [at(rank - 1), at(rank)] };
}

/** Quand et sur quoi se dit une phrase: l'heure où l'on a quitté l'arrêt, et le temps qu'il fait. */
export interface TalkMoment {
  readonly leg: Stretch;
  readonly minutes: number;
  readonly rain: boolean;
}

/** Ce qui peut se dire à ce temps du tronçon. */
export function sayable(
  beat: number,
  crew: readonly Said[],
  riders: readonly Said[],
  { leg, minutes, rain }: TalkMoment,
): { readonly said: Said; readonly rider: boolean }[] {
  const { until, least } = TRAMWAY.talk;
  const [from, end] = [until[beat - 1] ?? 0, until[beat] ?? 1];
  // Assez longtemps à l'image pour qu'on lise la phrase devant ce dont elle parle: elle commence
  // quand son décor entre, au besoin après le début de ce temps.
  const passes = (tie: Scenery): boolean => {
    for (let start = from; start + least / leg.seconds <= end + 1e-9; start += 0.01)
      if (sceneryShows(leg, tie, start)) return sceneryShows(leg, tie, start + least / leg.seconds);
    return false;
  };
  const now = (said: Said): boolean => {
    if (typeof said === 'string') return true;
    if (minutes < (said.from ?? 0) || minutes > (said.to ?? 1440)) return false;
    if (said.rain === true && !rain) return false;
    // Au premier temps, on quitte à peine l'arrêt: aucun décor ne passe encore.
    return said.scenery === undefined || (beat > 0 && passes(said.scenery));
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

/** Les phrases de départ après lesquelles l'arrivée aura encore autre chose à dire. */
export function openings<T extends { readonly said: Said }>(
  start: readonly T[],
  end: readonly T[],
): T[] {
  return start.filter((s) => end.some((e) => e.said !== s.said));
}

/** Pleut-il ? Une phrase de pluie n'a pas d'autre moment. */
function raining(look: Look): boolean {
  return RULES.memories.rainWeathers.includes(look.world.common.weather);
}

/** Un des voyageurs de cette rame n'a pas encore noté le détail de ce tronçon. */
function unseen(look: Look, ride: DeepReadonly<TramRide>, view: RideView): boolean {
  const rides = look.world.places[look.world.common.place]?.tramway?.rides ?? [ride, null];
  return ([0, 1] as const).some((player) => {
    const other = rides[player];
    return (
      other?.line === ride.line &&
      other.service === ride.service &&
      other.departure === ride.departure &&
      other.day === ride.day &&
      recall(look.world, sightKey(view.stop.id, player)) === null
    );
  });
}

/** La phrase dont c'est le tour en roulant, que son décor soit à l'image ou non. */
export function turnOf(
  look: Look,
  ride: DeepReadonly<TramRide>,
  view: RideView,
  crew: DeepReadonly<TramCrew>,
): { readonly said: Said; readonly rider: boolean; readonly leg: Stretch } | null {
  const turn = ride.day + Math.floor(ride.departure / Math.max(1, view.service.every));
  const riders = view.service.calls[view.rank]?.leg?.riders ?? [];
  const own = crew.towards[view.stop.id] ?? [];
  const network = look.content.time.trams[look.world.common.place] ?? null;
  const seconds = (view.minutes * look.content.settings.clock.secondsPerHour) / 60;
  const leg = stretchOf(network, view.service, view.rank, seconds);
  const moment = { leg, minutes: view.at - view.minutes, rain: raining(look) };
  const at = (rank: number, before: readonly Said[]): ReturnType<typeof sayable>[number] | null => {
    const said = sayable(rank, own, riders, moment);
    const opening = rank === 0 ? openings(said, sayable(2, own, riders, moment)) : [];
    const all = opening.length > 0 ? opening : said;
    const fresh = all.filter(({ said }) => !before.includes(said));
    const list = fresh.length > 0 ? fresh : all.filter(({ said }) => said !== before[0]);
    return list[(turn + rank) % Math.max(1, list.length)] ?? all[0] ?? null;
  };
  // Un détail que l'un des deux n'a pas encore vu passe avant tout: un voyageur le montre.
  const { until, least } = TRAMWAY.talk;
  const sight = view.service.calls[view.rank]?.leg?.sight;
  const window =
    sight === undefined || !unseen(look, ride, view) ? null : sightWindow(leg, sight.scenery);
  if (sight !== undefined && window !== null) {
    // Trop peu de temps avant l'arrivée pour une autre phrase: on le regarde s'éloigner.
    const rest = (until[1] - window.to) * leg.seconds;
    const to = rest > 0 && rest < least ? until[1] : window.to;
    if (view.progress >= Math.max(window.from, least / leg.seconds) && view.progress < to)
      return { said: sight, rider: true, leg };
  }
  const beat = until.findIndex((end) => view.progress < end);
  const first = at(0, []);
  if (first === null || beat === 0) return first === null ? null : { ...first, leg };
  const middle = at(1, [first.said]);
  const now =
    beat === 1 ? middle : at(2, middle === null ? [first.said] : [first.said, middle.said]);
  return now === null ? null : { ...now, leg };
}

/**
 * Ce qui se dit à bord en ce moment; les phrases tournent avec le jour et l'heure de départ. Une
 * phrase liée à un décor commence quand il entre dans l'image et s'arrête quand il la quitte (`null`:
 * on se tait).
 */
export function rideLine(
  look: Look,
  ride: DeepReadonly<TramRide>,
  view: RideView,
): RideLine | null {
  const call = { service: view.service, departure: ride.departure };
  const crew = crewOf(view.line, call);
  if (crew === null) return null;
  const speaker = nameOf(view.line, crew, call);
  const turn = ride.day + Math.floor(ride.departure / Math.max(1, view.service.every));
  const say = (text: string | undefined): RideLine | null =>
    text === undefined ? null : { speaker, text };
  if (view.phase === 'terminus') return say(crew.terminus.replaceAll('{arret}', view.stop.name));
  if (view.phase === 'waiting') {
    const { weekday } = calendarOf(look.content, ride.day);
    if (crew.weekday?.day === weekday) return say(crew.weekday.line);
    return say(crew.punch[turn % crew.punch.length]);
  }
  if (view.phase === 'stopped') return view.stop.closed === null ? null : say(view.stop.closed);
  const turned = turnOf(look, ride, view, crew);
  if (turned === null) return null;
  const { said, rider, leg } = turned;
  const tie = said === view.service.calls[view.rank]?.leg?.sight ? undefined : tieOf(said);
  if (tie !== undefined && !sceneryShows(leg, tie, view.progress)) return null;
  return { speaker: rider ? null : speaker, text: textOf(said) };
}
