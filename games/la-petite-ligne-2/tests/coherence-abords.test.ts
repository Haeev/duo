// Vitrines, débouchés de passages piétons et axes de chemins dégagés (demande du client, 30
// décembre: « bien surveiller les placements et regarder ce qu'il y a autour »). Cartes factices.
import { describe, expect, it } from 'vitest';
import type { FicheArbre } from '../outils/coherence';
import {
  controlerAbords,
  type CarteAbords,
  type ContexteAbords,
} from '../outils/lieu/coherence-abords';
import { chargerDonneesPose } from '../outils/lieu/source-pose';

const cases = (w: number, h: number) => ({ size: { w, h }, solid: false });
const CTX: ContexteAbords = {
  donnees: chargerDonneesPose(),
  fiches: new Map<string, FicheArbre>([
    ['reverbere', { model: 'mat', ...cases(1, 1) }],
    ['caisse', { model: 'caisse', ...cases(1, 1) }],
    ['lanterne-de-porte', { model: 'mat', ...cases(1, 1) }],
    ['grille-d-arbre', { model: 'grille', ...cases(2, 2) }],
  ]),
  tailles: new Map([
    ['mat', { w: 0.4, h: 0.4, haut: 3 }],
    ['caisse', { w: 0.8, h: 0.8, haut: 0.6 }],
    ['grille', { w: 1.6, h: 1.6, haut: 0.04 }],
  ]),
  vitrages: [{ batiment: 'fournil', x: 10, y: 10, nx: 0, ny: 1, largeur: 1.6, appui: 0.85 }],
  passage: { largeur: 3, chaussee: 3 },
};
const objet = (type: string, x: number, y: number) => ({ id: 'o', type, x, y, rotation: 0 });

/** Bandes de sol est-ouest, de `rangees` cases chacune, et une arête nord-sud en x = 10,5. */
const carte = (
  sols: readonly (readonly [string, number])[],
  ...objects: ReturnType<typeof objet>[]
): CarteAbords => {
  const height = sols.reduce((n, [, h]) => n + h, 0);
  return {
    width: 30,
    height,
    terrain: { legend: sols.map(([s]) => s), runs: sols.flatMap(([, h], i) => [i, 30 * h]) },
    graph: {
      nodes: { a: { x: 10.5, y: 1.5 }, b: { x: 10.5, y: height - 1.5 } },
      edges: [{ a: 'a', b: 'b', kind: 'chemin' }],
    },
    objects,
  };
};
const RUE = [
  ['trottoir', 5],
  ['route', 6],
  ['trottoir', 5],
] as const;
const PLACE = [
  ['chemin', 8],
  ['place', 8],
] as const;
const regles = (c: CarteAbords) => controlerAbords(c, CTX).map((d) => [d.regle, d.gravite]);

