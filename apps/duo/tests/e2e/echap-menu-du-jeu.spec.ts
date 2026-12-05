// Échap au jeu (pont 1.2, ADR 0025, partie A) dans la vraie application: deux Duo, le jeu
// d'essai en mode `echap=jeu`, de vraies touches (xdotool) qui passent par `before-input-event`.
// Le cas du jeu qui ne prend pas Échap (pause immédiate) reste couvert par partie-a-deux.spec.ts.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { expect, test, type Page } from '@playwright/test';
import {
  FIXTURE_GAMES,
  SCREENSHOTS,
  closeDuo,
  gamePage,
  launchDuo,
  pressNativeKey,
  seedProfile,
  tempDataDir,
  type DuoInstance,
} from './duo';

interface EssaiState {
  started: boolean;
  paused: boolean;
  menuOpen: boolean;
  escapes: number;
}

function essai(page: Page): Promise<EssaiState> {
  return page.evaluate(() => (window as unknown as { __essai: EssaiState }).__essai);
}

/** Échap tenue `ms` millisecondes dans la vue jeu (G2). */
async function holdEscape(instance: DuoInstance, ms: number): Promise<void> {
  await instance.app.evaluate(({ BaseWindow, webContents }) => {
    BaseWindow.getAllWindows()[0]?.focus();
    webContents
      .getAllWebContents()
      .find((contents) => contents.getURL().startsWith('duo-game://'))
      ?.focus();
  });
  const run = promisify(execFile);
  await run('xdotool', ['keydown', 'Escape']);
  await new Promise((resolve) => setTimeout(resolve, ms));
  await run('xdotool', ['keyup', 'Escape']);
}

async function resumeBoth(camille: DuoInstance, sacha: DuoInstance, games: Page[]): Promise<void> {
  await camille.platform.getByTestId('pause-reprendre').click();
  await sacha.platform.getByTestId('pause-reprendre').click();
  for (const game of games) {
    await expect.poll(async () => (await essai(game)).paused, { timeout: 10_000 }).toBe(false);
  }
}

test('un jeu qui prend Échap: menu du jeu, panneau local, garde-fous', async () => {
  const port = 41350;
  const camilleDir = await tempDataDir('Camille');
  const sachaDir = await tempDataDir('Sacha');
  await seedProfile(camilleDir, 'Camille', 'orb');
  await seedProfile(sachaDir, 'Sacha', 'crescent');
  const common = { gamesDir: FIXTURE_GAMES, gameQuery: 'echap=jeu' };
  const camille = await launchDuo({ dataDir: camilleDir, port, peerPort: port + 5, ...common });
  const sacha = await launchDuo({ dataDir: sachaDir, port: port + 5, peerPort: port, ...common });
  try {
    await expect(camille.platform.getByTestId('presence-barre')).toContainText('Sacha est là', {
      timeout: 10_000,
    });
    await camille.platform.getByTestId('onglet-bibliotheque').click();
    await camille.platform.getByTestId('jeu-essai-pont').click();
    await expect(camille.platform.getByTestId('ecran-salon-hote')).toBeVisible();
    await sacha.platform.getByTestId('invitation-rejoindre').click();
    await expect(sacha.platform.getByTestId('ecran-salon-invite')).toBeVisible();
    await camille.platform.getByTestId('salon-pret').click();
    const [gameCamille, gameSacha] = await Promise.all([gamePage(camille), gamePage(sacha)]);
    for (const game of [gameCamille, gameSacha]) {
      await expect.poll(async () => (await essai(game)).started, { timeout: 15_000 }).toBe(true);
    }
    const games = [gameCamille, gameSacha];

    // L'indice de début de partie suit l'annonce du jeu.
    await expect(camille.platform.getByTestId('indice-pause')).toContainText('Échap tenue');

    // Échap ouvre le menu du jeu: pas de pause, ni ici ni chez l'autre.
    await pressNativeKey(camille, 'Escape');
    await expect.poll(async () => (await essai(gameCamille)).menuOpen).toBe(true);
    await gameCamille.waitForTimeout(1500);
    expect((await essai(gameCamille)).paused).toBe(false);
    expect((await essai(gameSacha)).paused).toBe(false);
    await expect(camille.platform.getByTestId('superposition-pause')).toBeHidden();
    await pressNativeKey(camille, 'Escape');
    await expect.poll(async () => (await essai(gameCamille)).menuOpen).toBe(false);
    expect((await essai(gameCamille)).escapes).toBe(2);

    // Réglages et touches: panneau local chez Camille seulement, la partie continue.
    await gameCamille.keyboard.press('KeyM');
    await expect(camille.platform.getByTestId('panneau-reglages')).toBeVisible();
    await expect(sacha.platform.getByTestId('panneau-reglages')).toBeHidden();
    expect((await essai(gameSacha)).paused).toBe(false);
    await camille.platform.screenshot({
      path: path.join(SCREENSHOTS, 'echap-panneau-reglages.png'),
    });
    await camille.platform.keyboard.press('Escape');
    await expect(camille.platform.getByTestId('panneau-reglages')).toBeHidden();

    // G1: le jeu ne répond plus à Échap, la pause commune s'ouvre au bout d'1 s chez les deux.
    await gameCamille.keyboard.press('KeyJ');
    await pressNativeKey(camille, 'Escape');
    await expect(camille.platform.getByTestId('superposition-pause')).toBeVisible({
      timeout: 5000,
    });
    await expect(sacha.platform.getByTestId('superposition-pause')).toContainText(
      'Pause demandée par Camille.',
    );
    await resumeBoth(camille, sacha, games);
    await gameCamille.keyboard.press('KeyJ');

    // G2: Échap tenue 1 s, la pause s'ouvre malgré l'accusé du jeu.
    await holdEscape(camille, 1400);
    await expect(camille.platform.getByTestId('superposition-pause')).toBeVisible({
      timeout: 5000,
    });
    await expect.poll(async () => (await essai(gameSacha)).paused).toBe(true);
    await resumeBoth(camille, sacha, games);

    // Quitter la partie: confirmation de Duo, puis les deux reviennent.
    await gameCamille.keyboard.press('KeyQ');
    await expect(camille.platform.getByTestId('panneau-quitter')).toBeVisible();
    await expect(camille.platform.getByTestId('arret-retour')).toBeFocused();
    await camille.platform.getByTestId('arret-confirmer').click();
    await expect(camille.platform.getByTestId('ecran-fin')).toBeVisible({ timeout: 10_000 });
    await expect(sacha.platform.getByTestId('ecran-fin')).toBeVisible({ timeout: 10_000 });
  } finally {
    await closeDuo(camille);
    await closeDuo(sacha);
  }
});
