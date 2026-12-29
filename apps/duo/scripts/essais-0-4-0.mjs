// Essais avec le vrai code de Duo 0.4.0, tiré de l'historique du dépôt: voir tests/avec-0-4-0/README.md.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(app, '../..');
const TAG = 'v0.4.0';

const old = realpathSync(mkdtempSync(path.join(tmpdir(), 'duo-0-4-0-')));
try {
  const archive = execFileSync(
    'git',
    ['archive', TAG, 'apps/duo/src', 'packages', 'design/identite/b'],
    {
      cwd: repo,
      maxBuffer: 1024 ** 3,
    },
  );
  // Ses tsconfig nomment un paquet qui n'est pas installé là: Vite n'en a pas besoin.
  execFileSync('tar', ['-x', '-C', old, '--exclude=tsconfig*.json'], { input: archive });
  const vitest = path.join(app, 'node_modules/vitest/vitest.mjs');
  const names = process.argv.slice(2);
  process.exitCode =
    spawnSync(
      process.execPath,
      [
        vitest,
        'run',
        '--config',
        path.join(app, 'tests/avec-0-4-0/vitest.config.mjs'),
        ...(names.length > 0 ? names : ['un-seul-a-jour']),
      ],
      { cwd: app, stdio: 'inherit', env: { ...process.env, DUO_0_4_0: old } },
    ).status ?? 1;
} finally {
  rmSync(old, { recursive: true, force: true });
}
