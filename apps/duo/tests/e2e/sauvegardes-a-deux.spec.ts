// ADR 0030, vrais processus: deux Duo (Electron) reliés par la vraie liaison sur la boucle locale.
// Camille héberge et joue, Sacha héberge et retrouve la partie, puis Camille de nouveau; score et
// historique au salon après deux séances; vrai échec d'écriture (`/dev/full`) à la sortie.
// `DUO_CAPTURES_DIR`: où ranger les captures.
import { mkdir, readFile, readdir, symlink } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  FIXTURE_GAMES,
  SCREENSHOTS,
  closeDuo,
  gamePage,
  launchDuo,
  seedProfile,
  tempDataDir,
  type DuoInstance,
} from './duo';

const OUT = process.env.DUO_CAPTURES_DIR ?? SCREENSHOTS;
const SLOT = path.join('sauvegardes-locales', 'essai-pont', '1');

async function openSalon(host: DuoInstance, guest: DuoInstance): Promise<void> {
  await host.platform.getByTestId('onglet-bibliotheque').click();
  await host.platform.getByTestId('jeu-essai-pont').click();
  await expect(host.platform.getByTestId('ecran-salon-hote')).toBeVisible();
  await guest.platform.getByTestId('invitation-rejoindre').click();
  await expect(guest.platform.getByTestId('ecran-salon-invite')).toBeVisible();
}

const count = (duo: DuoInstance): Promise<number> =>
  gamePage(duo).then((page) =>
    page.evaluate(() => (window as unknown as { __essai: { count: number } }).__essai.count),
  );

async function start(host: DuoInstance, guest: DuoInstance): Promise<void> {
  if ((await guest.platform.getByTestId('salon-pret').getAttribute('aria-pressed')) === 'false')
    await guest.platform.getByTestId('salon-pret').click();
  await host.platform.getByTestId('salon-pret').click();
  for (const duo of [host, guest]) {
    const page = await gamePage(duo);
    await page.waitForFunction(
      () => (window as unknown as { __essai: { started: boolean } }).__essai.started,
    );
  }
}

async function press(duo: DuoInstance, times: number): Promise<void> {
  const page = await gamePage(duo);
  for (let i = 0; i < times; i += 1)
    await page.evaluate(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    });
}

/** Pause demandée par le jeu, puis « Retour au salon »: la voie des joueurs. */
async function leave(host: DuoInstance): Promise<void> {
  const page = await gamePage(host);
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
  });
  await host.platform.getByTestId('pause-retour-salon').click();
  await host.platform.getByTestId('arret-confirmer').click();
  await expect(host.platform.getByTestId('ecran-fin')).toBeVisible();
}

async function head(duo: DuoInstance): Promise<{ label: string; sha256: string }> {
  const text = await readFile(path.join(duo.dataDir, SLOT, 'head.json'), 'utf8');
  return JSON.parse(text) as { label: string; sha256: string };
}

test('la même partie des deux côtés, quel que soit celui qui héberge', async () => {
  test.setTimeout(180_000);
  await mkdir(OUT, { recursive: true });
  const dirs = [await tempDataDir('Camille'), await tempDataDir('Sacha')] as const;
  await seedProfile(dirs[0], 'Camille', 'orb');
  await seedProfile(dirs[1], 'Sacha', 'crescent');
  const shared = { gamesDir: FIXTURE_GAMES };
  const [camille, sacha] = await Promise.all([
    launchDuo({ dataDir: dirs[0], port: 41510, peerPort: 41515, ...shared }),
    launchDuo({ dataDir: dirs[1], port: 41515, peerPort: 41510, ...shared }),
  ]);
  try {
    await expect(camille.platform.getByTestId('presence-barre')).toContainText('Sacha est là', {
      timeout: 15_000,
    });
    await openSalon(camille, sacha);
    await start(camille, sacha);
    await press(camille, 3);
    await leave(camille);
    await expect(camille.platform.getByTestId('fin-enregistree')).toBeVisible();
    await camille.platform.getByTestId('fin-retour-salon').click();
    await sacha.platform.getByTestId('fin-retour-salon').click();
    await expect(camille.platform.getByTestId('sauvegarde-copie')).toHaveAttribute(
      'data-etat',
      'up-to-date',
    );
    expect(await head(sacha)).toEqual(await head(camille));
    await camille.platform.getByTestId('salon-sortir').click();
    await camille.platform.getByTestId('fenetre-action').click();
    await expect(sacha.platform.getByTestId('ecran-salon-invite')).toHaveCount(0);

    // Sacha héberge: la partie de Camille reprend, puis avance.
    await openSalon(sacha, camille);
    await expect(sacha.platform.getByTestId('sauvegarde-continue')).toBeChecked();
    await expect(sacha.platform.getByText('Continuer : Compteur 3')).toBeVisible();
    await start(sacha, camille);
    expect(await count(sacha)).toBe(3);
    await press(sacha, 2);
    await leave(sacha);
    await sacha.platform.getByTestId('fin-retour-salon').click();
    await camille.platform.getByTestId('fin-retour-salon').click();

    // Deux séances: le score cumulé est le même chez les deux.
    for (const duo of [camille, sacha]) {
      await expect(duo.platform.getByTestId('salon-score')).toContainText('2 séances');
      await expect(duo.platform.getByTestId('salon-score')).toContainText('Appuis ici');
      await expect(duo.platform.getByTestId('historique-entree')).toHaveCount(2);
    }
    await sacha.platform.getByTestId('salon-score').scrollIntoViewIfNeeded();
    await sacha.platform.screenshot({ path: path.join(OUT, '11-electron-score-deux-seances.png') });
    await sacha.platform.getByTestId('salon-sortir').click();
    await sacha.platform.getByTestId('fenetre-action').click();

    // Camille de nouveau, puis disque plein au moment de quitter.
    await openSalon(camille, sacha);
    await expect(camille.platform.getByText('Continuer : Compteur 5')).toBeVisible();
    await camille.platform.screenshot({ path: path.join(OUT, '12-electron-camille-reprend.png') });
    await start(camille, sacha);
    expect(await count(camille)).toBe(5);
    await press(camille, 4);
    await symlink('/dev/full', path.join(camille.dataDir, SLOT, 'head.json.tmp'));
    await leave(camille);
    await expect(camille.platform.getByTestId('fin-non-enregistree')).toContainText('disque');
    await expect(camille.platform.getByText('Progression enregistrée')).toHaveCount(0);
    await camille.platform.screenshot({ path: path.join(OUT, '13-electron-disque-plein.png') });
    for (const duo of [camille, sacha]) expect((await head(duo)).label).toBe('Compteur 5');
    const left = await readdir(path.join(camille.dataDir, SLOT));
    expect(left.filter((name) => name.endsWith('.tmp'))).toEqual([]);
  } finally {
    await Promise.all([closeDuo(sacha), closeDuo(camille)]);
  }
});
