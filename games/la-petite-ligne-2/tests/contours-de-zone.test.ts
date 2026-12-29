// Raison écrite d'un bout du contour d'une zone (`contours` de `dehors/zones.json`).
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { ZonesSchema } from '../outils/lieu/schema';

const zones = (contours?: unknown): unknown => ({
  schema: 1,
  zones: {
    Z: {
      nom: 'Zone',
      acte: 1,
      couleur: '#000000',
      poly: [
        [0, 0],
        [4, 0],
        [4, 4],
      ],
      ...(contours === undefined ? {} : { contours }),
    },
  },
  bordures: { habillages: { haie: 'une haie vive' }, defaut: 'haie', regle: {}, exceptions: [] },
});
const accepte = (contours?: unknown): boolean => v.safeParse(ZonesSchema, zones(contours)).success;

describe('contours d’une zone', () => {
  it('est facultatif, et relie deux sommets avec sa raison', () => {
    expect(accepte()).toBe(true);
    expect(accepte([{ de: [0, 0], a: [4, 4], pourquoi: 'le mur du quai' }])).toBe(true);
  });

  it.each([
    ['un bout hors du contour', { de: [0, 0], a: [4, 3], pourquoi: 'le mur du quai' }],
    ['deux fois le même sommet', { de: [4, 0], a: [4, 0], pourquoi: 'le mur du quai' }],
    ['une raison vide', { de: [0, 0], a: [4, 4], pourquoi: '   ' }],
    ['aucune raison', { de: [0, 0], a: [4, 4] }],
  ])('refuse %s', (_, contour) => {
    expect(accepte([contour])).toBe(false);
  });
});
