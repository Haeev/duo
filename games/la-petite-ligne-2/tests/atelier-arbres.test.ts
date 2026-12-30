// L'Atelier et les arbres du dehors (`dehors/nature.json`): déplacés et retirés dans la source du
// plan, jugés par la règle des arbres de `pnpm coherence`. Sur un lieu d'essai né du gabarit.
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { enregistrerOperations, nonEnregistrable } from '../outils/atelier/enregistrement';
import {
  controlerArbres,
  lireEssences,
  type CarteArbres,
  type FicheArbre,
} from '../outils/coherence';
import { fabriquerLieu } from '../outils/lieu/chaine';
import { creerPlan, dossierGabarit, dossierPlan, lirePlan } from '../outils/lieu/source';
import type { SourceOperation } from '../src/atelier/types';

const NATURE = 'donnees-src/lieux/essai/plan/dehors/nature.json';
const CHENE = { id: 'chene-essai', type: 'chene', x: 10.5, y: 10.5, pourquoi: 'chêne du test' };

let paquet: string;
const lire = (chemin: string): string => readFileSync(path.join(paquet, chemin), 'utf8');
const ecrire = (chemin: string, data: unknown): void => {
  const file = path.join(paquet, chemin);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, null, 1));
};
const FICHES: Readonly<Record<string, FicheArbre>> = {
  chene: { model: 'oak-tree', size: { w: 1, h: 1 }, solid: true },
  'banc-factice': { model: 'bench', size: { w: 2, h: 1 }, solid: true },
  'point-de-fouille': { model: 'dig-spot', size: { w: 1, h: 1 }, solid: false },
};

beforeEach(async () => {
  paquet = mkdtempSync(path.join(tmpdir(), 'duo-arbres-'));
  cpSync(dossierGabarit(), dossierGabarit(paquet), { recursive: true });
  for (const [id, fiche] of Object.entries(FICHES))
    ecrire(`donnees/commun/meubles/${id}.json`, { id, ...fiche });
  ecrire('assets/commun/decors/decors.json', {
    models: { 'oak-tree': { family: 'arbre' }, bench: { family: 'mobilier' } },
  });
  creerPlan('essai', paquet);
  ecrire('donnees-src/lieux/essai/lot.json', {});
  const nature = JSON.parse(lire(NATURE)) as Record<string, unknown>;
  ecrire(NATURE, {
    ...nature,
    arbres: [CHENE, { ...CHENE, id: 'chene-voisin', x: 14.5 }],
    ressources: [
      { id: 'fouille-essai', nature: 'fouille', x: 20.5, y: 10.5, acte: 1, pourquoi: 'du test' },
    ],
  });
  const sols = 'donnees-src/lieux/essai/plan/dehors/sols.json';
  ecrire(sols, {
    ...(JSON.parse(lire(sols)) as Record<string, unknown>),
    rects: [
      { sol: 'route', rect: [40, 8, 4, 8], pourquoi: 'une route du test' },
      { sol: 'eau', rect: [50, 8, 4, 8], pourquoi: 'une mare du test' },
      { sol: 'place', rect: [40, 24, 8, 8], pourquoi: 'une place pavée du test' },
    ],
  });
  await fabriquerLieu('essai', { paquet });
});
afterEach(() => {
  rmSync(paquet, { recursive: true, force: true });
});

const etat = (): Record<string, string> =>
  Object.fromEntries(
    readdirSync(paquet, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => path.relative(paquet, path.join(e.parentPath, e.name)))
      .sort()
      .map((file) => [file, lire(file)]),
  );
const base = {
  fichier: 'lieux/essai/carte.json',
  liste: 'objects',
  id: CHENE.id,
  index: 0,
} as const;
const vers = (x: number, y: number, plus: object = {}): SourceOperation => ({
  ...{ op: 'deplacer', ...base, x, y, rotation: 0 },
  ...plus,
});
const arbre = (): { x: number; y: number; pourquoi: string } | undefined =>
  lirePlan(dossierPlan('essai', paquet)).nature.arbres.find((a) => a.id === CHENE.id);

