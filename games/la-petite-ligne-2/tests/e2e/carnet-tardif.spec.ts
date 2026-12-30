// Le carnet arrive après la première image (ADR 0029). Dans un vrai navigateur: l'invité ne reçoit
// pas son fichier. Sa touche C se dit en attente et le garde en place; refusé jusqu'au bout, il
// l'apprend et repart; revenu mais lent, sa demande suivante attend et le carnet s'ouvre. L'hôte, qui
// a le fichier, ouvre le sien du premier appui.
import { expect, test, type Page, type Route } from '@playwright/test';
import { settle } from '../aides-e2e/contenu';
import { startDuo } from '../aides-e2e/duo';
import { TEXTS } from '../../src/interface/textes';

test.use({ viewport: { width: 640, height: 360 } });

const LOT = /\/assets\/ecrans-lot-[^/]+\.js$/;

test('la touche C avant le fichier du carnet: elle attend, échoue en le disant, puis ouvre', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  let refuse = true;
  let asked = 0;
  const slow: Route[] = [];
  const duo = await startDuo(browser, 'carnet-tardif', {
    save: 'aubrune-recette',
    onGuestPage: async (page: Page) => {
      await page.context().route(LOT, async (route) => {
        asked += 1;
        if (refuse) await route.abort();
        else slow.push(route);
      });
    },
  });
  const { host, guest } = duo;
  try {
    await settle(duo, 'aubrune');
    for (const side of [host, guest]) await side.untilLit();
    const book = (side: typeof host) => side.game().locator('.lpl-ui .carnet-layer');
    const sign = guest.game().locator('.lpl-ui .lpl-attente');
    await host.press('KeyC');
    await expect(book(host)).toBeVisible({ timeout: 20_000 });
    await host.press('Backspace', 200);
    await expect(book(host)).toBeHidden();

    // Les trois essais du chargement refusés, puis les trois de la demande: il l'apprend, il est libre.
    await expect.poll(() => asked, { timeout: 40_000 }).toBe(3);
    await guest.press('KeyC');
    await expect(guest.game().locator('.lpl-ui .notice')).toContainText(
      TEXTS.notices.screen.names.notebook,
      { timeout: 40_000 },
    );
    await expect.poll(() => asked, { timeout: 40_000 }).toBe(6);
    await expect(sign).toBeHidden({ timeout: 20_000 });
    await expect(book(guest)).not.toBeAttached();

    refuse = false;
    await guest.press('KeyC');
    await expect(sign).toContainText(TEXTS.notices.screen.waiting);
    await expect(sign).toBeVisible({ timeout: 20_000 });
    expect(slow).toHaveLength(1);
    await guest.page.setViewportSize({ width: 960, height: 540 });
    await guest.page.waitForTimeout(800);
    await guest.shot('1-attente');
    for (const route of slow.splice(0)) await route.continue();
    await expect(book(guest), 'le carnet s’ouvre').toBeVisible({ timeout: 20_000 });
    await expect(sign).toBeHidden();
    await guest.shot('2-ouvert');
    await expect(book(host), 'pas chez l’hôte').toBeHidden();
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
