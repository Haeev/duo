// Une touche donnée pendant le noir de l'ouverture n'est pas perdue: elle joue quand l'image
// s'éclaire. Ce parcours tape exprès au noir; les autres attendent l'image (`untilLit`).
import { expect, test } from '@playwright/test';
import { startDuo, type Side } from '../aides-e2e/duo';

// Petite fenêtre: le rendu logiciel y tient une cadence plus proche de celle d'un vrai PC.
test.use({ viewport: { width: 240, height: 135 } });

/** L'image est au noir: l'interface se cache (`lpl-ui--noir`). Le fondu qui suit n'en est plus. */
const dark = async (side: Side): Promise<boolean> =>
  (await side.game().locator('.lpl-ui--noir').count()) > 0;

test('la touche 1 donnée au noir prend l’objet quand l’image s’éclaire, chez l’hôte et chez l’invité', async ({
  browser,
}) => {
  const duo = await startDuo(browser, 'appui-au-noir', { save: 'aubrune-recette' });
  // Le noir de l'ouverture, chez les deux en même temps.
  const impatient = async (side: Side): Promise<void> => {
    // Comme qui s'impatiente: la touche, et encore la touche, tant qu'on ne voit rien.
    let inTheDark = 0;
    while (await dark(side)) {
      await side.press('Digit1', 60);
      if (await dark(side)) inTheDark += 1;
    }
    expect(inTheDark, `${side.who}: au moins un appui donné au noir`).toBeGreaterThan(0);
    const me = await side.local();
    const seen = await duo.until(
      side,
      'pain en main',
      (w) => w.players[me]?.selected === 0,
      10_000,
    );
    expect(seen.players[me]?.toolbar[0]).toMatchObject({ item: 'pain' });
  };
  await Promise.all([impatient(duo.host), impatient(duo.guest)]);
  expect(duo.errors).toEqual([]);
  await duo.close();
});
