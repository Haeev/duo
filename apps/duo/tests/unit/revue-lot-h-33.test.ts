// Trente et unième tranche du lot H (GX04: une version récente qui s'abîme à chaque retour).
import type * as FsPromises from 'node:fs/promises';
import { readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameLibrary } from '../../src/main/games/library';
import { RETURNS_FILE } from '../../src/main/games/returns';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import { bootMachine, shutdown, tempDir, together, type Machine } from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

/** Dossier de version qu'un antivirus abîme à chaque pose. */
let spoil: string | null = null;
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof FsPromises>();
  return {
    ...real,
    rename: async (from: string, to: string) => {
      await real.rename(from, to);
      if (to === spoil) await real.writeFile(path.join(to, 'jeu.js'), '');
    },
  };
});
let packages: Packages;
beforeAll(async () => {
  packages = await makePackages(['1.0.0', '0.9.0', '1.1.0']);
});

const libraries: GameLibrary[] = [];
let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  spoil = null;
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

/** Sa version récente s'est abîmée, et le joueur remet la 1.0.0. */
async function goBack(b: Machine): Promise<void> {
  await eventually(() => {
    expect(b.state().brokenGames).toHaveLength(1);
    expect(b.state().brokenGames?.[0]?.state).not.toBe('mending');
  });
  await b.platform.handleIntent('library:install-file', null);
  expect(b.state().notice).toMatchObject({ kind: 'older-package' });
  await b.platform.handleIntent('library:install-older', null);
  expect(shown(b)?.version).toBe('1.0.0');
}

describe('GX04: la récente s’abîme à chaque retour', () => {
  for (const up of [false, true])
    it(`${up ? 'en ligne, sans archive' : 'hors ligne, depuis son archive'}: après deux retours ratés, elle attend « Réessayer »`, async () => {
      const { b, shelf, relaunch } = await duo({ online: { up } });
      const archive = path.join(shelf.dir, '1.1.0.duogame');
      const launch = async (): Promise<Shelf> => {
        if (up) await rm(archive, { force: true });
        const next = await relaunch();
        if (up) await next.library.updater?.check();
        return next;
      };
      spoil = path.join(shelf.dir, '1.1.0');
      await shelf.library.importFile(packages.archive('1.1.0'));
      shelf.library.start();
      await goBack(b);
      expect(toast(b)).toBe('game-older');
      // Premier retour, raté; second retour, raté.
      await launch();
      await goBack(b);
      expect(toast(b)).toBe('game-older');
      expect(shown(b)?.parkedVersion).toBeUndefined();
      await launch();
      await goBack(b);
      expect(toast(b)).toBe('game-older-parked');
      // Plus de troisième: l'ancienne se joue, et la carte dit pourquoi.
      const last = await launch();
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(shown(b)).toMatchObject({ version: '1.0.0', parkedVersion: '1.1.0', update: null });
      expect(last.online.downloads).toBe(0);
      spoil = null;
      last.library.retry();
      await eventually(() => {
        expect(shown(b)?.version).toBe('1.1.0');
      });
      expect(shown(b)?.parkedVersion).toBeUndefined();
    });

  /** Compte écrit par un lancement d'avant: la 1.0.0 se joue, la 1.1.0 est en ligne. */
  async function counted(text: string): Promise<{ b: Machine; next: Shelf; file: string }> {
    const { b, shelf, relaunch } = await duo();
    await shelf.library.importFile(packages.archive('1.0.0'));
    const file = path.join(path.dirname(shelf.dir), RETURNS_FILE);
    await writeFile(file, text);
    return { b, next: await relaunch(), file };
  }
  const record = (failed: unknown, back = false): string =>
    JSON.stringify({ schema: 1, games: { [REAL_ID]: { version: '1.1.0', failed, back } } });

  for (const [name, text] of [
    ['illisible', '{ abîmé'],
    ['à un compte impossible', record(-3)],
    ['à une autre forme', '[]'],
    ['à un seul retour raté', record(1)],
  ] as const)
    it(`fichier ${name}: la récente revient`, async () => {
      const { b, next } = await counted(text);
      await next.library.updater?.check();
      expect(shown(b)?.version).toBe('1.1.0');
    });

  it('l’ancienne s’abîme à son tour: la récente a de nouveau sa chance', async () => {
    const { b, next } = await counted(record(2));
    await next.library.updater?.check();
    expect(shown(b)?.version).toBe('1.0.0');
    await rm(path.join(next.dir, '1.0.0.duogame'));
    await writeFile(path.join(next.dir, '1.0.0', 'jeu.js'), '');
    next.library.recheck();
    await eventually(() => {
      expect(shown(b)?.version).toBe('1.1.0');
    });
  });

  it('encore saine au lancement suivant: ses échecs s’oublient', async () => {
    const { b, shelf, relaunch } = await duo({ online: { up: false } });
    await shelf.library.importFile(packages.archive('1.1.0'));
    const file = path.join(path.dirname(shelf.dir), RETURNS_FILE);
    await writeFile(file, record(1, true));
    await relaunch();
    expect(shown(b)?.version).toBe('1.1.0');
    expect(await readdir(path.dirname(file))).not.toContain(RETURNS_FILE);
  });
});
