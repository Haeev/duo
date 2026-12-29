// SF04: une lecture que le système ne rend jamais ne retient ni la soirée, ni la fermeture de Duo, ni son
// verrou d'instance. Un tube nommé tient lieu de fichier muet (Linux et macOS).
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { closeDuo, launchDuo, seedProfile, tempDataDir } from './duo';

test('fichier de jeu muet: Duo s’ouvre, se ferme, et se relance', async () => {
  test.setTimeout(90_000);
  const dataDir = await tempDataDir('Camille');
  await seedProfile(dataDir, 'Camille', 'orb');
  const game = path.join(dataDir, 'games', 'jeu-muet');
  await mkdir(game, { recursive: true });
  execFileSync('mkfifo', [path.join(game, 'current.json')]);
  const first = await launchDuo({ dataDir, port: 41850 });
  await expect(first.platform.getByTestId('onglet-bibliotheque')).toBeVisible();
  const child = first.app.process();
  const ended = new Promise((resolve) => child.on('exit', resolve));
  await first.app.evaluate(({ app }) => {
    app.quit();
  });
  await Promise.race([
    ended,
    new Promise((_resolve, reject) =>
      setTimeout(() => {
        reject(new Error('Duo ne se ferme pas'));
      }, 20_000),
    ),
  ]);
  const logs = path.join(dataDir, 'logs');
  const [name] = await readdir(logs);
  expect(await readFile(path.join(logs, name ?? ''), 'utf8')).toContain('game-files-held');
  await rm(game, { recursive: true });
  const again = await launchDuo({ dataDir, port: 41850 });
  await expect(again.platform.getByTestId('onglet-bibliotheque')).toBeVisible();
  await closeDuo(again);
});
