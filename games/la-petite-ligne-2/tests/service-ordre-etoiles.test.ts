// La courbe des étoiles: pour un duo ordinaire (deux secondes de réflexion, sans aide), une étoile
// se réussit au moins aussi souvent que deux, et deux que trois. Services entiers, brasserie seule.
// Trois graines, prises où l'écart se voit: à quatorze clients, deux étoiles y perdait partout.
// Relevé sur 28 graines: `simulation/service/README.md`.
import { beforeAll, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { SERVICE } from '../src/simulation/service/reglages';
import { openHautefonte } from './aides-hautefonte';
import { brasserieOnly } from './aides-midi';
import { shareServed } from './aides-tenue';
import { ORDINARY } from './robots-service';

const SEEDS = [6, 7, 8];

let content: Content;
beforeAll(async () => {
  content = brasserieOnly(await openHautefonte());
}, 30_000);

const STARS = [1, 2, 3] as const;

/** Part servie de chaque service joué, par étoile et par graine. */
const played = new Map<string, number>();
const keyOf = (stars: number, seed: number): string =>
  `${String(stars)} étoile(s), graine ${String(seed)}`;

it.each(STARS.flatMap((stars) => SEEDS.map((seed) => [stars, seed] as const)))(
  '%i étoile(s), graine %i: un service entier',
  (stars, seed) => {
    const share = shareServed(content, stars, seed, ORDINARY);
    expect(share).toBeGreaterThan(0);
    played.set(keyOf(stars, seed), share);
  },
  20_000,
);

it('une étoile au moins aussi réussie que deux, deux que trois', () => {
  const won = (stars: number): number =>
    SEEDS.filter((seed) => {
      const share = played.get(keyOf(stars, seed));
      // Lancé seul, ce cas n'a rien à comparer: il le dit au lieu de passer.
      if (share === undefined) throw new Error(`service non joué: ${keyOf(stars, seed)}`);
      return share >= SERVICE.success;
    }).length;
  const [one, two, three] = [won(1), won(2), won(3)];
  expect(one).toBeGreaterThanOrEqual(two);
  expect(two).toBeGreaterThanOrEqual(three);
});
