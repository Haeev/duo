/**
 * L'horaire: où chaque véhicule serait si rien ne le gênait, fonction pure du temps. Le temps `t`
 * est celui de l'horloge du jeu, compté en secondes réelles.
 */
import type { TrafficCarDef, TrafficDef, TrafficTourDef } from '../../donnees/schemas/circulation';
import { MINUTES_PER_DAY } from '../noyau/constantes';
import { TRAFFIC, type TrafficSettings } from './reglages';
import { pointAt, tracePath, type TrafficPath, type TrafficPose } from './trace';

/** Un morceau du cycle: il roule de `s0` à `s1`, ou s'arrête (`s0 === s1`). Secondes et mètres. */
interface Leg {
  readonly from: number;
  readonly to: number;
  readonly s0: number;
  readonly s1: number;
}

interface Spot {
  readonly s: number;
  readonly aside: number;
}

export interface TrafficTour {
  readonly id: string;
  readonly def: TrafficTourDef;
  readonly car: TrafficCarDef;
  readonly path: TrafficPath;
  readonly legs: readonly Leg[];
  readonly stops: readonly Spot[];
}

export interface TrafficCar {
  readonly id: string;
  readonly tour: TrafficTour;
  /** Rang dans le tour: il roule quand l'heure en demande plus que ce rang. */
  readonly rank: number;
  readonly phase: number;
  readonly rest: Spot;
  /** Moment du cycle où il passe devant sa place (s). */
  readonly restAt: number;
}

export interface TrafficPlan {
  readonly cycle: number;
  readonly secondsPerMinute: number;
  readonly cars: readonly TrafficCar[];
  readonly settings: TrafficSettings;
}

/** Ce que fait un véhicule à un moment: sa place sur le tour, son retrait, et s'il roule. */
export interface TrafficMoment {
  s: number;
  aside: number;
  /** Mètres de retrait gagnés par mètre de route: il braque d'autant. */
  slope: number;
  moving: boolean;
  /** Arrêté: depuis combien de temps, et encore pour combien (s); à sa place hors service: sans fin. */
  since: number;
  left: number;
}

const wrap = (value: number, size: number): number => ((value % size) + size) % size;

function spotOf(
  path: TrafficPath,
  spot: { readonly corner: number; readonly shift: number; readonly aside?: number },
  where: string,
): Spot {
  const mark = path.marks[spot.corner];
  if (mark === undefined) throw new Error(`${where}: carrefour ${String(spot.corner)} absent`);
  return { s: wrap(mark + spot.shift, path.length), aside: spot.aside ?? 0 };
}

function legsOf(
  id: string,
  def: TrafficTourDef,
  car: TrafficCarDef,
  path: TrafficPath,
  stops: readonly Spot[],
  cycle: number,
): Leg[] {
  const idle = cycle - path.length / car.speed;
  if (idle <= 0)
    throw new Error(`tours.${id}: ${path.length.toFixed(0)} m ne tiennent pas dans le cycle`);
  const total = def.stops.reduce((sum, stop) => sum + stop.share, 0);
  const order = stops
    .map((stop, i) => ({ s: stop.s, wait: (idle * (def.stops[i]?.share ?? 0)) / total }))
    .sort((a, b) => a.s - b.s);
  const legs: Leg[] = [];
  let s = 0;
  let t = 0;
  for (const stop of order) {
    const arrival = t + (stop.s - s) / car.speed;
    legs.push({ from: t, to: arrival, s0: s, s1: stop.s });
    legs.push({ from: arrival, to: arrival + stop.wait, s0: stop.s, s1: stop.s });
    t = arrival + stop.wait;
    s = stop.s;
  }
  legs.push({ from: t, to: cycle, s0: s, s1: path.length });
  return legs;
}

/** Prépare les tours et les véhicules; lève une erreur sur un tour impossible. */
export function prepareTraffic(
  def: TrafficDef,
  secondsPerHour: number,
  settings: TrafficSettings = TRAFFIC,
): TrafficPlan {
  const cars: TrafficCar[] = [];
  for (const [id, tourDef] of Object.entries(def.tours)) {
    const car = def.cars[tourDef.car];
    if (car === undefined)
      throw new Error(`tours.${id}: véhicule « ${tourDef.car} » absent de cars`);
    const path = tracePath(tourDef, settings.step);
    const stops = tourDef.stops.map((stop) => spotOf(path, stop, `tours.${id}`));
    const legs = legsOf(id, tourDef, car, path, stops, def.cycle);
    const tour: TrafficTour = { id, def: tourDef, car, path, legs, stops };
    const count = tourDef.rests.length;
    tourDef.rests.forEach((restDef, rank) => {
      const rest = spotOf(path, restDef, `tours.${id}`);
      const leg = legs.find((l) => l.s1 > l.s0 && rest.s >= l.s0 && rest.s < l.s1);
      const restAt = leg === undefined ? 0 : leg.from + (rest.s - leg.s0) / car.speed;
      const phase = tourDef.start + (rank * def.cycle) / count;
      cars.push({ id: `${id}-${String(rank)}`, tour, rank, phase, rest, restAt });
    });
  }
  return { cycle: def.cycle, secondsPerMinute: secondsPerHour / 60, cars, settings };
}

