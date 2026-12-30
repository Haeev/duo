// Trente-sixième tranche du lot H (LD01 à LD06).
import type * as Fs from 'node:fs';
import type * as FsPromises from 'node:fs/promises';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import type { GameLibrary } from '../../src/main/games/library';
import { RETURNS_FILE, ReturnLog } from '../../src/main/games/returns';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import {
  bootMachine,
  play,
  settle,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

/** Dossier de version qu'un antivirus abîme à chaque pose. */
let spoil: string | null = null;
/** Dossier tenu par un autre programme: il ne se déplace pas. */
let busy: string | null = null;
/** Fichier installé que le système refuse de lire. */
let held: string | null = null;
/** Effacement lent, par fin de chemin. */
let slowRemoval: string | null = null;
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof FsPromises>();
  return {
    ...real,
    stat: (async (file: string) => {
      if (held !== null && file.endsWith(held))
        throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
      return real.stat(file);
    }) as typeof real.stat,
    rm: async (file: string, options?: object) => {
      if (slowRemoval !== null && file.endsWith(slowRemoval))
        await new Promise((resolve) => setTimeout(resolve, 1500));
      await real.rm(file, options);
    },
    rename: async (from: string, to: string) => {
      if (busy !== null && from.endsWith(busy))
        throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
      await real.rename(from, to);
      if (to === spoil) await real.writeFile(path.join(to, 'jeu.js'), '');
    },
  };
});
/** Un vrai jeu se relit en plusieurs secondes: la bibliothèque a le temps de se relire avant. */
let slowReading = false;
vi.mock('node:fs', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    createReadStream: (file: string, options?: object) =>
      real.createReadStream(file, {
        ...options,
        ...(slowReading && file.endsWith('jeu.js')
          ? {
              fs: {
                open: (...args: Parameters<typeof real.open>) => {
                  setTimeout(() => {
                    real.open(...args);
                  }, 400);
                },
                read: real.read,
                close: real.close,
              },
            }
          : {}),
      }),
  };
});

let packages: Packages;
/** Fournis avec Duo: la 1.1.0. */
let newest: Packages;
beforeAll(async () => {
  packages = await makePackages(['1.0.0', '1.1.0']);
  newest = await makePackages(['1.1.0', '1.0.0']);
});

const libraries: GameLibrary[] = [];
let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  spoil = null;
  slowReading = false;
  busy = null;
  held = null;
  slowRemoval = null;
  vi.restoreAllMocks();
  for (const library of libraries.splice(0)) library.stop();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});
const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });

type Options = Omit<Parameters<typeof makeLibrary>[0], 'packages' | 'host'> & {
  readonly packages?: Packages;
};
interface Both {
  readonly net: SimNetwork;
  readonly a: Machine;
  readonly b: Machine;
  readonly shelf: Shelf;
  readonly pick: { version: string };
  /** Duo se relance chez Sacha, sur les mêmes fichiers. */
  readonly relaunch: (options?: Options) => Promise<Shelf>;
  /** Camille a cette version du jeu. */
  readonly peerHas: (version: string) => Promise<void>;
}
/** Sacha a la vraie bibliothèque; Camille est en face. */
async function duo(options: Options = {}): Promise<Both> {
  const net = new SimNetwork({ seed: 9 });
  let library: GameLibrary | null = null;
  const pick = { version: '1.0.0' };
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const b = await bootMachine(net, 'Sacha', await tempDir('B'), {
    deps: {
      brokenGames: () => library?.brokenDetails() ?? [],
      offeredVersion: (id) => library?.offeredVersion(id),
      needsNewerDuo: (id) => library?.needsNewerDuo(id) === true,
      recheckGames: (id, deep) => library?.recheck(id, deep),
      parkedVersion: (id) => library?.parkedVersion(id) ?? null,
      isReturnAsked: (id) => library?.isReturnAsked(id) === true,
      settlingVersion: (id) => library?.settlingVersion(id) ?? null,
      installFromFile: () =>
        library?.importFile(packages.archive(pick.version)) ?? Promise.resolve(null),
      installOlder: () => library?.installOlder() ?? Promise.resolve(null),
      updates: {
        checkIfStale: () => undefined,
        search: () => void library?.updater?.check(),
        retry: () => library?.retry(),
        playAnyway: (id) => library?.updater?.playAnyway(id),
      },
    },
  });
  running = { net, machines: [a, b] };
  const make = async (more: Options): Promise<Shelf> => {
    const made = await makeLibrary({ packages, host: () => b.platform, ...more });
    ({ library } = made);
    libraries.push(library);
    return made;
  };
  const shelf = await make(options);
  await together(net, a, b);
  return {
    net,
    a,
    b,
    shelf,
    pick,
    peerHas: async (version) => {
      const other = await makeLibrary({ packages, host: () => a.platform });
      libraries.push(other.library);
      await other.library.importFile(packages.archive(version));
      await settle(net, 300);
    },
    relaunch: async (more = {}) => {
      shelf.library.stop();
      const next = await make({ ...options, ...more, gamesDir: path.dirname(shelf.dir) });
      await b.platform.setGames((await next.library.first(5000)).games);
      next.library.start();
      return next;
    },
  };
}
const shown = (machine: Machine) => machine.state().games.find(({ id }) => id === REAL_ID);
const toast = (machine: Machine): string | undefined => machine.state().toasts.at(-1)?.kind;

