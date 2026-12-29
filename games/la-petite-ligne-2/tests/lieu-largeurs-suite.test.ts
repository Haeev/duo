// Largeur des passages, suite (KD05): ce qui n'est pas un mur barre aussi une ouverture, et deux
// passages larges ne se recouvrent pas. Les seuils viennent de `donnees-src/pose/passages.json`.
import { describe, expect, it } from 'vitest';
import { fautesLargeurs } from '../outils/lieu/largeurs';

interface Porte {
  x: number;
  y: number;
  facing: 0 | 1 | 2 | 3;
  width?: number;
}
interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const bouche: Porte = { x: 4.5, y: 4.5, facing: 1, width: 3 };
/** Un mur plein sur x 0 à 3, la bouche à l'est contre lui, de y 3 à y 6. */
const fautes = (
  portes: Record<string, Porte>,
  meubles: readonly (Rect & { id: string })[] = [],
  murs: Rect[] = [],
): string[] =>
  fautesLargeurs('carte', {
    width: 14,
    height: 12,
    blocked: [{ x: 0, y: 0, w: 4, h: 12 }, ...murs],
    doors: portes,
    solids: meubles,
  });

describe('devant une bouche large', () => {
  it('un meuble solide la barre, et se nomme', () => {
    expect(fautes({ bouche }, [{ id: 'caisse-1', x: 4, y: 4, w: 1, h: 1 }])).toEqual([
      expect.stringMatching(/bouche.*« caisse-1 » barre/),
    ]);
  });

  it('au second rang aussi; à trois mètres, non', () => {
    const a = (x: number): string[] =>
      fautes({ bouche }, [{ id: 'caisse-1', x, y: 4, w: 1, h: 1 }]);
    expect([a(5).length, a(6).length]).toEqual([1, 0]);
    expect(fautes({ bouche }, [], [{ x: 5, y: 4, w: 1, h: 1 }])).toHaveLength(1);
  });

  it('un meuble sur le côté de l’ouverture ne la barre pas', () => {
    expect(fautes({ bouche }, [{ id: 'caisse-1', x: 4, y: 1.5, w: 1, h: 1.4 }])).toEqual([]);
  });
});

describe('deux passages dans le même mur', () => {
  const large = (y: number): Porte => ({ x: 4.5, y, facing: 1, width: 4 });
  it('se recouvrent: refusés; côte à côte: admis', () => {
    // Milieux à 3 m pour 4 m chacun: un mètre en commun.
    expect(fautes({ a: large(3.5), b: large(6.5) })).toHaveLength(2);
    expect(fautes({ a: large(3.5), b: large(7.5) })).toEqual([]);
  });
});
