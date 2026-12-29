// Lancement ralenti par un autre programme: Duo le dit à l'écran, puis s'ouvre, ou explique son échec.
// Un tube nommé tient lieu de fichier qui ne répond pas (Linux et macOS).
import { execFileSync, spawn } from 'node:child_process';
import { readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test';
import electronPath from 'electron';
import { APP_DIR, closeDuo, launchDuo, seedProfile, tempDataDir } from './duo';

const root = process.getuid?.() === 0 ? ['--no-sandbox'] : [];
const args = (dataDir: string, port: number): string[] => [
  ...root,
  APP_DIR,
  `--duo-data-dir=${dataDir}`,
  `--duo-port=${String(port)}`,
];

async function seeded(): Promise<{ dataDir: string; file: string; kept: string }> {
  const dataDir = await tempDataDir('Camille');
  await seedProfile(dataDir, 'Camille', 'orb');
  const file = path.join(dataDir, 'settings.json');
  const kept = await readFile(file, 'utf8');
  await rm(file);
  execFileSync('mkfifo', [file]);
  return { dataDir, file, kept };
}

const titles = (app: ElectronApplication): Promise<number> =>
  app.evaluate(({ BaseWindow }) => BaseWindow.getAllWindows().length);

test('fichier lent: l’attente se dit, puis la fenêtre de Duo la remplace', async () => {
  test.setTimeout(60_000);
  const { dataDir, file, kept } = await seeded();
  const app = await electron.launch({ args: args(dataDir, 41840), cwd: APP_DIR });
  const waiting = await app.firstWindow({ timeout: 12_000 });
  await expect(waiting.getByRole('status')).toHaveText(
    'Duo attend qu’un autre programme libère ses fichiers.',
  );
  if (process.env.DUO_CAPTURES_DIR !== undefined)
    await waiting.screenshot({
      path: path.join(process.env.DUO_CAPTURES_DIR, '62-attente-au-lancement.png'),
    });
  // Un second double-clic ne lance rien d'autre, et ne ferme rien.
  const second = spawn(electronPath as unknown as string, args(dataDir, 41840), { cwd: APP_DIR });
  await new Promise((resolve) => second.on('exit', resolve));
  expect(await titles(app)).toBe(1);
  // Le fichier répond enfin: celui qui attend reçoit son contenu, les suivants un vrai fichier.
  await writeFile(`${file}.neuf`, kept);
  await writeFile(file, kept);
  await rename(`${file}.neuf`, file);
  await expect
    .poll(() => app.windows().some((page) => page.url().startsWith('duo://app/')), {
      timeout: 15_000,
    })
    .toBe(true);
  await expect.poll(() => titles(app)).toBe(1);
  await app.close();
});

test('fichier qui ne répond jamais: Duo l’explique et se ferme', async () => {
  test.setTimeout(60_000);
  const { dataDir, file, kept } = await seeded();
  const child = spawn(electronPath as unknown as string, args(dataDir, 41841), {
    cwd: APP_DIR,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  let text = '';
  child.stderr.on('data', (chunk: Buffer) => {
    text += chunk.toString('utf8');
  });
  const from = Date.now();
  await new Promise((resolve) => {
    const timer = setTimeout(() => child.kill('SIGKILL'), 40_000);
    child.on('exit', () => {
      clearTimeout(timer);
      resolve(null);
    });
  });
  expect(Date.now() - from).toBeLessThan(25_000);
  expect(text).toContain('Un autre programme tient les fichiers de Duo');
  // Écrit avant la sortie forcée, et le verrou d'instance est rendu: Duo se relance.
  const logs = path.join(dataDir, 'logs');
  const written = await Promise.all(
    (await readdir(logs)).map((name) => readFile(path.join(logs, name), 'utf8')),
  );
  expect(written.join('')).toContain('start-failed');
  await rm(file);
  await writeFile(file, kept);
  const again = await launchDuo({ dataDir, port: 41841 });
  await expect(again.platform.getByTestId('onglet-bibliotheque')).toBeVisible();
  await closeDuo(again);
});
