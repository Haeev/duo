// C15 (audit du 28 décembre 2026): le prénom choisi dans l'éditeur de personnage reste celui du
// personnage à la reprise; le pseudo de Duo ne nomme qu'un personnage pas encore créé.
import { describe, expect, it } from 'vitest';
import { DATA_SCHEMA } from '../src/etat/monde';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { createSim, step } from '../src/simulation/noyau/pas';
import { idleInput } from '../src/simulation/noyau/entrees';
import { createWorld, type Member } from '../src/simulation/noyau/monde';
import { gameContent, MEMBERS } from './aides';

const content = gameContent();
const LOOK = { shape: 'adult-medium', skin: 1, pieces: [] } as const;

function reload(
  world: ReturnType<typeof createWorld>,
  members: readonly [Member, Member] = MEMBERS,
): ReturnType<typeof createWorld> {
  const data: unknown = JSON.parse(JSON.stringify(snapshotOf(world, content).data));
  const restored = restoreWorld(content, { dataSchema: DATA_SCHEMA, data }, members);
  if (!restored.ok) throw new Error(restored.reason);
  return restored.world;
}

function named(name: string): ReturnType<typeof createWorld> {
  const world = createWorld(content, 7, MEMBERS);
  const sim = createSim(content, world);
  const intent = {
    type: 'set_look' as const,
    name,
    look: { ...LOOK, pieces: [] },
    gender: 'f' as const,
  };
  step(sim, [idleInput(0), idleInput(0)], [{ player: 0, intent }]);
  return world;
}

describe('C15: le prénom choisi reste', () => {
  it('après une sauvegarde et une reprise, puis une seconde, quel que soit celui qui héberge', () => {
    const world = named('Marguerite');
    expect(world.players[0].name).toBe('Marguerite');
    const again = reload(world);
    expect(again.players[0].name).toBe('Marguerite');
    const swapped = reload(again, [MEMBERS[1], MEMBERS[0]]);
    expect(swapped.players[0].name).toBe('Marguerite');
  });

  it('un personnage pas encore créé suit le pseudo de Duo', () => {
    const world = createWorld(content, 7, MEMBERS);
    const members = [{ ...MEMBERS[0], name: 'Adèle' }, MEMBERS[1]] as const;
    expect(reload(world, members).players[0].name).toBe('Adèle');
  });
});
