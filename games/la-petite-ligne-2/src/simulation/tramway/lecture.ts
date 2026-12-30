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
  TramLineDef,
  TramServiceDef,
  TramStopDef,
} from '../../donnees/schemas/tramway';
import type { StepCondition } from '../../donnees/schemas/quete';
import type { SceneDef } from '../../donnees/schemas/scene';
import type { DeepReadonly } from '../../etat/monde';
import type { TramRide } from '../../etat/tramway';
import type { Look } from '../briques/types';
import { ramesNow } from '../monde/trains';
import { MINUTES_PER_DAY } from '../noyau/constantes';
import { evaluateAll } from '../regles/conditions';
import { evaluateStepAll } from '../quetes/conditions';
import { activeSteps } from '../quetes/moteur';
import { sceneSeenOn } from '../quetes/faits';
import { inWindow } from '../scenes/attente';
import {
  callTime,
  departures,
  hourBands,
  nextBoarding,
  nextPassageAt,
  passagesAt,
  type HourBand,
} from './horaires';
import { doorRefusal } from '../lieux/portes';
import { doorChain } from '../lieux/traversee';
import { stopOpen } from './liaisons';
import { minutesUntil } from '../rue/lecture';
import { inTheDark } from '../voyage/noir';
import { playerFactKey, recall } from '../regles/memoire';
import { rideOf, sameRide } from './places';
import { rameOfTrip, secondsPerMinute, visibleAround } from './rames';
import { TRAMWAY } from './reglages';

export { stopOpen };
export { crewOf, rideLine, type RideLine } from './paroles';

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
    // À l'arrêt aussi, la durée du tronçon qui finit: la ville du voyage reste la même.
    const lasts = stopping - from;
    if (elapsed >= stopping) return view('stopped', rank, 1, lasts);
    return view('rolling', rank, (elapsed - from) / lasts, lasts);
  }
  return null;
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
  /** Pourquoi l'on n'y monte pas encore (la fiche); `null`: on y monte. */
  readonly closed: string | null;
  /** Prix d'un trajet (centimes), et s'il se paie d'un objet acheté d'avance. */
  readonly cents: number;
  readonly ticket: boolean;
  /** Le tour n'est qu'une promenade: ses minutes; `null`: il mène ailleurs. */
  readonly tour: number | null;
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
        closed: lineOpen(look, line) ? null : line.closed,
        cents: line.fare.cents,
        ticket: line.fare.ticket !== null,
        tour: promenade(network, service, rank)?.minutes ?? null,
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
  /**
   * `tomorrow`: le service du jour est fini, c'est la première rame du lendemain. `asleep`: il n'a
   * pas encore repris (la nuit, après minuit).
   */
  readonly lines: readonly {
    readonly name: string;
    readonly at: number;
    readonly tomorrow?: true;
    readonly asleep?: true;
  }[];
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
    const [first] = passagesAt(line, stop.id);
    if (next !== null) {
      const night = next === first && next.at - look.world.minutes > TRAMWAY.longestWait;
      return [{ name: line.name, at: next.at, ...(night ? { asleep: true as const } : {}) }];
    }
    return first === undefined ? [] : [{ name: line.name, at: first.at, tomorrow: true as const }];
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

/** Une rame où l'on monte est-elle à quai devant cet abri ? On n'y attend pas la suivante. */
export function shelterRame(look: Look, object: string): boolean {
  const network = networkOf(look);
  const place = look.content.places[look.world.common.place];
  if (network === null || place === undefined) return false;
  for (const stop of Object.values(network.stops)) {
    const shelter = stop.platform?.shelter;
    if (shelter?.object !== object) continue;
    // L'autre voyage: c'est son retour qu'on attend, pas cette rame.
    if (([0, 1] as const).some((p) => landingOf(look, p) !== null)) return false;
    const line = network.lines[shelter.line];
    if (line === undefined || !lineOpen(look, line)) return false;
    return ramesNow(look, place).some(
      (rame) =>
        rame.line === line.id &&
        rame.stop === stop.id &&
        rame.phase === 'stopped' &&
        rame.visit.leaving !== null &&
        rame.visit.depart - look.world.minutes > TRAMWAY.doors.closeBefore,
    );
  }
  return false;
}

/** Les deux joueurs sont dans la même rame: même course, ou l'un au terminus et l'autre qui en repart. */
export function sameRame(look: Look): boolean {
  const state = look.world.places[look.world.common.place];
  if (sameRide(state)) return true;
  const place = look.content.places[look.world.common.place];
  const [a, b] = [rideOf(state, 0), rideOf(state, 1)];
  if (place === undefined || a === null || b === null) return false;
  const rames = ramesNow(look, place);
  const mine = rameOfTrip(rames, a);
  return mine !== null && mine === rameOfTrip(rames, b);
}

