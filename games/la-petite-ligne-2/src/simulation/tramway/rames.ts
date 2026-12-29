/**
 * Où est chaque rame visible à une heure donnée: fonction pure de l'heure et des fiches, comme les
 * trains des événements (`monde/trains.ts`, dont elle reprend la pose sur la voie). L'hôte et
 * l'invité voient la même rame au même endroit; rien n'est transmis ni sauvegardé.
 *
 * Une rame ne se voit qu'autour d'un arrêt dont le quai est sur la carte: elle arrive en freinant,
 * reste à quai, repart, à l'allure d'un tram de rue; entre deux quartiers, elle est à l'horaire
 * seulement (03, section 3). Ces poses rejoignent celles des trains: obstacles, joueurs surpris
 * sur la voie, habitants qui attendent au bord valent pour elles sans code de plus.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { TramDepot, TramLineDef, TramQuay, TramStopDef } from '../../donnees/schemas/tramway';
import type { TramPause } from '../../etat/tramway';
import { poseOnTrack, project, trackOf, type TrainPose } from '../monde/trains';
import { departures, rameRank, visitsAt, type TripCall, type Visit } from './horaires';
import { TRAMWAY } from './reglages';

export interface RamePose extends TrainPose {
  line: string;
  stop: string;
  visit: Visit;
  quay: TramQuay;
  /** Portières du quai: 0 fermées, 1 ouvertes. */
  open: number;
  /** Vitesse au sol (m/s). */
  speed: number;
  /** Mètres depuis (ou avant) l'arrêt. */
  run: number;
  /**
   * Son heure à elle: celle du jeu, ou plus tard quand une scène a figé l'horloge et qu'elle a fini son
   * mouvement (`rameTime`).
   */
  time: number;
  /** Elle n'attend pas l'horloge pour finir son mouvement: elle n'empêche personne de la figer. */
  ownClock: true;
  /** À quai: secondes avant le départ (`Infinity` en marche). */
  leavesIn: number;
}

/** Durée (s) pour faire `distance` en partant de l'arrêt: accélérer, puis tenir l'allure. */
export function runSeconds(distance: number, cruise: number, accel: number): number {
  const ramp = (cruise * cruise) / (2 * accel);
  return distance <= ramp
    ? Math.sqrt((2 * distance) / accel)
    : cruise / accel + (distance - ramp) / cruise;
}

/** Mètres faits `seconds` secondes après l'arrêt. */
export function runDistance(seconds: number, cruise: number, accel: number): number {
  const ramp = cruise / accel;
  if (seconds <= ramp) return (accel * seconds * seconds) / 2;
  return (cruise * cruise) / (2 * accel) + (seconds - ramp) * cruise;
}

interface Stretch {
  readonly distance: number;
  readonly cruise: number;
  /** Minutes de jeu que dure le parcours. */
  readonly minutes: number;
}

/** Secondes réelles d'une minute de jeu. */
export function secondsPerMinute(content: Content): number {
  return content.settings.clock.secondsPerHour / 60;
}

/**
 * La halle de la rame de ce séjour, `null` si le quai n'a pas de dépôt: celle où elle dort la nuit;
 * dans la journée, entre deux courses, la première, la plus proche: elle en ressort sans couper la
 * route à la rame qui vient de partir.
 */
export function depotOf(line: TramLineDef, quay: TramQuay, visit: Visit): TramDepot | null {
  const call = visit.leaving ?? visit.arriving;
  if (quay.depot === null) return null;
  const rank = call === null ? 0 : rameRank(line, call);
  const out = visit.to === 'depot' ? 1 : -1;
  const again =
    call !== null &&
    departures(call.service).some(
      (departure) =>
        (departure - call.departure) * out > 0 &&
        rameRank(line, { service: call.service, departure }) === rank,
    );
  if (again) return quay.depot[0] ?? null;
  return quay.depot.find((hall) => hall.rames?.includes(rank) ?? true) ?? null;
}

function stretch(
  line: TramLineDef,
  quay: TramQuay,
  depot: TramDepot | null,
  side: 'in' | 'out',
  spm: number,
): Stretch {
  const distance = depot === null ? (side === 'in' ? quay.approach : quay.exit) : depot.run;
  const cruise = depot === null ? line.speed.cruise : line.speed.depot;
  return { distance, cruise, minutes: runSeconds(distance, cruise, line.speed.accel) / spm };
}

