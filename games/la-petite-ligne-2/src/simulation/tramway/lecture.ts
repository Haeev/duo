/**
 * Lectures pures du tramway: où en est le trajet d'un joueur, ce que montrent le panneau d'un
 * arrêt, l'Indicateur et le coup d'œil, la moitié d'énoncé d'un joueur. Les mêmes chez l'hôte,
 * chez l'invité et dans l'interface; toutes tirent leurs heures de `horaires.ts`.
 */
import type { Content } from '../../donnees/charger';
import type { TramNetwork } from '../../donnees/charger-temps';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type {
  RendezvousDef,
  TramCrew,
  TramLineDef,
  TramServiceDef,
  TramStopDef,
} from '../../donnees/schemas/tramway';
import type { DeepReadonly } from '../../etat/monde';
import type { TramRide } from '../../etat/tramway';
import type { Look } from '../briques/types';
import { calendarOf } from '../monde/calendrier';
import { ramesNow } from '../monde/trains';
import { MINUTES_PER_DAY } from '../noyau/constantes';
import { evaluateAll } from '../regles/conditions';
import {
  callTime,
  departures,
  hourBands,
  nextBoarding,
  nextPassageAt,
  passagesAt,
  type HourBand,
} from './horaires';
import { stopOpen } from './liaisons';
import { rideOf } from './places';
import { rameOfTrip } from './rames';
import { TRAMWAY } from './reglages';

export { stopOpen };

const DAY = MINUTES_PER_DAY;

export function networkOf(look: Look): TramNetwork | null {
  return look.content.time.trams[look.world.common.place] ?? null;
}

/** Minutes depuis l'aube du jour 0: une seule échelle, minuit et l'aube passés. */
export function absoluteMinutes(content: Content, day: number, minutes: number): number {
  const dawn = content.settings.clock.dayStart;
  return day * DAY + ((((minutes - dawn) % DAY) + DAY) % DAY);
}

export function lineOpen(look: Look, line: TramLineDef): boolean {
  return evaluateAll({ world: look.world, content: look.content, actor: null }, line.open);
}

/** Après l'arrêt de rang `rank`, y a-t-il un arrêt où descendre ? Sinon, on n'y monte pas. */
export function leadsSomewhere(
  network: TramNetwork | null,
  service: TramServiceDef,
  rank: number,
): boolean {
  return service.calls.slice(rank + 1).some((call) => stopOpen(network?.stops[call.stop]));
}

/** Où en est un trajet. */
export interface RideView {
  readonly line: TramLineDef;
  readonly service: TramServiceDef;
  /** `waiting`: à quai, avant le départ; `rolling`: entre deux arrêts; `stopped`: à l'arrêt `rank`. */
  readonly phase: 'waiting' | 'rolling' | 'stopped' | 'terminus';
  /** Rang de l'arrêt où l'on est, ou vers lequel on roule. */
  readonly rank: number;
  readonly stop: TramStopDef;
  /** Avancement du tronçon (0 à 1), et sa durée en minutes de jeu. */
  readonly progress: number;
  readonly minutes: number;
  /** Heure dite à cet arrêt (départ prévu à l'attente). */
  readonly at: number;
  /** Minutes de jeu depuis le départ de l'arrêt où il est monté (négatif: pas encore parti). */
  readonly since: number;
  /** Minutes de jeu après le terminus (négatif: avant). */
  readonly over: number;
}

export function rideView(look: Look, ride: DeepReadonly<TramRide>): RideView | null {
  const network = networkOf(look);
  const line = network?.lines[ride.line];
  const service = line?.services.find((s) => s.id === ride.service);
  if (network === null || line === undefined || service === undefined) return null;
  const { content, world } = look;
  const now = absoluteMinutes(content, world.common.day, world.minutes);
  const start = absoluteMinutes(content, ride.day, ride.departure);
  const last = service.calls.length - 1;
  const offset = (rank: number): number => callTime(service, 0, rank);
  const elapsed = now - start;
  const view = (
    phase: RideView['phase'],
    rank: number,
    progress: number,
    minutes: number,
  ): RideView | null => {
    const stop = network.stops[service.calls[rank]?.stop ?? ''];
    if (stop === undefined) return null;
    return {
      line,
      service,
      phase,
      rank,
      stop,
      progress,
      minutes,
      at: ride.departure + offset(rank),
      since: elapsed - offset(ride.from),
      over: elapsed - offset(last),
    };
  };
  if (elapsed < offset(ride.from)) return view('waiting', ride.from, 0, 0);
  if (elapsed >= offset(last)) return view('terminus', last, 1, 0);
  for (let rank = ride.from + 1; rank <= last; rank++) {
    const until = offset(rank);
    if (elapsed >= until) continue;
    const from = offset(rank - 1);
    const stopping = rank === last ? until : until - line.dwell;
    if (elapsed >= stopping) return view('stopped', rank, 1, 0);
    return view('rolling', rank, (elapsed - from) / (stopping - from), stopping - from);
  }
  return null;
}

