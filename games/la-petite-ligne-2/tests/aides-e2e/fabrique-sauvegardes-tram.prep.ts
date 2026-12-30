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
import { atDoor, atStep, inTown, putByStop, tramContent, until } from '../aides-tram';
import { visitObject } from '../aides-visite';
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
  putByStop(alone, 0, 0.4, 3.3, Math.PI / 2);
  until(alone, h(10, 12.5));
  write('tram-seul', alone.world);
  const night = boarded(h(21, 29), [0, 1]);
  until(night, h(21, 36.5));
  write('tram-nuit', night.world);
});

it('fabrique « tram-horaires »: devant le panneau, un rendez-vous donné', () => {
  const sim = inTown(content, h(16, 30));
  remember(contextOf(sim), 'rendez-vous.neuf-secondes.ouvert', true, 'duo');
  putByStop(sim, 0, 1.1, 5.5, 0);
  putByStop(sim, 1, 0.6, 4.2, 0);
  wait(sim, 0.2);
  write('tram-horaires', sim.world);
});

it('fabrique « cinquieme »: les deux dans le couloir, à huit mètres du palier', () => {
  const sim = inTown(content, h(10));
  atStep(sim, 'escalier', ['visas']);
  remember(contextOf(sim), 'hautefonte.acte1.escalier', 'ouvert', 'duo');
  const landing = content.places.hautefonte?.map.points['palier-cinquieme'];
  if (landing === undefined) throw new Error('palier');
  for (const p of [0, 1] as const)
    Object.assign(sim.world.players[p].body, { x: landing.x + 8 + p, y: landing.y });
  wait(sim, 0.5);
  write('cinquieme', sim.world);
});

it('fabrique « cafe »: chacun devant sa chaise, au café de la Lampisterie, le guichet pas encore ouvert', () => {
  const sim = inTown(content, h(7, 20));
  remember(contextOf(sim), 'hautefonte.acte1.guichet', 'ouvert', 'duo');
  for (const p of [0, 1] as const)
    visitObject(sim, p, `cafe-lampisterie-chaise-1${p === 0 ? 'n' : 's'}`);
  wait(sim, 0.2);
  write('cafe', sim.world);
});
