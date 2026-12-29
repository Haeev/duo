// Les écrans d'activité arrivent après la première image, dans un seul fichier (ADR 0029). Dans un
// vrai navigateur: l'hôte se voit refuser ce fichier deux fois, puis l'obtient au troisième essai;
// l'invité ne l'a pas du tout. À la cuisinière, l'invité apprend que l'écran ne vient pas et repart;
// le fichier revenu mais lent, sa demande attend et le livre s'ouvre. L'hôte, lui, ouvre le sien
// sans rien voir de tout cela.
// Mise en place permise (dite ici): sauvegarde « aubrune-cuisine-faite », joueurs posés devant la
// cuisinière; les appuis se font au clavier.
import { expect, test, type Page, type Route } from '@playwright/test';
import { startDuo } from '../aides-e2e/duo';
import { aimAt, placeAt, player, settle, shot } from '../aides-e2e/contenu';
import { actUntil } from '../aides-e2e/conversation';
import { Journal, seats } from '../aides-e2e/prologue';
import { TEXTS } from '../../src/interface/textes';

test.use({ viewport: { width: 640, height: 360 } });

const LOT = /\/assets\/ecrans-lot-[^/]+\.js$/;
const SOUTH = Math.PI / 2;
/** Intérieur `maison-rdc` en (14; 210): la cuisinière en (9,5; 6,5), on y vient du nord. */
const STOVE = { id: 'maison-cuisiniere', x: 23.5, y: 216.5 };

