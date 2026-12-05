// CA-32, seuil d'une seconde: une étape franchie par l'un est marquée chez l'autre dans la seconde.
// Hôte et invité reliés par le lien virtuel du réseau (horloge simulée, pas de 30 Hz): l'hôte
// franchit une étape de quête, on mesure le temps simulé jusqu'à ce que l'invité la voie dans sa
// progression, pour plusieurs latences. (La relecture de la scène au carnet reste hors de ce test.)
import { describe, expect, it } from 'vitest';
import { createHost } from '../../src/reseau/hote';
import { createGuest } from '../../src/reseau/invite';
import { idleInput } from '../../src/simulation/noyau/entrees';
import { MEMBERS, gameContent, newSim } from '../aides';
import { contextOf } from '../aides-l3';
import { createVirtualLink, memoryLog } from '../aides-reseau';

const STEP_MS = 1000 / 30;
const QUEST = 'suite-ca-32';

function measure(latencyMs: number, jitterMs: number, lossPercent: number): number {
  const content = gameContent();
  const sim = newSim(content);
  const clock = { now: 0 };
  const link = createVirtualLink({ latencyMs, jitterMs, lossPercent }, 32, () => clock.now);
  const host = createHost(sim, link.host, memoryLog(), 0, {
    // Monde figé: seule l'étape franchie par le test change, c'est elle qu'on chronomètre.
    advance(s) {
      s.world.tick += 1;
      s.events.length = 0;
    },
  });
  const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => clock.now });
  host.sendAll();
  let seq = 0;
  const tick = (): void => {
    clock.now += STEP_MS;
    link.deliver(clock.now);
    host.step(idleInput(0));
    guest.step(idleInput((seq += 1)));
    link.deliver(clock.now);
  };
  // Une seconde et demie de calme: la connexion est établie et les cadences sont en régime.
  for (let i = 0; i < 45; i += 1) tick();
  expect(guest.world()).not.toBeNull();

  // Étape franchie chez l'hôte à un instant qui ne tombe pas sur la cadence de la progression.
  for (let i = 0; i < 7; i += 1) tick();
  const franchie = clock.now;
  sim.world.progress.quests[QUEST] = { chapter: 'c1', step: 's2', done: false, passed: ['s1'] };
  contextOf(sim).touch('progress');

  for (let i = 0; i < 90; i += 1) {
    tick();
    const seen = guest.world()?.progress.quests[QUEST];
    if (seen?.passed?.includes('s1') === true) return clock.now - franchie;
  }
  throw new Error('l’invité n’a pas vu l’étape en trois secondes');
}

describe('CA-32: l’étape franchie par l’un est marquée chez l’autre dans la seconde', () => {
  for (const [latency, jitter, loss] of [
    [20, 5, 0],
    [80, 20, 0],
    [200, 50, 0],
    [80, 20, 2],
  ] as const)
    it(`${String(latency)} ms de latence, gigue ${String(jitter)} ms, ${String(loss)} % de pertes: moins de 1000 ms`, () => {
      expect(measure(latency, jitter, loss)).toBeLessThan(1000);
    });
});
