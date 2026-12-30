// Un arbre planté dans un sol pavé a son pied (terre bordée de pavés au bourg, grille en ville),
// déduit de la carte: un arbre factice ajouté sur la place en reçoit un, sans rien d'autre à faire.
import { describe, expect, it } from 'vitest';
import { footBoxes, footGeometry, treeFeet } from '../../src/rendu/lieu/pied-d-arbre';
import { TREE_FEET } from '../../src/rendu/lieu/reglages-tuiles';

/** Un sol factice de 12 cases: l'herbe, la place, la route, puis le trottoir, trois colonnes chacun. */
const names = ['herbe', 'place', 'route', 'trottoir'];
const field = {
  ...{ width: 12, height: 6, names },
  cells: Uint8Array.from({ length: 72 }, (_, i) => Math.floor((i % 12) / 3)),
};
const tree = (x: number, y = 3) => ({ model: 'linden-tree', x, y });
const styleOf = (x: number) => treeFeet([tree(x)], field).map((foot) => foot.style);

describe('pied d’un arbre', () => {
  it('terre et pavés sur la place, grille sur le trottoir, rien dans l’herbe ni sur la route', () => {
    expect(styleOf(4.5)).toEqual([TREE_FEET.byNature.place]);
    expect(styleOf(10.5)).toEqual([TREE_FEET.byNature.trottoir]);
    expect(styleOf(1.5)).toEqual([]);
    expect(styleOf(7.5)).toEqual([]);
  });

  it('un banc n’a pas de pied, ni un arbre dont le plan pose déjà la grille', () => {
    expect(treeFeet([{ model: 'bench', x: 4.5, y: 3 }], field)).toEqual([]);
    expect(treeFeet([tree(10.5), { model: 'tree-grate', x: 10.5, y: 3 }], field)).toEqual([]);
  });

  it('se fait plus étroit devant la chaussée, et n’y déborde pas', () => {
    const [wide] = treeFeet([tree(4.5)], field);
    const [narrow] = treeFeet([tree(9.55)], field);
    expect(wide?.w).toBe(TREE_FEET.byNature.place?.side);
    expect(narrow?.w).toBeCloseTo(1, 5);
    expect(narrow?.d).toBe(TREE_FEET.byNature.trottoir?.side);
    expect((narrow?.x ?? 0) - (narrow?.w ?? 9) / 2).toBeGreaterThanOrEqual(9);
  });

  it('tient dans son carré, le tronc libre, et ne dépasse le sol que de quelques centimètres', () => {
    for (const x of [4.5, 10.5]) {
      const [foot] = treeFeet([tree(x)], field);
      if (foot === undefined) throw new Error('pied absent');
      for (const [i, box] of footBoxes(foot, 1).entries()) {
        expect(Math.abs(box.x - foot.x) + box.w / 2).toBeLessThanOrEqual(foot.w / 2 + 1e-9);
        expect(Math.abs(box.z - foot.z) + box.d / 2).toBeLessThanOrEqual(foot.d / 2 + 1e-9);
        expect(box.base).toBeLessThan(1);
        expect(box.base + box.h).toBeGreaterThan(1);
        expect(box.base + box.h).toBeLessThan(1.09);
        const free =
          Math.abs(box.x - foot.x) - box.w / 2 > 0.25 ||
          Math.abs(box.z - foot.z) - box.d / 2 > 0.25;
        expect(i === 0 || free, `morceau ${String(i)} dans le tronc`).toBe(true);
      }
    }
  });

  it('un seul maillage léger par tuile, et rien là où il n’y a pas d’arbre', () => {
    const feet = treeFeet([tree(4.5), tree(10.5)], field);
    const rect = { x0: 0, y0: 0, x1: 12, y1: 6 };
    const made = footGeometry(feet, rect, () => 0);
    expect((made?.index?.count ?? 0) / 3 / feet.length).toBeLessThan(260);
    // Au plus étroit, il garde de quoi se lire: le tronc et son tour.
    expect(treeFeet([tree(9.2)], field)[0]?.w).toBe(TREE_FEET.byNature.trottoir?.least);
    expect(footGeometry(feet, { ...rect, x0: 32, x1: 64 }, () => 0)).toBeNull();
  });
});
