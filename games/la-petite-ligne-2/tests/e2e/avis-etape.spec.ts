// L'avis d'étape dit à l'autre joueur ce qui vient d'être fait (CQ01): l'hôte parle seul à Firmin,
// l'invité lit le fait. Sauvegarde « aubrune-acte2 »; l'hôte est posé à côté de Firmin.
import { expect, test } from '@playwright/test';
import { settle } from '../aides-e2e/contenu';
import { readToEnd, talkScreen } from '../aides-e2e/conversation';
import { startDuo } from '../aides-e2e/duo';

test.use({ viewport: { width: 320, height: 180 } });

test('le fait accompli se lit chez l’autre joueur', async ({ browser }) => {
  test.setTimeout(600_000);
  const duo = await startDuo(browser, 'avis-etape', { save: 'aubrune-acte2' });
  const { host, guest } = duo;
  await settle(duo, 'aubrune');
  const hi = await host.local();
  await duo.setMinutes(600);
  const around = [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ] as const;
  let talking = false;
  for (let i = 0; i < 60 && !talking; i++) {
    const firmin = (await host.world())?.places.aubrune?.villagers?.firmin?.body;
    const [dx, dy] = around[i % around.length] ?? around[0];
    if (firmin === undefined || firmin.x < 0) {
      await host.page.waitForTimeout(500);
      continue;
    }
    await duo.teleport(hi, firmin.x + dx, firmin.y + dy, Math.atan2(-dy, -dx));
    await host.page.waitForTimeout(400);
    if ((await host.aim(hi))?.id !== 'firmin') continue;
    await host.press('Space');
    await host.page.waitForTimeout(1000);
    talking = (await talkScreen(host)).state !== 'closed';
  }
  expect(talking, 'conversation avec Firmin').toBe(true);
  await readToEnd(host);
  const notice = guest.game().locator('.lpl-ui .notice');
  await expect(notice).toContainText('Firmin veut faire revenir le train.', { timeout: 30_000 });
  // Le temps d'agrandir la fenêtre, elle se dit en arrière-plan: l'avis attend (CM06).
  await guest.game().evaluate(() => {
    document.hasFocus = () => false;
  });
  await guest.page.setViewportSize({ width: 1536, height: 864 });
  await guest.page.waitForTimeout(3000);
  await expect(notice).toBeVisible();
  await guest.shot('1-avis-invite');
  await expect(host.game().locator('.lpl-ui .notice')).not.toContainText('Étape franchie');
  expect(duo.errors).toEqual([]);
  await duo.close();
});
