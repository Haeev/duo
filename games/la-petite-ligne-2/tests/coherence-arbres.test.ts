// Arbres du dehors (mots du client, 4 décembre: « l'arbre posé sur du pavé, ce qui n'est pas
// logique »): un tronc sur une terre, ou sur un pavé où son pied tient; jamais sur une chaussée ni
// sur des rails. La carte est factice: une bande par nature, un arbre posé par cas.
import { describe, expect, it } from 'vitest';
import { fabriquer } from '../outils/lieu/chaine';
import { chargerContexte, dossierPlan, lirePlan } from '../outils/lieu/source';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  accepter,
  arbresDuLieu,
  ARBRES,
  controlerArbres,
  lireEssences,
  lireExceptions,
  type CarteArbres,
  type FicheArbre,
} from '../outils/coherence';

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

describe('arbres dans l’eau, sur un ouvrage, dans un bâtiment', () => {
  const sur = (nature: string) =>
    controlerArbres(
      {
        width: 3,
        height: 3,
        terrain: { legend: [nature], runs: [0, 9] },
        objects: [arbre(1.5, 1.5)],
      },
      FICHES,
    ).map((d) => d.gravite);

  it.each(['eau', 'gue', 'ouvrage', 'passerelle-nue', 'batiment'])('tronc sur %s: erreur', (n) => {
    expect(sur(n)).toEqual(['erreur']);
  });

  it('tronc dans l’emprise d’un bâtiment, même sur l’herbe: erreur', () => {
    const c = carte([arbre(2.5, 1.5)]);
    const dedans = { ...c, buildings: { grange: { rect: { x: 2, y: 1, w: 2, h: 1 } } } };
    expect(controlerArbres(dedans, FICHES).map((d) => d.gravite)).toEqual(['erreur']);
  });

  it('le même côté de pied vaut pour les rails: alerte s’il mord sur la voie', () => {
    // Voie à y = 8,2: 0,75 m de demi-voie, plus 0,4 m de pied.
    expect(controle(arbre(2.5, 7.1))).toEqual([['a', 'alerte']]);
    expect(controle(arbre(2.5, 6.9))).toEqual([]);
  });
});

describe('arbres sur un talus', () => {
  it('terre et herbe d’une pente: rien', () => {
    expect(
      controlerArbres(
        {
          width: 3,
          height: 3,
          terrain: { legend: ['talus'], runs: [0, 9] },
          objects: [arbre(1.5, 1.5)],
        },
        FICHES,
      ),
    ).toEqual([]);
  });
});

describe('essences et exceptions du dehors', () => {
  it('les essences se lisent au manifeste des décors, états exclus', () => {
    const essences = lireEssences();
    expect(essences.has('linden-tree')).toBe(true);
    for (const autre of ['linden-tree-stump', 'tree-grate', 'coat-tree'])
      expect(essences.has(autre)).toBe(false);
  });

  it('une essence neuve est contrôlée sans toucher à l’outil', () => {
    const fiches = new Map([['saule', { model: 'willow', size: { w: 1, h: 1 }, solid: true }]]);
    const c = carte([{ id: 's', type: 'saule', x: 2.5, y: 2.5, rotation: 0 }]);
    expect(controlerArbres(c, fiches, new Set(['willow']))).toHaveLength(1);
  });

  it('une exception écrite et motivée accepte le diagnostic; inutile, elle se dit', () => {
    const trouves = controlerArbres(carte([arbre(2.5, 2.5)]), FICHES);
    const raison = 'le vieil arbre du rond-point, que la route contourne';
    const oui = accepter(trouves, [{ regle: 'arbre', sujet: 'a', raison }]);
    expect(oui.diagnostics).toEqual([]);
    expect(oui.acceptes.map((d) => [d.id, d.accepte])).toEqual([['a', raison]]);
    const non = accepter([], [{ regle: 'arbre', sujet: 'a', raison }]);
    expect(non.diagnostics.map((d) => [d.id, d.gravite])).toEqual([['a', 'alerte']]);
  });

  it('les exceptions se lisent au plan; sans raison, refusées', () => {
    const paquet = mkdtempSync(path.join(tmpdir(), 'arbres-'));
    const dossier = path.join(paquet, 'donnees-src/lieux/x/plan/dehors');
    mkdirSync(dossier, { recursive: true });
    const ecrire = (exceptions: unknown[]): void => {
      writeFileSync(
        path.join(dossier, 'exceptions.json'),
        JSON.stringify({ schema: 1, exceptions }),
      );
    };
    try {
      expect(lireExceptions('x', paquet)).toEqual([]);
      ecrire([{ regle: 'arbre', sujet: 'a', raison: 'voulu, pour l’ombre du parvis' }]);
      expect(lireExceptions('x', paquet)).toHaveLength(1);
      ecrire([{ regle: 'arbre', sujet: 'a' }]);
      expect(() => lireExceptions('x', paquet)).toThrow(/exceptions\.json/);
    } finally {
      rmSync(paquet, { recursive: true, force: true });
    }
  });
});

describe('arbres de la vraie carte d’Aubrune', () => {
  it('aucune erreur, et la règle voit bien des arbres', async () => {
    const { arbres, diagnostics } = await arbresDuLieu('aubrune');
    expect(arbres).toBeGreaterThan(10);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  }, 60_000);
});

describe('le saule de la berge, sur la vraie carte d’Aubrune', () => {
  it('dans l’eau à son ancienne place, au sec à la nouvelle', async () => {
    const fab = await fabriquer(lirePlan(dossierPlan('aubrune')), chargerContexte('aubrune'));
    const vraie = JSON.parse(fab.fichiers.get('carte.json') ?? '{}') as CarteArbres;
    const saule = (x: number, y: number) =>
      controlerArbres({ ...vraie, objects: [arbre(x, y)] }, FICHES).map((d) => d.raison);
    expect(saule(228, 128.6)).toEqual(['tronc dans l’eau (eau)']);
    expect(saule(231.5, 128.4)).toEqual([]);
  }, 60_000);
});
