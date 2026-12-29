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
  { name: 'attentif', duo: ATTENTIVE, stars: 5, average: 0.8, worst: 0.7 },
] as const)('$stars étoiles, duo $name', ({ duo, stars, average, worst }) => {
  const shares = SEEDS.map((seed) => shareServed(content, stars, seed, duo));
  expect(Math.min(...shares)).toBeGreaterThanOrEqual(worst);
  expect(mean(shares)).toBeGreaterThanOrEqual(average);
});
