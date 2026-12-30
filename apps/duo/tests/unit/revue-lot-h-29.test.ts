// Vingt-septième tranche du lot H (GL01 à GL07 et restes), relecture du 30 décembre 2026, 6 h 43.
import type * as Fs from 'node:fs/promises';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { LocalHistory, type HistoryEntry } from '../../src/main/data/local-history';
import type { GameLibrary } from '../../src/main/games/library';
import type { PlatformDeps } from '../../src/main/platform';
import { AppVersionChecker } from '../../src/main/versions';
import type { AppUpdateView } from '../../src/shared/app-update';
import { launchGate } from '../../src/shared/updates';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import {
  GAME_ID,
  backToSalon,
  bootMachine,
  gameEntry,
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

/** Fichiers tenus, par fin de chemin. */
const held = new Set<string>();
/** Appelé avant chaque pose de dossier, par fin de chemin. */
const onRename = new Map<string, () => Promise<void>>();
const guard = (file: unknown): void => {
  if ([...held].some((name) => String(file).endsWith(name)))
    throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
};
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    stat: (async (file: string) => {
      guard(file);
      return real.stat(file);
    }) as typeof real.stat,
    readFile: (async (...args: Parameters<typeof real.readFile>) => {
      guard(args[0]);
      return real.readFile(...args);
    }) as typeof real.readFile,
    rename: async (from: string, to: string) => {
      guard(to);
      for (const [name, act] of onRename) if (to.endsWith(name)) await act();
      await real.rename(from, to);
    },
  };
});

let packages: Packages;
beforeAll(async () => {
  packages = await makePackages(['1.0.0', '1.1.0']);
});

const libraries: GameLibrary[] = [];
let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  held.clear();
  onRename.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const library of libraries.splice(0)) library.stop();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});
const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });
const turn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

type Options = Omit<Parameters<typeof makeLibrary>[0], 'packages' | 'host'>;
async function alone(
  options: Options = {},
): Promise<{ net: SimNetwork; a: Machine; shelf: Shelf }> {
  const net = new SimNetwork({ seed: 9 });
  let library: GameLibrary | null = null;
  const a = await bootMachine(net, 'Camille', await tempDir('A'), {
    deps: {
      brokenGames: () => library?.brokenDetails() ?? [],
      gamesFolder: () => library?.folder() ?? null,
    },
  });
  running = { net, machines: [a] };
  const shelf = await makeLibrary({ packages, host: () => a.platform, ...options });
  ({ library } = shelf);
  libraries.push(library);
  return { net, a, shelf };
}
async function two(
  b: Partial<PlatformDeps> = {},
): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
  const net = new SimNetwork({ seed: 9 });
  const one = await bootMachine(net, 'Camille', await tempDir('A'));
  const other = await bootMachine(net, 'Sacha', await tempDir('B'), { deps: b });
  running = { net, machines: [one, other] };
  await together(net, one, other);
  return { net, a: one, b: other };
}
const shown = (a: Machine) => a.state().games.find(({ id }) => id === REAL_ID);
const gate = (a: Machine): string =>
  launchGate(shown(a)?.update ?? null, a.state().updateCheck).kind;

describe('GL02: « Jouer quand même » tient d’un essai automatique à l’autre', () => {
  it('une minute plus tard, le téléchargement reprend, et le jeu se lance toujours', async () => {
    const { a, shelf } = await alone({ online: { status: 503 }, retryDelaysMs: [60_000, 60_000] });
    await shelf.library.importFile(packages.archive('1.0.0'));
    // Seuls les délais sont simulés: le disque, lui, est le vrai.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await shelf.library.updater?.check();
    expect(gate(a)).toBe('failed');
    shelf.library.updater?.playAnyway(REAL_ID);
    expect(gate(a)).toBe('open');
    // Cette fois, la connexion ne donne rien.
    shelf.online.respond = () => new Response(new ReadableStream());
    vi.advanceTimersByTime(60_000);
    while (shelf.online.downloads < 2) await turn();
    for (let more = 0; more < 20; more += 1) await turn();
    expect(shown(a)?.update).toMatchObject({ kind: 'downloading', playAnyway: true });
    expect(gate(a)).toBe('open');
    // Une partie l'interrompt: l'accord reste.
    shelf.library.updater?.suspend();
    while (shown(a)?.update?.kind === 'downloading') await turn();
    expect(shown(a)?.update).toMatchObject({ kind: 'available', playAnyway: true });
    expect(gate(a)).toBe('open');
  });

  it('pendant l’installation, la porte se ferme; une version encore plus neuve se redemande', () => {
    const check = { kind: 'ok' } as const;
    expect(launchGate({ kind: 'installing', version: '1.1.0' }, check).kind).toBe('updating');
    expect(launchGate({ kind: 'available', version: '1.2.0' }, check).kind).toBe('updating');
  });
});

