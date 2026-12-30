// L'heure du thème d'arrivée est une donnée de séance: jamais écrite, jamais relue (VQ01).
import { expect, it } from 'vitest';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { step } from '../src/simulation/noyau/pas';
import { idleInput } from '../src/simulation/noyau/entrees';
import { gameContent, MEMBERS, newSim } from './aides';

const content = gameContent();

it('`theme` n’est jamais sauvegardé, et l’état de la partie le garde', () => {
  const sim = newSim(content);
  step(sim, [idleInput(0), idleInput(0)], []);
  const { place } = sim.world.common;
  expect(sim.world.places[place]?.theme).toBeDefined();
  const { data } = snapshotOf(sim.world);
  expect(JSON.stringify(data)).not.toContain('"theme"');
  expect(sim.world.places[place]?.theme).toBeDefined();
});

it('une sauvegarde qui en porte un: il est oublié à la relecture', () => {
  const sim = newSim(content);
  const { place } = sim.world.common;
  const { dataSchema, data } = snapshotOf(sim.world);
  const copy = structuredClone(data) as typeof sim.world;
  const state = copy.places[place];
  if (state === undefined) throw new Error('lieu');
  state.theme = 1_798_000_000;
  const read = restoreWorld(content, { dataSchema, data: copy }, MEMBERS);
  if (!read.ok) throw new Error('sauvegarde refusée');
  expect(read.world.places[place]?.theme).toBeUndefined();
});
