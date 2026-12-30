/**
 * Relevés de marche d'un lieu (ADR 0028, règle 6): chaque pas des deux joueurs, du corps prédit et
 * des habitants, au dernier bit près. Le lieu figé (`lieu-sans-etage.test.ts`) les compare à sa
 * référence; les vrais lieux, à la demande (`longues/sans-etages.longue.ts`).
 */
import { expect } from 'vitest';
import { decodeTerrain } from '../src/donnees/carte';
import type { Content, PlaceContent } from '../src/donnees/charger';
import { idleInput, type StepInput } from '../src/simulation/noyau/entrees';
import { type Blockers, isBlockedCell } from '../src/simulation/noyau/grille';
import { createPlaceState } from '../src/simulation/noyau/monde';
import { currentBlockers } from '../src/simulation/noyau/obstacles';
import { step } from '../src/simulation/noyau/pas';
import { createPredictor } from '../src/simulation/noyau/prediction';
import { newSim } from './aides';
import { digest } from './aides-reference';

interface Course {
  readonly from: readonly [number, number];
  readonly steps: number;
  readonly order: (k: number, player: 0 | 1) => Partial<StepInput>;
}

/** Un cap tenu, en radians de la carte (0 vers l'est, PI/2 vers le sud). */
const heading = (angle: number, run = false): Partial<StepInput> => ({
  moveX: Math.cos(angle),
  moveY: Math.sin(angle),
  run,
});

/** Flânerie: un cap tenu deux secondes, course une fois sur trois, un arrêt parfois. */
function stroll(k: number, player: 0 | 1): Partial<StepInput> {
  const leg = Math.floor(k / 40) + player * 7;
  return leg % 6 === 5 ? {} : heading((leg * 137.5 * Math.PI) / 180, leg % 3 === 0);
}

/** Une case libre dont la voisine du nord est de l'eau; `null`: un lieu sans rive. */
function shore(place: PlaceContent, b: Blockers): [number, number] | null {
  const { map } = place;
  const cells = decodeTerrain(map);
  const water = map.terrain?.legend.indexOf('eau') ?? -1;
  for (let y = 4; y < map.height - 4; y++)
    for (let x = 4; x < map.width - 4; x++) {
      const free = [0, 1, 2].every((d) => !isBlockedCell(b, x, y + d));
      if (free && cells?.[(y - 1) * map.width + x] === water) return [x + 0.5, y + 2.5];
    }
  return null;
}

/** Devant la façade sud du premier bâtiment dont les abords sont libres. */
function frontage(place: PlaceContent, b: Blockers): [number, number] {
  for (const { rect, door } of Object.values(place.map.buildings ?? {})) {
    const x = Math.floor(rect.x + 1);
    const y = Math.ceil(rect.y + rect.h);
    const clear = [0, 1, 2].every((d) => !isBlockedCell(b, x, y + d));
    if (door !== null && clear && isBlockedCell(b, x, y - 1)) return [x + 0.5, y + 2];
  }
  throw new Error('aucune façade');
}

/** Le milieu libre de la première pièce. */
function indoors(place: PlaceContent, b: Blockers): [number, number] {
  const [room] = place.interiors;
  if (room === undefined) throw new Error('aucune pièce');
  let best: [number, number] | null = null;
  const [mx, my] = [room.at.x + room.width / 2, room.at.y + room.height / 2];
  for (let y = room.at.y; y < room.at.y + room.height; y++)
    for (let x = room.at.x; x < room.at.x + room.width; x++)
      if (
        !isBlockedCell(b, x, y) &&
        (best === null || Math.hypot(x - mx, y - my) < Math.hypot(best[0] - mx, best[1] - my))
      )
        best = [x + 0.5, y + 0.5];
  if (best === null) throw new Error('pièce pleine');
  return best;
}

interface Trail {
  /** x, y, vitesse des deux joueurs et du corps prédit, à chaque pas. */
  readonly points: number[];
  readonly end: { readonly x: number; readonly y: number };
  readonly metres: number;
}