describe('GL06: un téléchargement coupé reprend où il en est', () => {
  /** Donne `count` octets, puis plus rien. */
  const drip = (bytes: Buffer, count: number): ReadableStream<Uint8Array> =>
    new ReadableStream({
      start: (controller) => {
        controller.enqueue(new Uint8Array(bytes.subarray(0, count)));
      },
    });
  const partial = (shelf: Shelf): string =>
    path.join(path.dirname(shelf.dir), '.incoming', `${REAL_ID}-1.1.0.duogame.part`);

  it('le serveur reprend: seule la suite se télécharge', async () => {
    const { a, shelf } = await alone({ downloadStallMs: 80 });
    await shelf.library.importFile(packages.archive('1.0.0'));
    shelf.online.respond = (bytes) => new Response(drip(bytes, 200));
    await shelf.library.updater?.check();
    expect(shown(a)?.update).toMatchObject({ kind: 'failed', cause: 'download', why: 'slow' });
    expect(await readFile(partial(shelf))).toHaveLength(200);
    const asked: (string | null)[] = [];
    shelf.online.respond = (bytes, range) => {
      asked.push(range);
      const rest = bytes.subarray(200);
      return new Response(new Uint8Array(rest), {
        status: 206,
        headers: {
          'content-range': `bytes 200-${String(bytes.length - 1)}/${String(bytes.length)}`,
          'content-length': String(rest.length),
        },
      });
    };
    await shelf.library.updater?.check();
    expect(asked).toEqual(['bytes=200-']);
    expect(shown(a)?.version).toBe('1.1.0');
  });

  it('le serveur ne reprend pas: tout se retélécharge, et s’installe', async () => {
    const { a, shelf } = await alone({ downloadStallMs: 80 });
    shelf.online.respond = (bytes) => new Response(drip(bytes, 200));
    await shelf.library.updater?.check();
    shelf.online.respond = null;
    await shelf.library.updater?.check();
    expect(shown(a)?.version).toBe('1.1.0');
  });

  it('ce qui était gardé ne vaut rien: l’empreinte le dit, et l’essai suivant repart du début', async () => {
    const { a, shelf } = await alone({ downloadStallMs: 80 });
    shelf.online.respond = (bytes) => new Response(drip(bytes, 200));
    await shelf.library.updater?.check();
    await writeFile(partial(shelf), Buffer.alloc(200));
    const asked: (string | null)[] = [];
    shelf.online.respond = (bytes, range) => {
      asked.push(range);
      const from = range === null ? 0 : 200;
      return new Response(new Uint8Array(bytes.subarray(from)), {
        status: range === null ? 200 : 206,
        headers: range === null ? {} : { 'content-range': 'bytes 200-1/2' },
      });
    };
    await shelf.library.updater?.check();
    expect(shown(a)).toBeUndefined();
    await shelf.library.updater?.check();
    expect(asked).toEqual(['bytes=200-', null]);
    expect(shown(a)?.version).toBe('1.1.0');
  });

  it('lent mais vivant: plus long que le silence toléré, il aboutit', async () => {
    const { a, shelf } = await alone({ downloadStallMs: 200 });
    shelf.online.respond = (bytes) =>
      new Response(
        new ReadableStream({
          start: async (controller) => {
            const step = Math.ceil(bytes.length / 8);
            for (let at = 0; at < bytes.length; at += step) {
              await new Promise((resolve) => setTimeout(resolve, 60));
              controller.enqueue(new Uint8Array(bytes.subarray(at, at + step)));
            }
            controller.close();
          },
        }),
      );
    const from = performance.now();
    await shelf.library.updater?.check();
    expect(performance.now() - from).toBeGreaterThan(350);
    expect(shown(a)?.version).toBe('1.1.0');
  });
});