/** Celle qui conduit à cette heure. */
export function crewAt(line: TramLineDef, minutes: number): TramCrew | null {
  return line.crew.find((c) => minutes >= c.from && minutes < c.to) ?? line.crew[0] ?? null;
}

/** Une phrase du trajet, et qui la dit (`null`: un voyageur). */
export interface RideLine {
  readonly speaker: string | null;
  readonly text: string;
}

/**
 * Ce qui se dit à bord en ce moment: au départ la conductrice annonce, un voyageur glisse son mot,
 * elle reprend; à chaque course ses phrases (elles tournent avec le jour et l'heure de départ).
 */
export function rideLine(
  look: Look,
  ride: DeepReadonly<TramRide>,
  view: RideView,
): RideLine | null {
  const crew = crewAt(view.line, ride.departure);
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
  const own = crew.towards[view.stop.id] ?? [];
  const riders = view.service.calls[view.rank]?.leg?.riders ?? [];
  if (view.progress >= 0.4 && view.progress < 0.72 && riders.length > 0)
    return { speaker: null, text: riders[turn % riders.length] ?? '' };
  const index = turn * 2 + (view.progress < 0.4 ? 0 : 1);
  return own.length === 0 ? null : say(own[index % own.length]);
}

/** Une ligne d'un panneau d'arrêt. */
export interface BoardLine {
  readonly line: string;
  readonly service: string;
  readonly name: string;
  readonly letter: string;
  readonly color: string;
  /** Les arrêts qui suivent, dans l'ordre: où elle va. */
  readonly towards: readonly string[];
  /** Les prochains départs (minutes du jour), le plus proche d'abord. */
  readonly next: readonly number[];
  readonly bands: readonly HourBand[];
  /** Lignes imprimées au bas (rames supprimées). */
  readonly notes: readonly string[];
  readonly open: boolean;
  /** Les arrêts qui suivent où l'on descend, quand ce n'est pas tous; `null`: partout. */
  readonly only: readonly string[] | null;
}

function landingsOnly(
  network: TramNetwork,
  service: TramServiceDef,
  rank: number,
): readonly string[] | null {
  const ahead = service.calls.slice(rank + 1).map((call) => network.stops[call.stop]);
  const open = ahead.filter((stop) => stopOpen(stop));
  return open.length === ahead.length ? null : open.flatMap((stop) => stop?.name ?? []);
}

/** L'horaire affiché à un arrêt: chaque service qui y passe. */
export function boardOf(look: Look, stopId: string, count = 3): BoardLine[] {
  const network = networkOf(look);
  if (network === null) return [];
  const out: BoardLine[] = [];
  for (const line of Object.values(network.lines))
    for (const service of line.services) {
      const times = passagesAt(line, stopId).filter((p) => p.call.service === service);
      const rank = times[0]?.call.rank;
      if (rank === undefined) continue;
      out.push({
        line: line.id,
        service: service.id,
        name: line.name,
        letter: line.letter,
        color: line.color,
        towards: service.calls
          .slice(rank + 1)
          .map((call) => network.stops[call.stop]?.name ?? call.stop),
        next: times
          .filter((p) => p.at > look.world.minutes)
          .slice(0, count)
          .map((p) => p.at),
        bands: hourBands(times.map((p) => p.at)),
        notes: service.cancelled.map((c) => c.note),
        open: lineOpen(look, line),
        only: landingsOnly(network, service, rank),
      });
    }
  return out;
}

/** Le coup d'œil: la prochaine rame de chaque ligne ouverte, à l'arrêt ouvert le plus proche. */
export interface NextTram {
  readonly stop: TramStopDef;
  readonly x: number;
  readonly y: number;
  readonly lines: readonly { readonly name: string; readonly at: number }[];
}

export function nextTram(look: Look, player: PlayerIndex): NextTram | null {
  const network = networkOf(look);
  const place = look.content.places[look.world.common.place];
  if (network === null || place === undefined) return null;
  const { x, y } = look.world.players[player].body;
  let best: { stop: TramStopDef; x: number; y: number; d: number } | null = null;
  for (const stop of Object.values(network.stops)) {
    if (!stopOpen(stop)) continue;
    const at = place.map.points[stop.platform?.point ?? ''];
    if (at === undefined) continue;
    const d = Math.hypot(at.x - x, at.y - y);
    if (best === null || d < best.d) best = { stop, x: at.x, y: at.y, d };
  }
  if (best === null) return null;
  const { stop } = best;
  const lines = Object.values(network.lines).flatMap((line) => {
    if (!lineOpen(look, line)) return [];
    const next = nextPassageAt(line, stop.id, look.world.minutes);
    return next === null ? [] : [{ name: line.name, at: next.at }];
  });
  return { stop, x: best.x, y: best.y, lines };
}

