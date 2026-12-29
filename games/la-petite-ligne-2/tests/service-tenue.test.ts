// La difficulté de Midi pile, gardée par la simulation: le premier service se réussit même par deux
// débutants, et cinq étoiles restent tenables par un duo attentif. Les graines comptent les pires des
// 28 relevées (`simulation/service/README.md`); toutes se jouent dans
// `tests/longues/service-tenue.longue.ts`.
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { SERVICE } from '../src/simulation/service/reglages';
import { openHautefonte } from './aides-hautefonte';
import { mean, shareServed } from './aides-tenue';
import { ATTENTIVE, BEGINNER, HESITANT } from './robots-service';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

it.each([
  ['débutants', 1, BEGINNER],
  ['débutants', 5, BEGINNER],
  ['hésitants', 1, HESITANT],
  ['hésitants', 11, HESITANT],
] as const)(
  'une étoile, %s, graine %i: le premier service est réussi',
  (_name, seed, duo) => {
    expect(shareServed(content, 1, seed, duo)).toBeGreaterThanOrEqual(SERVICE.success);
  },
  20_000,
);

const five: number[] = [];
it.each([1, 9, 16, 20])(
  'cinq étoiles, graine %i: un duo attentif sert au moins sept clients sur dix',
  (seed) => {
    const share = shareServed(content, 5, seed, ATTENTIVE);
    five.push(share);
    expect(share).toBeGreaterThanOrEqual(0.7);
  },
  20_000,
);

it('cinq étoiles: au moins 80 % des clients en moyenne', () => {
  expect(five).toHaveLength(4);
  expect(mean(five)).toBeGreaterThanOrEqual(0.8);
});
