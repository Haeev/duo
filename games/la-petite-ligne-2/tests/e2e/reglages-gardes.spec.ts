// Réglages gardés d'une partie à l'autre (audit d'Aubrune, C26), dans le vrai jeu: `main.ts` relit
// au départ ce que `duo.storage` porte, et y écrit ce que le carnet change. Le faux hôte n'a pas
// de disque: le SDK y range les réglages dans la page, où ce parcours les pose et les relit.
import { expect, test } from '@playwright/test';
import { startDuo } from '../aides-e2e/duo';

const GRAPHICS = 'la-petite-ligne-2.graphismes';
const SOUND = 'la-petite-ligne-2.son';

test('la qualité et le volume choisis reviennent au lancement suivant', async ({ browser }) => {
  const duo = await startDuo(browser, 'reglages-gardes', {
    onHostPage: async (page) => {
      await page.addInitScript((key) => {
        localStorage.setItem(key, JSON.stringify({ preset: 'low' }));
      }, GRAPHICS);
    },
  });
  const { host } = duo;
  await host.untilLit();
  await host.press('KeyC');
  const book = host.game().locator('.lpl-ui .carnet');
  await expect(book).toBeVisible();
  await book.getByRole('tab', { name: 'Réglages' }).click();
  const line = (name: string): ReturnType<typeof book.locator> =>
    book.locator('.reglage').filter({ hasText: name });
  await expect(line('Qualité graphique').locator('.reglage__valeur')).toHaveText('Basse');

  await line('Qualité graphique').getByRole('button', { name: '+' }).click();
  const chosen = await line('Qualité graphique').locator('.reglage__valeur').textContent();
  expect(chosen).not.toBe('Basse');
  await line('Volume').getByRole('button', { name: '-' }).click();
  const kept = await host.game().evaluate(
    ([graphics, sound]) => ({
      graphics: JSON.parse(localStorage.getItem(graphics) ?? 'null') as { preset?: string } | null,
      sound: JSON.parse(localStorage.getItem(sound) ?? 'null') as { master?: number } | null,
    }),
    [GRAPHICS, SOUND] as const,
  );
  expect(kept.graphics?.preset).not.toBe('low');
  expect(kept.sound?.master).toBeLessThan(0.8);
  expect(duo.errors).toEqual([]);
  await duo.close();
});
