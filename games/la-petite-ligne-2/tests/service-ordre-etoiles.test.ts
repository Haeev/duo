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

const won = new Map<number, number>();
it.each([1, 2, 3] as const)(
  '%i étoile(s): jamais plus dure que la suivante',
  (stars) => {
    const wins = SEEDS.filter(
      (seed) => shareServed(content, stars, seed, ORDINARY) >= SERVICE.success,
    ).length;
    won.set(stars, wins);
    expect(wins).toBeLessThanOrEqual(won.get(stars - 1) ?? SEEDS.length);
  },
  20_000,
);
