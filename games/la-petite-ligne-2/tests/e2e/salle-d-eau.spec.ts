// Salle d'eau de la maison du garde (cahier 3.3): à l'ardoise de chantier de la troisième pièce,
// l'hôte apporte les matériaux, paie les 120 € au coffre commun, puis les deux travaillent; la
// douche paraît chez les deux. L'hôte prend la douche (hygiène remise à 100, savon parfumé usé,
// bonus « Soigné » à 1,25 retenu), l'invité voit le geste de lavage et la douche de son côté.
// Mise en place permise (dite ici): la sauvegarde « aubrune-cuisine-faite » (voir
// `fabrique-sauvegardes.prep.ts`) a déjà la cuisine montée, le devis de Basile donné, 120 € au
// coffre, 2 planches, 6 pierres et un savon chez l'hôte; les joueurs sont posés devant l'ardoise
// (traverser la maison au clavier n'est pas le sujet), et l'hygiène de l'hôte est baissée par la
// sonde, car la laisser descendre prend des heures de jeu.
import { expect, test } from '@playwright/test';
import { startDuo, type Side } from '../aides-e2e/duo';
import { aimAt, countOf, placeAt, player, settle, shot, uiText } from '../aides-e2e/contenu';
import { Journal, seats } from '../aides-e2e/prologue';

test.use({ viewport: { width: 320, height: 180 } });

const HOUSE_ROOM = 'aubrune.maison-du-garde.salle-d-eau';
/** Intérieur `maison-rdc` en (14; 210): ardoise (3,5; 6,5) et douche (4,5; 6,5), on y vient du nord. */
const SLATE = { id: 'maison-chantier-salle-d-eau', x: 17.5, y: 216.5 };
const SLATE_SPOT = { x: 17.5, y: 215.4 };
const SHOWER = { id: 'maison-douche', x: 18.5, y: 216.5 };
const SHOWER_SPOT = { x: 18.5, y: 215.4 };
const SOUTH = Math.PI / 2;
const PANEL = '.lpl-ui .site-panel';
const COST = 12_000;

/** L'écran de chantier de cette machine: son texte, et le geste qui a le focus (`''`: fermé). */
async function site(side: Side): Promise<{ text: string; focus: string }> {
  const text = await uiText(side, PANEL);
  const focus = await side.game().evaluate(() => {
    const node = document.querySelector<HTMLElement>('.lpl-ui .site-act.is-focus');
    return node?.dataset.gesture ?? '';
  });
  return { text, focus: text === '' ? '' : focus };
}

/** Une touche trop tôt après l'ouverture est avalée: on la rejoue jusqu'à voir l'effet. */
async function pressUntil(
  side: Side,
  code: string,
  done: (panel: { text: string; focus: string }) => boolean,
  tries = 5,
  waits = 8,
): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    if (done(await site(side))) return true;
    await side.press(code, 200);
    for (let wait = 0; wait < waits; wait++) {
      await side.page.waitForTimeout(700);
      if (done(await site(side))) return true;
    }
  }
  return done(await site(side));
}

