// Vingt-septième tranche du lot H, seconde partie (relecture de la tranche 26, préfixe GP).
import type * as Fs from 'node:fs/promises';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameLibrary } from '../../src/main/games/library';
import type { Catalog, GameEntry } from '../../src/main/games/catalog';
import { GameShelf } from '../../src/main/games/shelf';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import {
  GAME_ID,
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
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    stat: (async (file: string) => {
      if ([...held].some((name) => file.endsWith(name)))
        throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
      return real.stat(file);
    }) as typeof real.stat,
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
  vi.restoreAllMocks();
  for (const library of libraries.splice(0)) library.stop();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});
const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });

type Options = Omit<Parameters<typeof makeLibrary>[0], 'packages' | 'host'>;
/** Sacha a la vraie bibliothèque; Camille est en face. */
async function duo(
  options: Options = {},
): Promise<{ net: SimNetwork; a: Machine; b: Machine; shelf: Shelf; pick: { version: string } }> {
  const net = new SimNetwork({ seed: 9 });
  let library: GameLibrary | null = null;
  const pick = { version: '1.1.0' };
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const b = await bootMachine(net, 'Sacha', await tempDir('B'), {
    deps: {
      brokenGames: () => library?.brokenDetails() ?? [],
      offeredVersion: (id) => library?.offeredVersion(id),
      settlingVersion: (id) => library?.settlingVersion(id) ?? null,
      recheckGames: (id, deep) => library?.recheck(id, deep),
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
  const shelf = await makeLibrary({ packages, host: () => b.platform, ...options });
  ({ library } = shelf);
  libraries.push(library);
  await together(net, a, b);
  return { net, a, b, shelf, pick };
}
const shown = (machine: Machine) => machine.state().games.find(({ id }) => id === REAL_ID);
const kinds = (machine: Machine): string[] => machine.state().toasts.map(({ kind }) => kind);

describe('1. fichiers à la bonne taille, et faux', () => {
  /** Même taille, autre contenu: rien ne le voit sans l'empreinte. */
  async function altered(): Promise<Awaited<ReturnType<typeof duo>>> {
    const both = await duo({ online: { up: false } });
    const { shelf } = both;
    await shelf.library.importFile(packages.archive('1.1.0'));
    shelf.library.start();
    const file = path.join(shelf.dir, '1.1.0', 'jeu.js');
    const good = await readFile(file);
    await writeFile(file, Buffer.alloc(good.length, 'x'));
    return both;
  }
  it('deux démarrages ratés: le jeu se répare, et se relance', async () => {
    const { net, a, b, shelf } = await altered();
    const host = await makeLibrary({ packages, host: () => a.platform });
    libraries.push(host.library);
    await host.library.importFile(packages.archive('1.1.0'));
    const file = path.join(shelf.dir, '1.1.0', 'jeu.js');
    const fails = async (): Promise<void> => {
      await a.platform.handleIntent('salon:open', { gameId: REAL_ID });
      await until(net, 'invitation', () => b.state().invitation !== null);
      await b.platform.handleIntent('salon:join', null);
      await until(net, 'au salon', () => a.state().salon?.peerSeat === 'joined');
      await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
      for (const machine of [a, b])
        await machine.platform.handleIntent('salon:ready', { ready: true });
      await until(net, 'chargement', () => b.state().match !== null);
      b.platform.gameEvents.failure({ reason: 'load-failed', detail: '' });
      await until(net, 'fini', () => a.state().match === null);
      await b.platform.handleIntent('notice:dismiss', null);
      await settle(net, 300);
    };
    await fails();
    expect((await readFile(file, 'utf8')).startsWith('xxx')).toBe(true);
    expect(kinds(b)).not.toContain('game-repaired');
    await a.platform.handleIntent('salon:close', null);
    await fails();
    await eventually(() => {
      expect(kinds(b)).toContain('game-repaired');
    });
    expect((await readFile(file, 'utf8')).startsWith('xxx')).toBe(false);
    expect(shown(b)?.version).toBe('1.1.0');
  });

  it('fichiers justes: deux échecs n’accusent pas le jeu', async () => {
    const { b, shelf } = await duo({ online: { up: false } });
    await shelf.library.importFile(packages.archive('1.1.0'));
    shelf.library.start();
    shelf.library.recheck(REAL_ID, true);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(shown(b)?.version).toBe('1.1.0');
    expect(b.state().brokenGames).toEqual([]);
  });
});

it('2. un jeu tenu depuis longtemps n’accuse pas celui qui vient de l’être', async () => {
  const one = (id: string): GameEntry => {
    const entry = gameEntry();
    return { ...entry, source: 'installed', manifest: { ...entry.manifest, id } };
  };
  let scanned: Catalog = { games: [one('b')], problems: [], held: ['a'] };
  const shelf = new GameShelf({
    scan: () => Promise.resolve(scanned),
    show: () => Promise.resolve(),
    idle: () => true,
    broken: () => undefined,
    journal: { write: () => undefined, flush: () => Promise.resolve() },
    delayMs: 1,
  });
  await shelf.first(1000);
  shelf.start();
  await eventually(() => {
    expect(shelf.isBroken('a')).toBe(true);
  });
  scanned = { games: [], problems: [], held: ['a', 'b'] };
  await shelf.refresh();
  expect([shelf.isBroken('a'), shelf.isBroken('b')]).toEqual([true, false]);
  // Une nouvelle version posée repart de zéro.
  shelf.renew('a');
  expect(shelf.isBroken('a')).toBe(false);
  shelf.stop();
});

describe('3. import depuis un fichier', () => {
  it('Duo dit qu’il contrôle, puis que l’antivirus tient le jeu', async () => {
    const { b, shelf } = await duo({ online: { up: false } });
    const seen: (boolean | undefined)[] = [];
    const set = b.platform.setImporting.bind(b.platform);
    vi.spyOn(b.platform, 'setImporting').mockImplementation((working) => {
      set(working);
      seen.push(b.state().importing);
    });
    held.add(path.join(REAL_ID, '1.1.0', 'jeu.js'));
    await b.platform.handleIntent('library:install-file', null);
    expect(seen).toEqual([true, false]);
    expect(b.state().toasts.at(-1)).toMatchObject({ kind: 'install-settling', version: '1.1.0' });
    shelf.library.start();
    held.clear();
    shelf.library.recheck();
    await eventually(() => {
      expect(kinds(b)).toContain('game-installed');
    });
  });
});

it('4. jeu tombé en pleine partie, fichier disparu: la fenêtre dit aussi que le salon s’est fermé', async () => {
  const { net, a, b } = await duo();
  await openSalon(net, a, b);
  await play(net, a, b);
  b.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
  expect(b.state().notice).toMatchObject({ kind: 'game-crashed' });
  await until(net, 'fini', () => a.state().match === null);
  const lost = (b.platform as unknown as { games: Map<string, unknown> }).games;
  lost.delete(GAME_ID);
  await b.platform.setGames([]);
  expect(b.state().notice).toMatchObject({ kind: 'game-crashed', salonClosed: true });
});

describe('7. fichier plus ancien que le jeu abîmé', () => {
  async function spoilt(): Promise<Awaited<ReturnType<typeof duo>>> {
    const both = await duo({ online: { up: false } });
    const { b, shelf, pick } = both;
    await shelf.library.importFile(packages.archive('1.1.0'));
    await rm(path.join(shelf.dir, '1.1.0.duogame'));
    await writeFile(path.join(shelf.dir, '1.1.0', 'jeu.js'), '');
    shelf.library.start();
    shelf.library.recheck();
    await eventually(() => {
      expect(b.state().brokenGames?.[0]?.state).toBe('offline');
    });
    pick.version = '1.0.0';
    await b.platform.handleIntent('library:install-file', null);
    return both;
  }

  it('proposée, acceptée: l’ancienne se joue', async () => {
    const { b, shelf } = await spoilt();
    expect(b.state().notice).toMatchObject({
      kind: 'older-package',
      version: '1.0.0',
      broken: '1.1.0',
    });
    // Rien n'est posé tant qu'il n'a pas choisi.
    expect(await readdir(shelf.dir)).not.toContain('1.0.0');
    expect(await b.platform.handleIntent('library:install-older', null)).toEqual({ ok: true });
    expect(shown(b)?.version).toBe('1.0.0');
    expect(b.state().brokenGames).toEqual([]);
  });

  it('laissée: rien ne change, et l’intention seule ne pose rien', async () => {
    const { b, shelf } = await spoilt();
    await b.platform.handleIntent('notice:dismiss', null);
    expect(await b.platform.handleIntent('library:install-older', null)).toMatchObject({
      ok: false,
    });
    expect(await readdir(shelf.dir)).not.toContain('1.0.0');
  });

  it('jeu sain: une version plus ancienne reste refusée', async () => {
    const { b, shelf, pick } = await duo({ online: { up: false } });
    await shelf.library.importFile(packages.archive('1.1.0'));
    pick.version = '1.0.0';
    await b.platform.handleIntent('library:install-file', null);
    expect(b.state().toasts.at(-1)?.kind).toBe('install-not-newer');
    expect(await shelf.library.installOlder()).toMatchObject({ reason: 'not-newer' });
    expect(shown(b)?.version).toBe('1.1.0');
  });
});

it('GF03: un catalogue d’avant la publication se relit avant de dire qu’il n’a pas la version', async () => {
  const { net, a, b, shelf } = await duo({ online: { version: '1.0.0' } });
  const host = await makeLibrary({ packages, host: () => a.platform });
  libraries.push(host.library);
  await host.library.importFile(packages.archive('1.1.0'));
  await shelf.library.importFile(packages.archive('1.0.0'));
  await shelf.library.updater?.check();
  const said: boolean[] = [];
  const watch = (): void => {
    said.push(b.state().salon?.versionGap?.notFound === true);
  };
  // Publiée entre-temps.
  shelf.online.version = '1.1.0';
  await a.platform.handleIntent('salon:open', { gameId: REAL_ID });
  await until(net, 'invitation', () => b.state().invitation !== null);
  await b.platform.handleIntent('salon:join', null);
  await until(net, 'mis à jour', () => {
    watch();
    return shown(b)?.version === '1.1.0';
  });
  expect(said).not.toContain(true);
});
