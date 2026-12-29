// Une scène fige l'heure, donc les passants; la rame en route finit d'arriver. Celui qui était sur le
// passage piéton dégage la voie, et reprend sa place quand l'heure repart.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import type { TramPause } from '../src/etat/tramway';
import { CrowdPlacer } from '../src/rendu/foule/placement';
import { CrowdYield } from '../src/rendu/tramway/passants';
import {
  type CrowdPlan,
  type CrowdWalker,
  crowdAtTime,
  prepareCrowd,
} from '../src/simulation/foule';
import { crowdPassages } from '../src/simulation/tramway/foule';
import { ramePoses, type RamePose } from '../src/simulation/tramway/rames';
import { HAUTEFONTE } from './aides-hautefonte';
import { byStop, tramContent } from './aides-tram';

const DAY = 5 * 1440;
const DT = 1 / 20;
const WARM = 10;
const h = (hours: number, minutes = 0): number => hours * 60 + minutes;

let content: Content;
let place: PlaceContent;
let plan: CrowdPlan;
beforeAll(async () => {
  content = await tramContent();
  const town = content.places[HAUTEFONTE];
  if (town === undefined) throw new Error('lieu');
  place = town;
  const made = prepareCrowd(
    place,
    7,
    content.settings.clock.secondsPerHour,
    undefined,
    crowdPassages(content, HAUTEFONTE),
  );
  if (made === null) throw new Error('foule absente');
  plan = made;
}, 120_000);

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
 */
function scene(at: number, held: number): { hits: number; cleared: number; jump: number } {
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
  let minutes = at - WARM * (per / DT);
  for (let t = -WARM; t < held + 6; t += DT) {
    const frozen = t >= 0 && t < held;
    if (frozen) pauses = [{ at: minutes, ran: (pauses[0]?.ran ?? 0) + per }];
    else minutes += per;
    const rames = pool.slice(0, ramePoses(content, HAUTEFONTE, minutes, pool, pauses));
    hold.begin(rames);
    const n = crowdAtTime(plan, DAY + minutes, rect, walkers);
    const count = placer.place(walkers, order, n, [], 0, plan.settings.stride, DT, hold);
    const shown = placer.shown.slice(0, count);
    if (t >= 0) out.hits += inside(shown, rames);
    const now = new Map(shown.map((w) => [w.id, { x: w.x, y: w.y }]));
    for (const [id, { x, y }] of now) {
      const was = last.get(id);
      if (was === undefined || t < 0) continue;
      const moved = Math.hypot(x - was.x, y - was.y);
      out.jump = Math.max(out.jump, moved);
      if (frozen && t > 0.2 && moved > 0.05) out.cleared += 1;
    }
    last = now;
  }
  return out;
}

describe('les passants pendant une scène', () => {
  it('aucune rame ne traverse un passant figé, et personne ne saute', () => {
    let cleared = 0;
    for (const [from, to] of [
      [h(7, 58), h(8, 26)],
      [h(17, 58), h(18, 14)],
    ] as const)
      for (let at = from; at < to; at += 1) {
        const one = scene(at, 10);
        expect(one.hits, `scène à ${at.toFixed(2)}`).toBe(0);
        // Un quart de mètre par image de 50 ms: 5 m/s, un passant qui presse le pas.
        expect(one.jump, `scène à ${at.toFixed(2)}`).toBeLessThan(0.25);
        cleared += one.cleared;
      }
    // Le cas existe: quelqu'un a dû finir de traverser.
    expect(cleared).toBeGreaterThan(0);
  }, 120_000);
});
