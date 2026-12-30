// Trente-quatrième tranche du lot H (LC01 à LC04, LC07 à LC10).
import type * as FsPromises from 'node:fs/promises';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameLibrary } from '../../src/main/games/library';
import { RETURNS_FILE } from '../../src/main/games/returns';
import { AppVersionChecker } from '../../src/main/versions';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import { bootMachine, settle, shutdown, tempDir, together, type Machine } from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

/** Dossier de version qu'un antivirus abîme à chaque pose. */
let spoil: string | null = null;
/** Écriture qui ne répond jamais, par fin de chemin. */
let mute: string | null = null;
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof FsPromises>();
  return {
    ...real,
    rename: async (from: string, to: string) => {
      if (mute !== null && to.endsWith(mute)) await new Promise(() => undefined);
      await real.rename(from, to);
      if (to === spoil) await real.writeFile(path.join(to, 'jeu.js'), '');
    },
  };
});
let packages: Packages;
beforeAll(async () => {
  packages = await makePackages(['1.0.0', '1.0.5', '1.1.0']);
});

const libraries: GameLibrary[] = [];
let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  spoil = null;
  mute = null;
  vi.restoreAllMocks();
  for (const library of libraries.splice(0)) library.stop();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});
const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });

type Options = Omit<Parameters<typeof makeLibrary>[0], 'packages' | 'host'>;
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

describe('LC04: condamné sur ses empreintes, un jeu aussi fourni avec Duo', () => {
  it('la version fournie se joue en attendant, au lieu de rien', async () => {
    const { b, shelf } = await duo({ bundled: true, online: { up: false } });
    await shelf.library.importFile(packages.archive('1.1.0'));
    shelf.library.start();
    await rm(path.join(shelf.dir, '1.1.0.duogame'));
    await alter(path.join(shelf.dir, '1.1.0', 'jeu.js'));
    shelf.library.recheck(REAL_ID, true);
    await eventually(() => {
      expect(shown(b)).toMatchObject({ version: '1.0.0', newerBroken: 'waiting' });
    });
  });
});

describe('l’archive de la récente, gardée après un retour en arrière', () => {
  it('LC01: la 1.0.0 perd un fichier: elle se répare elle-même, la 1.1.0 attend toujours', async () => {
    const { b, next } = await setAside(2);
    await writeFile(path.join(next.dir, '1.0.0', 'jeu.js'), '');
    next.library.recheck();
    await eventually(() => {
      expect(toast(b)).toBe('game-repaired');
    });
    expect(shown(b)).toMatchObject({ version: '1.0.0', parkedVersion: '1.1.0' });
    expect(await readdir(next.dir)).toEqual(
      expect.arrayContaining(['1.0.0', '1.0.0.duogame', '1.1.0.duogame']),
    );
  });

  it('LC02: pointeur illisible: la 1.0.0 revient de son archive, sans Internet', async () => {
    const { b, next } = await setAside(2);
    await writeFile(path.join(next.dir, 'current.json'), '{ abîmé');
    next.library.recheck();
    await eventually(() => {
      expect(toast(b)).toBe('game-repaired');
    });
    expect(shown(b)?.version).toBe('1.0.0');
  });

  it('LC08: au lancement, elle revient de son archive sans se télécharger aussi', async () => {
    const { b, next } = await setAside(1, {});
    await next.library.updater?.check();
    expect(shown(b)?.version).toBe('1.1.0');
    expect(next.online.downloads).toBe(0);
    expect(next.library.causeOf(REAL_ID)).toBeNull();
  });
});

it('LC03: le compte des retours ne s’écrit pas, disque muet: la bibliothèque s’ouvre quand même', async () => {
  const { b, shelf, relaunch } = await duo({ online: { up: false } });
  await shelf.library.importFile(packages.archive('1.0.0'));
  await writeFile(
    path.join(path.dirname(shelf.dir), RETURNS_FILE),
    JSON.stringify({
      schema: 1,
      games: {
        [REAL_ID]: { version: '1.0.0', failed: 1, back: true },
        autre: { version: '1.0.0', failed: 1, back: false },
      },
    }),
  );
  mute = RETURNS_FILE;
  const from = performance.now();
  await relaunch();
  expect(performance.now() - from).toBeLessThan(5000);
  expect(shown(b)?.version).toBe('1.0.0');
});

it('LC07: revenue par une réparation locale, elle est notée de retour', async () => {
  const { b, next } = await setAside(2);
  await rm(path.join(next.dir, '1.0.0.duogame'));
  await writeFile(path.join(next.dir, '1.0.0', 'jeu.js'), '');
  next.library.recheck();
  await eventually(() => {
    expect(shown(b)?.version).toBe('1.1.0');
  });
  await eventually(async () => {
    expect(
      JSON.parse(await readFile(path.join(path.dirname(next.dir), RETURNS_FILE), 'utf8')),
    ).toMatchObject({ games: { [REAL_ID]: { back: true } } });
  });
});

it('LC09: « aucun Duo plus récent » se retire quand la lecture suivante échoue', async () => {
  const seen: boolean[] = [];
  let up = true;
  const checker = new AppVersionChecker({
    url: 'https://exemple.invalid/version.json',
    fetch: () =>
      up
        ? Promise.resolve(
            new Response(
              JSON.stringify({
                schema: 1,
                version: '0.5.0',
                publishedAt: '2026-12-30',
                summary: 'Neuf.',
                page: 'https://github.com/Haeev/duo/releases/tag/v0.5.0',
                guide: 'https://github.com/Haeev/duo/',
                files: {},
              }),
            ),
          )
        : Promise.reject(new Error('hors ligne')),
    machine: { appVersion: '0.5.0', platform: 'win32', arch: 'x64', systemVersion: '10.0.22631' },
    journal: { write: () => undefined, flush: () => Promise.resolve() },
    onChange: (_view, latest) => seen.push(latest),
  });
  await checker.check();
  up = false;
  await checker.check();
  await checker.check();
  expect(seen).toEqual([true, false]);
});

it('LC10: la version de l’autre joueur se joue déjà ici: la fenêtre le sait', async () => {
  const { b, shelf, peerHas, pick } = await duo({ bundled: true, online: { up: false } });
  await peerHas('1.0.0');
  await shelf.library.importFile(packages.archive('1.1.0'));
  shelf.library.start();
  await rm(path.join(shelf.dir, '1.1.0.duogame'));
  await writeFile(path.join(shelf.dir, '1.1.0', 'jeu.js'), '');
  shelf.library.recheck();
  await eventually(() => {
    expect(shown(b)?.version).toBe('1.0.0');
  });
  pick.version = '1.0.5';
  await b.platform.handleIntent('library:install-file', null);
  expect(b.state().notice).toMatchObject({
    kind: 'older-package',
    version: '1.0.5',
    peer: { name: 'Camille', version: '1.0.0' },
    playing: '1.0.0',
  });
});
