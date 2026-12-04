/**
 * Instantanés de l'histoire (`pnpm instantanes`): lance le robot de l'histoire
 * (`tests/longues/histoire-vrais-gestes.longue.ts`), qui joue la partie par de vrais gestes et
 * enregistre une sauvegarde au format du jeu à chaque moment clé, puis affiche l'index.
 *
 *   pnpm instantanes            l'histoire principale (quelques minutes)
 *   pnpm instantanes --tout     avec les suites secondaires (plus long)
 *
 * Sorties: `.atelier/instantanes/<nom>.json` et `.atelier/instantanes/index.json` (ignorés par
 * git). Le contenu du jeu se charge par Vite (`import.meta.glob`): d'où le passage par Vitest.
 * Lancé par Node tel quel (types effacés).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const FOLDER = join(ROOT, '.atelier', 'instantanes');
const INDEX = join(FOLDER, 'index.json');

interface Entry {
  readonly name: string;
  readonly day: number;
  readonly hour: string;
  readonly season: string;
  readonly stepsPassed: number;
  readonly money: readonly number[];
  readonly cheats: number;
}

// L'index d'une passe précédente ne doit pas passer pour celui de cette passe.
rmSync(INDEX, { force: true });
const run = spawnSync(
  'pnpm',
  [
    'exec',
    'vitest',
    'run',
    '--config',
    'vitest.longues.config.ts',
    'tests/longues/histoire-vrais-gestes.longue.ts',
  ],
  {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, ROBOT_SUITES: process.argv.includes('--tout') ? '1' : '0' },
  },
);

if (!existsSync(INDEX)) {
  process.stderr.write('Aucun instantané: le robot n’a atteint aucun moment clé.\n');
  process.exit(1);
}
const index = JSON.parse(readFileSync(INDEX, 'utf8')) as Entry[];
const rows = index.map(
  (e) =>
    `${e.name.padEnd(36)} jour ${String(e.day).padStart(2)}  ${e.hour.padEnd(9)} ${e.season.padEnd(7)} étapes ${String(e.stepsPassed).padStart(3)}  argent ${e.money.join(' + ').padEnd(13)} triches ${String(e.cheats)}`,
);
process.stdout.write(`\n${String(index.length)} instantanés dans ${FOLDER}\n${rows.join('\n')}\n`);
if (run.status !== 0)
  process.stdout.write(
    '\nLe robot a signalé un blocage inconnu (voir .atelier/robot/bilan.json): les instantanés restent utilisables.\n',
  );
process.exit(run.status ?? 1);
