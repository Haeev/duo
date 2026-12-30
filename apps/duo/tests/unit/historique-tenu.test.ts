// Séances qu'un autre programme tient: ce que le salon montre, ce que l'autre ordinateur reçoit, et sans
// lire le disque en boucle (FP06, FP07, VF01, VG04, VG05, relecture du 30 décembre 2026, 3 h 16).
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalHistory, type HistoryEntry } from '../../src/main/data/local-history';
import {
  GAME_ID,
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

vi.setConfig({ testTimeout: 20_000 });

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  vi.restoreAllMocks();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});

const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const entry = (matchId: string, more: Partial<HistoryEntry> = {}): HistoryEntry => ({
  schema: 1,
  matchId,
  gameId: GAME_ID,
  gameVersion: '1.0.0',
  play: 'session',
  role: 'host',
  endedAt: '2026-12-29T20:00:00.000Z',
  durationMs: 3_600_000,
  reason: 'stopped',
  outcome: null,
  progress: 0.3,
  stats: [],
  measured: true,
  ...more,
});

async function filled(dir: string, ids: readonly string[], members?: string[]): Promise<void> {
  const seed = new LocalHistory(dir);
  for (const id of ids) await seed.record(entry(id, members === undefined ? {} : { members }));
}

/** Un dossier à la place de chaque fichier: illisible, sans être abîmé. Rend de quoi les libérer. */
async function hold(dir: string, ids: readonly string[]): Promise<() => Promise<void>> {
  const folder = path.join(dir, 'historique-local', GAME_ID);
  const names = (await readdir(folder)).filter((name) =>
    ids.some((id) => name.endsWith(`-${id}.json`)),
  );
  for (const name of names) {
    await rename(path.join(folder, name), path.join(folder, `${name}.essai`));
    await mkdir(path.join(folder, name));
  }
  return async () => {
    for (const name of names) {
      await rm(path.join(folder, name), { recursive: true });
      await rename(path.join(folder, `${name}.essai`), path.join(folder, name));
    }
  };
}

const RULES = { scoreRules: { sessions: 'played', minSessionMs: 0 } } as const;

describe('ce que le salon montre', () => {
  it('toutes les séances tenues: une lecture, puis des relectures espacées, jamais une boucle', async () => {
    const dir = await tempDir('A');
    await filled(dir, ['une']);
    await hold(dir, ['une']);
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', dir);
    running = { net, machines: [a] };
    const reads = vi.spyOn(a.history, 'all');
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    // Comme la fenêtre: chaque publication relit l'état.
    const end = performance.now() + 1500;
    while (performance.now() < end) {
      a.state();
      await pause(2);
    }
    expect(reads.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it('une seule chaîne de relectures, quel que soit le nombre de demandes', async () => {
    const dir = await tempDir('A');
    await filled(dir, ['une', 'deux']);
    await hold(dir, ['deux']);
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', dir);
    running = { net, machines: [a] };
    const platform = a.platform as unknown as { loadHistory(gameId: string): void };
    for (let turn = 0; turn < 6; turn += 1) {
      platform.loadHistory(GAME_ID);
      await pause(40);
    }
    const reads = vi.spyOn(a.history, 'all');
    await pause(4500);
    // Prévues à 2 s, puis 4 s plus tard: une dans cet intervalle, pas une par demande.
    expect(reads.mock.calls.length).toBeLessThanOrEqual(1);
    expect(reads.mock.calls.length).toBeGreaterThan(0);
  });

  it('une séance jouée pendant qu’une autre se fait tenir: les deux restent, et le résumé arrive', async () => {
    const dir = await tempDir('A');
    await filled(dir, ['une', 'deux']);
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', dir, { deps: RULES });
    const b = await bootMachine(net, 'Sacha', await tempDir('B'), { deps: RULES });
    running = { net, machines: [a, b] };
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'deux séances', () => a.state().salon?.total?.sessions === 2);
    await hold(dir, ['deux']);
    // Relu du disque, comme après un dossier modifié.
    (a.history as unknown as { loaded: Map<string, unknown> }).loaded.clear();
    await play(net, a, b);
    await settle(net, 500);
    a.game.stats = [{ label: 'Jours vécus', value: '4' }];
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'fin', () => a.state().end !== null);
    await a.platform.handleIntent('end:dismiss', null);
    await until(net, 'trois séances', () => a.state().salon?.total?.sessions === 3);
    await until(net, 'résumé', () => a.state().salon?.total?.stats[0]?.value === 4);
  });
});

describe('ce que l’autre ordinateur reçoit', () => {
  it('tenue à la connexion, libérée avant l’ouverture du salon: proposée quand même', async () => {
    const dirs = { a: await tempDir('A'), b: await tempDir('B') };
    const net = new SimNetwork({ seed: 9 });
    const first = await bootMachine(net, 'Camille', dirs.a);
    const second = await bootMachine(net, 'Sacha', dirs.b);
    await together(net, first, second);
    const members = [first.machineId, second.machineId];
    for (const machine of [first, second]) await shutdown(net, machine);
    await filled(dirs.a, ['une', 'deux'], members);
    const release = await hold(dirs.a, ['deux']);
    const a = await bootMachine(net, 'Camille', dirs.a);
    const b = await bootMachine(net, 'Sacha', dirs.b);
    running = { net, machines: [a, b] };
    await together(net, a, b);
    await eventually(net, 'une reçue', async () => (await b.history.all(GAME_ID)).length === 1);
    await settle(net, 500);
    await release();
    // Aucun salon ne s'ouvre.
    await eventually(net, 'les deux', async () => (await b.history.all(GAME_ID)).length === 2);
  });

  it('une écriture refusée laisse une trace au journal', async () => {
    const dir = await tempDir('A');
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', dir);
    running = { net, machines: [a] };
    await mkdir(
      path.join(dir, 'historique-local', GAME_ID, '20261229T200000Z-deux.json', 'plein'),
      { recursive: true },
    );
    expect(await a.history.absorb(GAME_ID, [entry('une'), entry('deux')])).toBe(1);
    expect(a.journal.map(({ event }) => event)).toContain('history-entry-refused');
  });
});
