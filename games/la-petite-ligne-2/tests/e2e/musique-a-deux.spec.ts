// Musique jouée à deux (cahier 4.5 et 4.7, `src/simulation/musique/README.md`): le duo sur
// l'estrade de la fanfare. L'hôte ouvre le cahier (touche d'action sur l'estrade, cornet en main),
// l'invité le rejoint au même meuble (le cahier annonce le duo chez les deux), l'hôte lance « Canon
// de la répétition »; chacun joue sa voix sur les quatre touches A, S, D, F (positions de Q, S, D, F
// d'un AZERTY), en regardant sa portée: la frappe part quand la note touche le curseur. À la fin,
// chacun voit le mot de la fin, et les nombres de notes justes de l'autre sont les mêmes chez lui
// que chez l'intéressé (l'hôte juge pour les deux). Ce que la portée a encré juste ou presque est
// compté juste ou presque à la fin: l'écran et le décompte ne se contredisent pas, même quand la
// machine d'essai (rendu logiciel) rame et que les pas de l'hôte prennent du retard.
// Mise en place permise (dite ici): la sauvegarde « aubrune-musique » (un cornet par joueur, deux
// airs appris, `fabrique-sauvegardes.prep.ts`) et les joueurs posés devant l'estrade.
import { expect, test } from '@playwright/test';
import { startDuo, type Side } from '../aides-e2e/duo';
import { aimAt, placeAt, settle, shot, uiText } from '../aides-e2e/contenu';
import { Journal, seats } from '../aides-e2e/prologue';

test.use({ viewport: { width: 320, height: 180 } });

const STAGE = { id: 'estrade-fanfare', x: 175.5, y: 102 };
/** À l'est de l'estrade (4 x 3 m, tournée), face à elle. */
const SPOTS = [
  { x: 178.3, y: 101.6, facing: Math.PI },
  { x: 178.3, y: 102.9, facing: Math.PI },
] as const;
/** Touches des quatre voies (`MUSIC.keys`), en noms Playwright. */
const LANE_KEYS = ['a', 's', 'd', 'f'] as const;
const ROOT = '.lpl-mus';
/** Temps laissé à un verdict reçu par la page pour se voir sur la portée (relais, images lentes). */
const SETTLE_MS = 1200;

interface Sheet {
  readonly t: number;
  readonly cx: number;
  readonly notes: readonly { i: number; lane: number; x: number; v: string }[];
}

