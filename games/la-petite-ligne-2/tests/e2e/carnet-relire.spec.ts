// C43 et C21 de l'audit du 28 décembre 2026, joués à deux au clavier: l'hôte parle seul à Firmin,
// l'invité est prévenu et relit la conversation à son carnet (onglet Quêtes, touche D); puis,
// affamé, un joueur prend son pain en main et le mange par la touche d'action, sans cible.
// Mise en place permise (dite ici): les sauvegardes « aubrune-acte2 » et « aubrune-recette », les
// joueurs posés à l'endroit étudié, la faim réglée par la sonde.
import { expect, test } from '@playwright/test';
import { startDuo, type Side } from '../aides-e2e/duo';
import { settle } from '../aides-e2e/contenu';
import { readToEnd, talkScreen } from '../aides-e2e/conversation';

test.use({ viewport: { width: 320, height: 180 } });

/** Capture en 1536 x 864, la fenêtre du PC; le reste se joue en petite fenêtre (`settle`). */
async function wide(side: Side, name: string, ready?: () => Promise<void>): Promise<void> {
  await side.page.setViewportSize({ width: 1536, height: 864 });
  await side.page.waitForTimeout(1500);
  await ready?.();
  await side.shot(name);
}
const small = (side: Side): Promise<void> => side.page.setViewportSize({ width: 320, height: 180 });

test('l’autre joueur relit au carnet la conversation qu’il a manquée', async ({ browser }) => {
  const duo = await startDuo(browser, 'c43-relire', { save: 'aubrune-acte2' });
  const { host, guest } = duo;
  await settle(duo, 'aubrune');
  const hi = await host.local();
  // À 6 h 10, Firmin dort: à 10 h, il est à son poste. On se place à côté de lui, où qu'il aille.
  await duo.setMinutes(600);
  let talking = false;
  const around = [
    [0, 1],
    [1, 0],
    [-1, 0],
    [0, -1],
  ] as const;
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
    // Il marche peut-être encore: l'appui se rejoue si la conversation ne s'est pas ouverte.
    await host.press('Space');
    await host.page.waitForTimeout(1000);
    talking = (await talkScreen(host)).state !== 'closed';
  }
  expect(talking, 'conversation avec Firmin').toBe(true);
  await readToEnd(host);
  await duo.until(guest, 'étape franchie chez l’invité', (w) =>
    (w.progress?.quests['la-minute-d-ecart']?.passed ?? []).includes('occupation'),
  );

  // Une seule ligne chez l'invité: l'étape franchie, et où la relire. Rien chez l'hôte.
  await expect(guest.game().locator('.lpl-ui .notice')).toHaveText(
    'Étape franchie par Alix : Firmin veut faire revenir le train. À relire au carnet (C).',
  );
  await expect(host.game().locator('.lpl-ui .notice')).not.toContainText(
    /Étape franchie|À relire|Firmin veut faire/,
  );

  // Caché par un écran, l'avis garde son temps (CK01). Les vraies feuilles de style décident: on
  // pose ici le fond des écrans pleins (celui des archives n'est pas chargé dans ce lieu) et la
  // règle du mode déco, plus longtemps qu'il ne dure.
  const notice = guest.game().locator('.lpl-ui .notice');
  // L'avis entier, avec l'annonce et le rappel de décision les plus larges à côté (CM07).
  // Le temps des mesures, la fenêtre se dit en arrière-plan: l'avis attend (CM06).
  await guest.game().evaluate(() => {
    document.hasFocus = () => false;
    const ui = document.querySelector('.lpl-ui');
    for (const cls of ['decision-rappel', 'annonce']) {
      const node = document.createElement('div');
      node.className = `${cls} essai-voisin`;
      node.textContent = 'Un texte voisin assez long pour prendre toute sa largeur. '.repeat(4);
      ui?.append(node);
    }
  });
  for (const [width, height] of [
    [1366, 768],
    [1536, 864],
  ] as const) {
    await guest.page.setViewportSize({ width, height });
    await guest.page.waitForTimeout(1500);
    const clash = (): Promise<string[]> =>
      notice.evaluate((node) => {
        const a = node.getBoundingClientRect();
        const hits = [...document.querySelectorAll('.essai-voisin')].filter((other) => {
          const b = other.getBoundingClientRect();
          return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        });
        const out = a.right > window.innerWidth || node.hasAttribute('hidden');
        return [...hits.map((h) => h.className), ...(out ? ['hors écran'] : [])];
      });
    // Le rendu logiciel est lent à cette taille: la place se cale à l'image suivante.
    await expect.poll(clash, { message: String(width), timeout: 15_000 }).toEqual([]);
    await guest.shot(`0-avis-${String(width)}`);
  }
  await guest.game().evaluate(() => {
    for (const node of document.querySelectorAll('.essai-voisin')) node.remove();
    Reflect.deleteProperty(document, 'hasFocus');
    window.focus();
  });
  await small(guest);
  for (const screen of ['lpl-ed', 'lpl-coop', 'fin', 'deco']) {
    await guest.game().evaluate((name) => {
      const cover = document.createElement(name === 'deco' ? 'style' : 'div');
      if (name === 'deco') cover.textContent = '.lpl-ui .notice { visibility: hidden !important }';
      cover.className = name;
      cover.id = 'cache-essai';
      document.querySelector('.lpl-ui')?.append(cover);
    }, screen);
    await guest.page.waitForTimeout(3000);
    await guest.game().evaluate(() => document.getElementById('cache-essai')?.remove());
  }
  await expect(notice, 'l’avis attendait').toBeVisible();
  await expect(notice, 'puis son temps court').toBeHidden({ timeout: 30_000 });

  await guest.press('KeyC');
  const book = guest.game().locator('.lpl-ui .carnet');
  await expect(book).toBeVisible();
  // C l'ouvre sur l'onglet Quêtes, à la suite dont l'avis a parlé (CP02), qui porte sa marque.
  await expect(book.locator('.signet[aria-selected=true]')).toHaveAttribute('title', 'Quêtes');
  await expect(book.locator('.detail--quete h2')).toContainText('La minute d');
  await expect(book.locator('.acte.focus .a-relire')).toContainText('1 à relire');
  await expect(book.locator('.relire__manque')).toContainText('sans toi');
  await wide(guest, '1-quete-relire');
  await guest.press('KeyD');
  await expect(book.locator('.recit.focus')).toContainText('Entendu par Alix');
  await expect(book.locator('.recit-page p').first()).not.toBeEmpty();
  await guest.page.waitForTimeout(400);
  await wide(guest, '2-conversation-relue');
  await small(guest);
  // Q revient aux quêtes, C referme.
  await guest.press('KeyA');
  await expect(book.locator('.recit')).toHaveCount(0);
  await guest.press('KeyC');
  await expect(book).toBeHidden();
  expect(duo.errors).toEqual([]);
  await duo.close();
});

