// Petite demande du jour (plan de fin d'Aubrune 3.5, `simulation/demandes/`): à 10 h du cinquième
// jour, Armand attend un galet veiné; sa bulle se voit chez les deux. L'hôte, qui a le galet, lui
// parle, choisit de le lui donner, écoute le remerciement: la demande est soldée (fait `etat` =
// `done`), le galet et la bulle ont disparu chez l'hôte ET chez l'invité, la récompense (1,50 €)
// est versée. Rien ne se rejoue: la bulle ne revient pas.
// Mise en place permise (dite ici): la sauvegarde « aubrune-demande » (voir
// `fabrique-sauvegardes-duo.prep.ts`: premier jour où le moteur tire une demande, l'objet dans le
// sac de l'hôte) et les joueurs posés près d'Armand; parler et donner se jouent aux touches.
import { expect, test } from '@playwright/test';
import { actUntil, pickChoice, readTalk, readToEnd, talkScreen } from '../aides-e2e/conversation';
import { startDuo, type ProbeWorld } from '../aides-e2e/duo';
import {
  aimAtVillager,
  countOf,
  loadMapWithInteriors,
  newUiContext,
  placeAt,
  player,
  settle,
  shot,
  uiText,
} from '../aides-e2e/contenu';
import { prepareSaves } from '../aides-e2e/preparer';
import { Journal, seats, waitDialoguesClosed } from '../aides-e2e/prologue';

test.use({ viewport: { width: 320, height: 180 } });
test.beforeAll(prepareSaves);

const MAP = loadMapWithInteriors('aubrune');
const BUBBLE = '.lpl-ui .demande-bulle';
const STATE_KEY = 'demandes.aubrune.etat';
const ITEM = 'galet-veine';
const REWARD = 150;

const state = (w: ProbeWorld): unknown => w.progress?.memory?.[STATE_KEY]?.v;

test('petite demande du jour à deux: rendue par l’hôte, soldée chez l’invité', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const journal = new Journal('demande-du-jour-releves.txt');
  const ctx = newUiContext(journal, 'demande-du-jour');
  const duo = await startDuo(browser, 'demande-du-jour', { save: 'aubrune-demande' });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    await waitDialoguesClosed(duo, ctx);
    const start = await duo.until(host, 'Armand au village', (w) => {
      return w.places.aubrune?.villagers?.armand !== undefined && state(w) === 'open';
    });
    expect(countOf(start, h, ITEM), 'le galet est dans le sac de l’hôte').toBe(1);
    const armand = start.places.aubrune?.villagers?.armand?.body ?? { x: 0, y: 0 };
    journal.log(
      `Armand en ${armand.x.toFixed(1)}; ${armand.y.toFixed(1)}, bourse ${player(start, h).money}`,
    );
    await duo.until(guest, 'demande ouverte chez l’invité', (w) => state(w) === 'open');

    // Les deux près d'Armand: sa bulle de demande se lit chez les deux.
    await placeAt(duo, journal, h.index, { x: armand.x + 1.2, y: armand.y }, 'près d’Armand');
    await placeAt(duo, journal, g.index, { x: armand.x + 1.2, y: armand.y + 1.1 }, 'près d’Armand');
    for (const side of [host, guest])
      await expect
        .poll(async () => await uiText(side, BUBBLE), {
          timeout: 20_000,
          message: `bulle de la demande (${side.who})`,
        })
        .toContain('Galet veiné');
    journal.log(`bulle hôte: « ${await uiText(host, BUBBLE)} »`);
    await shot(guest, '1-bulle-invite');

    // L'hôte lui parle: Armand dit sa demande, l'hôte la lui remet.
    // Première rencontre: la scène d'arrivée d'Armand (priorité 50) passe avant la demande (27),
    // une fois par joueur. Une première conversation la lit, la seconde porte la demande.
    let lines: string[] = [];
    let end = await talkScreen(host);
    for (let round = 1; round <= 2 && !end.choices.some((c) => c.includes('Tiens')); round++) {
      expect(await aimAtVillager(duo, h, 'armand', MAP, journal), 'Armand visé').toBe(true);
      await actUntil(
        host,
        'la conversation s’ouvre',
        async () => (await talkScreen(host)).state === 'closed',
        async () => (await talkScreen(host)).state !== 'closed',
      );
      ({ lines, end } = await readTalk(host));
      journal.log(
        `conversation ${String(round)}: ${lines.join(' | ')}; choix: ${end.choices.join(' / ')}`,
      );
      if (!end.choices.some((c) => c.includes('Tiens'))) await waitDialoguesClosed(duo, ctx);
    }
    expect(lines.join(' ')).toContain('galet veiné');
    expect(
      end.choices.some((c) => c.includes('Tiens')),
      'il propose de donner',
    ).toBe(true);
    await shot(host, '2-demande-hote');
    await pickChoice(host, 'Tiens');
    const thanks = await readToEnd(host);
    journal.log(`remerciement: ${thanks.join(' | ')}`);
    expect(thanks.join(' ')).toContain('parfait');

    // Soldée chez l'hôte, puis chez l'invité: état, sac, bourse, bulle.
    const done = await duo.until(host, 'demande soldée', (w) => state(w) === 'done');
    expect(countOf(done, h, ITEM), 'le galet a quitté le sac').toBe(0);
    expect(player(done, h).money, 'récompense versée').toBe(player(start, h).money + REWARD);
    const seen = await duo.until(guest, 'demande soldée chez l’invité', (w) => state(w) === 'done');
    expect(player(seen, h).money, 'la bourse de l’hôte, vue de l’invité').toBe(
      player(done, h).money,
    );
    expect(countOf(seen, h, ITEM), 'le galet a quitté le sac, vu de l’invité').toBe(0);
    for (const side of [host, guest])
      await expect
        .poll(async () => await uiText(side, BUBBLE), {
          timeout: 20_000,
          message: `bulle effacée (${side.who})`,
        })
        .toBe('');
    await shot(guest, '3-soldee-invite');
    // La bulle ne revient pas.
    await host.page.waitForTimeout(2500);
    expect(await uiText(guest, BUBBLE)).toBe('');
    expect(state(await duo.until(guest, 'monde lu', () => true))).toBe('done');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
