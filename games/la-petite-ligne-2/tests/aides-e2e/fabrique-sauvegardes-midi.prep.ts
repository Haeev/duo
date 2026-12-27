// Fabrique les sauvegardes de départ du parcours « Midi pile » (`tests/e2e/midi-pile.spec.ts`):
// le service joué par les deux robots, arrêté aux moments à montrer. Hautefonte n'est pas livrée:
// le lieu est assemblé en mémoire, comme dans les tests.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import type { WorldState } from '../../src/etat/monde';
import { serviceOf } from '../../src/simulation/service/lecture';
import { pendingOffers } from '../../src/simulation/service/offres';
import { openHautefonte } from '../aides-hautefonte';
import { brasserieAt, HOOKS, takeAprons } from '../aides-midi';
import { playService, standAt } from '../aides-service';
import { FIXTURES } from './serveur';

const version = (
  JSON.parse(readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8')) as {
    version: string;
  }
).version;

function write(name: string, world: WorldState): void {
  mkdirSync(FIXTURES, { recursive: true });
  const save = {
    slot: 1,
    label: 'Midi pile',
    dataSchema: world.schema,
    gameVersion: version,
    moment: 'jour',
    savedAt: new Date().toISOString(),
    data: JSON.stringify(world),
  };
  writeFileSync(join(FIXTURES, `${name}.json`), JSON.stringify(save));
}

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

it('fabrique « midi-tabliers »: midi, chacun devant son crochet', () => {
  const sim = brasserieAt(content, 720);
  standAt(sim, 0, HOOKS.salle);
  standAt(sim, 1, HOOKS.cuisine);
  write('midi-tabliers', sim.world);
});

it('fabrique « midi-coup-de-feu »: des clients attendent, une assiette au passe-plat', () => {
  const sim = brasserieAt(content, 720);
  takeAprons(sim);
  playService(sim, undefined, (s) => {
    const state = serviceOf(s)?.state;
    if (state === undefined) return false;
    return (
      state.tickets.some((t) => t.state === 'pass') &&
      state.tickets.length >= 2 &&
      state.clients.filter((c) => c.table !== null && c.state !== 'gone').length >= 2
    );
  });
  expect(serviceOf(sim)).not.toBeNull();
  write('midi-coup-de-feu', sim.world);
  // Le même instant, chacun devant ce qui l'attend: le passe-plat, et le feu du prochain ticket.
  const start = pendingOffers(sim, 1).find((o) => o.act === 'start-dish');
  if (start === undefined) throw new Error('aucun plat à lancer');
  standAt(sim, 0, 'brasserie-passe-plat');
  standAt(sim, 1, start.object);
  write('midi-passe', sim.world);
});

it('fabrique « midi-mi-temps »: mi-service, chacun à son crochet, les mains vides', () => {
  const sim = brasserieAt(content, 720);
  takeAprons(sim);
  playService(sim, undefined, (s) => {
    const state = serviceOf(s)?.state;
    return (
      state?.halfTold === true &&
      state.carry.every((c) => c === null) &&
      state.work.every((w) => w === null)
    );
  });
  standAt(sim, 0, HOOKS.salle);
  standAt(sim, 1, HOOKS.cuisine);
  write('midi-mi-temps', sim.world);
});

it('fabrique « midi-fin »: cinq secondes avant 14 h', () => {
  const sim = brasserieAt(content, 720);
  takeAprons(sim);
  playService(sim, undefined, (s) => {
    const state = serviceOf(s)?.state;
    return state !== undefined && state.end - s.world.tick < 5 * 30;
  });
  write('midi-fin', sim.world);
});

it('fabrique « midi-deux-buts »: le cinquième étage et les visas ouverts ensemble', () => {
  write('midi-deux-buts', brasserieAt(content, 660, { climbed: false }).world);
});