describe('salon', () => {
  it('GL01: réparation finie pendant qu’un salon s’ouvre: « C’est parti » se libère', async () => {
    const { net, a, shelf } = await alone({ online: { up: false } });
    const others = gameEntry();
    await shelf.library.importFile(packages.archive('1.1.0'));
    const set = a.platform.setGames.bind(a.platform);
    // Un second jeu, sain: c'est pour lui que le salon s'ouvre.
    vi.spyOn(a.platform, 'setGames').mockImplementation((games) => set([...games, others]));
    await writeFile(path.join(shelf.dir, '1.1.0', 'jeu.js'), '');
    onRename.set('1.1.0', async () => {
      onRename.clear();
      await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    });
    shelf.library.start();
    shelf.library.recheck();
    await until(net, 'salon', () => a.state().salon !== null);
    await eventually(() => {
      expect(shown(a)).toMatchObject({ version: '1.1.0', update: null });
    });
    expect(a.state().salon).not.toBeNull();
  });

  it('GL03: « C’est parti » ne revient que pour la partie qu’il acceptait', async () => {
    const { net, a, b } = await two();
    await a.saves.write(GAME_ID, {
      label: 'Jour 3',
      progress: null,
      dataSchema: 1,
      gameVersion: '1.0.0',
      data: new TextEncoder().encode('{"count":3}'),
    });
    await a.platform.refreshSaveSummaries();
    await openSalon(net, a, b);
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    const again = async (): Promise<void> => {
      await b.platform.handleIntent('salon:ready', { ready: true });
      await until(net, 'prêt', () => b.state().salon?.selfReady === true);
      b.platform.setInstalling(GAME_ID, '1.1.0', true);
      await until(net, 'retiré', () => b.state().salon?.selfReady === false);
    };
    await again();
    b.platform.setInstalling(GAME_ID, '1.1.0', false);
    await until(net, 'rendu', () => b.state().salon?.selfReady === true);
    await b.platform.handleIntent('salon:ready', { ready: false });
    await again();
    await a.platform.handleIntent('salon:save-choice', { choice: 'new' });
    await until(net, 'autre partie', () => b.state().salon?.saveChoice === 'new');
    b.platform.setInstalling(GAME_ID, '1.1.0', false);
    await settle(net, 1000);
    expect(b.state().salon?.selfReady).toBe(false);
  });

  it('GL05: le salon attend un Duo plus récent: sa version se relit aussitôt', async () => {
    const recheck = vi.fn();
    const { net, a, b } = await two({
      needsNewerDuo: () => true,
      offeredVersion: () => '1.1.0',
      appUpdate: { download: () => undefined, later: () => undefined, recheck },
    });
    await openSalon(net, a, b);
    expect(recheck).not.toHaveBeenCalled();
    await a.platform.setGames([gameEntry('1.1.0')]);
    await until(net, 'écart', () => b.state().salon?.versionGap?.needsDuo === true);
    await settle(net, 500);
    expect(recheck).toHaveBeenCalledOnce();
  });

  it('DX02: catalogue au-delà de la version d’en face: Duo n’est pas mis en cause', async () => {
    const { net, a, b } = await two({
      needsNewerDuo: () => true,
      offeredVersion: () => '1.2.0',
    });
    b.platform.setUpdates({ check: { kind: 'ok' }, games: new Map() });
    await openSalon(net, a, b);
    await a.platform.setGames([gameEntry('1.1.0')]);
    await until(net, 'écart', () => (b.state().salon?.versionGap ?? null) !== null);
    expect(b.state().salon?.versionGap).toMatchObject({ notFound: true });
    expect(b.state().salon?.versionGap?.needsDuo).toBeUndefined();
  });

  it('GL05: « Plus tard » ne cache plus un Duo que le salon réclame', async () => {
    const file = {
      schema: 1,
      version: '9.0.0',
      publishedAt: '2026-12-30',
      summary: 'Neuf.',
      page: 'https://github.com/Haeev/duo/releases/tag/v9.0.0',
      guide: 'https://github.com/Haeev/duo/',
      files: {},
    };
    const seen: (AppUpdateView | null)[] = [];
    let reads = 0;
    const checker = new AppVersionChecker({
      url: 'https://exemple.invalid/version.json',
      fetch: () => {
        reads += 1;
        return Promise.resolve(new Response(JSON.stringify(file)));
      },
      machine: { appVersion: '0.5.0', platform: 'win32', arch: 'x64', systemVersion: '10.0.22631' },
      journal: { write: () => undefined, flush: () => Promise.resolve() },
      onChange: (view) => seen.push(view),
    });
    await checker.check();
    checker.later();
    expect([seen.at(-1), checker.downloadUrl()]).toEqual([null, null]);
    checker.recheck();
    await checker.check();
    expect(seen.at(-1)).toMatchObject({ version: '9.0.0' });
    expect(checker.downloadUrl()).not.toBeNull();
    expect(reads).toBe(2);
  });
});