/** Heure où se présente la prochaine rame, pour qui attend sous cet abri; `null`: pas un abri d'arrêt. */
export function shelterPassage(look: Look, object: string): number | null {
  const network = networkOf(look);
  for (const stop of Object.values(network?.stops ?? {})) {
    const shelter = stop.platform?.shelter;
    if (shelter?.object !== object) continue;
    const line = network?.lines[shelter.line];
    const back = [0, 1].flatMap((p) => {
      const landing = landingOf(look, p as PlayerIndex);
      return landing?.stop.id === stop.id && landing.line === shelter.line ? [landing.at] : [];
    });
    // L'autre est à bord d'une rame qui revient ici: on attend la sienne, pas la première venue.
    if (back.length > 0) return Math.min(...back);
    return line === undefined ? null : nextBoarding(line, stop.id, look.world.minutes);
  }
  return null;
}

/** Où et quand ce voyageur pourra descendre; `null` s'il est à pied ou déjà à un arrêt ouvert. */
export function landingOf(
  look: Look,
  player: PlayerIndex,
): { readonly stop: TramStopDef; readonly line: string; readonly at: number } | null {
  const now = rideNow(look, player);
  const network = networkOf(look);
  if (now === null || network === null || now.view.phase === 'terminus') return null;
  const { ride, view } = now;
  const { calls } = view.service;
  for (
    let rank = view.phase === 'rolling' ? view.rank : view.rank + 1;
    rank < calls.length;
    rank++
  ) {
    const stop = network.stops[calls[rank]?.stop ?? ''];
    if (stop === undefined || !stopOpen(stop)) continue;
    const dwell = rank === calls.length - 1 ? 0 : view.line.dwell;
    return { stop, line: ride.line, at: callTime(view.service, ride.departure, rank) - dwell };
  }
  return null;
}

/**
 * Où se pose ce qui déborde des poches d'un voyageur: au point de l'arrêt où il descendra (celui où
 * il est, s'il est ouvert). Jamais là où son corps attend: hors de la rue. `null`: il est à pied.
 */
export function groundOf(
  look: Look,
  player: PlayerIndex,
): { readonly x: number; readonly y: number } | null {
  const now = rideNow(look, player);
  if (now === null) return null;
  const { view } = now;
  const stop =
    view.phase !== 'rolling' && stopOpen(view.stop) ? view.stop : landingOf(look, player)?.stop;
  const { map } = look.content.places[look.world.common.place] ?? {};
  return map?.points[stop?.platform?.point ?? ''] ?? null;
}

/** Ce voyageur est entre deux quartiers: sa rame n'est plus dans la rue, son corps n'est nulle part. */
export function awayOf(
  look: Look,
  player: PlayerIndex,
): {
  readonly x: number;
  readonly y: number;
  readonly at: number;
  readonly stop: TramStopDef;
} | null {
  const place = look.content.places[look.world.common.place];
  const ride = rideOf(look.world.places[look.world.common.place], player);
  if (place === undefined || ride === null) return null;
  if (rameOfTrip(ramesNow(look, place), ride) !== null) return null;
  const landing = landingOf(look, player);
  const point = place.map.points[landing?.stop.platform?.point ?? ''];
  return landing === null || point === undefined
    ? null
    : { x: point.x, y: point.y, at: landing.at, stop: landing.stop };
}

// ---- Rendez-vous

export function meetingKey(id: string): string {
  return `${TRAMWAY.memory.head}.${id}`;
}

/** Quelle moitié revient à ce joueur: fixée par la graine de la partie, jamais la même pour les deux. */
export function halfIndex(look: Look, def: RendezvousDef, player: PlayerIndex): 0 | 1 {
  let h = look.world.seed | 0;
  for (let i = 0; i < def.id.length; i++) h = (Math.imul(h, 31) + def.id.charCodeAt(i)) | 0;
  return ((((h >>> 0) % 2) + player) % 2) as 0 | 1;
}

/** Ce qu'un joueur a le droit de lire d'un rendez-vous: sa moitié, jamais les lieux ni l'heure. */
export interface MeetingView {
  readonly id: string;
  readonly title: string;
  readonly half: RendezvousDef['halves'][number];
  /** Jours avant qu'il se joue (0: aujourd'hui), et s'il a déjà été manqué. */
  readonly inDays: number;
  readonly late: boolean;
}

export function meetingsOf(look: Look, player: PlayerIndex): MeetingView[] {
  const network = networkOf(look);
  const place = look.world.places[look.world.common.place];
  if (network === null || place?.tramway === undefined) return [];
  const out: MeetingView[] = [];
  for (const [id, state] of Object.entries(place.tramway.meetings)) {
    const def = network.meetings[id];
    if (def === undefined) continue;
    out.push({
      id,
      title: def.title,
      half: def.halves[halfIndex(look, def, player)],
      inDays: Math.max(0, state.day - look.world.common.day),
      late: state.late,
    });
  }
  return out;
}

/** Le trajet de ce joueur, avec ce qu'on y montre. */
export function rideNow(
  look: Look,
  player: PlayerIndex,
): { readonly ride: DeepReadonly<TramRide>; readonly view: RideView } | null {
  const ride = rideOf(look.world.places[look.world.common.place], player);
  const view = ride === null ? null : rideView(look, ride);
  return ride === null || view === null ? null : { ride, view };
}

/** Tous les départs d'un service (tests, analyse). */
export { departures };