describe('l’Atelier et un arbre du plan', () => {
  it('le déplace dans nature.json seul, et le lieu reste juste', async () => {
    const avant = lire(NATURE).split('\n');
    const fait = await enregistrerOperations(
      [vers(12.5, 16.5, { pourquoi: 'il gênait le chemin' })],
      { paquet },
    );
    expect(fait).toMatchObject({ enregistre: true, source: [NATURE], controle: [] });
    expect(arbre()).toEqual({ ...CHENE, x: 12.5, y: 16.5, pourquoi: 'il gênait le chemin' });
    // Trois lignes changent, aucune autre.
    const apres = lire(NATURE).split('\n');
    expect(apres).toHaveLength(avant.length);
    expect(apres.filter((l, i) => l !== avant[i])).toHaveLength(3);
    // Ce que feraient `pnpm lieu essai --verifier` et la règle des arbres de `pnpm coherence essai`.
    const { fabrication, changements } = await fabriquerLieu('essai', { paquet, verifier: true });
    expect(fabrication.rapport.erreurs).toEqual([]);
    expect(changements.filter((c) => c.etat !== 'inchangé')).toEqual([]);
    const carte = JSON.parse(lire('donnees/lieux/essai/carte.json')) as CarteArbres;
    expect(carte.objects.find((o) => o.id === CHENE.id)).toMatchObject({ x: 12.5, y: 16.5 });
    const fiches = new Map(Object.entries(FICHES));
    expect(controlerArbres(carte, fiches, lireEssences(paquet), new Map())).toEqual([]);
  });

  it('le retire', async () => {
    const fait = await enregistrerOperations([{ op: 'retirer', ...base }], { paquet });
    expect(fait).toMatchObject({ enregistre: true, source: [NATURE] });
    expect(arbre()).toBeUndefined();
    expect(lire('donnees/lieux/essai/carte.json')).not.toContain(CHENE.id);
  });

  it.each([
    ['la chaussée', 42.5, 10.5, /chene-essai.*tronc sur la chaussée \(route\)/],
    ['l’eau', 52.5, 10.5, /chene-essai.*tronc dans l’eau \(eau\)/],
  ])('refuse %s, avec le message de la règle, et n’écrit rien', async (_nom, x, y, dit) => {
    const avant = etat();
    for (const ecrit of [false, true]) {
      const juge = await enregistrerOperations([vers(x, y)], { paquet, ecrire: ecrit });
      expect(juge).toMatchObject({ enregistre: false, raison: 'controle' });
      expect(juge.controle.map((d) => d.message).join('\n')).toMatch(dit);
    }
    expect(etat()).toEqual(avant);
    // Comme toute erreur du contrôle: une raison écrite la passe.
    const malgre = await enregistrerOperations([vers(x, y)], { paquet, malgre: 'essai' });
    expect(malgre).toMatchObject({ enregistre: true, malgre: 'essai' });
  });

  it('prévient d’un pavé nu ou d’un pied gêné, sans refuser', async () => {
    const pave = await enregistrerOperations([vers(44.5, 28.5)], { paquet });
    expect(pave).toMatchObject({ enregistre: true, controle: [{ niveau: 'alerte' }] });
    expect(pave.controle[0]?.message).toMatch(/\[arbre-pave\].*sans grille/);
    // Un meuble posé sur le pied de l'arbre: c'est le même défaut.
    const banc: SourceOperation = {
      ...{ op: 'poser', fichier: base.fichier, liste: 'objects' },
      objet: {
        ...{ id: 'banc-essai', type: 'banc-factice', x: 15, y: 10.5, rotation: 0 },
        pourquoi: 'un banc sur le pied du voisin',
      },
    };
    const gene = await enregistrerOperations([banc], { paquet, ecrire: false });
    expect(gene.controle.map((d) => d.message).join('\n')).toMatch(
      /\[arbre-pied\].*chene-voisin.*banc-essai/,
    );
  });

  it('une exception écrite au plan passe, une erreur déjà là ne bloque pas', async () => {
    const plan = 'donnees-src/lieux/essai/plan/dehors/exceptions.json';
    ecrire(plan, {
      schema: 1,
      exceptions: [
        {
          ...{ regle: 'arbre', sujet: CHENE.id, place: [42.5, 10.5] },
          ...{ faute: 'tronc sur la chaussée (route)', raison: 'un vieux chêne sur la route' },
        },
      ],
    });
    const voulu = await enregistrerOperations([vers(42.5, 10.5)], { paquet });
    expect(voulu).toMatchObject({ enregistre: true, controle: [] });
    rmSync(path.join(paquet, plan));
    // D'une place interdite à une autre: refusé. Sans le bouger, son erreur était déjà là.
    const bouge = await enregistrerOperations([vers(42.5, 12.5)], { paquet });
    expect(bouge).toMatchObject({ enregistre: false, raison: 'controle' });
    const dit = await enregistrerOperations([vers(42.5, 10.5, { pourquoi: 'redit' })], { paquet });
    expect(dit).toMatchObject({ enregistre: true, controle: [{ niveau: 'erreur', ancien: true }] });
  });

  const planter = (objet: object = {}): SourceOperation => ({
    op: 'poser',
    fichier: base.fichier,
    liste: 'objects',
    objet: {
      ...{ id: 'chene-neuf', type: 'chene', x: 24.5, y: 20.5, rotation: 0 },
      pourquoi: 'de l’ombre au bord du pré',
      ...objet,
    },
  });
  const MOBILIER = 'donnees-src/lieux/essai/plan/dehors/mobilier.json';

  it('AA01: un arbre posé s’écrit dans nature.json, pas au mobilier, et se déplace aussitôt', async () => {
    const avant = lire(NATURE).split('\n');
    const mobilier = lire(MOBILIER);
    const suite = vers(26.5, 20.5, { id: 'chene-neuf' });
    const fait = await enregistrerOperations([planter(), suite], { paquet });
    expect(fait).toMatchObject({ enregistre: true, source: [NATURE], controle: [] });
    const { arbres } = lirePlan(dossierPlan('essai', paquet)).nature;
    expect(arbres.find((a) => a.id === 'chene-neuf')).toEqual({
      ...{ id: 'chene-neuf', type: 'chene', x: 26.5, y: 20.5 },
      pourquoi: 'de l’ombre au bord du pré',
    });
    expect(lire(MOBILIER)).toBe(mobilier);
    // Rien d'autre ne bouge dans le fichier: ses lignes d'avant y sont toutes, dans l'ordre.
    const apres = lire(NATURE).split('\n');
    let rang = -1;
    for (const ligne of avant) {
      rang = apres.indexOf(ligne, rang + 1);
      expect(rang, ligne).toBeGreaterThanOrEqual(0);
    }
  });

  it('AA01: un arbre posé est jugé comme les autres, et refusé tourné ou sous condition', async () => {
    const route = await enregistrerOperations([planter({ x: 42.5, y: 10.5 })], { paquet });
    expect(route).toMatchObject({ enregistre: false, raison: 'controle' });
    for (const [objet, dit] of [
      [{ rotation: 1 }, /arbre.*ne se tourne pas/],
      [{ quand: 'fete' }, /arbre.*condition/],
      [{ pourquoi: '' }, /pourquoi.*obligatoire/],
      [{ id: CHENE.id }, /existe déjà/],
    ] as const) {
      const juge = await enregistrerOperations([planter(objet)], { paquet });
      expect(juge.enregistre ? '' : juge.fautes.join('\n')).toMatch(dit);
    }
  });

  it('AA01: un arbre rangé au mobilier passe chez les arbres en le retirant puis en le posant', async () => {
    const meubles = JSON.parse(lire(MOBILIER)) as { meubles: object[] };
    const mal = { ...CHENE, id: 'chene-mal-range', x: 30.5, rotation: 0, acte: 1 };
    ecrire(MOBILIER, { ...meubles, meubles: [mal] });
    await fabriquerLieu('essai', { paquet });
    const carte = lire('donnees/lieux/essai/carte.json');
    const fait = await enregistrerOperations(
      [
        { op: 'retirer', ...base, id: mal.id },
        planter({ id: mal.id, x: mal.x, y: mal.y, pourquoi: mal.pourquoi }),
      ],
      { paquet },
    );
    expect(fait).toMatchObject({ enregistre: true, controle: [] });
    const plan = lirePlan(dossierPlan('essai', paquet));
    expect(plan.mobilier.meubles).toEqual([]);
    expect(plan.nature.arbres.map((a) => a.id)).toContain(mal.id);
    const objets = (texte: string): unknown[] =>
      (JSON.parse(texte) as CarteArbres).objects.filter((o) => o.id === mal.id);
    expect(objets(lire('donnees/lieux/essai/carte.json'))).toEqual(objets(carte));
  });

  it('refuse dès la demande ce que le plan ne sait pas écrire', async () => {
    const plan = lirePlan(dossierPlan('essai', paquet));
    const cas: [SourceOperation, RegExp][] = [
      [vers(10.5, 10.5, { rotation: 1 }), /arbre.*ne se tourne pas/],
      [vers(12.5, 10.5, { quand: 'fete' }), /arbre.*condition/],
      [{ op: 'retirer', ...base, id: 'fouille-essai' }, /ressource.*nature\.json/],
      [vers(12.5, 10.5, { id: 'verrou-v1' }), /pas un meuble du plan du dehors, ni un arbre/],
    ];
    for (const [op, dit] of cas) {
      expect(nonEnregistrable(op, plan)).toMatch(dit);
      const juge = await enregistrerOperations([op], { paquet });
      expect(juge).toMatchObject({ enregistre: false, raison: 'source' });
      expect(juge.enregistre ? '' : juge.fautes.join('\n')).toMatch(dit);
    }
    expect(nonEnregistrable(vers(12.5, 10.5), plan)).toBeNull();
  });
});
