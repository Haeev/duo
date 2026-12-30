// Course de draisine (cahier 3.7, `docs/jeux/jeu-1/refonte/draisine-et-rayon.md`): la course du
// portail à deux. L'hôte sort la draisine de sa remise d'un appui sur la touche d'action; les deux
// montent à bord (touche d'action devant la draisine); l'invité prépare la course (Entrée: « Prêts »
// chez les deux), puis chacun pompe à son tour (Espace, en alternance, au rythme du balancier) jusqu'à
// l'arrivée: le temps final et le record sont les mêmes chez les deux.
// Mise en place permise (dite ici): les faits que la suite « Les lettres en retard » et la grille de
// la Compagnie retiennent (`aubrune.draisine.sortie`, `aubrune.lettres.fini`, `aubrune.verrou.v8`)
// par la sonde, et les joueurs posés au point de pose (marcher du poste à la halte n'est pas le
// sujet). Sortir la draisine, monter, préparer, pomper se jouent aux touches.
import { expect, test } from '@playwright/test';
import { startDuo, type Duo, type Side } from '../aides-e2e/duo';
import { agreedAim, placeAt, probeCall, settle, shot, uiText } from '../aides-e2e/contenu';
import { Journal, seats, type Seat } from '../aides-e2e/prologue';

test.use({ viewport: { width: 320, height: 180 } });

/** Devant la remise de la draisine (porte de l'ouest, vue de la halte). */
const SHED = { x: 219.3, y: 92.5, facing: 0 };
/** Point de pose de la draisine: la traversée de service, arrêt « halte ». */
const LAUNCH_X = 214;
const BOARD = [
  { x: LAUNCH_X + 0.9, y: 98.6, facing: -Math.PI / 2 },
  { x: LAUNCH_X - 0.9, y: 98.6, facing: -Math.PI / 2 },
] as const;
const RAIL = '.rail';
/** Meilleur temps du duo (centièmes de seconde), retenu à l'arrivée (`courses.<course>.record`). */
const RECORD = 'courses.course-du-portail.record';

/**
 * Un seul appui, donné quand la bulle est là chez ce joueur comme chez l'hôte: posé d'un coup, il ne
 * vise encore rien, et sa touche se perdrait (un vrai joueur attend de lire « Monter »).
 */
async function pressAt(
  duo: Duo,
  seat: Seat,
  target: { readonly id: string; readonly verb: string },
  journal: Journal,
): Promise<void> {
  await expect
    .poll(async () => await agreedAim(duo, seat), { message: target.verb, timeout: 20_000 })
    .toMatchObject(target);
  journal.log(`joueur ${String(seat.index)}: vise ${target.id} (${target.verb})`);
  await seat.side.press('Space');
}

/** Attend que l'écran de ce joueur dise « à toi »; un coup s'est perdu: au bout d'une seconde, il repart. */
async function myTurn(side: Side): Promise<void> {
  await side.game().evaluate(
    () =>
      new Promise<void>((done) => {
        const until = performance.now() + 1000;
        const look = (): void => {
          if (document.querySelector('.rail--mine') !== null || performance.now() > until) done();
          else requestAnimationFrame(look);
        };
        look();
      }),
  );
}

test('course de draisine à deux: sortir, monter, préparer, pomper à tour de rôle, même temps final', async ({
  browser,
}) => {
  test.setTimeout(400_000);
  const journal = new Journal('draisine-releves.txt');
  const duo = await startDuo(browser, 'draisine', { save: 'aubrune-recette' });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    for (const key of ['aubrune.draisine.sortie', 'aubrune.lettres.fini', 'aubrune.verrou.v8'])
      expect(await probeCall(host, 'remember', key, true), `fait ${key}`).toBe(true);

    // Sortir la draisine: devant la remise, la touche d'action.
    await placeAt(duo, journal, h.index, SHED, 'devant la remise', SHED.facing);
    await pressAt(duo, h, { id: 'remise-draisine', verb: 'Sortir la draisine' }, journal);
    await host.page.waitForTimeout(1500);

    // Les deux montent à bord, au point de pose, face à la draisine.
    await placeAt(duo, journal, h.index, BOARD[0], 'à la draisine', BOARD[0].facing);
    await placeAt(duo, journal, g.index, BOARD[1], 'à la draisine', BOARD[1].facing);
    await shot(host, '1-avant-bord');
    for (const seat of [h, g])
      await pressAt(duo, seat, { id: 'vehicule-draisine', verb: 'Monter' }, journal);
    await host.page.waitForTimeout(2000);
    for (const side of [host, guest])
      await expect.poll(async () => await uiText(side, RAIL), { timeout: 20_000 }).not.toBe('');
    await shot(host, '2-a-bord-hote');
    await shot(guest, '2-a-bord-invite');
    journal.log(`rail hôte: ${await uiText(host, RAIL)}`);

    // L'invité prépare la course (Entrée): « Prêts » chez les deux, le chrono attend le premier coup.
    await guest.press('Enter');
    for (const side of [host, guest])
      await expect
        .poll(async () => await uiText(side, '.rail__race-now'), { timeout: 20_000 })
        .toContain('Prêts');
    await shot(guest, '3-prets-invite');

    // Chacun pompe à son tour, comme un joueur: au repère de son propre écran (`rail--mine`). Le
    // chrono part et la draisine file jusqu'au portail et revient à la halte. Donnés à heures fixes,
    // les coups tombaient à côté du balancier, selon le retard de chaque machine.
    const t0 = Date.now();
    let n = 0;
    let record: number | null = null;
    while (record === null && Date.now() - t0 < 200_000) {
      const side = n % 2 === 0 ? host : guest;
      if (n > 0) await myTurn(side);
      await side.page.keyboard.down(' ');
      await side.page.waitForTimeout(40);
      await side.page.keyboard.up(' ');
      n += 1;
      if (n === 40) {
        await shot(host, '4-en-course-hote');
        await shot(guest, '4-en-course-invite');
      }
      if (n % 10 === 0) {
        const w = await host.world();
        const value = w?.progress?.memory?.[RECORD]?.v;
        if (typeof value === 'number') record = value;
      }
    }
    journal.log(`coups donnés: ${String(n)}, record de l'hôte: ${String(record)}`);
    expect(record, 'la course est allée à son arrivée').not.toBeNull();
    // Même record chez l'invité, et même temps affiché.
    const seen = await duo.until(
      guest,
      'record chez l’invité',
      (w) => w.progress?.memory?.[RECORD]?.v === record,
    );
    expect(seen.progress?.memory?.[RECORD]?.v).toBe(record);
    await shot(host, '5-arrivee-hote');
    await shot(guest, '5-arrivee-invite');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
