// KC04: ce qu'un joueur vient de poser lui-même ne le retient ni devant le poteau du quai, ni devant
// un lit, ni devant une portière; pour l'autre joueur, c'est un objet à ramasser comme un autre.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { aimOf } from '../src/simulation/briques/visee';
import type { Sim } from '../src/simulation/noyau/pas';
import { newSim } from './aides';
import { contentWith, NORTH, put } from './aides-noyau';
import { atDoor, inTown, tramContent, until } from './aides-tram';

/** Pose une pile de `by` à `devant` m du joueur 0, dans son regard; ce que vise alors `player`. */
function viseAvec(sim: Sim, by: PlayerIndex | null, player: PlayerIndex = 0): string | undefined {
  const place = sim.world.places[sim.world.common.place];
  if (place === undefined) throw new Error('lieu absent');
  const { x, y, facing } = sim.world.players[0].body;
  place.ground.length = 0;
  place.ground.push({
    id: 901,
    stack: { item: 'bois', count: 1 },
    x: x + 0.2 * Math.cos(facing),
    y: y + 0.2 * Math.sin(facing),
    ...(by === null ? {} : { by }),
  });
  sim.world.players[1].body = { ...sim.world.players[0].body };
  return aimOf(sim, player)?.action;
}

/** Sa pile passe après `action`; celle de l'autre, ou sans auteur, et tournant le dos: la pile. */
function juge(sim: Sim, action: string): void {
  expect(aimOf(sim, 0)).toMatchObject({ action, refusal: null });
  expect([viseAvec(sim, 0), viseAvec(sim, 1), viseAvec(sim, null)]).toEqual([
    action,
    'pickup',
    'pickup',
  ]);
  expect(viseAvec(sim, 0, 1)).toBe('pickup');
  sim.world.players[0].body.facing += Math.PI;
  expect(viseAvec(sim, 0)).toBe('pickup');
}

describe('KC04: la pile que l’on a posée soi-même', () => {
  it.each([
    ['le poteau du quai', 'travel', { brick: 'travel' }],
    ['un lit', 'sleep', { brick: 'sleep', places: 2, wakeAt: 100 }],
  ])('ne retient pas devant %s', (_nom, action, brick) => {
    const sim = newSim(
      contentWith(
        [{ id: 'essai-usage', bricks: [brick] }],
        [{ id: 'usage', type: 'essai-usage', x: 22.5, y: 4.5 }],
      ),
    );
    put(sim, 0, 22.5, 5.5, NORTH);
    juge(sim, action);
  });

  it('ne retient pas devant la portière d’une rame à quai', async () => {
    const sim = inTown(await tramContent(), 600);
    atDoor(sim, 0);
    for (let t = 0; t < 1200 && aimOf(sim, 0)?.refusal !== null; t++)
      until(sim, sim.world.minutes + 0.1);
    juge(sim, 'tram');
  });
});
