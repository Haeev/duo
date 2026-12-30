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
  carteDuLieu,
  controlerArbres,
  lireEssences,
  lireExceptions,
  texteArbres,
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
const regles = (...objects: CarteArbres['objects']) =>
  controlerArbres(carte(objects), FICHES).map((d) => d.regle);

describe('arbres du dehors', () => {
  it('sur une terre: rien, même près de la chaussée', () => {
    expect(controle(arbre(2.5, 1.5))).toEqual([]);
    // DV03: sur une terre aussi, le pied ne mord pas la chaussée.
    expect(controle(arbre(2.5, 1.9))).toEqual([['a', 'alerte']]);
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
    expect(regles(arbre(x, y), ...autour)).toEqual(['arbre-pied', 'arbre-pave']);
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
    expect(regles(arbre(2.5, 7.1))).toEqual(['arbre-pied', 'arbre-pave']);
    expect(
      controle(arbre(2.5, 6.9), { id: 'g', type: 'grille', x: 2.5, y: 6.9, rotation: 0 }),
    ).toEqual([]);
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

describe('constats de relecture sur la règle des arbres', () => {
  const fiches = new Map<string, FicheArbre>([
    ...FICHES,
    ['gros', { model: 'great-oak-tree', size: { w: 2, h: 2 }, solid: true }],
  ]);
  const sol = (
    nature: readonly string[],
    rows: readonly number[],
    objects: CarteArbres['objects'],
  ) => ({
    width: 6,
    height: rows.length,
    terrain: { legend: nature, runs: rows.flatMap((code) => [code, 6]) },
    objects,
  });

  it('un quai se reconnaît à sa donnée (sans porte), même le coin peint en rue', () => {
    const c: CarteArbres = {
      ...sol(['rue', 'quai'], [0, 1, 1], [arbre(3.5, 2.5)]),
      buildings: { q: { rect: { x: 0, y: 0, w: 6, h: 3 }, door: null } },
    };
    expect(controlerArbres(c, fiches).map((d) => d.raison)).not.toContainEqual(
      expect.stringContaining('bâtiment'),
    );
  });

  it('dans un mur de soutènement: erreur, même si la carte le peint en talus', () => {
    const c = sol(['talus'], [0, 0, 0], [arbre(1.5, 1.5)]);
    expect(controlerArbres(c, fiches)).toEqual([]);
    expect(
      controlerArbres({ ...c, soutenements: new Set([7]) }, fiches).map((d) => d.gravite),
    ).toEqual(['erreur']);
  });

  it('un gros arbre se juge sur toute son emprise, même sur la terre', () => {
    const gros = (y: number) =>
      controlerArbres(
        sol(['herbe', 'route'], [0, 0, 0, 1], [{ id: 'g', type: 'gros', x: 2.5, y, rotation: 0 }]),
        fiches,
      ).map((d) => d.regle);
    expect(gros(2)).toEqual([]);
    expect(gros(2.2)).toEqual(['arbre-pied']);
  });

  it('sur un pavé nu: alerte (tri-4); avec sa grille: rien', () => {
    const nu = sol(['place'], [0, 0, 0], [arbre(2.5, 1.5)]);
    expect(controlerArbres(nu, fiches).map((d) => [d.regle, d.gravite])).toEqual([
      ['arbre-pave', 'alerte'],
    ]);
    const grille = { id: 'g', type: 'grille', x: 2.5, y: 1.5, rotation: 0 };
    expect(controlerArbres({ ...nu, objects: [...nu.objects, grille] }, fiches)).toEqual([]);
  });

  it('une exception vaut pour une seule règle nommée', () => {
    const erreur = controlerArbres(carte([arbre(2.5, 2.5)]), fiches);
    const raison = 'voulu, pour l’essai';
    const autre = accepter(erreur, [{ regle: 'arbre-pied', sujet: 'a', raison }]);
    expect(autre.acceptes).toEqual([]);
    expect(autre.diagnostics.map((d) => [d.regle, d.gravite])).toEqual([
      ['arbre', 'erreur'],
      ['arbre-pied', 'alerte'],
    ]);
  });
});

describe('arbres de la vraie carte d’Hautefonte', () => {
  it('aucune erreur: le tilleul du parvis ne retourne pas sur la chaussée', async () => {
    const { arbres, diagnostics } = await arbresDuLieu('hautefonte');
    expect(arbres).toBeGreaterThan(10);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  }, 120_000);
});

describe('seconde relecture de la règle des arbres', () => {
  const sol = (nature: string, x = 1.5, y = 1.5) =>
    controlerArbres(
      { width: 3, height: 3, terrain: { legend: [nature], runs: [0, 9] }, objects: [arbre(x, y)] },
      FICHES,
    ).map((d) => d.regle);

  it.each(['lisiere-cloture', 'lisiere-grille', 'lisiere-mur', 'escalier'])(
    'tronc dans %s: erreur',
    (nature) => {
      expect(sol(nature)).toEqual(['arbre']);
    },
  );

  it.each(['eau', 'gue', 'ouvrage', 'passerelle-nue', 'escalier'])(
    'le pied qui mord sur %s: alerte',
    (nature) => {
      const c = {
        width: 4,
        height: 3,
        terrain: { legend: ['herbe', nature], runs: [0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 1, 2] },
        objects: [arbre(1.8, 1.5)],
      };
      expect(controlerArbres(c, FICHES).map((d) => d.regle)).toEqual(['arbre-pied']);
    },
  );

  it('pied gêné sur pavé nu: les deux règles, et l’exception de l’une laisse l’autre', () => {
    const trouves = controlerArbres(carte([arbre(2.5, 4.2)]), FICHES);
    const voulu = { regle: 'arbre-pied', sujet: 'a', raison: 'voulu, pour l’essai' };
    expect(accepter(trouves, [voulu]).diagnostics.map((d) => d.regle)).toEqual(['arbre-pave']);
  });

  it('la grille ne vaut que si le pied entier tient dans sa fonte', () => {
    const avec = (ecart: number) =>
      regles(arbre(2.5, 6.5), { id: 'g', type: 'grille', x: 2.5 + ecart, y: 6.5, rotation: 0 });
    expect(avec(0.4)).toEqual([]);
    expect(avec(0.5)).toEqual(['arbre-pave']);
  });

  it('un quai passe avant le sol peint sous le tronc', () => {
    const c: CarteArbres = {
      width: 3,
      height: 3,
      terrain: { legend: ['route'], runs: [0, 9] },
      buildings: { q: { rect: { x: 0, y: 0, w: 3, h: 3 }, door: null } },
      objects: [arbre(1.5, 1.5)],
    };
    expect(controlerArbres(c, FICHES).map((d) => d.regle)).toEqual(['arbre-pave']);
  });
});

describe('arbres de la vraie carte de Combe-Veilleuse', () => {
  it('les murs de soutènement viennent des étages, et un tronc n’y passe pas', async () => {
    const { carte: vraie } = await carteDuLieu('combe-veilleuse');
    const cases = [...(vraie.soutenements ?? [])];
    expect(cases.length).toBeGreaterThan(0);
    const raisons = cases.flatMap((i) =>
      controlerArbres(
        { ...vraie, objects: [arbre((i % vraie.width) + 0.5, Math.floor(i / vraie.width) + 0.5)] },
        FICHES,
      ).map((d) => d.raison),
    );
    expect(raisons).toContain('tronc dans un mur de soutènement');
    const { arbres, diagnostics } = await arbresDuLieu('combe-veilleuse');
    expect(arbres).toBeGreaterThan(0);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  }, 120_000);
});

describe('le quai B, sur la vraie carte d’Aubrune', () => {
  it('un arbre sur le quai n’est pas « sur la chaussée »', async () => {
    const { carte: vraie } = await carteDuLieu('aubrune');
    const sur = controlerArbres({ ...vraie, objects: [arbre(190.5, 101.5)] }, FICHES);
    expect(sur.map((d) => d.regle)).not.toContain('arbre');
    // Au bord ouest: le pied commence pile à la première colonne du quai.
    const bord = controlerArbres({ ...vraie, objects: [arbre(186, 101.5)] }, FICHES);
    expect(bord.map((d) => d.raison).join()).not.toContain('chaussée');
  }, 60_000);
});

describe('troisième relecture de la règle des arbres', () => {
  const fiches = new Map<string, FicheArbre>([
    ...FICHES,
    ['gros', { model: 'great-oak-tree', size: { w: 2, h: 2 }, solid: true }],
    ['cloture', { model: 'fence', size: { w: 2, h: 1 }, solid: true }],
  ]);
  const noms = (c: CarteArbres) => controlerArbres(c, fiches).map((d) => d.regle);
  const quai = (nature: string, x = 1.5): CarteArbres => ({
    width: 4,
    height: 3,
    terrain: { legend: [nature], runs: [0, 12] },
    buildings: { q: { rect: { x: 1, y: 0, w: 3, h: 3 }, door: null } },
    objects: [arbre(x, 1.5)],
  });

  it('ce qu’un quai porte et qui ne se marche pas reste: une grille de fer', () => {
    expect(noms(quai('lisiere-grille'))).toEqual(['arbre']);
    expect(noms(quai('trottoir'))).toEqual(['arbre-pave']);
  });

  it('la première colonne d’un quai est du quai pour le pied aussi', () => {
    expect(noms(quai('route', 1.2 + 0.2))).toEqual(['arbre-pave']);
  });

  it('un gros arbre ne tient pas dans une grille: c’est son pied qui compte', () => {
    const c = {
      ...quai('place'),
      buildings: {},
      objects: [
        { id: 'g', type: 'gros', x: 2, y: 1.5, rotation: 0 },
        { id: 'f', type: 'grille', x: 2, y: 1.5, rotation: 0 },
      ],
    };
    expect(noms(c)).toContain('arbre-pave');
  });

  it('dans une clôture posée en meuble: erreur; à 0,5 m d’elle: rien', () => {
    const avec = (y: number) =>
      noms({
        width: 6,
        height: 6,
        terrain: { legend: ['herbe'], runs: [0, 36] },
        objects: [arbre(3, y), { id: 'c', type: 'cloture', x: 3, y: 3, rotation: 0 }],
      });
    expect(avec(3)).toEqual(['arbre']);
    expect(avec(3.3)).toEqual(['arbre-pied']);
    expect(avec(3.5)).toEqual([]);
  });

  it('la sortie texte nomme la règle, et celle de l’exception inutile', () => {
    const trouves = controlerArbres(carte([arbre(2.5, 2.5)]), FICHES);
    const raison = 'voulu, pour l’essai';
    const texte = texteArbres(accepter(trouves, [{ regle: 'arbre-pied', sujet: 'a', raison }]));
    expect(texte).toContain('ERREUR  arbre  a (2.5; 2.5)');
    expect(texte).toContain('exception « arbre-pied » qui ne sert plus');
  });
});

describe('un arbre sur les vrais quais d’Hautefonte', () => {
  it('pas « sur la chaussée » au bord, mais dans la grille de fer du quai 9', async () => {
    const { carte: vraie } = await carteDuLieu('hautefonte');
    const a = (x: number, y: number) =>
      controlerArbres({ ...vraie, objects: [arbre(x, y)] }, FICHES).map((d) => d.raison);
    expect(a(150.5, 302.5)).toEqual(['tronc dans une grille (lisiere-grille)']);
    const q = vraie.buildings?.['quai-9']?.rect;
    if (q === undefined) throw new Error('quai-9 absent');
    expect(a(q.x + q.w / 2, q.y + q.h / 2).join()).not.toContain('chaussée');
  }, 120_000);
});