/** Ce que la portée de cette machine montre: le curseur et les notes de ma voix. */
async function sheetOf(side: Side): Promise<Sheet | null> {
  return await side.game().evaluate(() => {
    if (document.querySelector('.lpl-mus-sheet') === null) return null;
    const at = (el: Element | null): number =>
      Number(/translate\((-?[\d.]+)/.exec(el?.getAttribute('transform') ?? '')?.[1] ?? 'NaN');
    const notes = [...document.querySelectorAll('.lpl-mus-now .note.mine')].map((n) => ({
      i: Number(n.getAttribute('data-i')),
      lane: Number(/\bl(\d)\b/.exec(n.getAttribute('class') ?? '')?.[1] ?? '0'),
      x: at(n),
      v: n.getAttribute('data-v') ?? '',
    }));
    return { t: performance.now(), cx: at(document.querySelector('.lpl-mus-now .cursor')), notes };
  });
}

/**
 * Joue la voix de ce joueur: chaque note non encore jouée que le curseur va atteindre est frappée
 * quand il l'atteint (vitesse du curseur mesurée sur deux relevés), au clavier. `inked`: le
 * dernier verdict que la portée a montré pour chaque note.
 */
async function play(
  side: Side,
  over: () => boolean,
  hits: number[],
  inked: Map<number, string>,
  /** Heure du dernier relevé où chaque note était à l'écran. */
  seen = new Map<number, number>(),
  /** Le premier verdict montré, avant que l'hôte n'ait pu le corriger. */
  firstInked = new Map<number, string>(),
): Promise<void> {
  await side.game().evaluate(() => {
    window.focus();
    document.body.focus();
  });
  const done = new Set<number>();
  let prev: Sheet | null = null;
  const LEAD_MS = 25;
  while (!over()) {
    const readAt = Date.now();
    const now = await sheetOf(side);
    if (now === null || Number.isNaN(now.cx)) {
      prev = null;
      if (hits.length > 0 && now === null) return;
      await side.page.waitForTimeout(80);
      continue;
    }
    for (const n of now.notes) {
      if (n.v === '') continue;
      inked.set(n.i, n.v);
      if (!firstInked.has(n.i)) firstInked.set(n.i, n.v);
      seen.set(n.i, readAt);
    }
    const speed =
      prev !== null && now.cx > prev.cx && now.t > prev.t
        ? (now.cx - prev.cx) / (now.t - prev.t)
        : 0;
    prev = now;
    if (speed <= 0) continue;
    // La note la plus proche devant le curseur, dans la demi-seconde qui vient.
    const next = now.notes
      .filter(
        (n) => !done.has(n.i) && n.v === '' && n.x - now.cx > -2 && n.x - now.cx < speed * 450,
      )
      .sort((a, b) => a.x - b.x)[0];
    if (next === undefined) continue;
    const wait = (next.x - now.cx) / speed - LEAD_MS;
    if (wait > 0) await side.page.waitForTimeout(wait);
    const key = LANE_KEYS[next.lane] ?? 'a';
    await side.page.keyboard.down(key);
    await side.page.waitForTimeout(30);
    await side.page.keyboard.up(key);
    done.add(next.i);
    hits.push(next.i);
  }
}

test('musique à deux: duo sur l’estrade, chacun joue sa voix, mot de la fin chez les deux', async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const journal = new Journal('musique-a-deux-releves.txt');
  /** Messages de musique reçus par l'invité, bruts: lus une fois l'air fini. */
  const frames: { readonly at: number; readonly text: string }[] = [];
  const duo = await startDuo(browser, 'musique-a-deux', {
    save: 'aubrune-musique',
    onGuestPage: (page) => {
      page.on('websocket', (ws) => {
        ws.on('framereceived', ({ payload }) => {
          if (typeof payload === 'string' && payload.includes('music_note'))
            frames.push({ at: Date.now(), text: payload });
        });
      });
    },
  });
  const { host, guest } = duo;
  try {
    const [h, g] = await seats(duo);
    await settle(duo, 'aubrune');
    await placeAt(duo, journal, h.index, SPOTS[0], 'devant l’estrade', SPOTS[0].facing);
    await placeAt(duo, journal, g.index, SPOTS[1], 'devant l’estrade', SPOTS[1].facing);
    expect(await aimAt(duo, h, STAGE, STAGE.id, journal), 'estrade visée par l’hôte').toBe(true);
    expect(await aimAt(duo, g, STAGE, STAGE.id, journal), 'estrade visée par l’invité').toBe(true);

    // L'hôte ouvre le cahier, puis l'invité le rejoint: le duo est annoncé chez les deux.
    await host.press('Space');
    await expect
      .poll(async () => await uiText(host, '.lpl-mus-book h2'), { timeout: 20_000 })
      .not.toBe('');
    await guest.press('Space');
    // Chez l'hôte, le cahier annonce le duo; chez l'invité, l'attente dit qui choisit et sa voix.
    await expect
      .poll(async () => await uiText(host, '.lpl-mus-duo.on'), { timeout: 20_000 })
      .toContain('Noa');
    await expect
      .poll(async () => await uiText(guest, '.lpl-mus-wait'), { timeout: 20_000 })
      .toContain('seconde voix');
    journal.log(`cahier hôte: ${await uiText(host, '.lpl-mus-book')}`);
    await shot(host, '1-cahier-hote');
    await shot(guest, '1-cahier-invite');

    // L'hôte lance le premier air (« Canon de la répétition »): la portée paraît chez les deux.
    await host.press('Space');
    for (const side of [host, guest])
      await expect.poll(async () => (await sheetOf(side)) !== null, { timeout: 30_000 }).toBe(true);
    await shot(host, '2-portee-hote');
    await shot(guest, '2-portee-invite');

    // Les deux jouent jusqu'au mot de la fin.
    const tick0 = (await host.world())?.tick ?? 0;
    const wall0 = Date.now();
    const hostHits: number[] = [];
    const guestHits: number[] = [];
    const hostInk = new Map<number, string>();
    const guestInk = new Map<number, string>();
    const guestSeen = new Map<number, number>();
    const guestFirst = new Map<number, string>();
    let ended = false;
    const resultShown = async (): Promise<boolean> =>
      (await uiText(host, '.lpl-mus-result')) !== '' &&
      (await uiText(guest, '.lpl-mus-result')) !== '';
    const watcher = (async (): Promise<void> => {
      while (!ended) {
        ended = await resultShown();
        if (!ended) await host.page.waitForTimeout(500);
      }
    })();
    await Promise.all([
      play(host, () => ended, hostHits, hostInk),
      play(guest, () => ended, guestHits, guestInk, guestSeen, guestFirst),
      watcher,
    ]);
    journal.log(
      `cadence de l'hôte pendant l'air: ${String((((await host.world())?.tick ?? 0) - tick0) / ((Date.now() - wall0) / 1000))} pas/s (30 attendus)`,
    );
    journal.log(
      `notes frappées: hôte ${String(hostHits.length)}, invité ${String(guestHits.length)}`,
    );
    expect(hostHits.length, 'l’hôte a frappé des notes').toBeGreaterThan(5);
    expect(guestHits.length, 'l’invité a frappé des notes').toBeGreaterThan(5);

    // Le mot de la fin et les comptes de chacun, lus des deux côtés.
    const rows = async (side: Side): Promise<string[]> =>
      await side
        .game()
        .evaluate(() =>
          [...document.querySelectorAll('.lpl-mus-result .tallies li')].map((li) =>
            li.textContent.replace(/[★☆]/g, '').replace(/\s+/g, ' ').trim(),
          ),
        );
    const [rowsHost, rowsGuest] = [await rows(host), await rows(guest)];
    journal.log(`comptes vus de l’hôte: ${rowsHost.join(' / ')}`);
    journal.log(`comptes vus de l’invité: ${rowsGuest.join(' / ')}`);
    expect(rowsHost).toHaveLength(2);
    // Les verdicts de l'hôte tels que l'invité les a reçus. Attente bornée du dernier.
    const verdicts = (): Map<number, { readonly at: number; readonly verdict: string }> => {
      const found = new Map<number, { at: number; verdict: string }>();
      for (const { at, text } of frames)
        for (const [, player, index, verdict = ''] of text
          .replaceAll('\\', '')
          .matchAll(/"music_note","player":(\d),"index":(\d+),"verdict":"(\w+)"/g))
          if (Number(player) === g.index) found.set(Number(index), { at, verdict });
      return found;
    };
    for (let i = 0; i < 25 && !guestHits.every((n) => verdicts().has(n)); i++)
      await guest.page.waitForTimeout(200);
    const received = verdicts();
    expect(
      guestHits.filter((n) => !received.has(n)),
      'chaque frappe de l’invité a son verdict',
    ).toEqual([]);
    const corrected = [...received].filter(
      ([index, { verdict }]) => (guestFirst.get(index) ?? verdict) !== verdict,
    ).length;
    journal.log(
      `verdicts reçus par l'invité: ${String(received.size)}, dont ${String(corrected)} corrigés par l'hôte`,
    );
    // L'encre réelle de sa portée suit ces verdicts: comparée note à note, pour celles restées à
    // l'écran assez longtemps après l'arrivée du verdict (la portée tourne sa page, et ne montre
    // plus la correction d'une note partie avec la ligne d'avant).
    const settled = [...received].filter(
      ([index, { at }]) => (guestSeen.get(index) ?? 0) > at + SETTLE_MS,
    );
    const wrong = settled.filter(([index, { verdict }]) => guestInk.get(index) !== verdict);
    const settledGood = settled.filter(([index]) =>
      ['just', 'early', 'late'].includes(guestInk.get(index) ?? ''),
    ).length;
    journal.log(
      `encre de l'invité comparée au verdict reçu: ${String(settled.length)} notes, ${String(wrong.length)} différentes, ${String(settledGood)} justes ou presque`,
    );
    expect(settled.length, 'assez de notes à comparer').toBeGreaterThan(10);
    expect(wrong, 'l’encre à l’écran suit le verdict de l’hôte').toEqual([]);
    // Chaque voix a été jugée en entier: justes + presque + couacs + envolées = ses notes (le
    // jugement de l'hôte fait foi, les chiffres de chacun viennent de lui).
    const total = (row: string | undefined): number =>
      [...(row ?? '').matchAll(/(\d+) (?:justes?|presque|couacs?|envolées?)/g)].reduce(
        (sum, m) => sum + Number(m[1]),
        0,
      );
    // Justesse: les notes que la portée a encrées justes ou presque (le verdict de l'hôte y est
    // repris s'il diffère) comptent justes ou presque au décompte, qui en a au moins autant.
    const good = (row: string | undefined): number =>
      [...(row ?? '').matchAll(/(\d+) (?:justes?|presque)/g)].reduce(
        (sum, m) => sum + Number(m[1]),
        0,
      );
    const inkedGood = (inked: Map<number, string>): number =>
      [...inked.values()].filter((v) => v === 'just' || v === 'early' || v === 'late').length;
    journal.log(
      `encrées justes ou presque: hôte ${String(inkedGood(hostInk))}, invité ${String(inkedGood(guestInk))}`,
    );
    expect(inkedGood(hostInk), 'des notes de l’hôte encrées justes').toBeGreaterThan(5);
    expect(inkedGood(guestInk), 'des notes de l’invité encrées justes').toBeGreaterThan(5);
    expect(good(rowsHost[0]), 'notes justes de l’hôte comptées').toBeGreaterThanOrEqual(
      inkedGood(hostInk),
    );
    expect(good(rowsHost[1]), 'notes justes de l’invité comptées').toBeGreaterThanOrEqual(
      settledGood,
    );
    expect(total(rowsHost[0]), 'voix de l’hôte jugée en entier').toBeGreaterThan(hostHits.length);
    expect(total(rowsHost[1]), 'voix de l’invité jugée en entier').toBeGreaterThan(
      guestHits.length,
    );
    expect(rowsGuest).toHaveLength(2);
    // Chacun a sa ligne en premier; la ligne de l'autre chez lui est celle de l'autre chez soi.
    expect(rowsHost[1]?.replace(/^\S+/, '')).toBe(rowsGuest[0]?.replace(/^\S+/, ''));
    expect(rowsHost[0]?.replace(/^\S+/, '')).toBe(rowsGuest[1]?.replace(/^\S+/, ''));
    const word = async (side: Side): Promise<string> => await uiText(side, '.lpl-mus-result h2');
    expect(await word(host), 'mot de la fin chez l’hôte').not.toBe('');
    expect(await word(guest), 'mot de la fin chez l’invité').not.toBe('');
    await shot(host, '3-fin-hote');
    await shot(guest, '3-fin-invite');

    // Espace ferme l'écran chez les deux.
    for (const side of [host, guest]) await side.press('Space');
    for (const side of [host, guest])
      await expect.poll(async () => await uiText(side, ROOT), { timeout: 15_000 }).toBe('');
    expect(duo.errors).toEqual([]);
  } finally {
    await duo.close();
  }
});