test('salle d’eau à deux: chantier payé au coffre, douche et savon parfumé', async ({
  browser,
}) => {
  test.setTimeout(420_000);
  const journal = new Journal('salle-d-eau-releves.txt');
  const duo = await startDuo(browser, 'salle-d-eau', { save: 'aubrune-cuisine-faite' });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    const start = await duo.until(host, 'monde lu', () => true);
    expect(start.common.chest, 'coffre commun de départ').toBe(COST);
    expect(countOf(start, h, 'savon-parfume'), 'savon de l’hôte').toBe(1);
    expect(start.progress?.memory?.[HOUSE_ROOM]?.v, 'salle d’eau pas encore faite').toBeUndefined();

    // Les deux devant l'ardoise: l'invité en face, l'hôte à côté (une même case les ferait se pousser).
    await placeAt(duo, journal, h.index, SLATE_SPOT, 'ardoise de la salle d’eau', SOUTH);
    await placeAt(duo, journal, g.index, { x: 16.5, y: 215.4 }, 'à côté de l’ardoise', SOUTH);
    expect(await aimAt(duo, h, SLATE, SLATE.id, journal), 'ardoise visée par l’hôte').toBe(true);
    for (const side of [host, guest])
      expect(
        await pressUntil(side, 'Space', (p) => p.text !== '', 2),
        `écran de chantier ouvert (${side.who})`,
      ).toBe(true);
    const quote = (await site(host)).text;
    journal.log(`écran de chantier: « ${quote} »`);
    expect(quote).toContain('Salle d');
    expect(quote).toContain('Planche0 / 2');
    expect(quote).toContain('Pierre0 / 6');
    expect(quote).toContain('Somme due120,00 €');
    await shot(host, '1-devis');

    // Apporter, puis payer: les 120 € quittent le coffre commun, pas la bourse de l'hôte.
    expect(
      await pressUntil(host, 'KeyA', (p) => p.focus === 'supply', 6, 4),
      'focus sur Apporter',
    ).toBe(true);
    const supplied = (p: { text: string }): boolean =>
      p.text.includes('Planche2 / 2') && p.text.includes('Pierre6 / 6');
    expect(await pressUntil(host, 'Space', supplied), 'matériaux apportés').toBe(true);
    await expect.poll(async () => supplied(await site(guest)), { timeout: 20_000 }).toBe(true);
    await expect.poll(async () => (await site(host)).focus, { timeout: 15_000 }).toBe('pay');
    const purse = player(await duo.until(host, 'monde lu', () => true), h).money;
    expect(
      await pressUntil(host, 'Space', (p) => p.text.includes('Somme duePayé')),
      'devis payé',
    ).toBe(true);
    const paid = await duo.until(host, 'coffre vidé', (w) => w.common.chest === 0);
    expect(player(paid, h).money, 'bourse de l’hôte intacte').toBe(purse);
    await expect
      .poll(async () => (await site(guest)).text, { timeout: 20_000 })
      .toContain('Somme duePayé');
    await shot(guest, '2-paye-invite');

    // Travailler à deux jusqu'à la fin: la pièce est faite chez les deux.
    for (const side of [host, guest])
      expect(
        await pressUntil(
          side,
          'Space',
          (p) => p.text.includes('Arrêter') || p.text.includes('c’est fini'),
          3,
          16,
        ),
        `au travail (${side.who})`,
      ).toBe(true);
    const restored = (w: Awaited<ReturnType<typeof host.world>>): boolean =>
      w?.progress?.memory?.[HOUSE_ROOM]?.v === 'restored';
    await duo.until(host, 'salle d’eau faite chez l’hôte', restored, 240_000);
    await duo.until(guest, 'salle d’eau faite chez l’invité', restored, 30_000);
    for (const side of [host, guest]) {
      await expect
        .poll(async () => (await site(side)).text, { timeout: 20_000 })
        .toContain('c’est fini');
      expect((await site(side)).text, `indice de la salle d’eau (${side.who})`).toContain(
        'boîte à savon',
      );
    }
    await shot(host, '3-fini');
    for (const side of [host, guest])
      expect(
        await pressUntil(side, 'Space', (p) => p.text === ''),
        `écran de chantier fermé (${side.who})`,
      ).toBe(true);

    // La douche est apparue chez les deux: chacun, devant elle, la vise.
    await placeAt(duo, journal, h.index, SHOWER_SPOT, 'devant la douche', SOUTH);
    await placeAt(duo, journal, g.index, { x: 19.5, y: 215.4 }, 'à côté de la douche', SOUTH);
    expect(await aimAt(duo, g, SHOWER, SHOWER.id, journal), 'douche visée par l’invité').toBe(true);
    expect(await aimAt(duo, h, SHOWER, SHOWER.id, journal), 'douche visée par l’hôte').toBe(true);
    expect((await h.side.aim(h.index))?.verb).toBe('Prendre une douche');

    // La douche de l'hôte, savon en poche: l'hygiène revient à 100, le savon s'use, le parfum
    // est retenu; l'invité voit le geste de lavage de l'hôte.
    await duo.setNeed(h.index, 'hygiene', 20);
    await duo.until(host, 'hygiène baissée', (w) => player(w, h).needs.hygiene <= 25);
    await host.press('Space');
    let seen = false;
    for (let i = 0; i < 100 && !seen; i++) {
      const w = await guest.world();
      seen = w !== null && player(w, h).gesture?.clip === 'wash';
      if (!seen) await guest.page.waitForTimeout(100);
    }
    expect(seen, 'l’invité voit le geste de lavage de l’hôte').toBe(true);
    await shot(guest, '4-douche-vue-invite');
    const clean = await duo.until(
      host,
      'hygiène à 100',
      (w) => player(w, h).needs.hygiene >= 99,
      30_000,
    );
    expect(countOf(clean, h, 'savon-parfume'), 'savon usé').toBe(0);
    for (const side of [host, guest]) {
      const w = await duo.until(
        side,
        'parfum retenu',
        (x) => x.progress?.memory?.['besoins.parfum.j' + String(h.index)]?.v === 1.25,
      );
      expect(
        w.progress?.memory?.['besoins.parfum.j' + String(h.index)]?.v,
        `parfum (${side.who})`,
      ).toBe(1.25);
    }
    await shot(host, '5-douche-hote');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
