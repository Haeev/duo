// Rythme d'un service d'acte 1 (une étoile: 8 clients, 3 plats), joué par deux robots raisonnables
// (0,7 s de réflexion entre deux gestes, marche et gestes vrais): personne n'attend plus de dix
// secondes sans rien à faire. Relevé du 2026-12-27 sur 28 graines: `simulation/service/README.md`.
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { openHautefonte } from './aides-hautefonte';
import { brasserieAt, takeAprons } from './aides-midi';
import { playService, type Rhythm } from './aides-service';

const SEEDS = [1, 4, 9, 13, 16] as const;
/** Plus long temps mort permis à un poste (s). */
const MAX_IDLE = 10;

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

interface Measure extends Rhythm {
  readonly served: number;
  readonly expected: number;
}

function measure(seed: number): Measure {
  const sim = brasserieAt(content, 720, { seed });
  takeAprons(sim);
  const { events, rhythm } = playService(sim);
  const end = events.find((e) => e.type === 'service_ended');
  if (end?.type !== 'service_ended') throw new Error('service sans fin');
  return { ...rhythm, served: end.served, expected: end.expected };
}

it.each(SEEDS)(
  'graine %i: aucun poste n’attend plus de dix secondes',
  (seed) => {
    const m = measure(seed);
    const perMinute = (m.tickets * 60) / m.seconds;
    expect(m.longest.salle, 'temps mort de la salle').toBeLessThanOrEqual(MAX_IDLE);
    expect(m.longest.cuisine, 'temps mort de la cuisine').toBeLessThanOrEqual(MAX_IDLE);
    // Une commande toutes les demi-minutes environ: le premier niveau laisse le temps de se parler.
    expect(perMinute).toBeGreaterThan(1.5);
    expect(perMinute).toBeLessThan(2.5);
    expect(m.served / m.expected).toBeGreaterThanOrEqual(0.75);
  },
  30_000,
);