const alter = async (file: string): Promise<void> => {
  await writeFile(file, Buffer.alloc((await readFile(file)).length, 'x'));
};
const record = (failed: number, back = false): string =>
  JSON.stringify({ schema: 1, games: { [REAL_ID]: { version: '1.1.0', failed, back } } });
/** 1.0.0 installée à la place de la 1.1.0, dont l'archive reste; Duo se relance. */
async function setAside(
  failed: number,
  options: Options = { online: { up: false } },
): Promise<Both & { readonly next: Shelf }> {
  const both = await duo(options);
  const { shelf, relaunch } = both;
  await shelf.library.importFile(packages.archive('1.0.0'));
  await writeFile(path.join(path.dirname(shelf.dir), RETURNS_FILE), record(failed));
  await writeFile(path.join(shelf.dir, '1.1.0.duogame'), await readFile(packages.archive('1.1.0')));
  return { ...both, next: await relaunch() };
}

it('LD04: plantage en partie, la version fournie prend le relais: le salon se ferme, la récente se répare', async () => {
  const { net, a, b, shelf, peerHas } = await duo({ bundled: true, online: { up: false } });
  await peerHas('1.1.0');
  await shelf.library.importFile(packages.archive('1.1.0'));
  shelf.library.start();
  await alter(path.join(shelf.dir, '1.1.0', 'jeu.js'));
  await a.platform.handleIntent('salon:open', { gameId: REAL_ID });
  await until(net, 'invitation', () => b.state().invitation !== null);
  await b.platform.handleIntent('salon:join', null);
  await until(net, 'au salon', () => a.state().salon?.peerSeat === 'joined');
  await play(net, a, b);
  slowReading = true;
  b.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
  await until(net, 'fini', () => a.state().match === null);
  await until(net, 'fermé', () => b.state().salon === null);
  await until(net, 'dit en face', () =>
    a.state().toasts.some(({ kind }) => kind === 'left-broken'),
  );
  await until(net, 'réparé', () => shown(b)?.version === '1.1.0');
  expect(b.state().notice).toMatchObject({ kind: 'game-crashed', salonClosed: true });
});

