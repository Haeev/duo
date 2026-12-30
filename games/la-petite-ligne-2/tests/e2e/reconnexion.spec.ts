// Reconnexion de l'invité (CA-35): en pleine partie, l'invité se déconnecte (sa fenêtre se ferme).
// Sur le banc (`servir`), l'hôte le voit: la partie s'arrête des deux côtés avec le message
// « L'autre ordinateur s'est déconnecté », la dernière sauvegarde reste (la vraie réémission, sans
// arrêt, est ADR 0007 et se vérifie chez le client). L'invité revient: l'accueil propose
// « Héberger et continuer » à l'hôte, « Rejoindre » à l'invité, et la partie reprend dans le même
// état: lieu, jour, heure, inventaires, objet au sol, bourses, coffre, chez les deux machines.
// Mise en place permise (dite ici): la sauvegarde « aubrune-recette » et l'heure réglée par la
// sonde (11 h 30); l'objet change de main par un vrai geste (l'invité jette son pain, carnet puis P),
// et la pause de l'hôte (Échap) écrit la sauvegarde comme en jeu (`duo.on('pause')`).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { startDuo, type ProbeWorld } from '../aides-e2e/duo';
import { countOf, settle, shot, uiText } from '../aides-e2e/contenu';
import { Journal, seats } from '../aides-e2e/prologue';

test.use({ viewport: { width: 320, height: 180 } });

interface Ground {
  readonly places: Readonly<
    Record<
      string,
      { readonly ground?: readonly { readonly stack?: { readonly item: string } }[] } | undefined
    >
  >;
}
const breadOnGround = (w: ProbeWorld): number =>
  ((w as unknown as Ground).places.aubrune?.ground ?? []).filter((g) => g.stack?.item === 'pain')
    .length;

/** Ce qui doit être identique avant la coupure et après le retour. */
function essentials(w: ProbeWorld): unknown {
  return {
    place: w.common.place,
    day: w.common.day,
    chest: w.common.chest,
    money: w.players.map((p) => p.money),
    toolbars: w.players.map((p) => p.toolbar),
    bags: w.players.map((p) => p.bag),
    bread: breadOnGround(w),
  };
}

test('reconnexion de l’invité: coupure, retour, même état chez les deux', async ({ browser }) => {
  test.setTimeout(300_000);
  const journal = new Journal('reconnexion-releves.txt');
  const first = await startDuo(browser, 'reconnexion', {
    save: 'aubrune-recette',
    keepServer: true,
  });
  let second: Awaited<ReturnType<typeof startDuo>> | null = null;
  try {
    const [, g] = await seats(first);
    await settle(first, 'aubrune');
    const start = await first.until(first.host, 'monde lu', () => true);
    expect(countOf(start, g, 'pain'), 'l’invité a du pain').toBeGreaterThan(0);

    // Une partie en cours: l'heure avancée, le pain de l'invité jeté par terre.
    await first.setMinutes(11 * 60 + 30);
    await first.guest.untilLit();
    await first.guest.press('KeyC');
    await first.guest.page.waitForTimeout(2000);
    await first.guest.press('KeyP');
    await first.guest.page.waitForTimeout(1500);
    await first.guest.press('KeyC');
    await first.until(first.host, 'pain au sol', (w) => breadOnGround(w) > 0, 30_000);

    // Pause de l'hôte: la sauvegarde est écrite; on lit l'état figé.
    await first.host.press('Escape', 200);
    await first.host.game().getByRole('button', { name: /^Pause/ }).click();
    await expect(first.host.page.getByRole('button', { name: 'Quitter la partie' })).toBeVisible({
      timeout: 20_000,
    });
    const slot = join(first.server.dataDir, 'sauvegardes', 'emplacement-1.json');
    await expect
      .poll(
        () => {
          const raw = JSON.parse(readFileSync(slot, 'utf8')) as { data: string };
          return breadOnGround(JSON.parse(raw.data) as ProbeWorld);
        },
        { timeout: 20_000, message: 'la pause écrit la sauvegarde' },
      )
      .toBeGreaterThan(0);
    const before = await first.until(first.host, 'monde lu', () => true);
    journal.log(
      `avant la coupure: ${JSON.stringify(essentials(before))}, minute ${before.minutes.toFixed(1)}`,
    );
    await shot(first.host, '1-avant-hote');

    // L'invité se déconnecte: l'hôte le sait et la partie s'arrête (comportement du banc).
    await first.contexts[1].close();
    await expect(first.host.page.locator('.vue')).not.toHaveAttribute('data-statut', 'running', {
      timeout: 30_000,
    });
    await expect
      .poll(async () => await first.host.page.locator('body').innerText(), { timeout: 15_000 })
      .toContain('L’autre ordinateur s’est déconnecté');
    journal.log(
      `après la coupure, statut: ${await first.host.page.locator('.vue').getAttribute('data-statut')}`,
    );
    await shot(first.host, '2-coupure-hote');
    await first.contexts[0].close();

    // L'invité revient: même dossier de données, l'hôte continue sa partie.
    second = await startDuo(browser, 'reconnexion-retour', { server: first.server });
    await settle(second, 'aubrune');
    const after = await second.until(second.host, 'monde lu', () => true);
    const seen = await second.until(second.guest, 'monde lu chez l’invité', () => true);
    journal.log(
      `après le retour: ${JSON.stringify(essentials(after))}, minute ${after.minutes.toFixed(1)}`,
    );
    expect(essentials(after), 'inventaires, lieu, bourses: ceux d’avant la coupure').toEqual(
      essentials(before),
    );
    expect(
      Math.abs(after.minutes - before.minutes),
      'même heure (à la minute de jeu près)',
    ).toBeLessThan(2);
    expect(essentials(seen), 'l’invité revenu voit le même état que l’hôte').toEqual(
      essentials(after),
    );
    expect(Math.abs(seen.minutes - after.minutes)).toBeLessThan(2);
    // Au noir de l'ouverture, l'interface est cachée (JW01, JT03): l'horloge se lit à la lumière.
    await second.host.untilLit();
    await second.guest.untilLit();
    const clocks = [
      await uiText(second.host, '.lpl-ui .hud-clock'),
      await uiText(second.guest, '.lpl-ui .hud-clock'),
    ];
    journal.log(`horloges: ${clocks.join(' / ')}`);
    expect(clocks[0]).toContain('11 h');
    expect(clocks[1]).toContain('11 h');
    // La partie tourne: l'heure avance chez l'invité.
    const t0 = after.minutes;
    await second.until(second.guest, 'l’heure avance', (w) => w.minutes > t0);
    await shot(second.guest, '3-retour-invite');
    expect(second.errors).toEqual([]);
  } finally {
    // Le second démarrage arrête le faux hôte; sans lui (échec avant), c'est au premier de le faire.
    if (second === null) await first.server.close();
    else await second.close();
    for (const ctx of first.contexts) await ctx.close().catch(() => undefined);
  }
});
