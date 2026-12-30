// Question 66 du suivi (décision du client du 29 décembre 2026): une séance compte dès 5 minutes,
// quelle que soit sa fin, avec le même historique et le même total sur les deux ordinateurs. Joué
// par deux plateformes complètes, à la règle active: aucun réglage du score n'est passé ici.
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, expect, it, vi } from 'vitest';
import { HistorySync } from '../../src/main/data/history-sync';
import type { ScoreView } from '../../src/shared/state';
import {
  GAME_ID,
  backToSalon,
  bootMachine,
  eventually,
  openSalon,
  play,
  settle,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from './aides-plateforme';

const MINUTE = 60_000;

/** Battement réel court: le temps simulé file, et un trou entre deux battements passe pour une veille. */
const BEAT_MS = 5;
const STEP_MS = 250;

async function playFor(net: SimNetwork, minutes: number): Promise<void> {
  for (let minute = 0; minute < minutes; minute += 1) {
    for (let sim = 0; sim < MINUTE; sim += STEP_MS) {
      net.clock.advance(STEP_MS);
      await new Promise((resolve) => setImmediate(resolve));
    }
    await new Promise((resolve) => setTimeout(resolve, BEAT_MS * 2));
  }
}

const boot = (net: SimNetwork, name: 'Camille' | 'Sacha', dir: string): Promise<Machine> =>
  bootMachine(net, name, dir, { deps: { timings: { beatMs: BEAT_MS } } });

async function salonOfTwo(): Promise<{ net: SimNetwork; a: Machine; b: Machine; dirA: string }> {
  const net = new SimNetwork({ seed: 9 });
  const dirA = await tempDir('A');
  const a = await boot(net, 'Camille', dirA);
  const b = await boot(net, 'Sacha', await tempDir('B'));
  await together(net, a, b);
  await openSalon(net, a, b);
  return { net, a, b, dirA };
}

const days = (value: string): { label: string; value: string }[] => [
  { label: 'Jours vécus', value },
];

/** Même historique et même total chez les deux, comme les salons les montrent. */
async function agree(
  net: SimNetwork,
  machines: readonly [Machine, Machine],
  reasons: readonly string[],
  total: { sessions: number; ignored: number; days: number },
): Promise<void> {
  const lists = async (): Promise<unknown[][]> =>
    Promise.all(
      machines.map(async (machine) =>
        (await machine.history.all(GAME_ID)).map(
          ({ matchId, endedAt, durationMs, reason, stats }) => ({
            matchId,
            endedAt,
            durationMs,
            reason,
            told: stats.length,
            stats,
          }),
        ),
      ),
    );
  const expected = reasons.map((reason) => ({ reason, told: 1 }));
  await eventually(net, 'séances inscrites chez les deux, résumé compris', async () =>
    (await lists()).every(
      (list) =>
        list.length === reasons.length &&
        list.every((entry) => (entry as { told: number }).told === 1),
    ),
  );
  // L'échange des séances finit après leur écriture: on attend l'accord avant de le lire.
  await eventually(net, 'historiques accordés', async () => {
    const [x, y] = await lists();
    return JSON.stringify(x) === JSON.stringify(y);
  });
  const [mine, theirs] = await lists();
  expect(mine).toMatchObject(expected);
  expect(mine).toEqual(theirs);
  const totals = (): (ScoreView | null | undefined)[] =>
    machines.map((machine) => machine.state().salon?.total);
  await until(net, 'séances comptées aux deux salons', () =>
    totals().every((seen) => (seen?.sessions ?? 0) + (seen?.ignored ?? 0) === reasons.length),
  );
  await until(net, 'totaux accordés', () => {
    const [x, y] = totals();
    return JSON.stringify(x) === JSON.stringify(y);
  });
  const [here, there] = totals();
  expect(here).toMatchObject({
    sessions: total.sessions,
    ignored: total.ignored,
    minMinutes: 5,
    stats: [{ label: 'Jours vécus', value: total.days }],
  });
  expect(here).toEqual(there);
}

it('plus de 5 minutes finies par un plantage comptent, une plus courte non; pareil chez les deux', async () => {
  const { net, a, b } = await salonOfTwo();
  await play(net, a, b);
  await playFor(net, 6);
  a.game.stats = days('3');
  await a.game.save('auto');
  a.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
  await until(net, 'fin chez les deux', () => [a, b].every((one) => one.state().match === null));
  await settle(net);
  for (const machine of [a, b]) await machine.platform.handleIntent('end:dismiss', null);
  await play(net, a, b);
  await playFor(net, 1);
  a.game.stats = days('40');
  await backToSalon(net, a, b);
  await agree(net, [a, b], ['stopped', 'crash'], { sessions: 1, ignored: 1, days: 3 });
  await shutdown(net, a);
  await shutdown(net, b);
});

it('plus de 5 minutes finies en quittant Duo comptent; pareil chez les deux', async () => {
  const { net, a, b, dirA } = await salonOfTwo();
  await play(net, a, b);
  await playFor(net, 6);
  a.game.stats = days('2');
  await shutdown(net, a);
  await until(net, 'fin chez l’invité', () => b.state().match === null);
  await b.platform.handleIntent('end:dismiss', null);
  const again = await boot(net, 'Camille', dirA);
  await together(net, again, b);
  await openSalon(net, again, b);
  await agree(net, [again, b], ['stopped'], { sessions: 1, ignored: 0, days: 2 });
  await shutdown(net, again);
  await shutdown(net, b);
});

afterEach(() => {
  vi.restoreAllMocks();
});

// Même partie, l'échange des séances ralenti: les deux ordinateurs finissent quand même d'accord.
it.each([150, 400])('échange des séances retardé de %i ms: pareil chez les deux', async (late) => {
  const announce = Reflect.get(HistorySync.prototype, 'announce') as HistorySync['announce'];
  vi.spyOn(HistorySync.prototype, 'announce').mockImplementation(function (
    this: HistorySync,
    entry,
  ) {
    setTimeout(() => {
      announce.call(this, entry);
    }, late);
  });
  const { net, a, b } = await salonOfTwo();
  await play(net, a, b);
  await playFor(net, 6);
  a.game.stats = days('3');
  await backToSalon(net, a, b);
  await agree(net, [a, b], ['stopped'], { sessions: 1, ignored: 0, days: 3 });
  await shutdown(net, a);
  await shutdown(net, b);
});
