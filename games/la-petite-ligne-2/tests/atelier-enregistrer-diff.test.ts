// `pnpm atelier enregistrer` n'écrit que ce qui change: les autres fichiers du plan restent à
// l'octet, le fichier touché garde sa mise en forme (un plan écrit à la main, en retrait, reste en
// retrait) et ne rien changer n'écrit rien. Sur une copie temporaire du paquet.
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { enregistrerOperations } from '../outils/atelier/enregistrement';
import { retoucher } from '../outils/lieu/retouche';
import { enregistrer } from '../outils/lieu/chaine';
import { PAQUET } from '../outils/lieu/source';
import type { SourceOperation } from '../src/atelier/types';

let paquet: string;
const plan = (): string => path.join(paquet, 'donnees-src', 'lieux', 'hautefonte', 'plan');

beforeAll(() => {
  paquet = mkdtempSync(path.join(tmpdir(), 'lpl-enregistrer-'));
  for (const dir of ['donnees', 'donnees-src', 'assets'])
    cpSync(path.join(PAQUET, dir), path.join(paquet, dir), { recursive: true });
}, 60_000);
afterAll(() => {
  rmSync(paquet, { recursive: true, force: true });
});

/** Contenu et date de chaque fichier sous `dossier`. */
function photo(dossier: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of readdirSync(dossier, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const file = path.join(e.parentPath, e.name);
    out.set(
      path.relative(dossier, file).split(path.sep).join('/'),
      `${String(statSync(file).mtimeMs)} ${readFileSync(file, 'utf8')}`,
    );
  }
  return out;
}

const changed = (before: Map<string, string>, after: Map<string, string>): string[] =>
  [...new Set([...before.keys(), ...after.keys()])]
    .filter((k) => before.get(k) !== after.get(k))
    .sort();