test('un plat en main, sans cible: la touche d’action le mange', async ({ browser }) => {
  const duo = await startDuo(browser, 'c21-manger', { save: 'aubrune-recette' });
  const { host } = duo;
  await settle(duo, 'aubrune');
  const hi = await host.local();
  await duo.setNeed(hi, 'hunger', 12);
  // Au noir, un appui ne compte pas.
  await host.untilLit();
  await host.press('Digit1');
  const before = await duo.until(host, 'pain en main', (w) => w.players[hi]?.aim === null);
  expect(before.players[hi]?.toolbar[0]).toMatchObject({ item: 'pain' });
  const bubble = host.game().locator('.lpl-ui .prompt');
  await expect(bubble).toContainText('Manger');
  await wide(host, '1-bulle-manger', async () => {
    // La barre se replie au bout de 3 s: ranger puis reprendre le pain la remontre.
    await host.press('KeyX');
    await host.press('Digit1');
    await expect(bubble).toContainText('Manger');
    await host.page.waitForTimeout(700);
  });
  await host.press('Space');
  const after = await duo.until(host, 'mangé', (w) => (w.players[hi]?.needs.hunger ?? 0) > 30);
  expect(after.players[hi]?.toolbar[0]?.count ?? 0).toBe(
    (before.players[hi]?.toolbar[0]?.count ?? 0) - 1,
  );
  // Ventre plein: le bouton du sac est grisé et dit pourquoi; l'appui garde le pain.
  await duo.setNeed(hi, 'hunger', 100);
  await host.press('KeyC');
  const book = host.game().locator('.lpl-ui .carnet');
  await expect(book).toBeVisible();
  await expect(book.locator('.equip-note')).toContainText('plus faim');
  await host.press('Enter');
  await host.page.waitForTimeout(500);
  await host.shot('2-ventre-plein');
  expect((await host.world())?.players[hi]?.toolbar[0]?.count).toBe(
    after.players[hi]?.toolbar[0]?.count,
  );
  expect(duo.errors).toEqual([]);
  await duo.close();
});
