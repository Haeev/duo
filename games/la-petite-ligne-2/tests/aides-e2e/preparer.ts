// Fabrique les sauvegardes de départ propres aux parcours « trophée », « demande » et « miroir »
// (`fabrique-sauvegardes-duo.prep.ts`). `globalSetup` a déjà fabriqué « aubrune-recette », dont
// elles partent. À appeler dans `test.beforeAll` du parcours.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

export function prepareSaves(): void {
  const result = spawnSync(
    'pnpm',
    [
      'exec',
      'vitest',
      'run',
      '--config',
      join(import.meta.dirname, 'vitest.prep.config.ts'),
      'tests/aides-e2e/fabrique-sauvegardes-duo.prep.ts',
    ],
    { cwd: join(import.meta.dirname, '../..'), encoding: 'utf8' },
  );
  if (result.status !== 0)
    throw new Error(`fabrication des sauvegardes en échec:\n${result.stdout}\n${result.stderr}`);
}
