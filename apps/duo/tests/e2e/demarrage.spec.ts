// SA03: un fichier de données illisible au lancement. Duo n'a pas encore de fenêtre: il doit le dire,
// l'écrire au journal, et rendre son verrou d'instance pour pouvoir être relancé.
import { spawn } from 'node:child_process';
import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import electronPath from 'electron';
import { APP_DIR, closeDuo, launchDuo, seedProfile, tempDataDir } from './duo';

interface Ended {
  readonly code: number | null;
  readonly text: string;
}

function run(dataDir: string, port: number): Promise<Ended> {
  const root = process.getuid?.() === 0 ? ['--no-sandbox'] : [];
  const child = spawn(
    electronPath as unknown as string,
    [...root, APP_DIR, `--duo-data-dir=${dataDir}`, `--duo-port=${String(port)}`],
    { cwd: APP_DIR, stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let text = '';
  child.stderr.on('data', (chunk: Buffer) => {
    text += chunk.toString('utf8');
  });
  return new Promise((resolve) => {
    // Avant la correction, Duo restait là, sans fenêtre.
    const timer = setTimeout(() => child.kill('SIGKILL'), 20_000);
    child.on('exit', (code) => {
      clearTimeout(timer);
      resolve({ code, text });
    });
  });
}

test('SA03: démarrage impossible: dit, journalisé, et Duo se relance ensuite', async () => {
  test.setTimeout(90_000);
  const dataDir = await tempDataDir('Camille');
  await seedProfile(dataDir, 'Camille', 'orb');
  // Un dossier à la place du fichier: toute lecture échoue, sur tous les systèmes.
  await mkdir(path.join(dataDir, 'machine.json'));
  const ended = await run(dataDir, 41830);
  expect(ended.code).toBe(1);
  expect(ended.text).toContain('Duo n’a pas pu démarrer');
  expect(ended.text).toContain('Tes sauvegardes n’ont pas été touchées');
  const logs = path.join(dataDir, 'logs');
  const written = await Promise.all(
    (await readdir(logs)).map((name) => readFile(path.join(logs, name), 'utf8')),
  );
  expect(written.join('')).toContain('start-failed');
  await rm(path.join(dataDir, 'machine.json'), { recursive: true });
  const again = await launchDuo({ dataDir, port: 41830 });
  await expect(again.platform.getByTestId('onglet-bibliotheque')).toBeVisible();
  await closeDuo(again);
});
