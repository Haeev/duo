// P02: le vérificateur des décors ne dit « 0 erreur » que s'il a lu des modèles, et une culture ne cite
// que ceux de sa chaîne. On lance le vrai script, sans les volumes (moins d'une seconde), sur une copie du manifeste.
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const PAQUET = path.join(import.meta.dirname, '..');
const DECORS = path.join(PAQUET, 'assets/commun/decors');
const SCRIPT = path.join(PAQUET, 'assets-src/decors/recoltables-aubrune/verifier.py');
// `tomllib` arrive avec Python 3.11: sans lui, rien à lancer.
const python = spawnSync('python3', ['-c', 'import tomllib']).status === 0;
const dossiers: string[] = [];
afterAll(() => {
  for (const d of dossiers) rmSync(d, { recursive: true, force: true });
});

interface Manifeste {
  crops: Record<string, { stages: string[] }>;
}
/** Les décors livrés, avec un manifeste retouché. */
function copie(retouche: (m: Manifeste) => void): string {
  const dossier = mkdtempSync(path.join(tmpdir(), 'decors-'));
  dossiers.push(dossier);
  for (const nom of readdirSync(DECORS))
    if (nom.endsWith('.glb')) symlinkSync(path.join(DECORS, nom), path.join(dossier, nom));
  const manifeste = JSON.parse(readFileSync(path.join(DECORS, 'decors.json'), 'utf8')) as Manifeste;
  retouche(manifeste);
  writeFileSync(path.join(dossier, 'decors.json'), JSON.stringify(manifeste));
  return dossier;
}
function verifie(dossier: string, ...options: string[]): { code: number | null; dit: string } {
  const { status, stdout } = spawnSync(
    'python3',
    [SCRIPT, dossier, path.join(PAQUET, 'donnees/commun'), '--sans-volumes', ...options],
    { encoding: 'utf8', timeout: 20_000 },
  );
  return { code: status, dit: stdout };
}

describe.runIf(python)('le vérificateur des décors', () => {
  it.each(['recoltables-aubrune', 'reperes-communs'])('%s, tel que livré: 0 erreur', (chaine) => {
    const { code, dit } = verifie(DECORS, '--source', chaine);
    expect(dit).toMatch(/ 0 erreur\(s\)/);
    expect(code).toBe(0);
  });

  it('une chaîne inconnue est une erreur, pas une réussite sur zéro modèle', () => {
    const { code, dit } = verifie(DECORS, '--source', 'reperes-comuns');
    expect(dit).toContain('aucun modèle de la chaîne « reperes-comuns »');
    expect(code).toBe(1);
  });

  it('une culture qui cite un modèle livré par une autre chaîne est refusée', () => {
    const dossier = copie((m) => {
      const [culture] = Object.values(m.crops);
      if (culture === undefined) throw new Error('aucune culture');
      culture.stages[0] = 'dig-spot';
    });
    const { code, dit } = verifie(dossier);
    expect(dit).toMatch(/ERREUR culture .*modèle « dig-spot » absent/);
    expect(code).toBe(1);
    // La chaîne des repères ne juge pas les cultures des autres.
    expect(verifie(dossier, '--source', 'reperes-communs').code).toBe(0);
  });
});
