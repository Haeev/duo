// Réglages gardés d'une partie à l'autre (audit d'Aubrune, C26), dans le vrai jeu et par deux vrais
// lancements: le faux hôte les garde comme Duo (`?reglages=gardes`, pont 1.3), et la page du jeu est
// vidée entre les deux, comme Duo le fait à chaque fin de partie. Un réglage écrit dans la page
// (un `storage` oublié dans `main.ts`) se voit deux fois: il y traîne, puis il manque.
import { expect, test, type Locator } from '@playwright/test';
import { startDuo, type Side } from '../aides-e2e/duo';

const HOME = '/?reglages=gardes';
/** Débuts des clés que le jeu écrit (`src/plateforme/reglages-machine.ts`). */
const GAME_KEYS = ['la-petite-ligne-2.', 'lpl2.'];

/** Ouvre le carnet à l'onglet Réglages. */
async function openSettings(side: Side): Promise<Locator> {
  await side.untilLit();
  await side.press('KeyC');
  const book = side.game().locator('.lpl-ui .carnet');
  await expect(book).toBeVisible();
  await book.getByRole('tab', { name: 'Réglages' }).click();
  return book;
}

const line = (book: Locator, name: string): Locator =>
  book.locator('.reglage').filter({ hasText: name });
const value = (book: Locator, name: string): Locator =>
  line(book, name).locator('.reglage__valeur');

test('la qualité, le volume et la taille choisis reviennent au lancement suivant', async ({
  browser,
}) => {
  const duo = await startDuo(browser, 'reglages-gardes', { home: HOME });
  const { host, guest } = duo;
  const first = await openSettings(host);
  await expect(value(first, 'Qualité graphique')).toHaveText('Auto');
  await expect(value(first, 'Volume')).toHaveText('80 %');
  await line(first, 'Qualité graphique').getByRole('button', { name: '-' }).click();
  await line(first, 'Volume').getByRole('button', { name: '-' }).click();
  await line(first, 'Taille de l’interface').getByRole('button', { name: '+' }).click();
  await expect(value(first, 'Qualité graphique')).toHaveText('Basse');
  await expect(value(first, 'Volume')).toHaveText('70 %');

  // Fin de partie: rien du jeu ne traîne dans la page, et elle est vidée quand même.
  await host.page.goto(HOME);
  const left = await host.page.evaluate((starts) => {
    const found = Object.keys(localStorage).filter((key) => starts.some((s) => key.startsWith(s)));
    for (const key of found) localStorage.removeItem(key);
    return found;
  }, GAME_KEYS);
  expect(left).toEqual([]);

  // Second lancement, mêmes navigateurs.
  await host.page.goto(HOME);
  await host.page
    .getByRole('button', { name: /^Héberger/ })
    .first()
    .click();
  await guest.page.goto(HOME);
  await guest.page.getByRole('button', { name: 'Rejoindre' }).click();
  for (const { page } of [host, guest])
    await expect(page.locator('.vue')).toHaveAttribute('data-statut', 'running', {
      timeout: 60_000,
    });
  const second = await openSettings(host);
  await expect(value(second, 'Qualité graphique')).toHaveText('Basse');
  await expect(value(second, 'Volume')).toHaveText('70 %');
  await expect(value(second, 'Taille de l’interface')).toHaveText('Grande');
  // L'autre machine garde les siens.
  await expect(value(await openSettings(guest), 'Volume')).toHaveText('80 %');
  expect(duo.errors).toEqual([]);
  await duo.close();
});
