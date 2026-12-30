// Sons de Midi pile: un service joué par les robots sonne au bon poste, dans l'ordre; des clients
// qu'on ne sert pas tambourinent puis partent, et l'invité l'entend comme l'hôte.
import { beforeAll, describe, expect, it } from 'vitest';
import { soundsForEvent } from '../src/audio/regles';
import { loadTables } from '../src/audio/table';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { createBench, FAST } from './aides-machine-lente';
import { brasserieAt, brasserieOnly, takeAprons } from './aides-midi';
import { playService } from './aides-service';

const NOON = 720;
const PLAYERS = [0, 1] as const;
const { events: table } = loadTables();

let content: Content;
beforeAll(async () => {
  content = brasserieOnly(await openHautefonte());
}, 30_000);

/** Les sons du service que `player` entend pour ces événements, sans le préfixe de fichier. */
const heard = (events: readonly GameEvent[], player: PlayerIndex): string[] =>
  events.flatMap((event) =>
    soundsForEvent(table, event, player)
      .filter((s) => s.sound.startsWith('rue-service-'))
      .map((s) => s.sound.slice('rue-service-'.length)),
  );

function opened(seed: number): Sim {
  const sim = brasserieAt(content, NOON, { seed });
  takeAprons(sim, 0);
  return sim;
}

describe('les sons du service', () => {
  it('à deux robots: chacun n’entend que son poste, dans l’ordre du service', () => {
    const { events } = playService(opened(7));
    // Le joueur 0 commence en salle; l'échange de tabliers renverse les postes.
    let salle: PlayerIndex = 0;
    const counts = { ticket: 0, assiette: 0 };
    for (const event of events) {
      if (event.type === 'service_swap' && event.what === 'done') salle = salle === 0 ? 1 : 0;
      const cuisine: PlayerIndex = salle === 0 ? 1 : 0;
      if (event.type === 'service_ticket') {
        expect(heard([event], cuisine)).toEqual(['ticket']);
        expect(heard([event], salle)).toEqual([]);
        counts.ticket += 1;
      } else if (event.type === 'service_served') {
        expect(heard([event], salle)[0]).toBe('assiette');
        expect(heard([event], cuisine)).toEqual([]);
        counts.assiette += 1;
      } else if (event.type === 'service_client') expect(heard([event], cuisine)).toEqual([]);
      else if (event.type === 'service_ready')
        for (const p of PLAYERS) expect(heard([event], p)).toEqual(['cloche']);
    }
    expect(counts.ticket).toBeGreaterThanOrEqual(6);
    expect(counts.assiette).toBeGreaterThanOrEqual(6);
    for (const p of PLAYERS) {
      const all = heard(events, p);
      expect(all).toEqual(expect.arrayContaining(['cloche', 'ticket', 'assiette', 'content']));
      expect(all).toEqual(expect.arrayContaining(['tablier-appel', 'tablier-fait']));
      expect(all.at(-1)).toBe('pieces');
      expect(all.indexOf('ticket')).not.toBe(-1);
    }
    const order = events.map((e) => e.type);
    expect(order.indexOf('service_ticket')).toBeLessThan(order.indexOf('service_ready'));
    expect(order.indexOf('service_ready')).toBeLessThan(order.indexOf('service_served'));
  }, 30_000);

  it('personne ne sert: la salle seule entend l’impatience puis le départ, chez l’invité aussi', () => {
    const sim = brasserieAt(content, NOON, { seed: 5 });
    takeAprons(sim, 1);
    // Les tables dressées d'avance: sans cela les clients attendent à la porte.
    for (const t of sim.world.places[HAUTEFONTE]?.service?.tables ?? []) t.state = 'set';
    const bench = createBench(sim, content, FAST, 5);
    const received: [GameEvent[], GameEvent[]] = [[], []];
    for (const p of PLAYERS) bench.sides[p].onEvent = (event) => received[p].push(event);
    bench.run(150_000);
    // L'invité tient la salle: lui seul entend les clients.
    const guest = heard(received[1], 1);
    expect(guest).toContain('impatient');
    expect(guest.indexOf('impatient')).toBeLessThan(guest.indexOf('parti'));
    expect(heard(received[0], 0)).not.toContain('impatient');
    expect(heard(received[0], 0)).not.toContain('parti');
    const fidgets = received[1].flatMap((e) =>
      e.type === 'service_client' && e.what === 'fidgets' ? [e.client] : [],
    );
    expect(fidgets.length).toBeGreaterThan(0);
    expect(new Set(fidgets).size).toBe(fidgets.length);
    expect(sim.world.places[HAUTEFONTE]?.service).toBeDefined();
    bench.dispose();
  }, 60_000);

  it('l’ouverture sonne chez les deux, la plonge a son bruit d’assiettes', () => {
    for (const p of PLAYERS) {
      expect(heard([{ type: 'service_opened', service: 'midi-pile' }], p)).toEqual(['ouverture']);
      const wash: GameEvent = {
        type: 'gesture_started',
        player: 0,
        clip: 'laver-assiette',
        target: 'brasserie-plonge',
      };
      expect(heard([wash], p)).toEqual(['vaisselle']);
    }
  });
});