test('cuisine: fichier des écrans refusé, puis lent; la demande attend et s’ouvre', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const journal = new Journal('ecrans-tardifs-releves.txt');
  const asked = { host: 0, guest: 0 };
  let guestLot: 'refused' | 'slow' = 'refused';
  const slow: Route[] = [];
  const duo = await startDuo(browser, 'ecrans-tardifs', {
    save: 'aubrune-cuisine-faite',
    onHostPage: async (page: Page) => {
      await page.context().route(LOT, async (route) => {
        asked.host += 1;
        await (asked.host <= 2 ? route.abort() : route.continue());
      });
    },
    onGuestPage: async (page: Page) => {
      await page.context().route(LOT, async (route) => {
        asked.guest += 1;
        if (guestLot === 'refused') await route.abort();
        else slow.push(route);
      });
    },
  });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    const book = (side: typeof host) => side.game().locator('.lpl-ui .lpl-cook');
    // L'hôte: deux refus, le troisième essai aboutit, sans que rien ne soit demandé.
    await expect(book(host), 'écrans créés chez l’hôte').toBeAttached({ timeout: 40_000 });
    expect(asked.host).toBe(3);
    await expect.poll(() => asked.guest, { timeout: 40_000 }).toBe(3);

    await placeAt(duo, journal, g.index, { x: 23.5, y: 215.4 }, 'invité à la cuisinière', SOUTH);
    await placeAt(duo, journal, h.index, { x: 24.4, y: 215.4 }, 'hôte à côté', SOUTH);
    expect(await aimAt(duo, g, STOVE, STOVE.id, journal), 'cuisinière visée').toBe(true);
    const sign = guest.game().locator('.lpl-ui .lpl-attente');
    const notice = guest.game().locator('.lpl-ui .notice');
    await guest.press('Space', 200);
    await expect(notice).toContainText(TEXTS.notices.screen.names.kitchen, { timeout: 40_000 });
    // Trois essais au chargement, trois pour la demande, et rien d'autre quel que soit le temps
    // passé entre les deux: sans demande, un lot perdu ne se retente pas.
    expect(asked.guest, 'une nouvelle série, bornée').toBe(6);
    await shot(guest, '0-echec');
    await expect(book(guest)).not.toBeAttached();

    // Le joueur est libre: il redemande, le fichier arrive cette fois, mais lentement.
    guestLot = 'slow';
    // La touche d'action est ignorée un instant après la fermeture d'un écran: l'appui se répète.
    await actUntil(
      guest,
      'la nouvelle demande relance le chargement',
      () => aimAt(duo, g, STOVE, STOVE.id, journal),
      () => sign.isVisible(),
    );
    await expect(sign).toContainText(TEXTS.notices.screen.waiting);
    expect(slow).toHaveLength(1);
    const at = player(await duo.until(host, 'monde lu', () => true), g).body;
    await guest.press('KeyW', 600);
    await guest.page.waitForTimeout(1500);
    const still = player(await duo.until(host, 'monde lu', () => true), g).body;
    expect(Math.hypot(still.x - at.x, still.y - at.y), 'il attend sur place').toBeLessThan(0.05);
    await shot(guest, '1-attente');
    for (const route of slow.splice(0)) await route.continue();
    await expect(book(guest), 'le livre s’ouvre').toBeVisible({ timeout: 20_000 });
    await expect(guest.game().locator('.lpl-cook-card').first()).toBeVisible();
    await expect(sign).toBeHidden();
    await shot(guest, '2-livre-ouvert');
    await expect(book(host), 'pas chez l’hôte').toBeHidden();
    expect(asked, 'aucune requête de trop').toEqual({ host: 3, guest: 7 });

    // Chez l'hôte, où tout est là, le livre s'ouvre du premier appui; puis chacun referme.
    await guest.press('Backspace', 200);
    await expect(book(guest)).toBeHidden();
    await placeAt(duo, journal, g.index, { x: 21.5, y: 214.4 }, 'invité à l’écart', SOUTH);
    await placeAt(duo, journal, h.index, { x: 23.5, y: 215.4 }, 'hôte à la cuisinière', SOUTH);
    expect(await aimAt(duo, h, STOVE, STOVE.id, journal), 'cuisinière visée par l’hôte').toBe(true);
    await host.press('Space', 200);
    await expect(book(host)).toBeVisible({ timeout: 20_000 });
    await host.press('Backspace', 200);
    await expect(book(host)).toBeHidden();
    // Les refus voulus mis à part, aucune erreur dans les deux pages.
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

test('quilles: la première boule attend l’écran de l’invité, et cela se lit chez l’hôte', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const journal = new Journal('ecrans-tardifs-quilles-releves.txt');
  // Refusé d'abord (son lot est perdu quand la partie commence), puis retenu.
  let held = false;
  let refused = 0;
  const slow: Route[] = [];
  const duo = await startDuo(browser, 'ecrans-tardifs-quilles', {
    save: 'aubrune-recette',
    onGuestPage: async (page: Page) => {
      await page.context().route(LOT, async (route) => {
        if (held) slow.push(route);
        else {
          refused += 1;
          await route.abort();
        }
      });
    },
  });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    // Le tonneau du café, sa face côté rue.
    const barrel = { id: 'tonneau-cafe', x: 256.5, y: 111.5 };
    await placeAt(duo, journal, h.index, { x: 258, y: 111.5 }, 'au tonneau', Math.PI);
    await placeAt(duo, journal, g.index, { x: 258, y: 112.6 }, 'au tonneau', Math.PI);
    const score = (side: typeof host) => side.game().locator('.lpl-quilles-score');
    const says = host.game().locator('.lpl-quilles-consigne');
    expect(await aimAt(duo, h, barrel, barrel.id, journal), 'tonneau visé').toBe(true);
    expect(await aimAt(duo, g, barrel, barrel.id, journal), 'tonneau visé').toBe(true);
    // L'invité n'a pas encore la bulle de l'invitation: un avis lui dit de rejoindre au tonneau.
    // Les trois essais du chargement refusés: le dernier, retenu, n'aurait que ses dix secondes.
    await expect.poll(() => refused, { timeout: 40_000 }).toBe(3);
    held = true;
    await host.press('Space');
    await expect(guest.game().locator('.lpl-ui .notice')).toContainText(
      'lance une partie de quilles',
      { timeout: 5000 },
    );
    await shot(guest, '0-invitation');
    await guest.press('Space');
    await expect(score(host)).toContainText('Boule 1 / 6', { timeout: 30_000 });
    await expect(says).toHaveText('Ça arrive chez Noa…', { timeout: 10_000 });
    // L'invité, lui, voit que son jeu arrive.
    const arriving = guest.game().locator('.lpl-ui .lpl-attente');
    await expect(arriving).toContainText(TEXTS.notices.screen.waiting);
    await shot(guest, '1-attend-son-ecran');
    // Lisible aussi en petite fenêtre: rien ne passe devant.
    const [sign, keys] = [
      await says.boundingBox(),
      await host.game().locator('.lpl-quilles-touches').boundingBox(),
    ];
    if (sign === null || keys === null) throw new Error('signe ou touches absents');
    expect(sign.y + sign.height, 'signe au-dessus des touches').toBeLessThanOrEqual(keys.y);
    await expect(host.game().locator('.lpl-quilles-jauge')).toBeHidden();
    await shot(host, '1-attend-l-autre');
    // Le même regard à la taille du PC, sans attente dessus.
    await host.page.setViewportSize({ width: 1536, height: 864 });
    await host.page.waitForTimeout(800);
    // Pas `shot`, qui remet la fenêtre à 960x540.
    await host.shot('1-attend-l-autre-1536');
    await host.page.setViewportSize({ width: 640, height: 360 });
    // L'hôte dose et lâche: rien ne part.
    await host.press('Space', 1100);
    await host.page.waitForTimeout(1500);
    await expect(score(host)).toContainText('Boule 1 / 6');
    for (const route of slow.splice(0)) await route.continue();
    await expect(score(guest)).toContainText('Boule 1 / 6', { timeout: 20_000 });
    await expect(says).not.toContainText('Ça arrive', { timeout: 10_000 });
    await expect(arriving).toBeHidden();
    await expect(async () => {
      await host.press('Space', 1100);
      await expect(score(host)).toContainText('Boule 2 / 6', { timeout: 6000 });
    }).toPass({ timeout: 60_000 });
    await expect(score(guest)).toContainText('Boule 2 / 6', { timeout: 10_000 });
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