/** Un tour qui ramène à son départ, faute d'autre arrêt ouvert: une promenade, et ses minutes. */
export function promenade(
  network: TramNetwork | null,
  service: TramServiceDef,
  rank: number,
): { readonly minutes: number; readonly stop: TramStopDef } | null {
  const ahead = service.calls.slice(rank + 1);
  const open = ahead.filter((call) => stopOpen(network?.stops[call.stop]));
  const home = service.calls[rank]?.stop;
  const [only] = open;
  const stop = network?.stops[home ?? ''];
  if (only === undefined || open.length > 1 || only.stop !== home || stop === undefined)
    return null;
  return {
    minutes: callTime(service, 0, service.calls.indexOf(only)) - callTime(service, 0, rank),
    stop,
  };
}

/**
 * Croise-t-on une rame sur l'ouvrage de ce tronçon ? Il faut qu'un autre service y passe (`crosses`),
 * et qu'il roule à cette heure: la nuit, la Rapide dort. Vaut pour tout le tronçon.
 */
export function meetsRame(
  network: TramNetwork,
  service: TramServiceDef,
  departure: number,
  rank: number,
): boolean {
  if (service.calls[rank]?.leg?.crosses !== true) return false;
  const [from, to] = [callTime(service, departure, rank - 1), callTime(service, departure, rank)];
  return Object.values(network.lines).some((line) =>
    line.services.some((other) => {
      if (other === service || !other.calls.some((call) => call.leg?.crosses === true))
        return false;
      const starts = departures(other);
      const [first, last] = [starts[0], starts.at(-1)];
      if (first === undefined || last === undefined) return false;
      return to > first && from < callTime(other, last, other.calls.length - 1);
    }),
  );
}

/** Un détail à voir par la vitre: l'arrêt vers lequel on roule, ce qu'il y a à voir, et qui l'a vu. */
export interface SightView {
  readonly line: string;
  readonly stop: TramStopDef;
  readonly text: string;
  readonly seen: readonly [boolean, boolean];
}

export function sightKey(stop: string, player: PlayerIndex): string {
  return playerFactKey(`${TRAMWAY.memory.sights}.${stop}`, player);
}

/** Les détails des lignes ouvertes, dans l'ordre du trajet. */
export function sightsOf(look: Look): SightView[] {
  const network = networkOf(look);
  if (network === null) return [];
  const out = new Map<string, SightView>();
  for (const line of Object.values(network.lines)) {
    if (!lineOpen(look, line)) continue;
    for (const call of line.services.flatMap((s) => s.calls)) {
      const stop = network.stops[call.stop];
      const sight = call.leg?.sight;
      if (stop === undefined || sight === undefined || out.has(stop.id)) continue;
      const by = (player: PlayerIndex): boolean =>
        recall(look.world, sightKey(stop.id, player)) !== null;
      out.set(stop.id, { line: line.id, stop, text: sight.text, seen: [by(0), by(1)] });
    }
  }
  return [...out.values()];
}

