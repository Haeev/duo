// La marche d'un lieu sans escalier ne change pas d'un pas (ADR 0028, règle 6): deux joueurs suivent
// la même suite de commandes à Aubrune et à Hautefonte, chez l'hôte et dans la prédiction.
// `LPL2_TRAJETS=<fichier>` écrit leurs trajectoires, pour les comparer d'un commit à l'autre.
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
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

describe('marche des lieux sans escalier', () => {
  it('à Aubrune et à Hautefonte, les deux joueurs parcourent la ville sous les mêmes commandes', async () => {
    const content = await openHautefonte();
    const trails = Object.fromEntries(
      ['aubrune', HAUTEFONTE].map((id) => [id, trail(content, id)] as const),
    );
    for (const [id, points] of Object.entries(trails))
      expect(walked(points), id).toBeGreaterThan(20);
    const file = process.env.LPL2_TRAJETS;
    if (file !== undefined && file !== '') writeFileSync(file, JSON.stringify(trails));
  }, 60_000);
});
