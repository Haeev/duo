// Trentième tranche du lot H (relecture du 30 décembre 2026, 9 h 26: GX, GY, GL02, GP06).
import type * as Fs from 'node:fs';
import type * as FsPromises from 'node:fs/promises';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameLibrary } from '../../src/main/games/library';
import type { PlatformDeps } from '../../src/main/platform';
import { AppVersionChecker } from '../../src/main/versions';
import { launchGate } from '../../src/shared/updates';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import {
  bootMachine,
  gameEntry,
  openSalon,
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
/** Paquet retiré entre sa réception et sa mise en place. */
let taken: string | null = null;
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof FsPromises>();
  return {
    ...real,
    rename: async (from: string, to: string) => {
      if (taken !== null && to.endsWith(taken)) await real.rm(from);
      await real.rename(from, to);
      if (to === spoil) await real.writeFile(path.join(to, 'jeu.js'), '');
    },
  };
});
/** Fichier que le système refuse de lire, par fin de chemin. */
let unread: string | null = null;
vi.mock('node:fs', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    createReadStream: (file: string, options?: object) =>
      unread !== null && file.endsWith(unread)
        ? new Readable({
            read() {
              this.destroy(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }));
            },
          })
        : real.createReadStream(file, options),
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
  taken = null;
  unread = null;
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
    peerHas: async (version) => {
      const other = await makeLibrary({ packages, host: () => a.platform });
      libraries.push(other.library);
      await other.library.importFile(packages.archive(version));
      await settle(net, 300);
    },
  };
}
const shown = (machine: Machine) => machine.state().games.find(({ id }) => id === REAL_ID);
const toast = (machine: Machine): string | undefined => machine.state().toasts.at(-1)?.kind;

/** 1.1.0 installée, sans archive et abîmée; rien en ligne ne la répare. */
async function spoilt(both: Both): Promise<void> {
  const { b, shelf } = both;
  await shelf.library.importFile(packages.archive('1.1.0'));
  await rm(path.join(shelf.dir, '1.1.0.duogame'));
  await writeFile(path.join(shelf.dir, '1.1.0', 'jeu.js'), '');
  shelf.library.start();
  shelf.library.recheck();
  await eventually(() => {
    expect(b.state().brokenGames?.[0]?.state).toBe('offline');
  });
}

describe('GY01: les recherches finies se comptent', () => {
  it('le catalogue n’a pas la version d’en face: le salon le dit, vraie bibliothèque', async () => {
    const { net, a, b, shelf, peerHas } = await duo({ online: { version: '1.0.0' } });
    await peerHas('1.1.0');
    await shelf.library.importFile(packages.archive('1.0.0'));
    await a.platform.handleIntent('salon:open', { gameId: REAL_ID });
    await until(net, 'invitation', () => b.state().invitation !== null);
    await b.platform.handleIntent('salon:join', null);
    await until(net, 'dit', () => b.state().salon?.versionGap?.notFound === true);
    expect(b.state().salon?.versionGap).toMatchObject({ kind: 'self-older', peerVersion: '1.1.0' });
  });

  /** Sacha en 1.0.0 au salon de Camille en 1.1.0, catalogue à `offered`. */
  async function gap(deps: Partial<PlatformDeps>): Promise<{ net: SimNetwork; b: Machine }> {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'), {
      deps: {
        updates: {
          checkIfStale: () => undefined,
          search: () => undefined,
          retry: () => undefined,
          playAnyway: () => undefined,
        },
        ...deps,
      },
    });
    running = { net, machines: [a, b] };
    await together(net, a, b);
    b.platform.setUpdates({ check: { kind: 'unreachable' }, games: new Map() });
    await openSalon(net, a, b);
    await a.platform.setGames([gameEntry('1.1.0')]);
    await until(net, 'écart', () => (b.state().salon?.versionGap ?? null) !== null);
    return { net, b };
  }

  it('une recherche silencieuse, sans « Vérification », compte aussi', async () => {
    const { net, b } = await gap({ offeredVersion: () => '1.0.0' });
    expect(b.state().salon?.versionGap?.notFound).toBeUndefined();
    b.platform.setUpdates({ check: { kind: 'ok' }, games: new Map() });
    await settle(net, 100);
    expect(b.state().salon?.versionGap?.notFound).toBe(true);
  });

  it('GP06: Internet tombé, catalogue au-delà: rien n’accuse la version de Duo', async () => {
    const { net, b } = await gap({ offeredVersion: () => '1.2.0', needsNewerDuo: () => true });
    expect(b.state().salon?.versionGap?.needsDuo).toBeUndefined();
    b.platform.setUpdates({ check: { kind: 'checking' }, games: new Map() });
    await settle(net, 100);
    expect(b.state().salon?.versionGap?.needsDuo).toBeUndefined();
  });
});

