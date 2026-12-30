// GW01, GW03: les opérations d'une page de l'Atelier fermée ne se perdent pas, quelle que soit leur
// branche, et même quand on n'a pas pu les mettre à l'abri.
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { brancheExiste } from '../outils/atelier/attente';
import { PagesAMain, type Signe } from '../outils/atelier/pages';
import type { SourceOperation } from '../src/atelier/types';

const retirer = (id: string): SourceOperation => ({
  ...{ op: 'retirer', fichier: 'lieux/aubrune/carte.json', liste: 'objects', id, index: 0 },
});
const signe = (page: string, operations: Signe['operations'], extra: object = {}): Signe => ({
  ...{ page, avant: null, operations, reprises: [], laissees: [] },
  ...extra,
});

let dossier = '';
let branche = 'lot-a';
let effacees: string[] = [];
const session = (): PagesAMain =>
  new PagesAMain(
    path.join(dossier, 'en-attente.json'),
    () => branche,
    () => 0,
    (nom) => !effacees.includes(nom),
  );
beforeEach(() => {
  dossier = mkdtempSync(path.join(tmpdir(), 'duo-reprise-'));
  branche = 'lot-a';
  effacees = [];
});
afterEach(() => {
  rmSync(dossier, { recursive: true, force: true });
});

it('GW01: une page à deux branches se reprend moitié par moitié, chacune sur la sienne', () => {
  const une = session();
  une.signe(signe('un', [retirer('a')]));
  branche = 'lot-b';
  une.signe(signe('un', [retirer('a'), retirer('b')]));
  const suite = session();
  const lue = suite.signe(signe('deux', null));
  expect(lue.aReprendre).toEqual([
    expect.objectContaining({ page: 'un', operations: [retirer('b')] }),
  ]);
  expect(lue.avis).toMatch(/1 opération.*attendent la branche lot-a: retirer a/);
  suite.signe(signe('deux', [retirer('b')], { reprises: ['un'] }));
  expect(suite.enregistree('deux')).toBeNull();
  // Celle de l'autre branche a survécu à la reprise, et revient chez elle.
  branche = 'lot-a';
  expect(session().signe(signe('trois', null)).aReprendre).toEqual([
    expect.objectContaining({ page: 'un', operations: [retirer('a')] }),
  ]);
});

it('GW01: faite sur un arbre détaché ou une branche effacée, elle est proposée, et le dit', () => {
  branche = 'ba34c1d39';
  session().signe(signe('un', [retirer('a')]));
  branche = 'lot-a';
  effacees = ['ba34c1d39'];
  const suite = session();
  expect(suite.signe(signe('deux', null)).aReprendre).toHaveLength(1);
  const { avis } = suite.signe(signe('deux', [retirer('a')], { reprises: ['un'] }));
  expect(avis).toMatch(/ATTENTION, 1 opération.*ba34c1d39/s);
  expect(() => {
    suite.avantDEnregistrer('deux', [retirer('a')]);
  }).toThrow(/Rien n'est écrit/);
});

it('GW01: git dit quelles branches existent', () => {
  const git = (...args: string[]): void => {
    expect(spawnSync('git', args, { cwd: dossier }).status, args.join(' ')).toBe(0);
  };
  git('init', '-q', '-b', 'tronc');
  const auteur = ['-c', 'user.name=essai', '-c', 'user.email=essai@exemple.invalid'];
  git(...auteur, 'commit', '-q', '--allow-empty', '--no-gpg-sign', '-m', 'essai');
  expect(brancheExiste(dossier, 'tronc')).toBe(true);
  expect(brancheExiste(dossier, 'ba34c1d39')).toBe(false);
});

it('GW03: mise à part impossible: laissées ou tombées, elles restent, et sont proposées encore', () => {
  const tombees = path.join(dossier, 'en-attente.tombees.json');
  const une = session();
  une.signe(signe('un', [retirer('a')]));
  une.signe(signe('deux', [retirer('b'), retirer('c')]));
  // Un dossier tient le nom du fichier: rien ne peut s'y écrire.
  mkdirSync(tombees);
  writeFileSync(path.join(tombees, 'plein'), '');
  const { avis } = une.signe(
    signe('trois', [retirer('c')], { reprises: ['deux'], laissees: ['un'] }),
  );
  expect(avis).toMatch(/pas pu garder à part.*retirer b.*retirer a.*la prochaine page/s);
  rmSync(tombees, { recursive: true });
  const suite = session();
  expect(
    suite
      .signe(signe('quatre', null, { avant: 'trois' }))
      .aReprendre.map(({ page, noms }) => `${page}: ${noms}`)
      .sort(),
  ).toEqual(['deux: retirer b (aubrune)', 'trois: retirer c (aubrune)', 'un: retirer a (aubrune)']);
  // Le disque répond de nouveau: laissées, elles vont à part, une seule fois.
  suite.signe(signe('quatre', [], { laissees: ['un', 'deux', 'trois'] }));
  expect(readdirSync(dossier)).toEqual(['en-attente.tombees.json']);
  expect(JSON.parse(readFileSync(tombees, 'utf8'))).toHaveLength(3);
});
