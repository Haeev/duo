// Quilles au café (cahier 3.6, `docs/jeux/jeu-1/refonte/quilles-du-cafe.md`): une partie à deux
// jusqu'au score, par de vrais gestes. L'hôte vise le tonneau de la terrasse (brique `skittles`) et
// appuie sur la touche d'action; l'invité reçoit l'invitation et la rejoint d'un appui; les rôles
// alternent boule après boule (lanceur: doser à la touche d'action tenue, la jauge est chez lui;
// guetteur: ses touches proposent d'annoncer une quille). À la fin, la carte de fin de partie
// annonce le même total chez les deux.
// Mise en place permise, faute de traverser le bourg au clavier (voir `placeAt`): les joueurs sont
// posés à la terrasse du café, face au tonneau. La sauvegarde « aubrune-recette » donne l'heure
// (10 h), l'acte 2 passé (le jeu est ouvert) et 20 € à chacun pour la mise.
import { expect, test } from '@playwright/test';
import { startDuo, type Side } from '../aides-e2e/duo';
import { aimAt, placeAt, settle, shot, uiText } from '../aides-e2e/contenu';
import { crossings, pin, scaleTo } from '../aides-e2e/haut-de-lecran';
import { Journal, seats } from '../aides-e2e/prologue';
import { fillText, SKITTLES_TEXTS } from '../../src/interface/quilles/textes';

test.use({ viewport: { width: 320, height: 180 } });

const BARREL = { id: 'tonneau-cafe', x: 256.5, y: 111.5 };
/** Face au tonneau, côté rue (est): le jeu se lance vers l'ouest. */
const SPOTS = [
  { x: 258.0, y: 111.5, facing: Math.PI },
  { x: 258.0, y: 112.6, facing: Math.PI },
] as const;
const ROOT = '.lpl-quilles';

const visible = async (side: Side, selector: string): Promise<boolean> =>
  (await uiText(side, selector)) !== '';

test('quilles à deux: invitation, six boules en alternance, carte de fin chez les deux', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const journal = new Journal('quilles-releves.txt');
  const duo = await startDuo(browser, 'quilles', { save: 'aubrune-recette' });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    await placeAt(duo, journal, h.index, SPOTS[0], 'terrasse du café', SPOTS[0].facing);
    await placeAt(duo, journal, g.index, SPOTS[1], 'terrasse du café', SPOTS[1].facing);
    const before = await duo.until(host, 'monde lu', () => true);
    const purse = before.players.map((p) => p.money);
    journal.log(`bourses avant: ${purse.join(', ')}`);

    // L'hôte vise le tonneau: la touche propose la partie.
    expect(await aimAt(duo, h, BARREL, BARREL.id, journal), 'tonneau visé').toBe(true);
    await shot(host, '1-tonneau');
    await host.press('Space');

    // L'invité voit l'invitation et la rejoint d'un appui.
    await expect
      .poll(async () => await uiText(guest, `${ROOT} .lpl-quilles-invitation`), { timeout: 20_000 })
      .toContain('lance une partie de quilles');
    await guest.press('Space');
    for (const side of [host, guest])
      await expect
        .poll(async () => await uiText(side, `${ROOT} .lpl-quilles-score`), { timeout: 30_000 })
        .toContain('Boule 1 / 6');
    // La mise est payée par chacun à l'ouverture de la partie.
    const started = await duo.until(host, 'mises payées', (w) =>
      w.players.every((p, i) => p.money < (purse[i] ?? 0)),
    );
    journal.log(`bourses après les mises: ${started.players.map((p) => p.money).join(', ')}`);
    await shot(host, '2-partie-hote');
    await shot(guest, '2-partie-invite');

    // Six boules: à chaque tour, un seul lanceur (la jauge est chez lui), l'autre guette.
    const throwers: string[] = [];
    for (let ball = 1; ball <= 6; ball++) {
      await expect
        .poll(
          async () => {
            const hostThrows = await visible(host, `${ROOT} .lpl-quilles-jauge`);
            const guestThrows = await visible(guest, `${ROOT} .lpl-quilles-jauge`);
            return hostThrows !== guestThrows;
          },
          { timeout: 40_000, message: `un seul lanceur à la boule ${String(ball)}` },
        )
        .toBe(true);
      const side = (await visible(host, `${ROOT} .lpl-quilles-jauge`)) ? host : guest;
      const watcher = side === host ? guest : host;
      throwers.push(side.who);
      expect(await uiText(watcher, `${ROOT} .lpl-quilles-touches`)).toContain('annoncer');
      expect(await uiText(side, `${ROOT} .lpl-quilles-touches`)).toContain('viser');
      // Dose franche: la jauge monte en 1,6 s, on lâche vers la moitié de la montée. Un appui
      // donné pendant que la boule précédente roule encore n'est pas pris (le jeu attend): on
      // recommence comme un joueur, jusqu'à ce que le compteur de boules avance.
      const next = ball < 6 ? `Boule ${String(ball + 1)} / 6` : 'Fin de partie';
      const target = ball < 6 ? `${ROOT} .lpl-quilles-score` : `${ROOT} .lpl-quilles-carte`;
      let advanced = false;
      for (let attempt = 0; attempt < 5 && !advanced; attempt++) {
        await side.press('Space', 1100);
        for (let wait = 0; wait < 16 && !advanced; wait++) {
          await host.page.waitForTimeout(500);
          advanced = (await uiText(host, target)).includes(next);
        }
      }
      expect(advanced, `la boule ${String(ball)} est partie`).toBe(true);
    }
    journal.log(`lanceurs: ${throwers.join(', ')}`);
    expect(new Set(throwers).size, 'les deux joueurs lancent').toBe(2);
    expect(throwers[0]).not.toBe(throwers[1]);

    // La carte de fin: même total chez les deux.
    const card = `${ROOT} .lpl-quilles-carte`;
    for (const side of [host, guest])
      await expect
        .poll(async () => await uiText(side, card), { timeout: 60_000 })
        .toContain('Fin de partie');
    const [textH, textG] = [await uiText(host, card), await uiText(guest, card)];
    journal.log(`carte hôte: ${textH}`);
    journal.log(`carte invité: ${textG}`);
    const total = /(\d+) points/.exec(textH)?.[1];
    expect(total, 'un total de points').toBeDefined();
    expect(textG, 'le même total chez l’invité').toContain(`${String(total)} points`);
    // Le lot (selon le score) est partagé par moitiés; sans lot, les bourses n'ont pas bougé.
    const lot = /Lot: (\d+),(\d\d) €/.exec(textH);
    if (lot === null) expect(textH).toContain('Pas de lot');
    const half = lot === null ? 0 : Math.floor((Number(lot[1]) * 100 + Number(lot[2])) / 2);
    const after = await duo.until(host, 'lot versé', (w) =>
      w.players.every((p, i) => p.money === (started.players[i]?.money ?? 0) + half),
    );
    expect(after.players.map((p) => p.money)).toEqual(started.players.map((p) => p.money + half));
    await shot(host, '3-fin-hote');
    await shot(guest, '3-fin-invite');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});

