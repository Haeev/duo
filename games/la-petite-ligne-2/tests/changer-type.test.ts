// `outils/changer-type.ts` change la fiche d'un meuble dans la source du plan, dehors comme dedans,
// sans rien toucher d'autre, et prévient quand le changement ne tiendrait pas.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const PAQUET = path.join(import.meta.dirname, '..');
let racine: string;
let plan: string;

const fiche = (id: string, w: number): void => {
  const dir = path.join(racine, 'donnees', 'commun', 'meubles');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ id, size: { w, h: 1 } }));
};
const lancer = (...args: string[]): string =>
  execFileSync('node', [path.join(racine, 'outils', 'changer-type.ts'), 'essai', ...args], {
    encoding: 'utf8',
  });

beforeEach(() => {
  racine = mkdtempSync(path.join(tmpdir(), 'duo-type-'));
  mkdirSync(path.join(racine, 'outils'));
  cpSync(
    path.join(PAQUET, 'outils', 'changer-type.ts'),
    path.join(racine, 'outils', 'changer-type.ts'),
  );
  plan = path.join(racine, 'donnees-src', 'lieux', 'essai', 'plan');
  mkdirSync(path.join(plan, 'interieurs'), { recursive: true });
  mkdirSync(path.join(plan, 'dehors'));
  for (const id of ['horloge', 'pendule', 'chaise']) fiche(id, 1);
  fiche('armoire', 2);
  writeFileSync(
    path.join(plan, 'dehors', 'mobilier.json'),
    '{\n "meubles": [\n  {"id": "a", "type": "chaise", "x": 1},\n  {"id": "ville-b", "type": "horloge", "x": 2}\n ]\n}\n',
  );
  // Un meuble d'intérieur sur plusieurs lignes, comme au cinquième du siège.
  writeFileSync(
    path.join(plan, 'interieurs', 'salle.json'),
    '{\n "meubles": [\n  {\n   "id": "c5-horloge",\n   "type": "horloge",\n   "x": 3\n  },\n  {\n   "id": "c5-chaise",\n   "type": "chaise"\n  }\n ]\n}\n',
  );
});
afterEach(() => {
  rmSync(racine, { recursive: true, force: true });
});

describe('changer-type', () => {
  it('trouve un meuble d’intérieur écrit sur plusieurs lignes et ne change que son type', () => {
    const file = path.join(plan, 'interieurs', 'salle.json');
    const before = readFileSync(file, 'utf8');
    expect(lancer('c5-horloge=pendule')).toContain('rien écrit');
    expect(readFileSync(file, 'utf8')).toBe(before);
    lancer('c5-horloge=pendule', '--ecrire');
    expect(readFileSync(file, 'utf8')).toBe(before.replace('"horloge"', '"pendule"'));
  });

  it('trouve un meuble du dehors écrit sur une ligne', () => {
    lancer('a=horloge', '--ecrire');
    expect(readFileSync(path.join(plan, 'dehors', 'mobilier.json'), 'utf8')).toContain(
      '{"id": "a", "type": "horloge", "x": 1}',
    );
  });

  it('prévient pour un meuble que le générateur du plan réécrit', () => {
    expect(lancer('ville-b=pendule')).toMatch(/ville-b.*dessiner_plan\.py/);
    expect(lancer('a=horloge')).not.toMatch(/dessiner_plan/);
  });

  it('refuse un inconnu, et une autre emprise', () => {
    const refus = (change: string): string =>
      spawnSync('node', [path.join(racine, 'outils', 'changer-type.ts'), 'essai', change], {
        encoding: 'utf8',
      }).stderr;
    expect(refus('absent=chaise')).toMatch(/absent: 0 meuble/);
    expect(refus('a=armoire')).toMatch(/emprises différentes/);
    expect(refus('a=inconnue')).toMatch(/fiche inconnue/);
  });

  it('prévient quand le type retiré annonçait une vitrine', () => {
    const dir = path.join(racine, 'src', 'rendu', 'lieu', 'devantures');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'cafe.json'), JSON.stringify({ indices: ['armoire+chaise'] }));
    expect(lancer('a=horloge')).toMatch(/« chaise » annonce une vitrine/);
    expect(lancer('c5-horloge=pendule')).not.toMatch(/annonce une vitrine/);
  });
});
