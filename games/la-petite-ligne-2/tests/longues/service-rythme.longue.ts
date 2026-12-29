// Midi pile joué en entier (250 s de service, dix secondes d'essai par service): les cas sortis de la
// suite rapide le 2026-12-29, avec leurs attentes d'origine. Leurs tranches de 80 s y restent
// (`service-rythme`, `service-rythme-etoiles`, `service-tenue`). L'invité tient la salle une fois sur
// deux. Relevé sur 28 graines: `simulation/service/README.md`.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import type { GameEvent } from '../../src/simulation/noyau/evenements';
import { SERVICE } from '../../src/simulation/service/reglages';
import { openHautefonte } from '../aides-hautefonte';
import { brasserieAt, STARS_AT, takeAprons, type Stars } from '../aides-midi';
import { ATTENTIVE, playService } from '../aides-service';
import { EXPECTED, MAX_IDLE, mean } from '../aides-tenue';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 60_000);

describe('une étoile, duo du tutoriel', () => {
  it.each([1, 4, 9, 13, 16])('graine %i: aucun poste n’attend plus de dix secondes', (seed) => {
    const sim = brasserieAt(content, 720, { seed });
    takeAprons(sim);
    const { events, rhythm } = playService(sim);
    const end = events.find((e) => e.type === 'service_ended');
    if (end?.type !== 'service_ended') throw new Error('service sans fin');
    const perMinute = (rhythm.tickets * 60) / rhythm.seconds;
    expect(rhythm.longest.salle, 'temps mort de la salle').toBeLessThanOrEqual(MAX_IDLE);
    expect(rhythm.longest.cuisine, 'temps mort de la cuisine').toBeLessThanOrEqual(MAX_IDLE);
    // Une commande toutes les demi-minutes environ: le premier niveau laisse le temps de se parler.
    expect(perMinute).toBeGreaterThan(1.5);
    expect(perMinute).toBeLessThan(2.5);
    expect(end.served / end.expected).toBeGreaterThanOrEqual(0.75);
  });
});

describe('deux à cinq étoiles, duo attentif', () => {
  const shares = new Map<Stars, number[]>();

  it.each([
    [2, 0, 4],
    [2, 1, 11],
    [3, 0, 4],
    [3, 1, 11],
    [4, 0, 4],
    [4, 1, 11],
    [5, 0, 4],
    [5, 1, 11],
  ] as const)(
    '%i étoiles, joueur %i en salle, graine %i: tendu, jamais vide, et tenable à deux',
    (stars, salle, seed) => {
      const sim = brasserieAt(content, 720, { seed, wins: STARS_AT[stars] });
      takeAprons(sim, salle);
      const { events, rhythm } = playService(sim, ATTENTIVE);
      const end = events.find((e) => e.type === 'service_ended');
      if (end?.type !== 'service_ended') throw new Error('service sans fin');
      expect(end).toMatchObject({ stars, finished: true });
      expect(rhythm.longest.salle, 'temps mort de la salle').toBeLessThanOrEqual(MAX_IDLE);
      expect(rhythm.longest.cuisine, 'temps mort de la cuisine').toBeLessThanOrEqual(MAX_IDLE);
      expect((rhythm.tickets * 60) / rhythm.seconds).toBeGreaterThan(
        EXPECTED[stars].tickets - 0.25,
      );
      expect(end.tips).toBeGreaterThanOrEqual(600);
      shares.set(stars, [...(shares.get(stars) ?? []), end.served / end.expected]);
    },
  );

  it('la part servie, en moyenne, tient la promesse de chaque étoile', () => {
    expect(shares.size).toBe(4);
    for (const stars of [2, 3, 4, 5] as const)
      expect(mean(shares.get(stars) ?? []), `${String(stars)} étoiles`).toBeGreaterThanOrEqual(
        EXPECTED[stars].share,
      );
  });
});

it.each([
  [1, 0],
  [1, 1],
  [5, 0],
  [5, 1],
] as const)(
  '%i étoile(s), joueur %i en salle à l’ouverture: après l’échange, chacun des deux a servi',
  (stars, salle) => {
    const sim = brasserieAt(content, 720, { wins: STARS_AT[stars] });
    takeAprons(sim, salle);
    const { events } = playService(sim, ATTENTIVE);
    const swapped = events.findIndex((e) => e.type === 'service_swap' && e.what === 'done');
    expect(swapped).toBeGreaterThan(0);
    const by = (list: readonly GameEvent[]): Set<number> =>
      new Set(list.flatMap((e) => (e.type === 'service_served' ? [e.to] : [])));
    expect(by(events.slice(0, swapped))).toEqual(new Set([salle]));
    expect(by(events.slice(swapped))).toEqual(new Set([salle === 0 ? 1 : 0]));
    expect(events.find((e) => e.type === 'service_ended')).toMatchObject({
      success: true,
      hands: SERVICE.swap.hands,
    });
  },
);
