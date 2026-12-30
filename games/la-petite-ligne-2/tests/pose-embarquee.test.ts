// Le jeu et le contrôle de cohérence lisent les mêmes mesures de pose, mais le jeu livré n'embarque que
// ce qu'il lit (`donnees-src/pose/`, ADR 0029): une règle de plus au studio ne pèse pas au démarrage.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import { stripNotes, withoutProductionNotes } from '../outils/notes-de-production';
import { FamillesDuJeuSchema, FamillesSchema, resoudrePose } from '../src/donnees/pose-regles';
import { POSE_FAMILIES } from '../src/simulation/logement/familles';
import { HOUSING_TUNING } from '../src/simulation/logement/reglages';

const POSE = path.join(import.meta.dirname, '../donnees-src/pose');
const REGLES = path.join(POSE, 'regles.json');
const FAMILLES = path.join(POSE, 'familles.json');
const lire = (file: string): unknown => JSON.parse(readFileSync(file, 'utf8'));

describe('mesures de pose embarquées', () => {
  it('le jeu lit le mètre de la porte à la source du contrôle', () => {
    const { portes } = lire(REGLES) as { portes: { degagement: number } };
    expect(portes.degagement).toBeGreaterThan(0);
    expect(HOUSING_TUNING.doorClearance).toBe(portes.degagement);
  });

  it('sans les phrases du studio, chaque famille donne la même règle résolue', () => {
    const entier = v.parse(FamillesSchema, lire(FAMILLES));
    const livre = v.parse(
      FamillesDuJeuSchema,
      stripNotes(FAMILLES, readFileSync(FAMILLES, 'utf8')),
    );
    expect(livre).toEqual(POSE_FAMILIES);
    expect(livre.defaut).toEqual(entier.defaut);
    const noms = Object.keys(entier.familles);
    expect(Object.keys(livre.familles)).toEqual(noms);
    expect(noms.length).toBeGreaterThan(10);
    const fiche = { id: 'essai', w: 2, h: 1, solid: true, top: 0.7, briques: ['sit'] };
    for (const family of noms) {
      const avec = { ...fiche, placement: { family } };
      expect(resoudrePose(avec, livre), family).toEqual(resoudrePose(avec, entier));
    }
  });

  it('la fabrication n’emporte ni les règles ni les phrases, et garde les mesures', async () => {
    // Le vrai module du jeu, fabriqué seul: ce qu'il emporte se lit en clair.
    const logement = path.join(import.meta.dirname, '../src/simulation/logement');
    const fabrique = async (input: string): Promise<string> => {
      const out = await build({
        configFile: false,
        logLevel: 'silent',
        plugins: [withoutProductionNotes()],
        build: { write: false, minify: false, lib: { entry: input, formats: ['es'] } },
      });
      const [first] = Array.isArray(out) ? out : [out];
      if (!('output' in first)) throw new Error('rien de fabriqué');
      return first.output.map((o) => (o.type === 'chunk' ? o.code : '')).join('');
    };
    const familles = await fabrique(path.join(logement, 'familles.ts'));
    expect(familles).toContain('against');
    for (const { dit } of Object.values(v.parse(FamillesSchema, lire(FAMILLES)).familles))
      expect(familles).not.toContain(dit);
    const reglages = await fabrique(path.join(logement, 'reglages.ts'));
    expect(reglages).toContain('doorClearance');
    const { regles } = lire(REGLES) as { regles: Record<string, { dit: string }> };
    for (const { dit } of Object.values(regles)) expect(reglages).not.toContain(dit);
  });

  it('aucun module du jeu n’importe un fichier de pose en entier, sauf les familles', () => {
    const src = path.join(import.meta.dirname, '../src');
    const entiers = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts') && !file.startsWith('atelier'))
      .flatMap((file) => {
        const text = readFileSync(path.join(src, file), 'utf8');
        return [
          ...text.matchAll(/^import (\w+) from '[^']*donnees-src\/pose\/([\w-]+\.json)'/gm),
        ].map((m) => m[2] ?? '');
      });
    expect(entiers).toEqual(['familles.json']);
  });
});