/** Les trajets des deux joueurs, et celui que prédit la machine de l'invité, dans un lieu. */
function trails(content: Content, id: string): Record<string, Trail> {
  const sim = newSim(content);
  const { world } = sim;
  const place = content.places[id];
  const arrival = place?.map.points[place.def.station.arrival];
  if (place === undefined || arrival === undefined) throw new Error(`${id} absent`);
  world.places[id] = createPlaceState(content, place);
  world.common.place = id;
  world.common.phase = 'day';
  world.common.travel = null;
  const b = currentBlockers(content, world);
  if (b === null) throw new Error('lieu sans obstacles');
  const start = [arrival.x, arrival.y] as const;
  const courses: Record<string, Course> = {
    flanerie: { from: start, steps: 1200, order: stroll },
    diagonale: { from: start, steps: 600, order: (_, p) => heading((p + 0.25) * Math.PI, true) },
    // En biais contre l'obstacle: on s'y arrête et on glisse le long.
    mur: { from: frontage(place, b), steps: 160, order: (_, p) => heading(-1.2 - p * 0.7, true) },
    piece: { from: indoors(place, b), steps: 400, order: stroll },
  };
  const bank = shore(place, b);
  if (bank !== null)
    courses.eau = { from: bank, steps: 160, order: (_, p) => heading(-1.2 - p * 0.7) };
  const predictor = createPredictor(content);
  const out: Record<string, Trail> = {};
  for (const [name, { from, steps, order }] of Object.entries(courses)) {
    world.players.forEach((player, k) => {
      player.body = { x: from[0] + k * 0.01, y: from[1], facing: 0, speed: 0 };
    });
    const ghost = { ...world.players[1].body };
    const points: number[] = [];
    let metres = 0;
    for (let k = 0; k < steps; k++) {
      const inputs = [
        { ...idleInput(k), ...order(k, 0) },
        { ...idleInput(k), ...order(k, 1) },
      ] as const;
      const { x, y } = world.players[0].body;
      predictor.walk(world, 1, ghost, inputs[1]);
      step(sim, [inputs[0], inputs[1]], []);
      for (const body of [world.players[0].body, world.players[1].body, ghost])
        points.push(body.x, body.y, body.speed);
      metres += Math.hypot(world.players[0].body.x - x, world.players[0].body.y - y);
    }
    const { x, y } = world.players[0].body;
    out[name] = { points, end: { x, y }, metres };
  }
  return out;
}

/** L'horloge saute d'une heure à l'autre: chacun quitte son poste pour le suivant, à pied. */
const HOURS = [390, 480, 735, 900, 1020, 1145, 1300];
const STEPS = 300;

interface VillagerTrail {
  /** Nom, position, cap et vitesse de chaque habitant, à chaque pas. */
  readonly points: (string | number)[];
  readonly metres: number;
}

function villagerTrail(content: Content, id: string): VillagerTrail {
  const points: (string | number)[] = [];
  let metres = 0;
  const sim = newSim(content);
  const { world } = sim;
  const place = content.places[id];
  const from = place?.map.points[place.def.station.arrival];
  if (place === undefined || from === undefined) throw new Error(`${id} absent`);
  world.places[id] = createPlaceState(content, place);
  world.common.place = id;
  world.common.phase = 'day';
  world.common.travel = null;
  world.players.forEach((player, k) => {
    player.body = { x: from.x + k, y: from.y, facing: 0, speed: 0 };
  });
  const before = new Map<string, { x: number; y: number }>();
  for (let k = 0; k < STEPS * HOURS.length; k++) {
    if (k % STEPS === 0) world.minutes = HOURS[k / STEPS] ?? world.minutes;
    step(sim, [idleInput(k), idleInput(k)], []);
    for (const [name, { body }] of Object.entries(world.places[id].villagers)) {
      const was = before.get(name);
      const d = was === undefined ? 0 : Math.hypot(body.x - was.x, body.y - was.y);
      // Une porte se passe d'un saut: ce n'est pas de la marche.
      if (d < 1) metres += d;
      before.set(name, { x: body.x, y: body.y });
      points.push(name, body.x, body.y, body.facing, body.speed);
    }
  }
  return { points, metres };
}

/** Le relevé des joueurs, prêt pour `confront`: repères lisibles et empreinte de tous les pas. */
export function playersSheet(content: Content, id: string): Record<string, unknown> {
  const sheet: Record<string, unknown> = {};
  for (const [name, { points, end, metres }] of Object.entries(trails(content, id))) {
    expect(metres, `${id}, ${name}`).toBeGreaterThan(1);
    // Un repère lisible toutes les deux secondes.
    const marks = points.filter((_, i) => Math.floor(i / 9) % 40 === 39 && i % 9 < 2);
    sheet[`${id}/${name}`] = { pas: points.length / 9, metres, end, marks, tous: digest(points) };
  }
  return sheet;
}

/** Le relevé des habitants, prêt pour `confront`: où finit chacun, et l'empreinte. */
export function villagersSheet(content: Content, id: string, leastMetres: number): unknown {
  const { points, metres } = villagerTrail(content, id);
  expect(metres, id).toBeGreaterThan(leastMetres);
  const people = new Set(points.filter((value) => typeof value === 'string')).size;
  return { habitants: people, metres, fin: points.slice(-5 * people), tous: digest(points) };
}