/** Roule-t-il, au service pris à l'instant `t` ? */
function onDuty(plan: TrafficPlan, car: TrafficCar, t: number): boolean {
  const minute = wrap(t / plan.secondsPerMinute, MINUTES_PER_DAY);
  const { hours } = car.tour.def;
  let wanted = hours[hours.length - 1]?.cars ?? 0;
  for (const hour of hours) if (minute >= hour.minute) wanted = hour.cars;
  return wanted > car.rank;
}

/** Retrait dû à un endroit où l'on se range: entier sur place, nul à `reach` mètres. */
function pull(gap: number, aside: number, reach: number): number {
  const k = Math.max(0, 1 - Math.abs(gap) / reach);
  return aside * k * k * (3 - 2 * k);
}

/** De combien ce retrait change par mètre de route. */
function pullSlope(gap: number, aside: number, reach: number): number {
  const k = Math.max(0, 1 - Math.abs(gap) / reach);
  return (-Math.sign(gap) * aside * 6 * k * (1 - k)) / reach;
}

/** Écart le long du tour, au plus court (m, signé). */
function gapOnPath(from: number, to: number, length: number): number {
  return wrap(to - from + length / 2, length) - length / 2;
}

/** Le retrait que demandent les arrêts du tour à cet endroit: ils s'ajoutent, donc sans à-coup. */
function stopsPull(tour: TrafficTour, s: number, reach: number): { aside: number; slope: number } {
  let aside = 0;
  let slope = 0;
  for (const stop of tour.stops) {
    const gap = gapOnPath(stop.s, s, tour.path.length);
    aside += pull(gap, stop.aside, reach);
    slope += pullSlope(gap, stop.aside, reach);
  }
  return { aside, slope };
}

/**
 * Ce que ferait le véhicule à l'instant `t` de son propre temps. Son service se décide quand il
 * passe devant sa place: il ne naît ni ne disparaît, il en part ou il y reste.
 */
export function momentAt(plan: TrafficPlan, car: TrafficCar, t: number, out: TrafficMoment): void {
  const { path, legs } = car.tour;
  const u = wrap(t + car.phase, plan.cycle);
  const sinceRest = wrap(u - car.restAt, plan.cycle);
  const passed = t - sinceRest;
  if (!onDuty(plan, car, passed)) {
    out.s = car.rest.s;
    out.aside = car.rest.aside;
    out.slope = 0;
    out.moving = false;
    out.since = Number.POSITIVE_INFINITY;
    out.left = Number.POSITIVE_INFINITY;
    return;
  }
  const leg = legs.find((l) => u >= l.from && u < l.to) ?? legs[legs.length - 1];
  if (leg === undefined) throw new Error('tour sans horaire');
  out.moving = leg.s1 > leg.s0;
  out.s = out.moving ? leg.s0 + (u - leg.from) * car.tour.car.speed : leg.s0;
  out.since = u - leg.from;
  out.left = leg.to - u;
  const reach = plan.settings.pullOver * car.tour.car.length;
  const shift = stopsPull(car.tour, out.s, reach);
  let { aside, slope } = shift;
  // Il quitte sa place, ou il y rentre parce que son service finit.
  const gap = gapOnPath(car.rest.s, out.s, path.length);
  const leaving = sinceRest < plan.cycle / 2 && !onDuty(plan, car, passed - plan.cycle);
  const entering = sinceRest >= plan.cycle / 2 && !onDuty(plan, car, passed + plan.cycle);
  if (leaving || entering) {
    // Le reste du chemin jusqu'à sa place, une fois compté le retrait d'un arrêt voisin.
    const own = car.rest.aside - stopsPull(car.tour, car.rest.s, reach).aside;
    aside += pull(gap, own, reach);
    slope += pullSlope(gap, own, reach);
  }
  out.aside = aside;
  out.slope = slope;
}

/** Où il est et dans quel sens, pour un moment donné. */
export function poseOf(car: TrafficCar, moment: Readonly<TrafficMoment>, out: TrafficPose): void {
  pointAt(car.tour.path, moment.s, moment.aside, out);
  if (moment.slope === 0) return;
  const { ux, uy } = out;
  const d = Math.hypot(1, moment.slope);
  out.ux = (ux - uy * moment.slope) / d;
  out.uy = (uy + ux * moment.slope) / d;
}

export function freshMoment(): TrafficMoment {
  return { s: 0, aside: 0, slope: 0, moving: false, since: 0, left: 0 };
}

export function freshPose(): TrafficPose {
  return { x: 0, y: 0, ux: 1, uy: 0 };
}
