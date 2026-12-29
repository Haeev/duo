/**
 * Contrôles d'une circulation avant de la livrer: ce que le schéma seul ne voit pas. Tout se vérifie
 * sur un cycle entier, à chaque palier d'heures, véhicules hors service compris.
 */
import type { TrafficDef } from '../../donnees/schemas/circulation';
import { clearance, touches, type TrafficPoint } from './file';
import { freshMoment, freshPose, momentAt, poseOf, prepareTraffic } from './horaire';
import type { TrafficCar, TrafficPlan } from './horaire';
import type { TrafficPose } from './trace';

/** Pas du contrôle (s). */
const EVERY = 0.5;

/** Une roue à cet endroit est-elle sur la chaussée ? Absent: pas de chaussée connue. */
export type OnRoad = (x: number, y: number) => boolean;

function wheels(pose: Readonly<TrafficPose>, length: number, width: number): TrafficPoint[] {
  const corners: TrafficPoint[] = [];
  for (const a of [-length / 2, length / 2])
    for (const b of [-width / 2, width / 2])
      corners.push({
        x: pose.x + pose.ux * a - pose.uy * b,
        y: pose.y + pose.uy * a + pose.ux * b,
      });
  return corners;
}

/** Arrêts et places de repos posés là où marchent des passants. */
function standsOnPaths(
  car: TrafficCar,
  footpaths: readonly TrafficPoint[],
  settings: TrafficPlan['settings'],
): string[] {
  const { tour } = car;
  const pose = freshPose();
  const moment = freshMoment();
  const taken = (spot: { readonly s: number; readonly aside: number }): boolean => {
    moment.s = spot.s;
    moment.aside = spot.aside;
    poseOf(car, moment, pose);
    return footpaths.some((p) => touches(pose, tour.car, p, settings.crossing.side));
  };
  const problems = taken(car.rest)
    ? [`${car.id}: sa place de repos est sur le chemin des passants`]
    : [];
  if (car.rank === 0)
    tour.stops.forEach((stop, i) => {
      if (taken(stop))
        problems.push(`tours.${tour.id}: arrêt ${String(i + 1)} sur un passage de piétons`);
    });
  return problems;
}

export function trafficProblems(
  def: TrafficDef,
  secondsPerHour: number,
  footpaths: readonly TrafficPoint[] = [],
  onRoad: OnRoad | null = null,
): string[] {
  let plan: TrafficPlan;
  try {
    plan = prepareTraffic(def, secondsPerHour);
  } catch (error) {
    return [error instanceof Error ? error.message : String(error)];
  }
  const problems = plan.cars.flatMap((car) => standsOnPaths(car, footpaths, plan.settings));
  const levels = new Set(Object.values(def.tours).flatMap((t) => t.hours.map((h) => h.minute)));
  const moment = freshMoment();
  const poses = plan.cars.map(freshPose);
  const near = new Map<string, number>();
  const off = new Set<string>();
  for (const minute of levels)
    // Le changement d'heure lui-même (on part, on rentre), puis un cycle entier après lui.
    for (let t = 0; t < 2 * plan.cycle; t += EVERY) {
      plan.cars.forEach((car, i) => {
        const pose = poses[i];
        if (pose === undefined) return;
        momentAt(plan, car, minute * plan.secondsPerMinute + t, moment);
        poseOf(car, moment, pose);
        const { length, width } = car.tour.car;
        if (onRoad !== null && wheels(pose, length, width).some((w) => !onRoad(w.x, w.y)))
          off.add(
            `${car.id}: une roue hors de la chaussée en (${pose.x.toFixed(0)}; ${pose.y.toFixed(0)})`,
          );
        for (let k = 0; k < i; k++) {
          const other = plan.cars[k];
          const at = poses[k];
          if (other === undefined || at === undefined) continue;
          const free = clearance(pose, car.tour.car, at, other.tour.car);
          const pair = `${other.id} et ${car.id}`;
          if (free < plan.settings.clear) near.set(pair, Math.min(free, near.get(pair) ?? free));
        }
      });
    }
  for (const [pair, free] of near)
    problems.push(`${pair}: ${free.toFixed(1)} m libres (${String(plan.settings.clear)} au moins)`);
  return [...problems, ...off];
}
