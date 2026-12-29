// L'avis d'étape tient en trois lignes à toute largeur de fenêtre (CY04), dès 960 points, la plus
// petite que Duo accepte; il ne croise jamais le rappel de décision du centre, qui passe dessous.
import { expect, test } from '@playwright/test';
import { settle } from '../aides-e2e/contenu';
import { readToEnd, talkScreen } from '../aides-e2e/conversation';
import { startDuo } from '../aides-e2e/duo';

test.use({ viewport: { width: 320, height: 180 } });

/** Des avis de cent signes, les plus hauts relevés sur les textes livrés. */
const LONGEST = [
  '2 étapes franchies à deux. La Compagnie a volé la minute, dit Honorine. Odette a donné des graines.',
  '2 étapes franchies par Alix. Basile a le bois du plancher. Firmin a compté\u00a0: il manque cinq âmes.',
  '2 étapes, dont celle-ci. Mado a reforgé une hache. L’autre attend ses pierres. À\u00a0lire\u00a0au\u00a0carnet\u00a0(C).',
];

test('en fenêtre étroite, l’avis tient en trois lignes et le rappel passe dessous', async ({
  browser,
}) => {
  test.setTimeout(600_000);
  const duo = await startDuo(browser, 'avis-etroit', { save: 'aubrune-acte2' });
  const { host, guest } = duo;
  await settle(duo, 'aubrune');
  const hi = await host.local();
  await duo.setMinutes(600);

  for (const width of [960, 1280, 1536]) {
    await guest.page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
    await guest.page.waitForTimeout(1000);
    const lines = await guest.game().evaluate((texts) => {
      const layer = document.querySelector<HTMLElement>('.lpl-ui') ?? undefined;
      const notice = layer?.querySelector<HTMLElement>('.notice');
      if (layer === undefined || notice === null || notice === undefined) return [];
      const before = layer.style.zoom;
      // Aux trois tailles d'interface (`UI_SCALE_FACTOR`), avec la place de l'icône.
      const counts = [1, 1.08, 1.15].flatMap((zoom) => {
        layer.style.zoom = String(zoom);
        return texts.map((said) => {
          const copy = notice.cloneNode(true) as HTMLElement;
          const [ic, text] = copy.children as unknown as [HTMLElement, HTMLElement];
          copy.hidden = false;
          ic.style.minWidth = '1.5rem';
          text.textContent = said;
          layer.append(copy);
          const count = Math.round(
            text.offsetHeight / parseFloat(getComputedStyle(text).lineHeight),
          );
          copy.remove();
          return count;
        });
      });
      layer.style.zoom = before;
      return counts;
    }, LONGEST);
    expect(lines, `${String(width)} points`).toHaveLength(9);
    expect(Math.max(...lines), `${String(width)} points`).toBeLessThanOrEqual(3);
  }

  await guest.page.setViewportSize({ width: 960, height: 540 });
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
  // Un rappel de décision au centre, à sa largeur maximale.
  await guest.game().evaluate(() => {
    const banner = document.querySelector<HTMLElement>('.lpl-ui > .decision-rappel');
    const text = banner?.querySelector('.decision-rappel__texte');
    if (banner === null || text === null || text === undefined) return;
    text.textContent = 'Alix a choisi, à toi de dire ton choix à Achille. '.repeat(3);
    banner.hidden = false;
  });
  await readToEnd(host);
  const notice = guest.game().locator('.lpl-ui .notice');
  await expect(notice).toContainText('Firmin veut faire revenir le train.', { timeout: 30_000 });
  const cross = await guest.game().evaluate(() => {
    const box = (s: string): DOMRect | undefined =>
      document.querySelector(`.lpl-ui > ${s}`)?.getBoundingClientRect();
    const [a, b] = [box('.notice'), box('.decision-rappel')];
    if (a === undefined || b === undefined || a.width === 0 || b.width === 0) return null;
    return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  });
  expect(cross).toBe(false);
  // L'avis parti, le rappel remonte à sa place.
  await expect(notice).toBeHidden({ timeout: 20_000 });
  await expect
    .poll(async () => (await guest.game().locator('.lpl-ui > .decision-rappel').boundingBox())?.y)
    .toBeLessThan(20);
  expect(duo.errors).toEqual([]);
  await duo.close();
});
