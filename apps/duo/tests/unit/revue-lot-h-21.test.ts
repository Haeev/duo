// Vingt et unième tranche du lot H: carte du jeu abîmé (IT02, IU02) et suites de la relecture de la
// tranche 19 (VF01, VG01 et mineurs), 30 décembre 2026.
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import * as v from 'valibot';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  HistoryEntrySchema,
  LocalHistory,
  type HistoryEntry,
} from '../../src/main/data/local-history';
import type { BrokenGame } from '../../src/main/games/library';
import type { PlatformDeps } from '../../src/main/platform';
import type { UpdateFailureCause } from '../../src/shared/updates';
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

async function pair(
  deps: { a?: Partial<PlatformDeps>; b?: Partial<PlatformDeps> } = {},
  dirs: { a?: string; b?: string } = {},
): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
  const net = new SimNetwork({ seed: 9 });
  const a = await bootMachine(net, 'Camille', dirs.a ?? (await tempDir('A')), {
    deps: deps.a ?? {},
  });
  const b = await bootMachine(net, 'Sacha', dirs.b ?? (await tempDir('B')), { deps: deps.b ?? {} });
  running = { net, machines: [a, b] };
  return { net, a, b };
}

describe('IT02 et IU02: ce que la bibliothèque dit d’un jeu abîmé', () => {
  const broken = (more: Partial<BrokenGame> = {}): BrokenGame => ({
    id: 'jeu-abime',
    name: 'Jeu abîmé',
    mending: false,
    cause: 'no-copy',
    ...more,
  });
  const failed = (cause: UpdateFailureCause) =>
    new Map([
      ['jeu-abime', { kind: 'failed', version: '1.1.0', playAnyway: false, cause } as const],
    ]);

  it('un état par cause; Internet n’est promis que s’il y changerait quelque chose', async () => {
    let game = broken();
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'), {
      deps: { brokenGames: () => [game] },
    });
    running = { net, machines: [a] };
    const state = (): string | undefined => a.state().brokenGames?.[0]?.state;
    const ok = { check: { kind: 'ok' }, games: new Map() } as const;
    const offline = { check: { kind: 'unreachable' }, games: new Map() } as const;

    a.platform.setUpdates(offline);
    expect(state()).toBe('offline');
    game = broken({ cause: 'taken' });
    expect(state()).toBe('failed');
    game = broken({ cause: 'locked' });
    expect(state()).toBe('failed');
    game = broken({ cause: 'disk-full' });
    expect(state()).toBe('disk-full');
    game = broken({ mending: true, cause: 'disk-full' });
    expect(state()).toBe('mending');

    game = broken();
    a.platform.setUpdates(ok);
    expect(state()).toBe('failed');
    a.platform.setUpdates({ check: { kind: 'ok' }, games: failed('install') });
    expect(state()).toBe('failed');
    a.platform.setUpdates({ check: { kind: 'ok' }, games: failed('download') });
    expect(state()).toBe('offline');
    a.platform.setUpdates({
      check: { kind: 'ok' },
      games: new Map([['jeu-abime', { kind: 'downloading', version: '1.1.0', progress: 0.5 }]]),
    });
    expect(a.state().brokenGames?.[0]).toMatchObject({
      state: 'mending',
      update: { kind: 'downloading' },
    });
  });

  it('l’invité dont le jeu est abîmé voit pourquoi, et ne peut pas rejoindre', async () => {
    let list: BrokenGame[] = [];
    const { net, a, b } = await pair({ b: { brokenGames: () => list } });
    await together(net, a, b);
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'invitation', () => b.state().invitation !== null);
    expect(b.state().blockedInvitation).toBeNull();
    // `dev` sert encore ce jeu-là: il se joue, rien ne lui manque.
    list = [broken({ id: GAME_ID, name: 'Jeu d’essai' })];
    expect(b.state().brokenGames).toEqual([]);
    const games = (b.platform as unknown as { games: Map<string, { source: string }> }).games;
    const served = games.get(GAME_ID);
    if (served === undefined) throw new Error('jeu absent');
    games.set(GAME_ID, { ...served, source: 'installed' });
    expect(b.state()).toMatchObject({
      games: [],
      invitation: null,
      blockedInvitation: { gameId: GAME_ID, gameName: 'Jeu d’essai', broken: true },
    });
    expect(await b.platform.handleIntent('salon:join', null)).toMatchObject({ ok: false });
    expect(await b.platform.handleIntent('salon:open', { gameId: GAME_ID })).toMatchObject({
      ok: false,
    });
    games.delete(GAME_ID);
    list = [];
    expect(b.state().blockedInvitation).toMatchObject({ gameName: null, broken: false });
    games.set(GAME_ID, served);
  });
});