describe('remettre une version plus ancienne', () => {
  it('GX03, GX07: la fenêtre sait ce que l’autre joueur a; le retour ne se dit pas mise à jour', async () => {
    const both = await duo({ online: { up: false } });
    const { b, peerHas } = both;
    await spoilt(both);
    await b.platform.handleIntent('library:install-file', null);
    expect(b.state().notice).toMatchObject({ kind: 'older-package', peer: null });
    await b.platform.handleIntent('notice:dismiss', null);
    await peerHas('1.1.0');
    await b.platform.handleIntent('library:install-file', null);
    expect(b.state().notice).toMatchObject({ peer: { name: 'Camille', version: '1.1.0' } });
    await b.platform.handleIntent('library:install-older', null);
    expect(shown(b)?.version).toBe('1.0.0');
    expect(toast(b)).toBe('game-older');
  });

  it('GX01: l’archive de la récente reste, et la ramène au lancement suivant, sans Internet', async () => {
    const { b, shelf, relaunch } = await duo({ online: { up: false } });
    spoil = path.join(shelf.dir, '1.1.0');
    await shelf.library.importFile(packages.archive('1.1.0'));
    shelf.library.start();
    await eventually(() => {
      expect(b.state().brokenGames?.[0]?.state).toBe('failed');
    });
    await b.platform.handleIntent('library:install-file', null);
    await b.platform.handleIntent('library:install-older', null);
    expect(shown(b)?.version).toBe('1.0.0');
    await eventually(async () => {
      expect((await readdir(shelf.dir)).sort()).toEqual([
        '1.0.0',
        '1.0.0.duogame',
        '1.1.0.duogame',
        'current.json',
      ]);
    });
    spoil = null;
    await relaunch();
    await eventually(() => {
      expect(shown(b)?.version).toBe('1.1.0');
    });
  });

  it('GX06: une réparation en ligne réussie plus tôt n’empêche pas la récente de revenir', async () => {
    const both = await duo();
    const { b, shelf } = both;
    await shelf.library.importFile(packages.archive('1.1.0'));
    shelf.library.start();
    const damage = async (): Promise<void> => {
      await rm(path.join(shelf.dir, '1.1.0.duogame'));
      await writeFile(path.join(shelf.dir, '1.1.0', 'jeu.js'), '');
      shelf.library.recheck();
    };
    await damage();
    await eventually(() => {
      expect(shelf.online.downloads).toBe(1);
      expect(b.state().brokenGames).toEqual([]);
      expect(shown(b)?.version).toBe('1.1.0');
    });
    await damage();
    await eventually(() => {
      expect(b.state().brokenGames).toHaveLength(1);
      expect(b.state().brokenGames?.[0]?.state).not.toBe('mending');
    });
    await b.platform.handleIntent('library:install-file', null);
    await b.platform.handleIntent('library:install-older', null);
    expect(shown(b)?.version).toBe('1.0.0');
    await shelf.library.updater?.check();
    expect(shown(b)?.version).toBe('1.1.0');
  });

  it('GX08: plus ancienne que celle fournie avec Duo, qui se joue déjà: refusée', async () => {
    const both = await duo({ bundled: true, online: { up: false } });
    const { b, shelf, pick } = both;
    await shelf.library.importFile(packages.archive('1.1.0'));
    await rm(path.join(shelf.dir, '1.1.0.duogame'));
    await writeFile(path.join(shelf.dir, '1.1.0', 'jeu.js'), '');
    shelf.library.start();
    shelf.library.recheck();
    await eventually(() => {
      expect(shown(b)?.version).toBe('1.0.0');
    });
    pick.version = '0.9.0';
    await b.platform.handleIntent('library:install-file', null);
    expect(b.state().notice).toBeNull();
    expect(toast(b)).toBe('install-older');
  });
});