describe('abords dégagés au dehors', () => {
  it('un mât devant une vitrine: alerte; à côté, plus loin, ou plus bas que l’appui: rien', () => {
    const vide = [['place', 20]] as const;
    expect(regles(carte(vide, objet('reverbere', 10.5, 10.5)))).toEqual([['vitrine', 'alerte']]);
    expect(regles(carte(vide, objet('reverbere', 11.5, 10.5)))).toEqual([]);
    expect(regles(carte(vide, objet('reverbere', 10.5, 11.5)))).toEqual([]);
    expect(regles(carte(vide, objet('reverbere', 10.5, 9.5)))).toEqual([]);
    expect(regles(carte(vide, objet('caisse', 10.5, 10.5)))).toEqual([]);
    expect(regles(carte(vide, objet('lanterne-de-porte', 10.5, 10.5)))).toEqual([]);
  });

  const DEVANTURE = {
    ...{ batiment: 'immeuble', x: 10, y: 10, nx: 0, ny: 1, largeur: 3.6, appui: 0.42 },
    enseigne: 3.17,
    peinte: true,
  };
  const boutique = (type: string, x = 10, commerces = new Map<string, string>()) =>
    controlerAbords(carte([['place', 20]], objet(type, x, 10.5)), {
      ...CTX,
      fiches: new Map<string, FicheArbre>([
        ...CTX.fiches,
        ['banc', { model: 'banc', ...cases(2, 1) }],
        ['chaise-bistrot', { model: 'banc', ...cases(1, 1) }],
        ['etal-de-tourtes', { model: 'banc', ...cases(1, 1) }],
        ['ardoise-de-cafe', { model: 'banc', ...cases(1, 1) }],
        ['avis-de-belair', { model: 'banc', ...cases(1, 1) }],
        ['pot-de-fleurs', { model: 'caisse', ...cases(1, 1) }],
        ['colonne-d-affiches', { model: 'colonne', ...cases(1, 1) }],
      ]),
      tailles: new Map([
        ...CTX.tailles,
        ['banc', { w: 1, h: 0.5, haut: 0.9 }],
        ['colonne', { w: 1, h: 1, haut: 3.6 }],
      ]),
      vitrages: [
        { ...DEVANTURE, genre: 'fleuriste' },
        { ...DEVANTURE, x: 13.6, genre: 'chapelier' },
      ],
      commerces,
    });

  it('une devanture: ce qui atteint l’enseigne sort toujours, et le dit', () => {
    const [d, ...autres] = boutique('colonne-d-affiches');
    expect(autres).toEqual([]);
    expect(d?.raison).toContain('coupe l’enseigne');
  });

  it('une devanture: un banc public sort; l’étal, la terrasse et l’ardoise du commerce, non', () => {
    expect(boutique('banc').map((d) => d.regle)).toEqual(['vitrine']);
    for (const type of ['chaise-bistrot', 'etal-de-tourtes', 'ardoise-de-cafe'])
      expect(boutique(type)).toEqual([]);
  });

  it('un avis public n’est pas l’ardoise du commerce: devant une vitrine, il sort', () => {
    expect(boutique('avis-de-belair').map((d) => d.regle)).toEqual(['vitrine']);
  });

  it('le pot du fleuriste: admis devant le fleuriste, pas devant le chapelier', () => {
    const duFleuriste = new Map([['o', 'fleuriste']]);
    expect(boutique('pot-de-fleurs')).toHaveLength(1);
    expect(boutique('pot-de-fleurs', 10, duFleuriste)).toEqual([]);
    const [d, ...autres] = boutique('pot-de-fleurs', 13.6, duFleuriste);
    expect(autres).toEqual([]);
    expect(d?.raison).toContain('« fleuriste »');
  });

  it('le commerce écrit au plan passe avant la famille, et ne couvre jamais l’enseigne', () => {
    expect(boutique('ardoise-de-cafe', 10, new Map([['o', 'cafe']]))).toHaveLength(1);
    expect(boutique('colonne-d-affiches', 10, new Map([['o', 'fleuriste']]))).toHaveLength(1);
  });

  it('à cheval sur deux devantures: une seule alerte', () => {
    expect(boutique('banc', 11.8)).toHaveLength(1);
  });

  it('au débouché d’un passage piéton, des deux côtés: alerte; au-delà ou à côté: rien', () => {
    expect(regles(carte(RUE, objet('reverbere', 11.5, 11.5)))).toEqual([['debouche', 'alerte']]);
    expect(regles(carte(RUE, objet('reverbere', 9.5, 4.5)))).toEqual([['debouche', 'alerte']]);
    expect(regles(carte(RUE, objet('reverbere', 10.5, 13.5)))).toEqual([]);
    expect(regles(carte(RUE, objet('reverbere', 13.5, 11.5)))).toEqual([]);
    // À moins d'une épaule du bord des bandes: on le frôle en arrivant.
    expect(regles(carte(RUE, objet('reverbere', 12.5, 11.5)))).toEqual([['debouche', 'alerte']]);
    expect(regles(carte(RUE, objet('grille-d-arbre', 10.5, 12)))).toEqual([]);
  });

  it('dans l’axe d’un chemin qui entre sur une place: alerte; à côté de l’axe: rien', () => {
    expect(regles(carte(PLACE, objet('reverbere', 10.5, 9.5)))).toEqual([
      ['axe-de-chemin', 'alerte'],
    ]);
    expect(regles(carte(PLACE, objet('reverbere', 12.5, 9.5)))).toEqual([]);
    expect(regles(carte(PLACE, objet('reverbere', 10.5, 11.5)))).toEqual([]);
  });
});