const LONGEST_SCORE = [
  fillText(SKITTLES_TEXTS.head.ball, { n: 6, total: 6 }),
  fillText(SKITTLES_TEXTS.head.points, { n: 108 }),
  fillText(SKITTLES_TEXTS.head.record, { n: 214 }),
  fillText(SKITTLES_TEXTS.head.solo, { n: 108 }),
].join('\u00a0· ');

test('quilles: score et tronc laissent la place de l’horloge, des besoins et de l’avis', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const journal = new Journal('quilles-haut-releves.txt');
  const duo = await startDuo(browser, 'quilles-haut', { save: 'aubrune-recette' });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    const barrel = { id: 'tonneau-cafe', x: 256.5, y: 111.5 };
    await placeAt(duo, journal, h.index, { x: 258, y: 111.5 }, 'au tonneau', Math.PI);
    await placeAt(duo, journal, g.index, { x: 258, y: 112.6 }, 'au tonneau', Math.PI);
    for (const seat of [h, g])
      expect(await aimAt(duo, seat, barrel, barrel.id, journal), 'tonneau visé').toBe(true);
    await host.press('Space');
    await expect(guest.game().locator(`${ROOT} .lpl-quilles-invitation`)).toBeVisible({
      timeout: 40_000,
    });
    await guest.press('Space');
    await expect(host.game().locator(`${ROOT} .lpl-quilles-niveau`)).toBeVisible({
      timeout: 40_000,
    });
    // L'avis le plus haut (trois lignes), et les trois besoins au plus bas.
    for (const need of ['hunger', 'sleep', 'hygiene'] as const) await duo.setNeed(h.index, need, 8);
    await expect(host.game().locator('.lpl-ui > .needs .need--low')).toHaveCount(3, {
      timeout: 20_000,
    });
    await host.game().evaluate(() => {
      const node = document.querySelector('.lpl-ui .notice > :last-child');
      if (node !== null)
        node.textContent =
          '2 étapes franchies à deux. La Compagnie a volé la minute, dit Honorine. Odette a donné des graines.';
    });
    // Le score le plus long: une partie seul, où les deux records s'écrivent.
    await host.game().evaluate((text) => {
      const node = document.querySelector('.lpl-quilles-score');
      if (node === null) throw new Error('score');
      node.textContent = text;
      Object.defineProperty(node, 'textContent', { get: () => text, set: () => undefined });
    }, LONGEST_SCORE);
    const all: string[] = [];
    for (const width of [960, 1120, 1152, 1280, 1536])
      for (const zoom of [1, 1.08, 1.15]) {
        await host.page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
        await scaleTo(host, zoom);
        await pin(host, { avis: true, besoins: true, réplique: true });
        const parts = [
          'avis',
          'niveau',
          'horloge',
          'besoins',
          'score',
          'tronc',
          'réplique',
        ] as const;
        for (const pair of await crossings(host, h.index, parts))
          all.push(`${String(width)} x${String(zoom)}: ${pair}`);
        if (zoom < 1.15) await host.shot(`haut-${String(width)}${zoom === 1 ? '' : '-grande'}`);
      }
    expect(all).toEqual([]);
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