describe('GX02, GY02: seule une empreinte fausse condamne', () => {
  it('fichier tenu pendant le contrôle: le jeu reste sain', async () => {
    const { b, shelf } = await duo({ online: { up: false } });
    await shelf.library.importFile(packages.archive('1.1.0'));
    await rm(path.join(shelf.dir, '1.1.0.duogame'));
    shelf.library.start();
    unread = 'jeu.js';
    shelf.library.recheck(REAL_ID, true);
    await new Promise((resolve) => setTimeout(resolve, 6000));
    expect(b.state().brokenGames).toEqual([]);
    expect(shown(b)?.version).toBe('1.1.0');
  });

  it('condamné, puis relu juste: plus de retour en arrière proposé', async () => {
    const { b, shelf } = await duo({ online: { up: false } });
    await shelf.library.importFile(packages.archive('1.1.0'));
    shelf.library.start();
    const file = path.join(shelf.dir, '1.1.0', 'jeu.js');
    const good = await readFile(file);
    await rm(path.join(shelf.dir, '1.1.0.duogame'));
    await writeFile(file, Buffer.alloc(good.length, 'x'));
    shelf.library.recheck(REAL_ID, true);
    await eventually(() => {
      expect(b.state().brokenGames?.[0]?.state).toBe('offline');
    });
    await writeFile(file, good);
    await b.platform.handleIntent('library:install-file', null);
    expect(b.state().notice).toBeNull();
    expect(toast(b)).toBe('install-not-newer');
    expect(shown(b)?.version).toBe('1.1.0');
  });
});

describe('téléchargement', () => {
  it('GY05: paquet retiré avant sa mise en place: un autre programme, et non « réessaie »', async () => {
    const { b, shelf } = await duo();
    await shelf.library.importFile(packages.archive('1.0.0'));
    taken = `${REAL_ID}-1.1.0.duogame`;
    await shelf.library.updater?.check();
    expect(shown(b)?.update).toMatchObject({ kind: 'failed', cause: 'install', why: 'held' });
  });

  it('GY06: panne passagère du serveur: ce qui est reçu reste', async () => {
    const { b, shelf } = await duo({ downloadStallMs: 100 });
    await shelf.library.importFile(packages.archive('1.0.0'));
    const incoming = path.join(path.dirname(shelf.dir), '.incoming');
    shelf.online.respond = (bytes) =>
      new Response(
        new ReadableStream({
          start: (controller) => {
            controller.enqueue(new Uint8Array(bytes.subarray(0, 200)));
          },
        }),
      );
    await shelf.library.updater?.check();
    const kept = async (): Promise<number> =>
      (await readFile(path.join(incoming, `${REAL_ID}-1.1.0.duogame.part`))).length;
    for (const status of [503, 429, 408]) {
      shelf.online.respond = () => new Response('', { status });
      await shelf.library.updater?.check();
      expect(await kept()).toBe(200);
      expect(shown(b)?.update).toMatchObject({ kind: 'failed', cause: 'download' });
    }
    // Paquet introuvable: rien à reprendre.
    shelf.online.respond = () => new Response('', { status: 404 });
    await shelf.library.updater?.check();
    expect(await readdir(incoming)).toEqual([]);
  });

  it('GL02: « Jouer quand même » survit à une recherche sans réponse', async () => {
    const { b, shelf } = await duo({ online: { status: 503 }, downloadStallMs: 5000 });
    await shelf.library.importFile(packages.archive('1.0.0'));
    const { updater } = shelf.library;
    await updater?.check();
    updater?.playAnyway(REAL_ID);
    const open = (): string => launchGate(shown(b)?.update ?? null, b.state().updateCheck).kind;
    // Un nouvel essai commence, une partie l'interrompt.
    shelf.online.respond = () => new Response(new ReadableStream());
    const attempt = updater?.check();
    await eventually(() => {
      expect(shown(b)?.update?.kind).toBe('downloading');
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    updater?.suspend();
    await attempt;
    expect(shown(b)?.update).toMatchObject({ kind: 'available', playAnyway: true });
    shelf.online.up = false;
    await updater?.check();
    expect(open()).toBe('open');
    shelf.online.up = true;
    const last = updater?.check();
    await eventually(() => {
      expect(shown(b)?.update?.kind).toBe('downloading');
    });
    expect(shown(b)?.update).toMatchObject({ playAnyway: true });
    expect(open()).toBe('open');
    updater?.suspend();
    await last;
  });
});

it('GY07: « aucun Duo plus récent » ne se dit qu’après l’avoir lu', async () => {
  const seen: boolean[] = [];
  let version = '0.5.0';
  let up = false;
  const checker = new AppVersionChecker({
    url: 'https://exemple.invalid/version.json',
    fetch: () =>
      up
        ? Promise.resolve(
            new Response(
              JSON.stringify({
                schema: 1,
                version,
                publishedAt: '2026-12-30',
                summary: 'Neuf.',
                page: 'https://github.com/Haeev/duo/releases/tag/v9.0.0',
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
  expect(seen).toEqual([]);
  up = true;
  await checker.check();
  version = '9.0.0';
  await checker.check();
  expect(seen).toEqual([true, false]);
  const { b } = await duo();
  b.platform.setAppUpdate(null, true);
  expect(b.state().duoIsLatest).toBe(true);
  b.platform.setAppUpdate(null);
  expect(b.state().duoIsLatest).toBeUndefined();
});
