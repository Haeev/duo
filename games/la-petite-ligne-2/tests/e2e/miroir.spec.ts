// Miroir (brique `mirror`, éditeur de personnage 5.8): dans la cabine de la mercerie, l'invité se
// regarde dans la psyché (touche d'action): son éditeur s'ouvre chez lui seul; il tire une tenue au
// hasard (touche R) et valide. La nouvelle apparence (`set_look`) est celle que l'hôte voit chez
// lui, et celle de l'hôte n'a pas bougé. Pour la fin, l'hôte voit aussi le joueur changé dans son
// monde (l'état `look` est le même des deux côtés).
// Mise en place permise (dite ici): la sauvegarde « aubrune-recette » (les deux visages révélés,
// sans quoi le miroir est refusé) et les joueurs posés dans la cabine; viser, ouvrir, tirer et
// valider se jouent aux touches et au bouton de l'éditeur.
import { expect, test } from '@playwright/test';
import { startDuo, type ProbeWorld, type Side } from '../aides-e2e/duo';
import { aimAt, placeAt, settle, shot, uiText } from '../aides-e2e/contenu';
import { Journal, seats } from '../aides-e2e/prologue';

test.use({ viewport: { width: 320, height: 180 } });

/** Intérieur `mercerie` en (77; 210): la psyché de la cabine en (5,5; 5,5), on la voit du nord. */
const MIRROR = { id: 'mercerie-miroir', x: 82.5, y: 215.5 };
const SPOT = { x: 82.5, y: 214.4 };
const SIDE_SPOT = { x: 81.3, y: 214.4 };
const SOUTH = Math.PI / 2;
const EDITOR = '.lpl-ui .lpl-ed';

const lookOf = (w: ProbeWorld, index: number): string =>
  JSON.stringify(w.players[index]?.look ?? null);
const editorOpen = async (side: Side): Promise<boolean> => (await uiText(side, EDITOR)) !== '';

test('miroir à deux: la tenue changée par l’invité se voit chez l’hôte', async ({ browser }) => {
  test.setTimeout(240_000);
  const journal = new Journal('miroir-releves.txt');
  const duo = await startDuo(browser, 'miroir', { save: 'aubrune-recette' });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    const start = await duo.until(host, 'monde lu', () => true);
    const before = lookOf(start, g.index);
    const hostBefore = lookOf(start, h.index);
    journal.log(`apparence de l'invité avant: ${before.slice(0, 120)}`);

    // L'invité devant la psyché, l'hôte à côté: l'invité se regarde.
    await placeAt(duo, journal, g.index, SPOT, 'devant la psyché', SOUTH);
    await placeAt(duo, journal, h.index, SIDE_SPOT, 'à côté de la psyché', SOUTH);
    expect(await aimAt(duo, g, MIRROR, MIRROR.id, journal), 'psyché visée par l’invité').toBe(true);
    expect((await guest.aim(g.index))?.verb).toBe('Se regarder');
    // Deux changements de suite (la sauvegarde n'a pas d'apparence composée: le premier la crée, le
    // second change vraiment une tenue existante): ouvrir, tirer au hasard (R), « Terminé » à la souris.
    let previous = before;
    let changed: ProbeWorld = start;
    for (const round of [1, 2]) {
      for (let tries = 0; tries < 6 && !(await editorOpen(guest)); tries++) {
        if ((await guest.aim(g.index))?.verb === 'Se regarder') await guest.press('Space', 300);
        await guest.page.waitForTimeout(1500);
      }
      expect(await editorOpen(guest), `éditeur chez l’invité (tour ${String(round)})`).toBe(true);
      expect(await editorOpen(host), 'l’éditeur ne s’ouvre pas chez l’hôte').toBe(false);
      if (round === 1) await shot(guest, '1-editeur-invite');
      await guest.game().evaluate(() => {
        window.focus();
        document.body.focus();
      });
      await guest.page.keyboard.press('r');
      await guest.page.waitForTimeout(800);
      await guest.game().locator('.lpl-ed__bar .lpl-ed__button').last().click();
      await expect
        .poll(async () => await editorOpen(guest), { timeout: 20_000, message: 'éditeur fermé' })
        .toBe(false);
      // Même apparence des deux côtés, différente de la précédente; celle de l'hôte n'a pas bougé.
      const was = previous;
      changed = await duo.until(
        host,
        'tenue changée chez l’hôte',
        (w) => lookOf(w, g.index) !== was,
      );
      const seen = await duo.until(
        guest,
        'tenue changée chez l’invité',
        (w) => lookOf(w, g.index) !== was,
      );
      expect(lookOf(seen, g.index), 'la même apparence des deux côtés').toBe(
        lookOf(changed, g.index),
      );
      expect(lookOf(changed, h.index), 'l’hôte n’a pas changé').toBe(hostBefore);
      journal.log(
        `tour ${String(round)}, apparence de l'invité: ${lookOf(changed, g.index).slice(0, 120)}`,
      );
      previous = lookOf(changed, g.index);
      await shot(host, `2-tenue-${String(round)}-vue-hote`);
    }
    expect(await editorOpen(host)).toBe(false);
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
