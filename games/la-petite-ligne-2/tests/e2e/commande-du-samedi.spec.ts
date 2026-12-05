// Commande du samedi (cahier 4.1, `simulation/commandes/`): au quai, Rosalie reçoit la commande de
// la semaine. L'hôte lui parle (touche d'action), choisit « Livrer la commande » dans la conversation,
// lit l'écran de la commande (les lignes demandées, ce qu'il a sur lui) et tout livrer (T): la somme
// va au coffre commun, les objets quittent son sac, Rosalie remercie. L'invité, à côté, voit le coffre
// grossir chez lui et la commande livrée.
// Mise en place permise (dite ici): la sauvegarde « aubrune-samedi » (un samedi à 10 h 30, la commande
// déjà tirée par le moteur, et dans le sac de l'hôte exactement ce qu'elle demande,
// `fabrique-sauvegardes.prep.ts`), et les joueurs posés au quai près de Rosalie. Parler, choisir et
// livrer se jouent aux touches.
import { expect, test } from '@playwright/test';
import { actUntil, pickChoice, readTalk, talkScreen } from '../aides-e2e/conversation';
import { startDuo } from '../aides-e2e/duo';
import {
  aimAtVillager,
  loadMapWithInteriors,
  newUiContext,
  placeAt,
  countOf,
  settle,
  shot,
  uiText,
} from '../aides-e2e/contenu';
import { Journal, seats, waitDialoguesClosed } from '../aides-e2e/prologue';

test.use({ viewport: { width: 320, height: 180 } });

const MAP = loadMapWithInteriors('aubrune');
const ORDER = '.lpl-order';

test('commande du samedi à deux: livrer à Rosalie, coffre commun payé chez les deux', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const journal = new Journal('commande-du-samedi-releves.txt');
  const ctx = newUiContext(journal, 'commande-du-samedi');
  const duo = await startDuo(browser, 'commande-du-samedi', { save: 'aubrune-samedi' });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    await waitDialoguesClosed(duo, ctx);
    const start = await duo.until(host, 'Rosalie au quai', (w) => {
      const body = w.places.aubrune?.villagers?.rosalie?.body;
      return body !== undefined;
    });
    const rosalie = start.places.aubrune?.villagers?.rosalie?.body ?? { x: 0, y: 0 };
    journal.log(
      `Rosalie en ${rosalie.x.toFixed(1)}; ${rosalie.y.toFixed(1)}, coffre ${start.common.chest}`,
    );
    const before = start.common.chest;

    // Les deux au quai, à côté de Rosalie: l'hôte lui parle.
    await placeAt(duo, journal, h.index, { x: rosalie.x + 1.2, y: rosalie.y }, 'près de Rosalie');
    await placeAt(
      duo,
      journal,
      g.index,
      { x: rosalie.x + 1.2, y: rosalie.y + 1.1 },
      'près de Rosalie',
    );
    expect(await aimAtVillager(duo, h, 'rosalie', MAP, journal), 'Rosalie visée').toBe(true);
    await actUntil(
      host,
      'la conversation s’ouvre',
      async () => (await talkScreen(host)).state === 'closed',
      async () => (await talkScreen(host)).state !== 'closed',
    );
    // Rosalie dit d'abord son mot du jour (le sifflet du samedi), puis propose de livrer.
    const { lines, end } = await readTalk(host);
    journal.log(`Rosalie dit: ${lines.join(' | ')}; choix: ${end.choices.join(' / ')}`);
    expect(lines, 'Rosalie a parlé').not.toHaveLength(0);
    expect(end.choices, 'elle propose de livrer').toContain('Livrer la commande');
    await pickChoice(host, 'Livrer la commande');

    // L'écran de la commande: ses lignes, la somme à recevoir; T livre tout.
    await expect.poll(async () => await uiText(host, ORDER), { timeout: 20_000 }).not.toBe('');
    const screen = await uiText(host, ORDER);
    journal.log(`écran de la commande: ${screen}`);
    expect(screen).toContain('Rosalie');
    await shot(host, '1-ecran-commande');
    const amount = await uiText(host, '.lpl-order-sum__amount');
    const cents = Math.round(Number(amount.replace(/[^\d,]/g, '').replace(',', '.')) * 100);
    expect(cents, 'une somme à recevoir').toBeGreaterThan(0);
    const eggsBefore = countOf(start, h, 'oeuf');
    await host.page.waitForTimeout(600);
    await host.press('KeyT');
    await expect
      .poll(async () => (await uiText(host, '.lpl-order-row--done')) !== '', { timeout: 20_000 })
      .toBe(true);
    await shot(host, '2-livree');

    // Le coffre commun a grossi, chez les deux, du même montant; le sac de l'hôte s'est vidé de la commande.
    const paid = await duo.until(host, 'coffre payé', (w) => w.common.chest > before);
    const seen = await duo.until(
      guest,
      'coffre payé chez l’invité',
      (w) => w.common.chest === paid.common.chest,
    );
    journal.log(`coffre: ${before} puis ${paid.common.chest} (invité ${seen.common.chest})`);
    expect(seen.common.chest).toBe(paid.common.chest);
    expect(paid.common.chest - before, 'la somme de l’écran est entrée au coffre').toBe(cents);
    expect(countOf(paid, h, 'oeuf'), 'les œufs ont quitté le sac de l’hôte').toBeLessThan(
      eggsBefore,
    );
    await shot(guest, '3-coffre-invite');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
