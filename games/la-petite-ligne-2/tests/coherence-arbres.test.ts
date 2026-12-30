// Arbres du dehors (mots du client, 4 décembre: « l'arbre posé sur du pavé, ce qui n'est pas
// logique »): un tronc sur une terre, ou sur un pavé où son pied tient; jamais sur une chaussée ni
// sur des rails. La carte est factice: une bande par nature, un arbre posé par cas.
import { describe, expect, it } from 'vitest';
import { ARBRES, controlerArbres, type CarteArbres, type FicheArbre } from '../outils/coherence';

const FICHES: ReadonlyMap<string, FicheArbre> = new Map([
  ['chene', { model: 'oak-tree', size: { w: 1, h: 1 }, solid: true }],
  ['banc', { model: 'bench', size: { w: 2, h: 1 }, solid: true }],
  ['grille', { model: 'tree-grate', size: { w: 2, h: 2 }, solid: false }],
]);

/** 10 x 10 cases: rangées 0-1 herbe, 2-3 route, 4-9 place; une voie et un mur en plus. */
function carte(objects: CarteArbres['objects']): CarteArbres {
  const legend = ['herbe', 'route', 'place', 'voie'];
  const rows = [0, 0, 1, 1, 2, 2, 2, 2, 2, 3];
  return {
    width: 10,
    height: 10,
    terrain: { legend, runs: rows.flatMap((code) => [code, 10]) },
    rails: [
      {
        id: 'ligne',
        points: [
          [0, 8.2],
          [10, 8.2],
        ],
      },
    ],
    buildings: { halte: { rect: { x: 6, y: 4, w: 3, h: 2 } } },
    objects,
  };
}

const arbre = (x: number, y: number) => ({ id: 'a', type: 'chene', x, y, rotation: 0 });
const controle = (...objects: CarteArbres['objects']) =>
  controlerArbres(carte(objects), FICHES).map((d) => [d.id, d.gravite]);

describe('arbres du dehors', () => {
  it('sur une terre: rien, même près de la chaussée', () => {
    expect(controle(arbre(2.5, 1.9))).toEqual([]);
  });

  it('sur une chaussée ou des rails: erreur', () => {
    expect(controle(arbre(2.5, 2.5))).toEqual([['a', 'erreur']]);
    expect(controle(arbre(2.5, 9.5))).toEqual([['a', 'erreur']]);
    // Rails à fleur du pavé: la nature ne le dit pas, le tracé si.
    expect(controle(arbre(2.5, 8.5))).toEqual([['a', 'erreur']]);
  });

  it('sur le pavé, le pied dégagé: rien, grille d’arbre comprise', () => {
    expect(
      controle(arbre(2.5, 6.5), { id: 'g', type: 'grille', x: 2.5, y: 6.5, rotation: 0 }),
    ).toEqual([]);
  });

  it.each([
    ['la chaussée', 2.5, 4.2, []],
    ['un mur', 5.7, 5, []],
    ['un meuble', 2.5, 6.5, [{ id: 'b', type: 'banc', x: 3.8, y: 6.5, rotation: 0 }]],
  ])('sur le pavé, le pied touche %s: alerte', (_quoi, x, y, autour) => {
    expect(controle(arbre(x, y), ...autour)).toEqual([['a', 'alerte']]);
  });

  it('le pied a un côté réglé, d’au moins 0,8 m', () => {
    expect(ARBRES.pied).toBe(0.8);
  });
});
