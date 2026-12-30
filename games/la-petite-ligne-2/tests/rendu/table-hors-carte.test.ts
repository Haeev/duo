/**
 * Le grand plan qui prolonge le sol hors de la carte (QC03): pour un sol, le quatrième nombre de
 * `aInk` est la distance à l'eau (0: pas d'eau). Un numéro de morceau à cette place dessinait
 * l'écume d'une berge jusqu'à l'horizon, qui se lisait comme un trou de ciel au bord d'Aubrune.
 */
import { BoxGeometry, MeshBasicMaterial, PlaneGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { inkTag } from '../../src/rendu/encre/conversion';
import { KIND, LAYER } from '../../src/rendu/encre/couches';
import { createTable } from '../../src/rendu/table';

const fourths = (geometry: { getAttribute(name: string): unknown }): number[] => {
  const ink = geometry.getAttribute('aInk') as { count: number; getW(i: number): number };
  return Array.from({ length: ink.count }, (_, i) => ink.getW(i));
};

describe('le sol hors de la carte', () => {
  it('n’est pas une berge: aucune distance à l’eau', () => {
    const table = createTable(new MeshBasicMaterial(), true);
    expect(new Set(fourths(table.geometry))).toEqual(new Set([0]));
  });

  it('vaut pour tout sol étiqueté, et laisse aux volumes leur numéro de morceau', () => {
    const floor = inkTag(new PlaneGeometry(8, 6), { layer: LAYER.grass, kind: KIND.ground });
    expect(new Set(fourths(floor))).toEqual(new Set([0]));
    expect(Math.min(...fourths(inkTag(new BoxGeometry(1, 1, 1))))).toBeGreaterThan(0);
  });
});
