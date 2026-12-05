// Trophées de collection (cahier 4.8, `simulation/collections/`): les trésors d'Aubrune sont tous
// au carnet sauf l'ammonite, qui traîne par terre sur la place. L'hôte la ramasse (touche d'action):
// la collection est complète, le trophée entre dans l'inventaire de la maison, une seule fois, et
// les DEUX machines le savent: carnet (`progress.album.t`), stock du logement et avis à l'écran
// (« Collection complète: ... »). L'invité, qui n'a rien ramassé, le voit chez lui.
// Mise en place permise (dite ici): la sauvegarde « aubrune-trophee » (voir
// `fabrique-sauvegardes-duo.prep.ts`) et les joueurs posés à côté de l'ammonite; ramasser et
// recevoir le trophée se jouent au clavier.
import { expect, test } from '@playwright/test';
import { startDuo, type ProbeWorld, type Side } from '../aides-e2e/duo';
import { aimOf, countOf, placeAt, settle, shot } from '../aides-e2e/contenu';
import { prepareSaves } from '../aides-e2e/preparer';
import { Journal, seats, tapToward } from '../aides-e2e/prologue';

test.use({ viewport: { width: 320, height: 180 } });
test.beforeAll(prepareSaves);

const AMMONITE = { x: 199.5, y: 114.5 };
const PROP = 'trophee-tresors';

interface Album {
  readonly places: Readonly<
    Record<
      string,
      | {
          readonly ground?: readonly { readonly stack?: { readonly item: string } }[];
          readonly housing?: Readonly<
            Record<string, { readonly stock: Readonly<Record<string, number>> } | undefined>
          >;
        }
      | undefined
    >
  >;
  readonly progress?: { readonly album?: { readonly t?: readonly string[] } };
}

const stockOf = (w: ProbeWorld): number =>
  Object.values((w as unknown as Album).places.aubrune?.housing ?? {}).reduce(
    (sum, h) => sum + (h?.stock[PROP] ?? 0),
    0,
  );
const delivered = (w: ProbeWorld): readonly string[] =>
  (w as unknown as Album).progress?.album?.t ?? [];
const onGround = (w: ProbeWorld): boolean =>
  ((w as unknown as Album).places.aubrune?.ground ?? []).some((g) => g.stack?.item === 'ammonite');

/** Garde en mémoire de la page les avis du HUD (ils ne durent que quelques secondes). */
async function recordNotices(side: Side): Promise<void> {
  await side.game().evaluate(() => {
    const w = window as unknown as { __avis?: string[] };
    w.__avis = [];
    const node = document.querySelector('.lpl-ui .notice');
    if (node === null) return;
    new MutationObserver(() => {
      const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text !== '') w.__avis?.push(text);
    }).observe(node, { childList: true, characterData: true, subtree: true });
  });
}
const notices = async (side: Side): Promise<string[]> =>
  await side.game().evaluate(() => (window as unknown as { __avis?: string[] }).__avis ?? []);

test('trophée à deux: la dernière pièce de la collection, le trophée chez les deux', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const journal = new Journal('trophees-releves.txt');
  const duo = await startDuo(browser, 'trophees', { save: 'aubrune-trophee' });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    const start = await duo.until(host, 'monde lu', () => true);
    expect(onGround(start), 'l’ammonite est par terre').toBe(true);
    expect(delivered(start), 'pas encore de trophée des trésors').not.toContain('tresors');
    expect(stockOf(start), 'pas de trophée en stock').toBe(0);
    expect(countOf(start, h, 'ammonite'), 'rien dans le sac').toBe(0);
    for (const side of [host, guest]) await recordNotices(side);

    // L'hôte à côté de l'ammonite, tourné vers elle; l'invité un peu plus loin.
    await placeAt(
      duo,
      journal,
      h.index,
      { x: AMMONITE.x + 1, y: AMMONITE.y },
      'près de l’ammonite',
    );
    await placeAt(duo, journal, g.index, { x: AMMONITE.x + 1, y: AMMONITE.y + 1.4 }, 'à côté');
    const pickup = async (): Promise<boolean> => (await aimOf(h))?.verb === 'Ramasser';
    await tapToward(duo, h, AMMONITE, pickup, journal, 8);
    expect(await pickup(), 'l’ammonite se vise (« Ramasser »)').toBe(true);
    await shot(host, '1-ammonite-visee');
    await host.press('Space', 300);

    // Le trophée est livré: carnet, inventaire de la maison et avis, chez l'hôte comme chez l'invité.
    for (const side of [host, guest]) {
      const w = await duo.until(
        side,
        'trophée livré',
        (x) => delivered(x).includes('tresors') && stockOf(x) === 1,
        30_000,
      );
      journal.log(
        `trophée vu par ${side.who}: carnet ${delivered(w).join(',')}, stock ${stockOf(w)}`,
      );
      expect(stockOf(w), `un seul trophée (${side.who})`).toBe(1);
      expect(onGround(w), `l’ammonite a quitté le sol (${side.who})`).toBe(false);
    }
    const mine = await duo.until(host, 'ammonite au sac', (w) => countOf(w, h, 'ammonite') === 1);
    expect(countOf(mine, g, 'ammonite'), 'l’invité n’a pas l’ammonite').toBe(0);
    for (const side of [host, guest])
      await expect
        .poll(async () => (await notices(side)).some((n) => n.includes('Collection complète')), {
          timeout: 15_000,
          message: `avis du trophée (${side.who})`,
        })
        .toBe(true);
    await shot(host, '2-trophee-hote');
    await shot(guest, '2-trophee-invite');

    // Une seule fois: deux secondes de plus, toujours un seul exemplaire.
    await host.page.waitForTimeout(2000);
    expect(stockOf(await duo.until(guest, 'monde lu', () => true))).toBe(1);
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
