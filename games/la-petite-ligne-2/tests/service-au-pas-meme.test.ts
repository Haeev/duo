// Midi pile chez l'invité (relecture GE02): ce que ses mains font (travail, port, choix aux flèches,
// postes, échange) lui revient au pas même. La tranche « lieu » ne part que tous les 6 pas: il
// perdait ses appuis jusqu'à 0,17 s après la fin d'un geste, même sur une liaison parfaite.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { SERVICE_HANDS } from '../src/reseau/canaux';
import { createGuest } from '../src/reseau/invite';
import { createHost } from '../src/reseau/hote';
import { byteLength } from '../src/reseau/tranches';
import { PLACE_PART_CHANNEL } from '../src/reseau/etat-lieu';
import type { ReadonlyWorld } from '../src/etat/monde';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput } from '../src/simulation/noyau/entrees';
import { step } from '../src/simulation/noyau/pas';
import { serviceOf } from '../src/simulation/service/lecture';
import { MEMBERS } from './aides';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { act } from './aides-l3';
import { brasserieAt, HOOKS, takeAprons } from './aides-midi';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { REASONABLE, standAt } from './aides-service';
import { createRobots } from './robots-service';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

const hands = (world: ReadonlyWorld | null): string => {
  const state = world?.places[HAUTEFONTE]?.service;
  return JSON.stringify(SERVICE_HANDS.map((field) => state?.[field]));
};

describe('Midi pile, liaison à 20 ms', () => {
  it('l’invité voit chaque changement de mains dès l’arrivée du message', () => {
    const sim = brasserieAt(content, 720, { seed: 7 });
    takeAprons(sim, 0);
    let now = 0;
    const link = createVirtualLink({ latencyMs: 20, jitterMs: 0, lossPercent: 0 }, 5, () => now);
    let bytes = 0;
    let messages = 0;
    const net: typeof link.host = {
      ...link.host,
      channel(id, options) {
        const channel = link.host.channel(id, options);
        return {
          ...channel,
          send(message) {
            if (id === PLACE_PART_CHANNEL) {
              bytes += byteLength(message);
              messages += 1;
            }
            channel.send(message);
          },
        };
      },
    };
    const robots = createRobots(REASONABLE);
    const host = createHost(sim, net, memoryLog(), 0, {
      advance: (playing) => {
        const [a, b] = [robots.drive(playing, 0), robots.drive(playing, 1)];
        const intents = ([a, b] as const).flatMap((drive, player) =>
          drive.intents.map((intent) => ({
            player: player === 0 ? (0 as const) : (1 as const),
            intent,
          })),
        );
        step(playing, [a.input, b.input], intents);
      },
    });
    const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => now });
    host.sendAll();
    bytes = 0;
    messages = 0;
    let steps = 0;
    let changes = 0;
    let worst = 0;
    let since: number | null = null;
    let last = hands(sim.world);
    for (; steps < 90 * SIM_HZ && serviceOf(sim) !== null; steps++) {
      now += 1000 / SIM_HZ;
      link.deliver(now);
      const mine = hands(sim.world);
      const seen = hands(guest.world());
      if (seen === mine) since = null;
      else if (since !== null) worst = Math.max(worst, steps - since);
      host.step(idleInput(0));
      guest.step(idleInput(steps));
      const next = hands(sim.world);
      if (next !== last) {
        changes += 1;
        since ??= steps;
        last = next;
      }
    }
    const rate = Math.round((bytes * SIM_HZ) / steps);
    process.stdout.write(
      `Midi pile: ${String(changes)} changements de mains en ${String(Math.round(steps / SIM_HZ))} s, retard au pire ${String(worst)} pas; lieu: ${String(rate)} o/s en ${((messages * SIM_HZ) / steps).toFixed(1)} messages/s\n`,
    );
    expect(changes).toBeGreaterThan(30);
    // 20 ms de liaison: au pas suivant, le message est là.
    expect(worst).toBeLessThanOrEqual(1);
  }, 60_000);

  it('l’étoile choisie aux flèches, avant l’ouverture, lui revient aussi au pas même (GT06)', () => {
    const sim = brasserieAt(content, 720, { seed: 7, wins: 11 });
    standAt(sim, 0, HOOKS.salle);
    act(sim, 0, { type: 'act' });
    let now = 0;
    const link = createVirtualLink({ latencyMs: 20, jitterMs: 0, lossPercent: 0 }, 5, () => now);
    const host = createHost(sim, link.host, memoryLog(), 0);
    const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => now });
    host.sendAll();
    const stars = (world: ReadonlyWorld | null): number | undefined =>
      world?.places[HAUTEFONTE]?.service?.stars;
    const play = (): void => {
      now += 1000 / SIM_HZ;
      link.deliver(now);
      host.step(idleInput(0));
      guest.step(idleInput(0));
    };
    for (let i = 0; i < 20; i++) play();
    const seen = new Set<number | undefined>();
    // Trois flèches rapprochées: chacune se voit au pas suivant, jamais celle d'avant.
    for (let i = 0; i < 3; i++) {
      host.queueLocal({ type: 'service_pick', step: stars(sim.world) === 1 ? 1 : -1 });
      play();
      const chosen = stars(sim.world);
      now += 1000 / SIM_HZ;
      link.deliver(now);
      expect(stars(guest.world())).toBe(chosen);
      seen.add(chosen);
    }
    expect(seen.size).toBeGreaterThan(1);
  });
});
