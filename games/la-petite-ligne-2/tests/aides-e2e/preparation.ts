// `globalSetup` de Playwright: fabrique les sauvegardes de départ avant les parcours.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

// Deux fichiers, à la suite: le second part de « aubrune-recette », fabriquée par le premier.
const FABRIQUES = [
  'tests/aides-e2e/fabrique-sauvegardes.prep.ts',
  'tests/aides-e2e/fabrique-sauvegardes-duo.prep.ts',
];

export default function setup(): void {
  for (const fichier of FABRIQUES) {
    const result = spawnSync(
      'pnpm',
      // Le filtre est nécessaire: `mergeConfig` ajoute `*.prep.ts` aux motifs de la base
      // (`*.test.ts`) au lieu de les remplacer, et toute la suite rapide passait avant chaque recette.
      [
        'exec',
        'vitest',
        'run',
        '--config',
        join(import.meta.dirname, 'vitest.prep.config.ts'),
        fichier,
      ],
      { cwd: join(import.meta.dirname, '../..'), encoding: 'utf8' },
    );
    if (result.status !== 0)
      throw new Error(
        `fabrication des sauvegardes de départ en échec (${fichier}):\n${result.stdout}\n${result.stderr}`,
      );
  }
}
