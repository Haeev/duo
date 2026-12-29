// SF04: une lecture que le système ne rend jamais ne retient ni la soirée, ni la fermeture de Duo, ni son
// verrou d'instance. Un tube nommé tient lieu de fichier muet (Linux et macOS).
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { closeDuo, launchDuo, seedProfile, tempDataDir } from './duo';

for (const [what, port] of [
  ['fichier de jeu', 41850],
  ['fichier du réseau', 41851],
] as const)
  test(`${what} muet: Duo s’ouvre, se ferme, et se relance`, async () => {
    test.setTimeout(90_000);
    const dataDir = await tempDataDir('Camille');
    await seedProfile(dataDir, 'Camille', 'orb');
    const silent =
      what === 'fichier de jeu'
        ? path.join(dataDir, 'games', 'jeu-muet', 'current.json')
        : path.join(dataDir, 'reseau.json');
    await mkdir(path.dirname(silent), { recursive: true });
    execFileSync('mkfifo', [silent]);
    const first = await launchDuo({ dataDir, port });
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
    // Journal vidé avant la sortie forcée.
    expect(await readFile(path.join(logs, name ?? ''), 'utf8')).toContain('"arrete"');
    await rm(silent);
    const again = await launchDuo({ dataDir, port });
    await expect(again.platform.getByTestId('onglet-bibliotheque')).toBeVisible();
    await closeDuo(again);
  });
