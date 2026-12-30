// L'allure des habitants ne change pas dans un lieu sans escalier (ADR 0028, règle 6): une journée
// d'Aubrune et d'Hautefonte en raccourci, relevée pas à pas.
// `LPL2_TRAJETS=<fichier>` écrit leurs trajectoires, pour les comparer d'un commit à l'autre.
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { idleInput } from '../src/simulation/noyau/entrees';
import { createPlaceState } from '../src/simulation/noyau/monde';
import { step } from '../src/simulation/noyau/pas';
import { newSim } from './aides';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';

/** L'horloge saute d'une heure à l'autre: chacun quitte son poste pour le suivant, à pied. */
const HOURS = [390, 480, 735, 900, 1020, 1145, 1300];
const STEPS = 300;

interface Trail {
  /** Position, cap et vitesse de chaque habitant, tous les cinq pas. */
  readonly points: (string | number)[];
  readonly metres: number;
}

function trail(content: Content, id: string): Trail {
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
      if (k % 5 === 0) points.push(name, body.x, body.y, body.facing, body.speed);
    }
  }
  return { points, metres };
}

describe('allure des habitants sans escalier', () => {
  it('à Aubrune et à Hautefonte, des habitants marchent d’un poste à l’autre', async () => {
    const content = await openHautefonte();
    const trails = ['aubrune', HAUTEFONTE].map((id) => [id, trail(content, id)] as const);
    for (const [id, { metres }] of trails) expect(metres, id).toBeGreaterThan(50);
    const file = process.env.LPL2_TRAJETS;
    if (file !== undefined && file !== '') writeFileSync(file, JSON.stringify(trails));
  }, 60_000);
});