/** Lignes retirées et ajoutées, une fois ôtés le début et la fin communs. */
function diff(before: string, after: string): { removed: string[]; added: string[] } {
  const a = before.split('\n');
  const b = after.split('\n');
  let head = 0;
  while (head < a.length && a[head] === b[head]) head += 1;
  let tail = 0;
  while (tail < a.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail += 1;
  return { removed: a.slice(head, a.length - tail), added: b.slice(head, b.length - tail) };
}

const read = (name: string): string => readFileSync(path.join(plan(), name), 'utf8');
const fileOf = (room: string): string => `lieux/hautefonte/interieurs/${room}.json`;
const pose = (room: string, id: string, x: number, y: number): SourceOperation => ({
  op: 'poser',
  fichier: fileOf(room),
  liste: 'objects',
  objet: { id, type: 'chaise', x, y, rotation: 0, pourquoi: 'essai' },
});

describe('enregistrer: rien d’autre que la pose', () => {
  it('une pose dans le hall ne touche aucun autre fichier du plan', async () => {
    const before = photo(plan());
    const text = read('interieurs/siege.json');
    const result = await enregistrerOperations([pose('siege', 'essai-chaise', 2.5, 8.5)], {
      paquet,
    });
    expect(result).toMatchObject({ enregistre: true });
    expect(changed(before, photo(plan()))).toEqual(['interieurs/siege.json']);
    const { removed, added } = diff(text, read('interieurs/siege.json'));
    expect(removed).toEqual([]);
    expect(added).toHaveLength(1);
    expect(added[0]).toContain('essai-chaise');
  }, 60_000);

  it('dans un fichier en retrait, le diff ne montre que l’objet posé', async () => {
    const before = photo(plan());
    const text = read('interieurs/siege-cinquieme.json');
    const result = await enregistrerOperations([pose('siege-cinquieme', 'essai-c5', 4.5, 6.5)], {
      paquet,
    });
    expect(result).toMatchObject({ enregistre: true });
    expect(changed(before, photo(plan()))).toEqual(['interieurs/siege-cinquieme.json']);
    const after = read('interieurs/siege-cinquieme.json');
    const { added } = diff(text, after);
    expect(after.split('\n').length - text.split('\n').length).toBe(8);
    expect(added).toHaveLength(8);
    expect(added.join('\n')).toContain('"id": "essai-c5"');
  }, 60_000);

  it('un déplacement ne change que les lignes des coordonnées, un retrait rend le fichier', async () => {
    const text = read('interieurs/siege-cinquieme.json');
    await enregistrerOperations(
      [
        {
          op: 'deplacer',
          fichier: fileOf('siege-cinquieme'),
          index: 0,
          liste: 'objects',
          id: 'essai-c5',
          x: 5.5,
          y: 6.5,
          rotation: 0,
        },
      ],
      { paquet },
    );
    const { removed, added } = diff(text, read('interieurs/siege-cinquieme.json'));
    expect([removed, added]).toEqual([['   "x": 4.5,'], ['   "x": 5.5,']]);
    const posed = read('interieurs/siege-cinquieme.json');
    await enregistrerOperations(
      [
        {
          op: 'retirer',
          fichier: fileOf('siege-cinquieme'),
          index: 0,
          liste: 'objects',
          id: 'essai-c5',
        },
      ],
      { paquet },
    );
    const without = read('interieurs/siege-cinquieme.json');
    expect(without).not.toContain('essai-c5');
    expect(posed.split('\n').length - without.split('\n').length).toBe(8);
  }, 60_000);

  it('enregistrer sans rien changer n’écrit rien', async () => {
    const before = photo(paquet);
    await enregistrerOperations([], { paquet });
    await enregistrerOperations(
      [
        {
          op: 'deplacer',
          fichier: fileOf('siege-cinquieme'),
          index: 0,
          liste: 'objects',
          id: 'essai-c5',
          x: 5.5,
          y: 6.5,
          rotation: 0,
        },
      ],
      { paquet },
    );
    expect(changed(before, photo(paquet))).toEqual([]);
  }, 60_000);
});

// La même règle à la source: la chaîne des lieux (`outils/lieu`), sans passer par l'Atelier.
describe('les opérations de la chaîne des lieux', () => {
  const chair = (dans: string, id: string, x = 3.5, y = 8.5): unknown => ({
    op: 'poser',
    dans,
    meuble: { id, type: 'chaise', x, y, rotation: 0, pourquoi: 'essai' },
  });

  it('ne change l’octet d’aucun autre fichier du plan', async () => {
    const before = photo(plan());
    await enregistrer('hautefonte', [chair('siege', 'essai-chaine')], { paquet });
    expect(changed(before, photo(plan()))).toEqual(['interieurs/siege.json']);
  }, 60_000);

  it('dans un fichier en retrait, n’ajoute que les lignes de l’objet', async () => {
    const before = photo(plan());
    const text = read('interieurs/siege-cinquieme.json');
    await enregistrer('hautefonte', [chair('siege-cinquieme', 'essai-chaine-c5', 7.5, 6.5)], {
      paquet,
    });
    expect(changed(before, photo(plan()))).toEqual(['interieurs/siege-cinquieme.json']);
    const after = read('interieurs/siege-cinquieme.json');
    expect(after.split('\n').length - text.split('\n').length).toBe(8);
  }, 60_000);
});

describe('la retouche d’un texte', () => {
  it('garde l’ordre des clés, les listes sur une ligne et ce qui est inconnu', () => {
    const text = '{\n  "b": [1, 2],\n  "liste": [ {"id": "a", "x": 1} ],\n  "a": true\n}\n';
    const avant = { a: true, b: [1, 2], liste: [{ id: 'a', x: 1 }] };
    const apres = { a: true, b: [1, 2], liste: [{ id: 'a', x: 1, quand: 'fete' }] };
    expect(retoucher(text, avant, apres)).toBe(text.replace('"x": 1}', '"x": 1, "quand": "fete"}'));
    expect(retoucher(text, avant, avant)).toBe(text);
    expect(JSON.parse(retoucher(text, avant, { ...avant, liste: [] }))).toMatchObject({
      liste: [],
    });
  });
});
