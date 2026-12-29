// Le réveil du départ se choisit au lit (BR01, BR06): l'invité se couche le premier à la pension, la
// bulle lui propose « Réveil pour le train », il le met et les deux lisent l'avis; l'hôte se couche à
// son tour, et le duo est debout à 5 h, le même jour. Sauvegarde « aubrune-depart ».
import { expect, test, type Browser } from '@playwright/test';
import { startDuo } from '../aides-e2e/duo';
import { agreedAim, placeAt, settle, shot, uiText } from '../aides-e2e/contenu';
import { Journal, seats } from '../aides-e2e/prologue';

test.use({ viewport: { width: 320, height: 180 } });

/** Au bord des deux lits de la pension (`interieurs/epicerie-etage.json`, pièce posée en (58; 210)). */
const BEDSIDE = [
  { x: 59.5, y: 211.5 },
  { x: 61.5, y: 211.5 },
] as const;
const BUBBLE = '.lpl-ui .prompt';
const NOTICE = '.lpl-ui .notice';

/** À 21 h, chacun debout devant son lit de la pension, le lieu chargé chez les deux. */
async function bedtime(browser: Browser, slug: string) {
  const journal = new Journal(`${slug}-releves.txt`);
  const duo = await startDuo(browser, slug, { save: 'aubrune-depart' });
  const { host, guest } = duo;
  const [h, g] = await seats(duo);
  await duo.setMinutes(21 * 60);
  await placeAt(duo, journal, h.index, BEDSIDE[0], 'lit 1', Math.PI);
  await placeAt(duo, journal, g.index, BEDSIDE[1], 'lit 2', Math.PI);
  await settle(duo, 'aubrune', 9);
  const day = (await duo.until(host, 'monde lu', () => true)).common.day;

  for (const seat of [h, g])
    await expect
      .poll(async () => (await agreedAim(duo, seat))?.verb ?? null, { timeout: 30_000 })
      .toBe('Se coucher');
  return { duo, host, guest, day };
}

test('R1 réveil du départ: choisi au lit, lu par les deux, debout à 5 h', async ({ browser }) => {
  test.setTimeout(600_000);
  const { duo, host, guest, day } = await bedtime(browser, 'r1-reveil');
  await guest.press('Space');
  await expect
    .poll(async () => await uiText(guest, BUBBLE), { timeout: 30_000 })
    .toMatch(/Réveil pour le train.*Dormir sans réveil/);
  expect(await uiText(host, BUBBLE), 'debout: rien que le lit').toContain('Se coucher');
  await shot(guest, '1-question-invite');

  await guest.press('Space');
  for (const side of [host, guest])
    await expect
      .poll(async () => await uiText(side, NOTICE), { timeout: 30_000, intervals: [200] })
      .toMatch(/met le réveil.*5\sh\s00/);
  await shot(host, '2-avis-hote');
  await shot(guest, '2-reveil-mis-invite');
  await expect
    .poll(async () => await uiText(guest, BUBBLE), { timeout: 30_000 })
    .toContain('Couper le réveil');

  await host.press('Space');
  const up = await duo.until(host, 'debout à 5 h', (w) => w.minutes < 6 * 60, 60_000);
  expect(up.common.day, 'le jour ne change qu’à l’aube').toBe(day);
  expect(up.minutes).toBeGreaterThanOrEqual(5 * 60);
  expect(up.minutes).toBeLessThan(5 * 60 + 12);
  await duo.until(guest, 'debout chez l’invité', (w) => w.minutes < 6 * 60, 30_000);
  await shot(host, '3-cinq-heures-hote');
  expect(duo.errors).toEqual([]);
  await duo.close();
});

test('R2 couchés ensemble sans réponse: la nuit attend, puis « dormir » mène au matin', async ({
  browser,
}) => {
  test.setTimeout(600_000);
  const { duo, host, guest, day } = await bedtime(browser, 'r2-reveil');
  await guest.press('Space');
  await expect
    .poll(async () => await uiText(guest, BUBBLE), { timeout: 30_000 })
    .toContain('Réveil pour le train');
  await host.press('Space');
  for (const side of [host, guest])
    await expect
      .poll(async () => await uiText(side, BUBBLE), { timeout: 30_000 })
      .toMatch(/Réveil pour le train.*Dormir sans réveil/);
  await host.page.waitForTimeout(3000);
  const waiting = await duo.until(host, 'la nuit attend', () => true);
  expect(waiting.common.day).toBe(day);
  expect(waiting.minutes).toBeGreaterThan(21 * 60);
  await shot(host, '1-deux-reponses-hote');
  await host.press('Enter');
  const up = await duo.until(guest, 'lendemain', (w) => w.common.day === day + 1, 60_000);
  expect(up.minutes).toBeLessThan(6 * 60 + 15);
  expect(duo.errors).toEqual([]);
  await duo.close();
});

test('R3 couchés ensemble, personne ne répond: à 5 h il sonne pour les deux', async ({
  browser,
}) => {
  test.setTimeout(600_000);
  const { duo, host, guest, day } = await bedtime(browser, 'r3-reveil');
  for (const side of [guest, host]) {
    await side.press('Space');
    await expect
      .poll(async () => await uiText(side, BUBBLE), { timeout: 30_000 })
      .toContain('Réveil pour le train');
  }
  await duo.setMinutes(4 * 60 + 56);
  await Promise.all(
    [host, guest].map(async (side) => {
      await expect
        .poll(async () => await uiText(side, NOTICE), { timeout: 60_000, intervals: [100] })
        .toMatch(/Le réveil sonne.*5\sh\s00.*Debout tous les deux/);
      // Le temps de la photo, la fenêtre se dit en arrière-plan: l'avis attend (CM06).
      await side.game().evaluate(() => {
        document.hasFocus = () => false;
      });
      await shot(side, `1-sonne-${side === host ? 'hote' : 'invite'}`);
    }),
  );
  const up = await duo.until(guest, 'debout à 5 h', (w) => w.minutes >= 5 * 60, 30_000);
  expect(up.common.day).toBe(day);
  expect(up.minutes).toBeLessThan(5 * 60 + 12);
  expect(duo.errors).toEqual([]);
  await duo.close();
});
