// Le champ « cour » du gabarit d'immeuble: ses côtés n'ont pas de boutique, les autres gardent les leurs.
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { fautesImmeuble, formeVille } from '../../outils/lieu/immeubles';
import { CityFormSchema } from '../../src/donnees/schemas/lieu';
import { cityShape } from '../../src/rendu/lieu/immeubles-ville';
import { CITY_SETTINGS } from '../../src/rendu/lieu/reglages-immeubles';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';

const gabarit = { base: 'immeuble', niveaux: 4, corniche: 13.8, cour: ['ouest'] };

describe('un immeuble sur cour', () => {
  it('le côté de la cour a de grandes baies, sans vitrine; la rue garde ses boutiques', () => {
    const forme = formeVille(gabarit)?.forme;
    if (forme === undefined) throw new Error('gabarit refusé');
    expect(forme.yard).toEqual(['west']);
    const rect = { x: 0, y: 0, w: 20, h: 30 };
    const { facades = [] } = cityShape(
      'essai',
      rect,
      null,
      v.parse(CityFormSchema, forme),
      CITY_SETTINGS,
      TILE_SETTINGS,
    );
    const cour = facades.filter((q) => q.nx < -0.5);
    const rue = facades.filter((q) => q.nz > 0.5);
    expect(cour.length).toBeGreaterThan(0);
    expect(cour.every((q) => q.bays === undefined && q.edifice === true)).toBe(true);
    expect(rue.every((q) => q.bays !== undefined && q.edifice === undefined)).toBe(true);
  });

  it('un côté inconnu est refusé', () => {
    expect(fautesImmeuble({ ...gabarit, cour: ['derrière'] })).toEqual([
      '« cour »: les côtés qui donnent sur une cour (nord, est, sud, ouest)',
    ]);
  });
});
