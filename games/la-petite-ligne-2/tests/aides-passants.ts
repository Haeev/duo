/** Les passants de l'arrêt pendant que l'heure est figée et que la rame finit d'arriver (essai rapide et essai long). */
import { expect } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import type { TramPause } from '../src/etat/tramway';
import { CrowdAhead } from '../src/rendu/foule/avance';
import { CrowdPlacer } from '../src/rendu/foule/placement';
import { CrowdYield } from '../src/rendu/tramway/passants';
import {
  type CrowdPlan,
  type CrowdWalker,
  crowdAtTime,
  prepareCrowd,
} from '../src/simulation/foule';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import { crowdPassages } from '../src/simulation/tramway/foule';
import { ramePoses, type RamePose } from '../src/simulation/tramway/rames';
import { HAUTEFONTE } from './aides-hautefonte';
import { byStop, tramContent } from './aides-tram';

const DAY = 5 * 1440;
const DT = 1 / 20;
const WARM = 10;
export const h = (hours: number, minutes = 0): number => hours * 60 + minutes;

interface Stage {
  readonly content: Content;
  readonly place: PlaceContent;
  readonly plan: CrowdPlan;
}

export async function crowdStage(): Promise<Stage> {
  const content = await tramContent();
  const place = content.places[HAUTEFONTE];
  if (place === undefined) throw new Error('lieu');
  const plan = prepareCrowd(
    place,
    7,
    content.settings.clock.secondsPerHour,
    undefined,
    crowdPassages(content, HAUTEFONTE),
  );
  if (plan === null) throw new Error('foule absente');
  return { content, place, plan };
}

/** Combien de passants affichés sont dans une caisse. */
function inside(shown: readonly CrowdWalker[], rames: readonly RamePose[]): number {
  let hits = 0;
  for (const w of shown)
    for (const rame of rames)
      for (const car of rame.vehicles) {
        const [dx, dy] = [w.x - car.x, w.y - car.y];
        const along = dx * Math.sin(car.yaw) + dy * Math.cos(car.yaw);
        const side = dx * Math.cos(car.yaw) - dy * Math.sin(car.yaw);
        if (Math.abs(side) < 1.3 && along < car.front && along > -car.back) hits += 1;
      }
  return hits;
}

/**
 * Dix secondes ordinaires (chacun trouve sa place au bord), l'heure figée à `at` pendant `held` secondes, puis six secondes. Rend les
 * passants pris dans une rame, combien ont dégagé la voie, et le plus grand saut d'un passant (m).
 * `ahead`: l'heure des passants, qui marchent encore pendant la scène; `null`: figés avec elle.
 */
function scene(
  { content, place, plan }: Stage,
  at: number,
  held: number,
  ahead: CrowdAhead | null,
): { hits: number; cleared: number; jump: number } {
  const per = (DT * 60) / content.settings.clock.secondsPerHour;
  const near = byStop(content, -14, -12);
  const far = byStop(content, 6, 82);
  const rect = { minX: near.x, minY: near.y, maxX: far.x, maxY: far.y };
  const order = new Int32Array(200).map((_, k) => k);
  const hold = new CrowdYield(place);
  const placer = new CrowdPlacer(200);
  const pool: RamePose[] = [];
  const walkers: CrowdWalker[] = [];
  let pauses: TramPause[] = [];
  let last = new Map<number, { x: number; y: number }>();
  const out = { hits: 0, cleared: 0, jump: 0 };
  let tick = 0;
  let minutes = at - WARM * (per / DT);
  for (let t = -WARM; t < held + 6; t += DT) {
    const frozen = t >= 0 && t < held;
    if (frozen) pauses = [{ at: minutes, ran: (pauses[0]?.ran ?? 0) + per }];
    else minutes += per;
    const rames = pool.slice(0, ramePoses(content, HAUTEFONTE, minutes, pool, pauses));
    hold.begin(rames);
    const now = DAY + minutes;
    ahead?.follow(tick, now);
    const n =
      ahead === null
        ? crowdAtTime(plan, now, rect, walkers)
        : crowdAtTime(plan, now + ahead.minutesAhead, rect, walkers, undefined, ahead);
    tick += DT / SIM_DT;
    const count = placer.place(walkers, order, n, [], 0, plan.settings.stride, DT, hold);
    const shown = placer.shown.slice(0, count);
    if (t >= 0) out.hits += inside(shown, rames);
    const seen = new Map(shown.map((w) => [w.id, { x: w.x, y: w.y }]));
    for (const [id, { x, y }] of seen) {
      const was = last.get(id);
      if (was === undefined || t < 0) continue;
      const moved = Math.hypot(x - was.x, y - was.y);
      out.jump = Math.max(out.jump, moved);
      if (frozen && t > 0.2 && moved > 0.05) out.cleared += 1;
    }
    last = seen;
  }
  return out;
}

/** L'heure figée à chacune de ces minutes: personne dans une rame, personne ne saute, et le cas existe. */
export function nobodyRunOver(stage: Stage, minutes: readonly number[], walking = false): void {
  let cleared = 0;
  for (const at of minutes) {
    const one = scene(stage, at, 10, walking ? new CrowdAhead(stage.plan.secondsPerMinute) : null);
    expect(one.hits, `scène à ${at.toFixed(2)}`).toBe(0);
    // Un quart de mètre par image de 50 ms: 5 m/s, un passant qui presse le pas.
    expect(one.jump, `scène à ${at.toFixed(2)}`).toBeLessThan(0.25);
    cleared += one.cleared;
  }
  // Le cas existe: quelqu'un a dû finir de traverser.
  expect(cleared).toBeGreaterThan(0);
}

/** Toutes les minutes du matin et du soir où la foule et les rames se croisent. */
export const RUSH = [
  [h(7, 58), h(8, 26)],
  [h(17, 58), h(18, 14)],
].flatMap(([from = 0, to = 0]) => Array.from({ length: to - from }, (_, k) => from + k));