const entry = (more: Partial<HistoryEntry> = {}): HistoryEntry => ({
  schema: 1,
  matchId: 'seance',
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

/** Un dossier à la place du fichier d'une séance: illisible, sans être abîmé. */
async function hold(dir: string, matchId: string): Promise<() => Promise<void>> {
  const folder = path.join(dir, 'historique-local', GAME_ID);
  const file = path.join(
    folder,
    (await readdir(folder)).find((name) => name.endsWith(`-${matchId}.json`)) ?? '',
  );
  await rename(file, `${file}.essai`);
  await mkdir(file);
  return async () => {
    await rm(file, { recursive: true });
    await rename(`${file}.essai`, file);
  };
}

describe('VF01 et VG01: une séance illisible n’en cache pas d’autres', () => {
  it('la séance qu’on vient de jouer paraît, dans la liste et dans le total', async () => {
    const dir = await tempDir('A');
    const seed = new LocalHistory(dir);
    for (const matchId of ['une', 'deux']) await seed.record(entry({ matchId }));
    await hold(dir, 'deux');
    const { net, a, b } = await pair(
      { a: { scoreRules: { sessions: 'played', minSessionMs: 0 } } },
      { a: dir },
    );
    const reads = vi.spyOn(a.history, 'all');
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'lecture partielle', () => a.state().salon?.total?.sessions === 1);
    await play(net, a, b);
    await settle(net, 500);
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'fin', () => a.state().end !== null);
    await a.platform.handleIntent('end:dismiss', null);
    await until(net, 'séance jouée au total', () => a.state().salon?.total?.sessions === 2);
    expect(a.state().salon?.history).toHaveLength(2);
    // Une seule chaîne de relectures, quel que soit le nombre d'appels.
    const before = reads.mock.calls.length;
    const platform = a.platform as unknown as { loadHistory(gameId: string): void };
    for (let turn = 0; turn < 5; turn += 1) {
      platform.loadHistory(GAME_ID);
      await settle(net, 50);
    }
    const asked = reads.mock.calls.length - before;
    await new Promise((resolve) => setTimeout(resolve, 2500));
    expect(reads.mock.calls.length - before - asked).toBeLessThanOrEqual(1);
  });

  it('libérée après la connexion, elle est proposée à l’autre ordinateur', async () => {
    const dir = await tempDir('A');
    const { net, a, b } = await pair({}, { a: dir });
    await together(net, a, b);
    for (const machine of [a, b]) await shutdown(net, machine);
    const seed = new LocalHistory(dir);
    const members = [a.machineId, b.machineId];
    for (const matchId of ['une', 'deux']) await seed.record(entry({ matchId, members }));
    const release = await hold(dir, 'deux');
    const again = await bootMachine(net, 'Camille', dir);
    const other = await bootMachine(net, 'Sacha', b.dir);
    running = { net, machines: [again, other] };
    await together(net, again, other);
    await openSalon(net, again, other);
    await eventually(
      net,
      'une seule reçue',
      async () => (await other.history.all(GAME_ID)).length === 1,
    );
    // Rendu en deux temps: aucune lecture ne doit tomber entre les deux.
    await settle(net, 500);
    await release();
    await eventually(net, 'les deux', async () => (await other.history.all(GAME_ID)).length === 2);
  });
});

describe('mineurs de la relecture', () => {
  it('une écriture refusée n’abandonne pas les autres séances reçues', async () => {
    const dir = await tempDir('A');
    const history = new LocalHistory(dir);
    // La place du fichier de « deux » est prise: il ne pourra pas s'écrire.
    const folder = path.join(dir, 'historique-local', GAME_ID);
    await mkdir(path.join(folder, '20261229T200000Z-deux.json', 'plein'), { recursive: true });
    const received = ['une', 'deux', 'trois'].map((matchId) => entry({ matchId }));
    expect(await history.absorb(GAME_ID, received)).toBe(2);
    expect((await history.all(GAME_ID)).map(({ matchId }) => matchId).sort()).toEqual([
      'trois',
      'une',
    ]);
  });

  it('`measured` inattendu: la séance reste, seule la marque s’oublie', () => {
    const read = v.safeParse(HistoryEntrySchema, { ...entry(), measured: 'oui' });
    expect(read.success && read.output).toMatchObject({ matchId: 'seance' });
    expect(read.success && read.output.measured).toBeUndefined();
  });
});