it('LD04: la récente déjà abîmée, un salon sur la version fournie reste ouvert', async () => {
  let reads = 0;
  const { net, a, b, shelf } = await duo({
    bundled: true,
    online: { up: false },
    onEvent: (event) => {
      if (event === 'catalog') reads += 1;
    },
  });
  await shelf.library.importFile(packages.archive('1.1.0'));
  shelf.library.start();
  await rm(path.join(shelf.dir, '1.1.0.duogame'));
  await writeFile(path.join(shelf.dir, '1.1.0', 'jeu.js'), '');
  shelf.library.recheck();
  await eventually(() => {
    expect(shown(b)?.version).toBe('1.0.0');
  });
  await b.platform.handleIntent('salon:open', { gameId: REAL_ID });
  await until(net, 'ouvert', () => b.state().salon !== null);
  const before = reads;
  shelf.library.recheck();
  await eventually(() => {
    expect(reads).toBeGreaterThan(before);
  });
  await settle(net, 300);
  expect(b.state().salon).not.toBeNull();
  expect(a.state().toasts).toEqual([]);
});

it('LD01: l’ancienne tenue un instant: la récente mise de côté ne prend pas sa place', async () => {
  const { b, next } = await setAside(2);
  busy = path.join(REAL_ID, '1.0.0');
  await writeFile(path.join(next.dir, '1.0.0', 'jeu.js'), '');
  next.library.recheck();
  await eventually(() => {
    expect(next.library.causeOf(REAL_ID)).toBe('locked');
  });
  expect(await readdir(next.dir)).not.toContain('1.1.0');
  busy = null;
  await eventually(() => {
    expect(shown(b)).toMatchObject({ version: '1.0.0', parkedVersion: '1.1.0' });
    expect(toast(b)).toBe('game-repaired');
  });
  expect(await readdir(next.dir)).toContain('1.1.0.duogame');
});

it('LD05: un jeu installé et retenu ne se joue pas en ce moment', async () => {
  const { b, shelf, peerHas } = await duo({ online: { up: false } });
  await peerHas('1.1.0');
  await shelf.library.importFile(packages.archive('1.1.0'));
  shelf.library.start();
  held = path.join(REAL_ID, '1.1.0', 'jeu.js');
  shelf.library.recheck();
  await eventually(() => {
    expect(b.state().brokenGames?.[0]?.held).toBe(true);
  });
  await b.platform.handleIntent('library:install-file', null);
  expect(b.state().notice).toMatchObject({ kind: 'older-package', playing: null });
});

it('LD06: installée condamnée, et la même fournie avec Duo: rien ne manque, rien ne se dit', async () => {
  const { b, shelf, relaunch } = await duo({ online: { up: false } });
  await shelf.library.importFile(packages.archive('1.1.0'));
  await rm(path.join(shelf.dir, '1.1.0.duogame'));
  const next = await relaunch({ bundled: true, packages: newest });
  await alter(path.join(next.dir, '1.1.0', 'jeu.js'));
  next.library.recheck(REAL_ID, true);
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect(shown(b)).toMatchObject({ version: '1.1.0' });
  expect(shown(b)?.newerBroken).toBeUndefined();
  expect(next.library.brokenGames()).toEqual([]);
  expect(toast(b)).toBeUndefined();
  // Servie par Duo, et non plus par le dossier faux.
  expect(next.library.rootOf(REAL_ID)).toContain('fournis');
});

it('LD02: « Réessayer »: revenue de son archive, elle ne se télécharge pas aussi', async () => {
  const { b, next } = await setAside(2, {});
  await next.library.updater?.check();
  expect(shown(b)?.version).toBe('1.0.0');
  next.library.retry();
  await eventually(() => {
    expect(shown(b)?.version).toBe('1.1.0');
  });
  await next.library.updater?.check();
  expect(next.online.downloads).toBe(0);
});

it('LD03: un effacement lent n’emporte pas ce qui s’écrit après lui', async () => {
  const dir = await tempDir('retours');
  const log = new ReturnLog(dir, { write: () => undefined, flush: () => Promise.resolve() });
  await writeFile(path.join(dir, RETURNS_FILE), record(1, true));
  await log.load();
  slowRemoval = RETURNS_FILE;
  await log.seenHealthy([{ id: REAL_ID, version: '1.1.0' }]);
  await log.replaced(REAL_ID, '1.1.0');
  await new Promise((resolve) => setTimeout(resolve, 2500));
  expect(await readdir(dir)).toContain(RETURNS_FILE);
});