/** Minutes pendant lesquelles cette rame se voit avant d'être à quai, puis après son départ. */
export function visibleAround(
  line: TramLineDef,
  quay: TramQuay,
  visit: Visit,
  spm: number,
): { readonly before: number; readonly after: number } {
  const hall = depotOf(line, quay, visit);
  return {
    before: stretch(line, quay, visit.from === 'depot' ? hall : null, 'in', spm).minutes,
    after: stretch(line, quay, visit.to === 'depot' ? hall : null, 'out', spm).minutes,
  };
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

/** Ouverture des portières (0 à 1) d'une rame à quai à l'heure `minutes`. */
export function doorsOf(visit: Visit, minutes: number): number {
  const { openAfter, closeBefore, moveMinutes } = TRAMWAY.doors;
  return Math.min(
    clamp01((minutes - visit.arrive - openAfter) / moveMinutes),
    clamp01((visit.depart - closeBefore - minutes) / moveMinutes),
  );
}

/** Pose la rame de ce séjour à l'heure `minutes`; faux si elle n'est pas en vue. */
export function poseRame(
  place: PlaceContent,
  line: TramLineDef,
  stop: TramStopDef,
  quay: TramQuay,
  visit: Visit,
  minutes: number,
  spm: number,
  out: RamePose,
): boolean {
  const arriving = minutes < visit.arrive;
  const leaving = minutes >= visit.depart;
  const way = arriving ? visit.from : visit.to;
  const depot = way === 'depot' ? depotOf(line, quay, visit) : null;
  const leg = stretch(line, quay, depot, arriving ? 'in' : 'out', spm);
  const since = arriving ? visit.arrive - minutes : leaving ? minutes - visit.depart : 0;
  if (since > leg.minutes) return false;
  const trackId =
    depot === null || !(arriving || leaving) ? quay.track : `${quay.track}+${depot.track}`;
  const track = trackOf(place, trackId);
  const point = place.map.points[quay.align.point];
  if (track === null || point === undefined) return false;
  // Le sens où elle regarde: celui de son arrivée en ligne (+1: vers la fin de la voie).
  const facing: 1 | -1 = quay.comesFrom === 'start' ? 1 : -1;
  const outward: 1 | -1 = quay.leavesTo === 'end' ? 1 : -1;
  const run = runDistance(since * spm, leg.cruise, line.speed.accel);
  let length = 0;
  let toAligned = 0;
  line.consist.forEach((car, i) => {
    const lead = car.reversed === true ? car.back : car.front;
    if (i === quay.align.vehicle) toAligned = length + lead;
    length += car.front + car.back;
  });
  const base = trackOf(place, quay.track);
  if (base === null) return false;
  const stopHead = project(base, point.x, point.y) + facing * quay.align.shift + facing * toAligned;
  // Le dépôt est en aval: elle y rentre tête la première, et en ressort à reculons.
  const direction = depot !== null ? facing : arriving ? -facing : outward;
  const head = stopHead + direction * run;
  const goal = leaving ? stopHead + direction * leg.distance : stopHead;
  const tail = facing * length;
  out.event = `tram-${line.id}-${stop.id}`;
  out.phase = arriving ? 'arriving' : leaving ? 'leaving' : 'stopped';
  out.moving = arriving || leaving;
  out.head = head;
  out.track = trackId;
  out.reachFrom = Math.min(head, head - tail, goal, goal - tail);
  out.reachTo = Math.max(head, head - tail, goal, goal - tail);
  out.line = line.id;
  out.stop = stop.id;
  out.visit = visit;
  out.quay = quay;
  out.run = run;
  out.speed = out.moving ? Math.min(leg.cruise, line.speed.accel * since * spm) : 0;
  out.leavesIn = out.moving ? Infinity : (visit.depart - minutes) * spm;
  out.open = out.moving ? 0 : doorsOf(visit, minutes);
  out.vehicles.length = line.consist.length;
  let behind = 0;
  line.consist.forEach((car, i) => {
    const center = head - facing * (behind + (car.reversed === true ? car.back : car.front));
    behind += car.front + car.back;
    const pose = (out.vehicles[i] ??= { model: '', x: 0, y: 0, yaw: 0, front: 0, back: 0 });
    pose.model = car.model;
    pose.front = car.front;
    pose.back = car.back;
    poseOnTrack(track, center, facing, car.reversed === true, pose);
  });
  return true;
}

/** Une rame vide, à remplir par `poseRame`. */
export function freshRame(quay: TramQuay, visit: Visit): RamePose {
  return {
    event: '',
    phase: 'stopped',
    moving: false,
    head: 0,
    track: '',
    reachFrom: 0,
    reachTo: 0,
    vehicles: [],
    line: '',
    stop: '',
    visit,
    quay,
    open: 0,
    speed: 0,
    run: 0,
    leavesIn: Infinity,
    time: 0,
    ownClock: true,
  };
}

/** Chaque quai ouvert du lieu, avec sa ligne. */
export function eachQuay(
  content: Content,
  placeId: string,
  visit: (line: TramLineDef, stop: TramStopDef, quay: TramQuay) => void,
): void {
  const network = content.time.trams[placeId];
  if (network === undefined) return;
  for (const id in network.stops) {
    const stop = network.stops[id];
    for (const quay of stop?.platform?.quays ?? []) {
      const line = network.lines[quay.line];
      if (stop !== undefined && line !== undefined) visit(line, stop, quay);
    }
  }
}

const windows = new WeakMap<TramQuay, number>();

/** Minutes où une rame peut se voir à ce quai avant ou après son séjour, au plus long. */
function windowOf(line: TramLineDef, quay: TramQuay, spm: number): number {
  let window = windows.get(quay);
  if (window === undefined) {
    window = Math.max(
      ...[null, ...(quay.depot ?? [])].flatMap((hall) => [
        stretch(line, quay, hall, 'in', spm).minutes,
        stretch(line, quay, hall, 'out', spm).minutes,
      ]),
    );
    windows.set(quay, window);
  }
  return window;
}

/** Où en est ce séjour quand une scène fige l'horloge à `at`: la minute où sa rame n'a plus rien à finir. */
function restOf(line: TramLineDef, quay: TramQuay, visit: Visit, at: number, spm: number): number {
  const { before, after } = visibleAround(line, quay, visit, spm);
  // Pas encore en vue: elle n'entre pas. Partie: elle s'en va jusqu'au bout.
  if (at < visit.arrive - before) return at;
  if (at >= visit.depart) return visit.depart + after + 0.01;
  // À quai, portes ouvertes: elle ne part pas, elle attend l'heure.
  const { openAfter, closeBefore, moveMinutes } = TRAMWAY.doors;
  const open = Math.min(
    visit.arrive + openAfter + moveMinutes,
    visit.depart - closeBefore - moveMinutes,
  );
  return Math.max(at, open);
}

/**
 * L'heure d'une rame quand des scènes ont figé l'horloge: elle roule pendant la scène, et garde cette
 * avance quand l'heure reprend, à son allure, jusqu'au bout de son mouvement; là, elle attend que l'heure
 * la rattrape. Jamais en retard sur l'horloge, donc l'horaire affiché reste vrai.
 */
export function rameTime(
  line: TramLineDef,
  quay: TramQuay,
  visit: Visit,
  minutes: number,
  spm: number,
  pauses: readonly TramPause[],
): number {
  // D'une scène à la suivante: à `from`, son heure était `time`, et `rest` borne son mouvement.
  let from = 0;
  let time = 0;
  let rest = 0;
  const hour = (at: number): number => Math.max(at, Math.min(time + at - from, rest));
  for (const { at, ran } of pauses) {
    if (minutes < at) continue;
    const reached = hour(at);
    rest = restOf(line, quay, visit, reached, spm);
    time = Math.min(reached + ran, rest);
    from = at;
  }
  return hour(minutes);
}

/**
 * L'avance (minutes de jeu) des rames que des scènes ont surprises en route: une durée, pas une heure.
 * Nulle hors d'une scène, elle grandit pendant qu'elles roulent sans l'horloge, et retombe à zéro d'un
 * coup quand la dernière est rattrapée. Une rame entrée après la scène n'en a pas, une rame à quai en a
 * moins: l'heure d'une rame en particulier est `RamePose.time`. Lissée à l'écran: `TramLayer.shownLead`.
 */
export function surprisedLead(minutes: number, pauses: readonly TramPause[] | undefined): number {
  return (pauses ?? []).reduce((lead, { at, ran }) => (minutes >= at ? lead + ran : lead), 0);
}

/** Passe les séjours qu'une scène figée à l'une de ces minutes a pu surprendre en route. */
function someVisit(
  content: Content,
  placeId: string,
  pauses: readonly TramPause[],
  test: (line: TramLineDef, quay: TramQuay, visit: Visit, spm: number) => boolean,
): boolean {
  const spm = secondsPerMinute(content);
  let found = false;
  eachQuay(content, placeId, (line, stop, quay) => {
    const window = windowOf(line, quay, spm);
    for (const visit of found ? [] : visitsAt(line, stop.id))
      if (pauses.some(({ at }) => at >= visit.arrive - window && at <= visit.depart + window))
        found ||= test(line, quay, visit, spm);
  });
  return found;
}

/** Une rame a-t-elle encore un mouvement à finir, l'horloge figée à la dernière de ces pauses ? */
export function pauseRuns(
  content: Content,
  placeId: string,
  pauses: readonly TramPause[],
): boolean {
  const last = pauses.at(-1);
  if (last === undefined) return false;
  return someVisit(content, placeId, pauses, (line, quay, visit, spm) => {
    const time = rameTime(line, quay, visit, last.at, spm, pauses);
    return time < restOf(line, quay, visit, time, spm);
  });
}

/** Une rame est-elle encore en avance sur l'heure `minutes` ? Sinon, ces pauses sont du passé. */
export function rameAhead(
  content: Content,
  placeId: string,
  minutes: number,
  pauses: readonly TramPause[],
): boolean {
  return someVisit(
    content,
    placeId,
    pauses,
    (line, quay, visit, spm) => rameTime(line, quay, visit, minutes, spm, pauses) > minutes,
  );
}

/** Les rames en vue du lieu à l'heure `minutes`, écrites dans `pool` (réutilisé); rend leur nombre. */
export function ramePoses(
  content: Content,
  placeId: string,
  minutes: number,
  pool: RamePose[],
  pauses: readonly TramPause[] = [],
): number {
  const place = content.places[placeId];
  if (place === undefined || content.time.trams[placeId] === undefined) return 0;
  const spm = secondsPerMinute(content);
  let count = 0;
  eachQuay(content, placeId, (line, stop, quay) => {
    const window = windowOf(line, quay, spm);
    for (const visit of visitsAt(line, stop.id)) {
      if (visit.arrive - window > minutes) break;
      if (visit.depart + window < minutes) continue;
      const out = (pool[count] ??= freshRame(quay, visit));
      const time =
        pauses.length === 0 ? minutes : rameTime(line, quay, visit, minutes, spm, pauses);
      if (!poseRame(place, line, stop, quay, visit, time, spm, out)) continue;
      out.time = time;
      if (!out.moving) out.leavesIn = (visit.depart - minutes) * spm;
      count += 1;
    }
  });
  return count;
}

/** Cette rame fait-elle cette course (elle y arrive, ou en repart) ? */
export function serves(call: TripCall | null, service: string, departure: number): boolean {
  return call !== null && call.service.id === service && call.departure === departure;
}

/**
 * Parmi `rames`, celle de cette course. Une rame longue à s'éloigner se voit encore à un arrêt
 * quand elle est déjà à quai au suivant: celle qui arrive ou attend l'emporte.
 */
export function rameOfTrip(
  rames: readonly RamePose[],
  trip: { readonly line: string; readonly service: string; readonly departure: number },
): RamePose | null {
  let gone: RamePose | null = null;
  for (const rame of rames) {
    const { arriving, leaving } = rame.visit;
    if (
      rame.line !== trip.line ||
      (!serves(arriving, trip.service, trip.departure) &&
        !serves(leaving, trip.service, trip.departure))
    )
      continue;
    if (rame.phase !== 'leaving') return rame;
    gone ??= rame;
  }
  return gone;
}

/** Une portière du quai: au bord de la marche, à `side` m de l'axe de la voie. */
export interface DoorSpot {
  x: number;
  y: number;
  /** Vers le quai (vecteur unité). */
  nx: number;
  ny: number;
}

/** Présente chaque portière du côté du quai, à `side` m de l'axe. */
export function eachDoor(
  line: TramLineDef,
  rame: RamePose,
  side: number,
  visit: (door: DoorSpot, index: number) => void,
): void {
  let index = 0;
  rame.vehicles.forEach((pose, i) => {
    const car = line.consist[i];
    if (car === undefined) return;
    // Une caisse retournée bout pour bout montre son autre flanc au quai.
    const left = (rame.quay.doors === 'left') !== (car.reversed === true);
    const sin = Math.sin(pose.yaw);
    const cos = Math.cos(pose.yaw);
    const nx = left ? cos : -cos;
    const ny = left ? -sin : sin;
    for (const along of car.doors) {
      visit(
        { x: pose.x + sin * along + nx * side, y: pose.y + cos * along + ny * side, nx, ny },
        index,
      );
      index += 1;
    }
  });
}
