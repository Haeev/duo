// La marche et le sol d'un lieu sans étage ne changent pas (ADR 0028): le lieu figé
// (`tests/figes/lieu-plat/`, que personne ne retouche) est égal, au dernier bit près, à sa référence.
import { describe, expect, it } from 'vitest';
import { openFlatPlace, FLAT } from './aides-lieu-plat';
import { playersSheet, villagersSheet } from './aides-marche';
import { confront } from './aides-reference';
import { buildEverything, groundFingerprint } from './rendu/aides-empreinte';

describe('lieu sans étage', () => {
  const content = openFlatPlace();

  it('chaque pas des joueurs et du corps prédit est celui de la référence', () => {
    const sheet = playersSheet(content, FLAT);
    expect(Object.keys(sheet).map((key) => key.split('/')[1])).toEqual([
      'flanerie',
      'diagonale',
      'mur',
      'piece',
      'eau',
    ]);
    confront('lieu-plat-joueurs', sheet);
  });

  it('chaque pas des habitants est celui de la référence', () => {
    confront('lieu-plat-habitants', villagersSheet(content, FLAT, 100));
  });

  it('la forme de son sol est celle de la référence', async () => {
    const ground = groundFingerprint(await buildEverything(content, FLAT));
    expect(ground.meshes).toBeGreaterThan(0);
    confront('lieu-plat-sol', ground);
  });
});
