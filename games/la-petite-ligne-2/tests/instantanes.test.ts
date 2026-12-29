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

/** Interdit d'écrire dans un objet et dans tout ce qu'il contient. */
function freeze(value: unknown, seen = new Set<object>()): void {
  if (typeof value !== 'object' || value === null || seen.has(value)) return;
  seen.add(value);
  // Une table ou un ensemble se modifie sans passer par ses champs: ses écritures lèvent aussi.
  if (value instanceof Map || value instanceof Set) {
    const refuse = (): never => {
      throw new TypeError('contenu partagé modifié');
    };
    Object.assign(value, { set: refuse, add: refuse, delete: refuse, clear: refuse });
    value.forEach((item: unknown, key: unknown) => {
      freeze(item, seen);
      freeze(key, seen);
    });
  }
  if (!ArrayBuffer.isView(value)) Object.freeze(value);
  for (const key of Reflect.ownKeys(value)) freeze(Reflect.get(value, key), seen);
}

/**
 * Le contenu du jeu, chargé une fois pour tous les instantanés (0,3 s à chaque fois sinon) et gelé:
 * un rechargement qui y écrirait échouerait là, au lieu de fausser les suivants.
 */
const CONTENT = gameContent();
freeze(CONTENT);

const SNAPSHOTS = join(import.meta.dirname, '../.atelier/instantanes');

/** Recharge comme le jeu, puis joue deux secondes: rend le monde rechargé. */
function reload(save: StoredSave): ReturnType<typeof createSim>['world'] {
  expect(save.slot).toBeGreaterThanOrEqual(1);
  expect(save.label.length).toBeLessThanOrEqual(40);
  const restored = restoreWorld(
    CONTENT,
    { dataSchema: save.dataSchema, data: JSON.parse(save.data) as unknown },
    MEMBERS,
  );
  if (!restored.ok) throw new Error(`instantané « ${save.label} » refusé: ${restored.reason}`);
  const sim = createSim(CONTENT, restored.world);
  for (let i = 0; i < 2 * SIM_HZ; i++)
    step(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], []);
  return sim.world;
}

describe('instantanés du robot', () => {
  it('un instantané de partie neuve se recharge par le chargement normal et tourne', () => {
    const robot = new Robot(newSim(CONTENT));
    robot.wait(1);
    const save = saveOf(robot, 'partie-neuve');
    const world = reload(JSON.parse(JSON.stringify(save)) as StoredSave);
    expect(world.common.place).toBe(robot.world.common.place);
    expect(world.common.day).toBe(robot.world.common.day);
    expect(world.players.map((p) => p.money)).toEqual(robot.world.players.map((p) => p.money));
    expect(world.tick).toBe(robot.world.tick + 2 * SIM_HZ);
  });

  it('le contenu partagé refuse qu’on y écrive, à toute profondeur', () => {
    const place = Object.values(CONTENT.places)[0];
    if (place === undefined) throw new Error('aucun lieu');
    expect(() => Object.assign(place.map.points, { ailleurs: { x: 0, y: 0 } })).toThrow(TypeError);
    expect(() => place.map.objects.pop()).toThrow(TypeError);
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
