// La marche d'un lieu sans escalier ne change pas d'un pas (ADR 0028, règle 6): deux joueurs suivent
// la même suite de commandes à Aubrune et à Hautefonte, chez l'hôte et dans la prédiction.
// Les habitants vont d'un poste à l'autre. L'égalité pas à pas: `lieu-sans-etage.test.ts` (lieu figé) et
// `outils/comparer-sans-etages.sh` (ces villes, d'une version à l'autre).
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { idleInput, type StepInput } from '../src/simulation/noyau/entrees';
import { createPlaceState } from '../src/simulation/noyau/monde';
import { step } from '../src/simulation/noyau/pas';
import { createPredictor } from '../src/simulation/noyau/prediction';
import { newSim } from './aides';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';

const STEPS = 1200;

/** Commande du pas `k`: un cap tenu deux secondes, course une fois sur trois, un arrêt parfois. */
function orderAt(k: number, player: 0 | 1): StepInput {
  const leg = Math.floor(k / 40) + player * 7;
  const angle = (leg * 137.5 * Math.PI) / 180;
  const stop = leg % 6 === 5;
  return {
    ...idleInput(k),
    moveX: stop ? 0 : Math.cos(angle),
    moveY: stop ? 0 : Math.sin(angle),
    run: leg % 3 === 0,
  };
}

function trail(content: Content, id: string): number[] {
  const sim = newSim(content);
  const place = content.places[id];
  if (place === undefined) throw new Error(`${id} absent`);
  const { world } = sim;
  world.places[id] = createPlaceState(content, place);
  world.common.place = id;
  world.common.phase = 'day';
  world.common.travel = null;
  const from = place.map.points[place.def.station.arrival];
  if (from === undefined) throw new Error('point d’arrivée absent');
  world.players.forEach((player, k) => {
    player.body = { x: from.x + k, y: from.y, facing: 0, speed: 0 };
  });
  const predictor = createPredictor(content);
  const ghost = { ...world.players[1].body };
  const out: number[] = [];
  for (let k = 0; k < STEPS; k++) {
    const orders = [orderAt(k, 0), orderAt(k, 1)] as const;
    predictor.walk(world, 1, ghost, orders[1]);
    step(sim, [orders[0], orders[1]], []);
    for (const body of [world.players[0].body, world.players[1].body, ghost])
      out.push(body.x, body.y, body.speed);
  }
  return out;
}

/** Longueur parcourue par le premier joueur (m). */
function walked(points: readonly number[]): number {
  let sum = 0;
  for (let i = 9; i < points.length; i += 9)
    sum += Math.hypot(
      (points[i] ?? 0) - (points[i - 9] ?? 0),
      (points[i + 1] ?? 0) - (points[i - 8] ?? 0),
    );
  return sum;
}

/** L'horloge saute d'une heure à l'autre: chacun quitte son poste pour le suivant, à pied. */
const HOURS = [390, 480, 735, 900, 1020, 1145, 1300];
const VILLAGER_STEPS = 300;

interface VillagerTrail {
  /** Position, cap et vitesse de chaque habitant, tous les cinq pas. */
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
  for (let k = 0; k < VILLAGER_STEPS * HOURS.length; k++) {
    if (k % VILLAGER_STEPS === 0) world.minutes = HOURS[k / VILLAGER_STEPS] ?? world.minutes;
    step(sim, [idleInput(k), idleInput(k)], []);
    for (const [name, { body }] of Object.entries(world.places[id].villagers)) {
      const was = before.get(name);
      const d = was === undefined ? 0 : Math.hypot(body.x - was.x, body.y - was.y);
      // Une porte se passe d'un saut: ce n'est pas de la marche.
      if (d < 1) metres += d;
      before.set(name, { x: body.x, y: body.y });
      if (k % 5 === 0) points.push(name, body.x, body.y, body.facing, body.speed);
    }
  }
  return { points, metres };
}

describe('marche des lieux sans escalier', () => {
  // Hautefonte se fabrique une seule fois pour les deux essais (7 s).
  let content: Content;
  beforeAll(async () => {
    content = await openHautefonte();
  }, 60_000);

  it('à Aubrune et à Hautefonte, les deux joueurs parcourent la ville sous les mêmes commandes', () => {
    for (const id of ['aubrune', HAUTEFONTE])
      expect(walked(trail(content, id)), id).toBeGreaterThan(20);
  }, 60_000);

  it('à Aubrune et à Hautefonte, des habitants marchent d’un poste à l’autre', () => {
    for (const id of ['aubrune', HAUTEFONTE])
      expect(villagerTrail(content, id).metres, id).toBeGreaterThan(50);
  }, 60_000);
});
