// Hautefonte dans une partie lancée: en marchant vers la brasserie, l'immeuble est à l'écran dès
// que son pied y paraît (revue du 2026-12-28, S01: il surgissait à 5 m du joueur). Les images sont
// la preuve; le calcul, immeuble par immeuble, est dans `tests/rendu/immeubles-charges.test.ts`.
// Le lieu se monte comme pour `midi-pile.spec.ts`.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { startDuo } from '../aides-e2e/duo';
import { loadMapWithInteriors, placeAt, settle, walk } from '../aides-e2e/contenu';
import { Journal } from '../aides-e2e/prologue';

const PLACE = join(import.meta.dirname, '../../donnees/lieux/hautefonte/lieu.json');

test.use({ viewport: { width: 320, height: 180 } });
test.skip(!existsSync(PLACE), 'Hautefonte n’est pas montée dans donnees/ (lieu pas encore livré)');

test('du kiosque à la brasserie, à pied: l’immeuble ne surgit pas', async ({ browser }) => {
  test.setTimeout(400_000);
  const duo = await startDuo(browser, 'ville', { save: 'midi-tabliers' });
  const journal = new Journal('ville');
  const map = loadMapWithInteriors('hautefonte');
  try {
    await settle(duo, 'hautefonte', 18);
    await placeAt(duo, journal, 0, { x: 134, y: 360.5 }, 'place, au nord du kiosque');
    await placeAt(duo, journal, 1, { x: 134, y: 362 }, 'place, au nord du kiosque');
    // Avant, la façade manquait de x = 135 à x = 141.
    for (const x of [135.5, 138, 140, 142]) {
      await walk(
        duo,
        journal,
        map,
        [
          { x, y: 360.5 },
          { x, y: 362 },
        ],
        `x ${String(x)}`,
      );
      await duo.host.page.setViewportSize({ width: 1536, height: 864 });
      await duo.host.page.waitForTimeout(2500);
      await duo.host.shot(`ville-${String(x).replace('.', '-')}`);
      await duo.host.page.setViewportSize({ width: 320, height: 180 });
    }
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
