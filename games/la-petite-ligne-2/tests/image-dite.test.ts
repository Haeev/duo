// Ce que chaque machine dit à l'hôte de son image (JW03, JN01, JN07): sans ces messages, l'histoire
// n'attend personne.
import { expect, it } from 'vitest';
import { createPictureTeller } from '../src/plateforme/image-dite';
import type { WorldState } from '../src/etat/monde';
import { gameContent, newSim } from './aides';

function bench(): {
  readonly world: WorldState;
  readonly said: boolean[];
  readonly teller: ReturnType<typeof createPictureTeller>;
} {
  const { world } = newSim(gameContent());
  const said: boolean[] = [];
  const teller = createPictureTeller((intent) => {
    if (intent.type === 'picture') said.push(intent.ready);
  });
  return { world, said, teller };
}

it('dit le noir une fois, puis la lumière; éclairée, elle ne dit rien', () => {
  const { world, said, teller } = bench();
  teller.step(null, true);
  teller.step(world, false);
  expect(said).toEqual([]);
  for (let i = 0; i < 5; i++) teller.step(world, true);
  for (let i = 0; i < 5; i++) teller.step(world, false);
  expect(said).toEqual([false, true]);
});

it('redit son noir au départ et à l’arrivée, même sans lumière entre les deux', () => {
  const { world, said, teller } = bench();
  teller.step(world, true);
  world.common.phase = 'travel';
  world.common.place = 'essai-halte';
  teller.step(world, true);
  world.common.phase = 'arrival';
  teller.step(world, true);
  world.common.phase = 'day';
  teller.step(world, true);
  expect(said).toEqual([false, false, false]);
});

it('après une pause, redit son état quel qu’il soit', () => {
  const { world, said, teller } = bench();
  teller.step(world, true);
  teller.resync();
  teller.step(world, false);
  teller.resync();
  teller.step(world, false);
  expect(said).toEqual([false, true, true]);
});
