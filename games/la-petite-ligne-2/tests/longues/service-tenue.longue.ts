// Midi pile sur 28 graines par duo et par niveau: les parts servies du README, avec leur plancher.
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import { SERVICE } from '../../src/simulation/service/reglages';
import { openHautefonte } from '../aides-hautefonte';
import { mean, shareServed } from '../aides-tenue';
import { ATTENTIVE, BEGINNER, HESITANT, SLOW } from '../robots-service';

const SEEDS = Array.from({ length: 28 }, (_, i) => i + 1);

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 60_000);

it.each([
  { name: 'débutants', duo: BEGINNER, stars: 1, average: 0.85, worst: SERVICE.success },
  { name: 'hésitants', duo: HESITANT, stars: 1, average: 0.8, worst: SERVICE.success },
  { name: 'lent', duo: SLOW, stars: 2, average: 0.85, worst: 0.65 },
  { name: 'lent', duo: SLOW, stars: 3, average: 0.75, worst: 0.6 },
  { name: 'attentif', duo: ATTENTIVE, stars: 5, average: 0.75, worst: 0.65 },
] as const)('$stars étoiles, duo $name', ({ duo, stars, average, worst }) => {
  const shares = SEEDS.map((seed) => shareServed(content, stars, seed, duo));
  expect(Math.min(...shares)).toBeGreaterThanOrEqual(worst);
  expect(mean(shares)).toBeGreaterThanOrEqual(average);
});

// Cinq étoiles nettement plus dures que quatre, sans être fermées à un duo lent (décision du
// 2026-12-29). Relevé: 28 et 22 services réussis pour le duo rodé, 25 et 7 pour le duo lent.
it.each([
  { name: 'attentif', duo: ATTENTIVE, stars: 4, least: 26, most: 28 },
  { name: 'attentif', duo: ATTENTIVE, stars: 5, least: 17, most: 24 },
  { name: 'lent', duo: SLOW, stars: 4, least: 20, most: 27 },
  { name: 'lent', duo: SLOW, stars: 5, least: 2, most: 12 },
] as const)(
  '$stars étoiles, duo $name: entre $least et $most services réussis sur 28',
  ({ duo, stars, least, most }) => {
    const won = SEEDS.filter((seed) => shareServed(content, stars, seed, duo) >= SERVICE.success);
    expect(won.length).toBeGreaterThanOrEqual(least);
    expect(won.length).toBeLessThanOrEqual(most);
  },
);

it('cinq étoiles restent nettement plus dures que quatre pour un duo lent', () => {
  const at = (stars: 4 | 5): number =>
    mean([1, 2, 3].map((seed) => shareServed(content, stars, seed, SLOW)));
  // Relevé: 77 % et 65 %.
  expect(at(4) - at(5)).toBeGreaterThanOrEqual(0.05);
});
