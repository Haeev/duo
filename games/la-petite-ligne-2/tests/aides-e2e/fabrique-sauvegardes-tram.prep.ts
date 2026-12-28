// Fabrique les sauvegardes de départ du parcours « tramway » (`tests/e2e/tramway.spec.ts`).
// Hautefonte n'est pas livrée: le lieu est assemblé en mémoire, comme dans les tests.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import type { WorldState } from '../../src/etat/monde';
import { rideNow } from '../../src/simulation/tramway/lecture';
import { remember } from '../../src/simulation/regles/memoire';
import type { Sim } from '../../src/simulation/noyau/pas';
import { act, contextOf, wait } from '../aides-l3';
import { put } from '../aides-noyau';
import { atDoor, inTown, tramContent, until } from '../aides-tram';
import { FIXTURES } from './serveur';

const version = (
  JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8')) as {
    version: string;
  }
).version;

function write(name: string, world: WorldState): void {
  expect(world.common.story?.scene ?? null, `${name}: une scène couvre l'écran`).toBeNull();
  mkdirSync(FIXTURES, { recursive: true });
  const save = {
    slot: 1,
    label: 'Tramway',
    dataSchema: world.schema,
    gameVersion: version,
    moment: 'jour',
    savedAt: new Date().toISOString(),
    data: JSON.stringify(world),
  };
  writeFileSync(join(FIXTURES, `${name}.json`), JSON.stringify(save));
}

const h = (hours: number, minutes = 0): number => hours * 60 + minutes;
let content: Content;
beforeAll(async () => {
  content = await tramContent();
}, 60_000);

function boarded(minutes: number, players: readonly (0 | 1)[]): Sim {
  const sim = inTown(content, minutes);
  for (const p of players) {
    atDoor(sim, p, p);
    wait(sim, 0.2);
    act(sim, p, { type: 'act' });
    expect(rideNow(sim, p)).not.toBeNull();
  }
  return sim;
}

it('fabrique « tram-quai »: la rame vient de s’arrêter, chacun devant une portière', () => {
  const sim = inTown(content, h(10, 5));
  atDoor(sim, 0, 0);
  atDoor(sim, 1, 1);
  wait(sim, 0.2);
  write('tram-quai', sim.world);
});

// Au départ même: ici, le chargement à deux prend une bonne part du trajet.
it('fabrique « tram-voyage », « tram-seul » et « tram-nuit »', () => {
  const both = boarded(h(10, 6), [0, 1]);
  until(both, h(10, 12.5));
  write('tram-voyage', both.world);
  const alone = boarded(h(10, 6), [1]);
  put(alone, 0, 208.9, 89.3, Math.PI / 2);
  until(alone, h(10, 12.5));
  write('tram-seul', alone.world);
  const night = boarded(h(21, 29), [0, 1]);
  until(night, h(21, 36.5));
  write('tram-nuit', night.world);
});

it('fabrique « tram-horaires »: devant le panneau, un rendez-vous donné', () => {
  const sim = inTown(content, h(16, 30));
  remember(contextOf(sim), 'rendez-vous.neuf-secondes.ouvert', true, 'duo');
  put(sim, 0, 208.6, 91.5, 0);
  put(sim, 1, 210.4, 91.5, Math.PI);
  wait(sim, 0.2);
  write('tram-horaires', sim.world);
});
