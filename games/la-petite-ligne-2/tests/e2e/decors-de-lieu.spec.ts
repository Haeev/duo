// FJ01: Hautefonte fermée, aucun de ses modèles ne se lit au lancement; ceux d'Aubrune sont tous là
// avant la première image. Lu dans le navigateur, chez les deux joueurs.
import { expect, test } from '@playwright/test';
import { readdirSync } from 'node:fs';
import { startDuo } from '../aides-e2e/duo';

const FILES = readdirSync(new URL('../../assets/commun/decors/', import.meta.url)).filter((file) =>
  file.endsWith('.glb'),
);

// Petite fenêtre: seul le chargement compte ici.
test.use({ viewport: { width: 240, height: 135 } });

test('au lancement, ville fermée: les décors d’Aubrune et du socle, aucun de la ville', async ({
  browser,
}) => {
  const duo = await startDuo(browser, 'decors-de-lieu', { save: 'aubrune-recette' });
  const wanted = FILES.filter((file) => !file.startsWith('ville-'));
  for (const side of [duo.host, duo.guest]) {
    await side.untilLit();
    // Un lot lu juste après l'image compterait aussi: il pèserait sur les premiers pas.
    await side.page.waitForTimeout(3000);
    const read = await side.game().evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map((entry) => entry.name.split('/').pop() ?? '')
        .filter((name) => name.endsWith('.glb')),
    );
    const of = (file: string): boolean =>
      read.some((name) => name.startsWith(`${file.slice(0, -'.glb'.length)}-`));
    expect(
      wanted.filter((file) => !of(file)),
      `${side.who}: décors manquants`,
    ).toEqual([]);
    expect(
      FILES.filter((file) => file.startsWith('ville-') && of(file)),
      `${side.who}: modèles d'une ville fermée`,
    ).toEqual([]);
  }
  await duo.close();
});
