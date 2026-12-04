/**
 * Instantanés du robot de l'histoire (`pnpm instantanes`): ils doivent se recharger par le
 * chargement normal du jeu (`restoreWorld`), puis tourner. Le test fabrique un instantané de
 * partie neuve par la même fonction que le robot (`saveOf`) et le recharge; si le dossier
 * `.atelier/instantanes/` existe (il est ignoré par git), chacun de ses instantanés y passe aussi.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { restoreWorld } from '../src/sauvegarde/sauvegarde';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput } from '../src/simulation/noyau/entrees';
import { createSim, step } from '../src/simulation/noyau/pas';
import { gameContent, MEMBERS, newSim } from './aides';
import { Robot } from './longues/aides-robot';
import { saveOf, type StoredSave } from './longues/partie';

const SNAPSHOTS = join(import.meta.dirname, '../.atelier/instantanes');

/** Recharge comme le jeu, puis joue deux secondes: rend le monde rechargé. */
function reload(save: StoredSave): ReturnType<typeof createSim>['world'] {
  expect(save.slot).toBeGreaterThanOrEqual(1);
  expect(save.label.length).toBeLessThanOrEqual(40);
  const restored = restoreWorld(
    gameContent(),
    { dataSchema: save.dataSchema, data: JSON.parse(save.data) as unknown },
    MEMBERS,
  );
  if (!restored.ok) throw new Error(`instantané « ${save.label} » refusé: ${restored.reason}`);
  const sim = createSim(gameContent(), restored.world);
  for (let i = 0; i < 2 * SIM_HZ; i++)
    step(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], []);
  return sim.world;
}

describe('instantanés du robot', () => {
  it('un instantané de partie neuve se recharge par le chargement normal et tourne', () => {
    const robot = new Robot(newSim());
    robot.wait(1);
    const save = saveOf(robot, 'partie-neuve');
    const world = reload(JSON.parse(JSON.stringify(save)) as StoredSave);
    expect(world.common.place).toBe(robot.world.common.place);
    expect(world.common.day).toBe(robot.world.common.day);
    expect(world.players.map((p) => p.money)).toEqual(robot.world.players.map((p) => p.money));
    expect(world.tick).toBe(robot.world.tick + 2 * SIM_HZ);
  });

  it('les instantanés fabriqués (s’il y en a) se rechargent tous, au jour dit par l’index', () => {
    const indexFile = join(SNAPSHOTS, 'index.json');
    if (!existsSync(indexFile)) return;
    const index = JSON.parse(readFileSync(indexFile, 'utf8')) as {
      name: string;
      file: string;
      day: number;
      money: number[];
    }[];
    for (const entry of index) {
      const save = JSON.parse(readFileSync(join(SNAPSHOTS, entry.file), 'utf8')) as StoredSave;
      const world = reload(save);
      expect(world.common.day, entry.name).toBe(entry.day);
      expect(world.players.map((p) => p.money), entry.name).toEqual(entry.money);
    }
  });
});
