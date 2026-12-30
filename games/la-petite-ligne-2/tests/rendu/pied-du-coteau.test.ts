// Tête du tunnel (KE03, KH06): le gravier de la tranchée va jusqu'au pied de l'aile et du coteau.
// Une bande d'herbe plate entre les deux se lisait comme un pré où l'on devrait marcher.
import { expect, it } from 'vitest';
import { gameContent } from '../aides';
import { groundField, kindAt } from '../../src/rendu/lieu/terrain-rendu';

const place = gameContent().places.aubrune;
if (place === undefined) throw new Error('Aubrune absente');
const { map } = place;

it('au pied de l’ouvrage, le sol de la tranchée remplace le bois hors jeu, et seulement là', () => {
  const field = groundField(map);
  // De part et d'autre de la bouche, au pied des ailes, puis sous le pied du coteau à l'est.
  for (const [x, y] of [
    [365.5, 51.5],
    [366.5, 54.5],
    [370.5, 57.5],
    [357.5, 51.5],
  ] as const)
    expect(kindAt(field, x, y), `${String(x)}; ${String(y)}`).toBe('friche-rocheuse');
  // Plus loin, le bois reste le bois: derrière le coteau, et le long du reste de la tranchée.
  for (const [x, y] of [
    [362.5, 44.5],
    [381.5, 55.5],
    [335.5, 60.5],
  ] as const)
    expect(kindAt(field, x, y), `${String(x)}; ${String(y)}`).toBe('hors-jeu');
});

it('sans repère, la carte garde ses natures', () => {
  const { terrain, width, height } = map;
  const bare = terrain === undefined ? { width, height } : { terrain, width, height };
  expect(kindAt(groundField(bare), 366.5, 54.5)).toBe('hors-jeu');
});