/** Premier départ du matin à cet abri quand plus rien n'y passe avant longtemps; sinon `null`. */
export function shelterAsleep(look: Look, object: string): number | null {
  const network = networkOf(look);
  const at = shelterPassage(look, object);
  if (network === null || at === null) return null;
  if (minutesUntil(look.world.minutes, at) <= TRAMWAY.longestWait) return null;
  for (const stop of Object.values(network.stops)) {
    const shelter = stop.platform?.shelter;
    const line = network.lines[shelter?.line ?? ''];
    if (shelter?.object === object && line !== undefined)
      return passagesAt(line, stop.id)[0]?.at ?? null;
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

/** Une scène qui attend, là où est ce joueur, que l'autre descende du tram. */
export interface SceneKept {
  readonly scene: string;
  /** Une étape ouverte l'attend (`advancesStep`); faux: un moment à deux, et l'histoire avance sans lui. */
  readonly needed: boolean;
  /** Elle demande les deux sur place: elle ne part que quand l'autre a rejoint celui-ci. */
  readonly both: boolean;
  /** L'heure où l'autre descend du tram: celle où elle part, si elle n'en demande qu'un (`both`). */
  readonly at: number;
  /** Ce que dit une porte d'ici fermée à cette heure-là; `null`: tout est ouvert. */
  readonly shut: string | null;
}

/** À `minutes`, une porte entre l'arrêt et ce joueur sera-t-elle fermée à l'autre ? Ce qu'elle dit. */
function shutAt(
  look: Look,
  player: PlayerIndex,
  other: PlayerIndex,
  minutes: number,
): string | null {
  const place = look.content.places[look.world.common.place];
  const from = groundOf(look, other);
  if (place === undefined || from === null) return null;
  const { x, y } = look.world.players[player].body;
  const then = { content: look.content, world: { ...look.world, minutes: minutes % DAY } };
  for (const hop of doorChain(place, from.x, from.y, x, y) ?? []) {
    const door = place.map.doors?.[hop.door];
    if (door !== undefined && doorRefusal(then, other, door) !== null) return door.says ?? '';
  }
  return null;
}

/** Une étape ouverte attend-elle cette scène: sa fin, ou un fait que ses effets écrivent ? */
function advancesStep({ content, world }: Look, scene: SceneDef): boolean {
  const effects = scene.beats.flatMap((beat) => (beat.do === 'effects' ? beat.effects : []));
  const waitsFor = (c: StepCondition): boolean => {
    if (c.type === 'all' || c.type === 'any') return c.conditions.some(waitsFor);
    if (c.type === 'scene_seen') return c.scene === scene.id;
    return (
      c.type === 'remembered' &&
      effects.some(
        (e) =>
          e.type === 'remember' &&
          e.key === c.key &&
          (c.equals === undefined || e.value === c.equals),
      )
    );
  };
  return Object.values(content.places[world.common.place]?.quests ?? {}).some((line) => {
    const state = world.progress.quests[line.id];
    if (state === undefined || state.done) return false;
    return activeSteps(line, state.passed ?? []).some((step) => step.done.some(waitsFor));
  });
}

/**
 * La scène de ce lieu que ce joueur, à pied, déclencherait ici si l'autre n'était pas en tram: elle
 * attend son retour (`scenes/lecteur.ts`), et rien d'autre ne le dit. `at`: l'heure de ce retour.
 */
export function sceneKept(look: Look, player: PlayerIndex): SceneKept | null {
  const { content, world } = look;
  const id = world.common.place;
  const other: PlayerIndex = player === 0 ? 1 : 0;
  if (rideOf(world.places[id], other) === null || rideOf(world.places[id], player) !== null)
    return null;
  const back = landingOf(look, other);
  if (back === null) return null;
  const { story } = world.common;
  const scenes = content.places[id]?.scenes ?? {};
  // Un moment facultatif rangé attend, lui aussi, que les deux reviennent.
  const shelved = (story?.paused ?? []).filter((run) => scenes[run.id]?.optional !== true);
  const begun = [story?.scene, ...shelved].map((run) => run?.id);
  for (const def of Object.values(scenes)) {
    const { id: scene, trigger, together } = def;
    if (!trigger?.when.some((c) => c.type === 'reach')) continue;
    if (begun.includes(scene)) continue;
    const seen = sceneSeenOn(world, id, scene);
    if (trigger.repeat === 'once' ? seen !== null : seen === world.common.day) continue;
    if (trigger.at !== null && !inWindow(world.minutes, trigger.at)) continue;
    // Un rendez-vous à deux: lui y est déjà, l'autre y manque.
    const when = trigger.when.map((c) => (c.type === 'reach' ? { ...c, who: 'one' as const } : c));
    if (evaluateStepAll({ world, content, actor: player }, when))
      return {
        scene,
        needed: advancesStep(look, def),
        both: together || trigger.when.some((c) => c.type === 'reach' && c.who === 'both'),
        at: back.at,
        shut: shutAt(look, player, other, back.at),
      };
  }
  return null;
}

/**
 * Ce qu'il manque à ce joueur pour que l'heure file, l'autre le voulant: son image, s'il est au noir et ses
 * touches coupées (`dark`), son appui (`press`), sa rame qui roule (`roll`), un arrêt trop proche à passer
 * (`near`), ou attendre sous un abri (`shelter`); `null`: rien. Les deux écrans le lisent ici.
 */
export type HurryNeed = 'dark' | 'press' | 'roll' | 'near' | 'shelter';
export function hurryNeed(look: Look, player: PlayerIndex): HurryNeed | null {
  const need = hurryLack(look, player);
  return need !== null && inTheDark(look.world, player) ? 'dark' : need;
}

function hurryLack(look: Look, player: PlayerIndex): HurryNeed | null {
  const now = rideNow(look, player);
  if (now !== null) {
    if (now.ride.hurry) return null;
    const { ride, view } = now;
    if (view.phase !== 'rolling') return 'roll';
    return hurryLeft(look, ride, view) > 0 ? 'press' : 'near';
  }
  const objects = look.world.places[look.world.common.place]?.objects ?? {};
  for (const id in objects) if ((objects[id]?.wait?.[player] ?? null) !== null) return null;
  return 'shelter';
}

/**
 * Minutes que l'heure peut encore sauter avant le prochain arrêt, ouvert ou non: là, le vœu se redemande.
 * On garde l'entrée en gare: la rame arrive à l'écran, comme pour qui est à quai. Négatif: trop tard.
 */
export function hurryLeft(look: Look, ride: DeepReadonly<TramRide>, view: RideView): number {
  const { calls } = view.service;
  const { rank } = view;
  const quay = networkOf(look)?.stops[calls[rank]?.stop ?? '']?.platform?.quays.find(
    (q) => q.line === ride.line,
  );
  const legs = calls.slice(0, rank + 1).reduce((sum, call) => sum + (call.leg?.minutes ?? 0), 0);
  const start = absoluteMinutes(look.content, ride.day, ride.departure);
  const now = absoluteMinutes(look.content, look.world.common.day, look.world.minutes);
  const seen =
    quay === undefined
      ? 0
      : visibleAround(
          view.line,
          quay,
          { arrive: 0, depart: 0, arriving: null, leaving: null, from: 'line', to: 'line' },
          secondsPerMinute(look.content),
        ).before;
  const dwell = rank === calls.length - 1 ? 0 : view.line.dwell;
  return start + legs - dwell - seen - TRAMWAY.hurryStop - now;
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
