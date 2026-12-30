// Ce que la règle « vitrine » n'a pas pu juger se dit: une liste vide n'est pas un relevé propre.
import { describe, expect, it } from 'vitest';
import type { CarteArbres } from '../outils/coherence';
import { vitrinesNonJugees } from '../outils/lieu/vitrines-non-jugees';

const rect = { x: 0, y: 0, w: 4, h: 4 };
const carte = (buildings: NonNullable<CarteArbres['buildings']>): CarteArbres => ({
  width: 9,
  height: 9,
  buildings,
  objects: [],
});
const porte = { x: 2, y: 4 };

describe('vitrines non jugées', () => {
  it('pas de manifeste: le dit, et compte les bâtiments', () => {
    const { manques } = vitrinesNonJugees(
      carte({ a: { rect, door: porte }, quai: { rect, door: null } }),
      null,
      [],
    );
    expect(manques).toEqual([
      'vitrines non jugées: pas de manifeste des bâtiments (1 bâtiment: a)',
    ]);
  });

  it('manifeste et carte qui ne se répondent pas: chacun est nommé', () => {
    const { manques } = vitrinesNonJugees(
      carte({ a: { rect, door: porte }, b: { rect, door: porte } }),
      new Set(['a', 'parti']),
      [],
    );
    expect(manques).toEqual([
      'vitrines non jugées: « b » est sur la carte, pas au manifeste',
      'vitrines non jugées: « parti » est au manifeste, pas sur la carte',
    ]);
  });

  it('tout est au manifeste, ou en immeuble de ville: rien', () => {
    const ville = { rect, door: porte, form: { levels: 3 } };
    expect(vitrinesNonJugees(carte({ a: { rect, door: porte } }), new Set(['a']), [])).toEqual({
      manques: [],
      dites: [],
    });
    expect(vitrinesNonJugees(carte({ v: ville }), null, []).manques).toEqual([]);
  });

  it('une façade de ville sans travée marchande se dit, sans compter comme un manque', () => {
    const { manques, dites } = vitrinesNonJugees(carte({}), null, [
      { batiment: 'gare', cote: 'sud' },
      { batiment: 'gare', cote: 'ouest' },
    ]);
    expect(manques).toEqual([]);
    expect(dites).toEqual(['façades sans travée de commerce, non jugées: gare (sud, ouest)']);
  });
});