describe('bibliothèque au lancement', () => {
  async function relaunched(name: string): Promise<{ a: Machine; library: GameLibrary }> {
    const { a, shelf } = await alone({ bundled: true, online: { up: false } });
    await shelf.library.importFile(packages.archive('1.1.0'));
    shelf.library.stop();
    held.add(name);
    let library: GameLibrary | null = null;
    const deps = (a.platform as unknown as { deps: Record<string, unknown> }).deps;
    deps.brokenGames = () => library?.brokenDetails() ?? [];
    deps.gamesFolder = () => library?.folder() ?? null;
    const again = await makeLibrary({
      packages,
      host: () => a.platform,
      bundled: true,
      online: { up: false },
      gamesDir: path.dirname(shelf.dir),
    });
    ({ library } = again);
    libraries.push(library);
    await a.platform.setGames((await library.first(1000)).games);
    return { a, library };
  }

  it('DW03 et EB06: la récente tenue: l’ancienne ne se montre pas, Duo dit qu’il relit', async () => {
    const { a, library } = await relaunched(path.join(REAL_ID, '1.1.0', 'jeu.js'));
    expect(shown(a)).toBeUndefined();
    expect(a.state().gamesFolder).toBe('reading');
    held.clear();
    library.start();
    await eventually(() => {
      expect(shown(a)?.version).toBe('1.1.0');
    });
    expect(a.state().gamesFolder).toBeNull();
  });

  it('DW03: tenue pour de bon: l’ancienne se joue, et sa carte le dit', async () => {
    const { a, library } = await relaunched(path.join(REAL_ID, '1.1.0', 'jeu.js'));
    library.start();
    await eventually(() => {
      expect(shown(a)).toMatchObject({ version: '1.0.0', newerBroken: 'waiting' });
    });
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

describe('historique', () => {
  it('DY03: deux parties de suite refusées par le disque: aucune ne se perd', async () => {
    const { net, a, b } = await two();
    const refused = Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
    vi.spyOn(a.history, 'record').mockRejectedValue(refused);
    vi.spyOn(a.history, 'absorb').mockRejectedValue(refused);
    await openSalon(net, a, b);
    for (let match = 0; match < 2; match += 1) {
      await play(net, a, b);
      await backToSalon(net, a, b);
      await settle(net, 500);
    }
    const root = path.join(a.dir, 'historique-local');
    await eventually(async () => {
      const names = await readdir(root);
      expect(names.filter((name) => name.startsWith('a-inscrire-'))).toHaveLength(2);
    });
    await shutdown(net, b);
    await shutdown(net, a);
    running = null;
    vi.restoreAllMocks();
    const again = await bootMachine(net, 'Camille', a.dir);
    running = { net, machines: [again] };
    await eventually(async () => {
      const all = await again.history.all(GAME_ID);
      expect(all.map(({ reason }) => reason)).toEqual(['stopped', 'stopped']);
      expect((await readdir(root)).filter((name) => name.startsWith('a-inscrire-'))).toEqual([]);
    });
    expect(again.state().notice).toBeNull();
  });

  it('DY03: une fin hors schéma ne prend pas la place du marqueur', async () => {
    const history = new LocalHistory(await tempDir('A'));
    await history.keepLive(entry({ reason: 'crash' }));
    await expect(history.keepLive(entry({ durationMs: -1 }))).rejects.toThrow();
    await expect(history.keepPending(entry({ durationMs: -1 }))).rejects.toThrow();
    expect((await history.recoverLive())?.entry).toMatchObject({ durationMs: 3_600_000 });
  });

  it('DY06: aucune date possible: la séance garde la place de son inscription', async () => {
    const dir = await tempDir('A');
    const history = new LocalHistory(dir);
    const future = entry({ matchId: 'horloge', endedAt: '2031-01-01T00:00:00.000Z' });
    await history.record(entry({ matchId: 'avant', endedAt: '2026-01-02T00:00:00.000Z' }));
    await history.record(future).catch(() => undefined);
    const all = await history.all(GAME_ID);
    expect(all.map(({ matchId }) => matchId)).toEqual(['horloge', 'avant']);
    expect(history.order([...all].reverse()).map(({ matchId }) => matchId)).toEqual([
      'horloge',
      'avant',
    ]);
  });
});
