// Vingt-deuxième tranche du lot H: suites de la relecture de la tranche 20 (VK02 à VK04, VL01, VL04, VL07
// et restes de IT01 à IT06), 30 décembre 2026. Branchement éprouvé: `games/library.ts`.
import { createHash } from 'node:crypto';
import type * as FsBase from 'node:fs';
import type * as Fs from 'node:fs/promises';
import { cp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type * as Paquet from '@duo/paquet';
import { createPackage } from '@duo/paquet';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameEntry } from '../../src/main/games/catalog';
import { createGameLibrary, type GameLibrary } from '../../src/main/games/library';
import { GameUpdater, type UpdatesSnapshot } from '../../src/main/games/updater';
import type { Journal } from '../../src/main/journal';
import type { Platform } from '../../src/main/platform';
import {
  GAME_ID,
  bootMachine,
  openSalon,
  shutdown,
  tempDir,
  together,
  until,
} from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

/** Pannes en cours, par opération: code du système, et heure de la fin. */
const faults = new Map<string, { code: string; until: number; times?: number }>();
/** Ordre des opérations qui comptent quand le courant coupe. */
const steps: string[] = [];
function fail(operation: string, file: unknown): void {
  for (const [name, fault] of faults) {
    const { code, until: end, times = 1 } = fault;
    if (!`${operation} ${String(file)}`.endsWith(name) || performance.now() >= end || times <= 0)
      continue;
    if (fault.times !== undefined) fault.times -= 1;
    throw Object.assign(new Error(`${code}: panne d'essai`), { code });
  }
}
vi.mock('node:fs', async (original) => {
  const real = await original<typeof FsBase>();
  return {
    ...real,
    createWriteStream: (...args: Parameters<typeof real.createWriteStream>) => {
      const stream = real.createWriteStream(...args);
      const name = path.basename(String(args[0]));
      steps.push(
        `${JSON.stringify(args[1] ?? null).includes('"flush":true') ? 'forcé' : 'écrit'} ${name}`,
      );
      try {
        fail('écrire', args[0]);
      } catch (error) {
        stream.destroy(error as Error);
      }
      return stream;
    },
  };
});
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    open: async (...args: Parameters<typeof real.open>) => {
      fail('open', args[0]);
      const handle = await real.open(...args);
      const sync = handle.sync.bind(handle);
      handle.sync = async () => {
        await sync();
        steps.push(`forcé ${path.basename(String(args[0]))}`);
      };
      return handle;
    },
    stat: (async (file: string) => {
      fail('stat', file);
      return real.stat(file);
    }) as typeof real.stat,
    rm: async (...args: Parameters<typeof real.rm>) => {
      fail('rm', args[0]);
      await real.rm(...args);
    },
    copyFile: async (from: string, to: string) => {
      fail('copyFile', to);
      await real.copyFile(from, to);
    },
    rename: async (from: string, to: string) => {
      fail('rename', to);
      await real.rename(from, to);
      steps.push(`pose ${path.basename(to)}`);
    },
  };
});
/** Réponses « tenue » que rend encore la liste signée d'une archive. */
let listHeld = 0;
vi.mock('@duo/paquet', async (original) => {
  const real = await original<typeof Paquet>();
  return {
    ...real,
    readPackageList: async (...args: Parameters<typeof real.readPackageList>) => {
      if (listHeld <= 0) return real.readPackageList(...args);
      listHeld -= 1;
      return { ok: false, problem: 'io', detail: 'tenue', code: 'EBUSY' };
    },
  };
});

const FOREVER = Number.POSITIVE_INFINITY;
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const libraries: GameLibrary[] = [];
afterEach(() => {
  faults.clear();
  listHeld = 0;
  vi.restoreAllMocks();
  for (const library of libraries.splice(0)) library.stop();
});

const quiet: Journal = { write: () => undefined, flush: () => Promise.resolve() };
const FIXTURE = path.join(import.meta.dirname, '..', 'fixtures', 'jeux', 'essai-pont');
const KEY_FILE = path.join(
  import.meta.dirname,
  '../../../../packages/paquet/cle-test/duo-test.pem',
);
const KEY = { id: 'duo-test', publicKey: 'BykDvRBr0nsJcew7Ilc4Dc4KYzGIyXYyLlJPAqBQxfs=' };
const ID = 'essai-pont';

const packages = new Map<string, string>();
beforeAll(async () => {
  const work = await tempDir('paquets');
  for (const version of ['1.0.0', '1.1.0']) {
    const site = path.join(work, `site-${version}`);
    await cp(FIXTURE, site, { recursive: true });
    const manifestFile = path.join(site, 'duo-game.json');
    const manifest = JSON.parse(await readFile(manifestFile, 'utf8')) as Record<string, unknown>;
    await writeFile(manifestFile, JSON.stringify({ ...manifest, version }));
    const made = await createPackage({
      siteDir: site,
      manifestFile,
      outDir: path.join(work, 'sortie'),
      privateKeyPem: await readFile(KEY_FILE, 'utf8'),
      keyId: KEY.id,
    });
    packages.set(version, made.file);
  }
});
const archiveOf = (version: string): string => packages.get(version) ?? '';

interface Machine {
  readonly library: GameLibrary;
  readonly dir: string;
  readonly shown: () => string[];
  readonly told: string[];
  readonly asked: string[];
  readonly update: () => string | undefined;
  readonly failure: () => string | undefined;
  /** Partie ou décompte en cours. */
  busy: boolean;
}

/** Duo autour de ses jeux; en ligne, le catalogue propose `online` (`null`: pas d'Internet). */
async function machine(
  online: string | null = null,
  platform: Platform | null = null,
  body?: () => ReadableStream<Uint8Array>,
  patienceMs = 0,
): Promise<Machine> {
  const games = path.join(await tempDir('A'), 'games');
  const told: string[] = [];
  const asked: string[] = [];
  let shown: readonly GameEntry[] = [];
  let updates: UpdatesSnapshot | null = null;
  const bytes = await readFile(archiveOf(online ?? '1.1.0'));
  const catalogue = {
    schema: 1,
    jeux: [
      {
        id: ID,
        version: online,
        manifeste: {
          nom: 'Essai du pont',
          description: 'Essai.',
          mode: 'coop',
          duree: [1, 10],
          sdk: '1.0',
        },
        taille: bytes.byteLength,
        url: `https://exemple.invalid/${ID}.duogame`,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      },
    ],
  };
  const library = createGameLibrary({
    roots: [{ source: 'installed', dir: games }],
    gamesDir: games,
    trustedKeys: [KEY],
    journal: quiet,
    delayMs: 5,
    patienceMs,
    host: () =>
      platform ?? {
        gameVersion: () => shown[0]?.manifest.version ?? null,
        setGames: (list) => {
          shown = list;
          return Promise.resolve();
        },
        setUpdates: (snapshot) => {
          updates = snapshot;
        },
        announceInstalled: ({ version }) => {
          told.push(`installé ${version}`);
        },
        announceRepaired: (_name, version) => {
          told.push(`réparé ${version}`);
        },
        announceUnreadable: () => {
          told.push('abîmé');
        },
        announceNoArchive: (name) => {
          told.push(`sans copie: ${name}`);
        },
        mayReplaceGames: () => !made.busy,
        setInstalling: () => undefined,
        canUpdate: () => true,
        canRereadGames: () => true,
      },
    online: {
      catalogueUrl: 'https://exemple.invalid/catalogue.json',
      fetch: (url) => {
        if (online === null) return Promise.reject(new Error('hors ligne'));
        if (url.endsWith('.duogame')) asked.push(url);
        return Promise.resolve(
          new Response(
            url.endsWith('.json') ? JSON.stringify(catalogue) : (body?.() ?? new Uint8Array(bytes)),
          ),
        );
      },
      allowUrl: () => true,
      retryDelaysMs: [],
    },
  });
  libraries.push(library);
  const made: Machine = {
    library,
    dir: path.join(games, ID),
    told,
    asked,
    busy: false,
    shown: () => shown.map((game) => game.manifest.version),
    update: () => updates?.games.get(ID)?.kind,
    failure: () => {
      const status = updates?.games.get(ID);
      return status?.kind === 'failed' ? status.cause : undefined;
    },
  };
  return made;
}
const script = (duo: Machine, version = '1.1.0'): string => path.join(duo.dir, version, 'jeu.js');
const incoming = (duo: Machine): Promise<string[]> =>
  readdir(path.join(duo.dir, '..', '.incoming')).catch(() => []);

const partial = (duo: Machine): string =>
  path.join(duo.dir, '..', '.incoming', `${ID}-1.1.0.duogame`);

describe('VK02: paquet reçu entier, que l’antivirus tient', () => {
  it('trois secondes: l’installation patiente, un seul téléchargement', async () => {
    const duo = await machine('1.1.0');
    faults.set(`rename ${partial(duo)}`, { code: 'EBUSY', until: performance.now() + 3000 });
    await duo.library.updater?.check();
    expect([duo.shown(), duo.asked.length]).toEqual([['1.1.0'], 1]);
  });

  it('plus longtemps: gardé, la cause n’est pas Internet, et il resservira', async () => {
    const duo = await machine('1.1.0');
    faults.set(`rename ${partial(duo)}`, { code: 'EBUSY', until: FOREVER });
    expect(await duo.library.updater?.check()).toMatchObject({ kind: 'failed', step: 'install' });
    expect(duo.failure()).toBe('install');
    expect(await incoming(duo)).toEqual([`${ID}-1.1.0.duogame.part`]);
    faults.clear();
    await duo.library.updater?.check();
    expect([duo.shown(), duo.asked.length]).toEqual([['1.1.0'], 1]);
  });

  it('partie lancée pendant le téléchargement, et le reste tenu: reporté, non raté', async () => {
    // Comme `fetch`: la coupure demandée fait échouer le corps de la réponse.
    let cut: () => void = () => undefined;
    const body = (): ReadableStream<Uint8Array> =>
      new ReadableStream({
        start: (controller) => {
          cut = () => {
            controller.error(new Error('coupé'));
          };
        },
      });
    const duo = await machine('1.1.0', null, body);
    faults.set(`rm ${partial(duo)}.part`, { code: 'EBUSY', until: FOREVER });
    const search = duo.library.updater?.check();
    await vi.waitFor(() => {
      expect(duo.asked).toHaveLength(1);
    });
    await pause(50);
    duo.library.updater?.suspend();
    cut();
    expect(await search).toEqual({ kind: 'deferred' });
  });
});

describe('IT01, reste: panne sur un jeu déjà abîmé', () => {
  for (const code of ['UNKNOWN', 'ENOENT', 'ENOSPC'])
    it(`${code}: le paquet n’est pas écarté, et le répare à l’essai suivant`, async () => {
      const duo = await machine('1.1.0');
      await duo.library.importFile(archiveOf('1.1.0'));
      await writeFile(script(duo), '');
      await rm(path.join(duo.dir, '1.1.0.duogame'));
      await duo.library.first(1000);
      faults.set('jeu.js', { code, until: FOREVER });
      duo.library.start();
      await vi.waitFor(
        () => {
          expect(duo.update()).toBe('failed');
        },
        { timeout: 12_000 },
      );
      expect(await incoming(duo)).toHaveLength(1);
      faults.clear();
      await duo.library.updater?.check();
      expect([duo.shown(), duo.asked.length]).toEqual([['1.1.0'], 1]);
    });
});

describe('restes de IT05, IT06 et VK03', () => {
  it('archive tenue au lancement: la liste d’un jeu de la 0.4.0 patiente', async () => {
    const duo = await machine(null, null, undefined, 1000);
    await duo.library.importFile(archiveOf('1.1.0'));
    await rm(path.join(duo.dir, '1.1.0', 'duo-files.json'));
    await writeFile(script(duo), '');
    listHeld = 4;
    await duo.library.first(3000);
    expect(duo.library.brokenGames()).toHaveLength(1);
  });

  it('copie de secours impossible à garder: installé, et le joueur le sait', async () => {
    const duo = await machine();
    faults.set('1.1.0.duogame.tmp', { code: 'ENOSPC', until: FOREVER });
    expect(await duo.library.importFile(archiveOf('1.1.0'))).toMatchObject({ ok: true });
    expect(duo.told).toEqual(['sans copie: Essai du pont']);
  });

  it('réparé, puis abîmé de nouveau dans la soirée: réparé encore', async () => {
    const duo = await machine();
    await duo.library.importFile(archiveOf('1.1.0'));
    duo.library.start();
    for (const turn of [1, 2]) {
      await writeFile(script(duo), '');
      await duo.library.first(1000);
      duo.library.start();
      await vi.waitFor(() => {
        expect(duo.told.filter((line) => line === 'réparé 1.1.0')).toHaveLength(turn);
      });
    }
  });
});

describe('avec la vraie plateforme', () => {
  async function pair(): Promise<{ net: SimNetwork; a: Duo; b: Duo }> {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    await together(net, a, b);
    return { net, a, b };
  }
  type Duo = Awaited<ReturnType<typeof bootMachine>>;

  it('IT04: l’import retient le jeu jusqu’à ce que la bibliothèque l’ait relu', async () => {
    const { net, a, b } = await pair();
    const duo = await machine(null, a.platform);
    const seen: string[] = [];
    const set = a.platform.setGames.bind(a.platform);
    vi.spyOn(a.platform, 'setGames').mockImplementation(async (games) => {
      await set(games);
      seen.push(
        a
          .state()
          .games.map(({ update }) => update?.kind ?? 'libre')
          .join(),
      );
    });
    await duo.library.importFile(archiveOf('1.0.0'));
    await duo.library.importFile(archiveOf('1.1.0'));
    // Montré, et encore retenu: aucune partie ne partirait de l'ancien dossier.
    expect(seen).toEqual(['installing', 'installing']);
    expect(a.state().games.map(({ version, update }) => [version, update])).toEqual([
      ['1.1.0', null],
    ]);
    await vi.waitFor(async () => {
      expect(await readdir(duo.dir)).not.toContain('1.0.0');
    });
    for (const one of [a, b]) await shutdown(net, one);
  });

  it('une partie a commencé: l’ancienne version attend, puis s’efface', async () => {
    const { net, a, b } = await pair();
    let playing = false;
    const free = vi.spyOn(a.platform, 'mayReplaceGames');
    const duo = await machine(null, a.platform);
    await duo.library.importFile(archiveOf('1.0.0'));
    const set = a.platform.setGames.bind(a.platform);
    vi.spyOn(a.platform, 'setGames').mockImplementation(async (games) => {
      await set(games);
      playing = true;
      free.mockImplementation(() => !playing);
    });
    await duo.library.importFile(archiveOf('1.1.0'));
    await pause(100);
    expect(await readdir(duo.dir)).toContain('1.0.0');
    playing = false;
    duo.library.resume();
    await vi.waitFor(async () => {
      expect(await readdir(duo.dir)).not.toContain('1.0.0');
    });
    for (const one of [a, b]) await shutdown(net, one);
  });

  it('VL01 et VK06: décompte annulé, ce qui attendait reprend', async () => {
    const idle: boolean[] = [];
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'), {
      deps: { onIdleChange: (now) => idle.push(now) },
    });
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    await together(net, a, b);
    await openSalon(net, a, b);
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    for (const one of [a, b])
      if (one.state().salon?.selfReady === false)
        await one.platform.handleIntent('salon:ready', { ready: true });
    await until(net, 'décompte', () => (a.state().salon?.countdownEndsAt ?? null) !== null);
    expect([a.platform.mayReplaceGames(), idle]).toEqual([false, []]);
    await b.platform.handleIntent('salon:ready', { ready: false });
    await until(net, 'annulé', () => a.state().salon?.countdownEndsAt === null);
    await until(net, 'reprise', () => idle.length === 1);
    expect(idle).toEqual([true]);
    for (const one of [a, b]) await shutdown(net, one);
  });

  it('VL07: « C’est parti » est rendu si l’installation n’a rien changé, pas sinon', async () => {
    const { net, a, b } = await pair();
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    await a.platform.handleIntent('salon:ready', { ready: true });
    a.platform.setInstalling(GAME_ID, '1.1.0', true);
    expect(a.state().salon?.selfReady).toBe(false);
    a.platform.setInstalling(GAME_ID, '1.1.0', false);
    expect(a.state().salon?.selfReady).toBe(true);
    await a.platform.handleIntent('salon:ready', { ready: false });
    a.platform.setInstalling(GAME_ID, '1.1.0', true);
    a.platform.setInstalling(GAME_ID, '1.1.0', false);
    expect(a.state().salon?.selfReady).toBe(false);
    for (const one of [a, b]) await shutdown(net, one);
  });

  it('VL04: un seul clic sur « Rejoindre », même si la recherche des mises à jour est ancienne', async () => {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const searches: string[] = [];
    let guest: Duo | null = null;
    const updater = new GameUpdater({
      catalogueUrl: 'https://exemple.invalid/catalogue.json',
      fetch: (url) => {
        searches.push(url);
        // Une vraie recherche dure: elle est encore en cours quand « Rejoindre » s'exécute.
        return new Promise(() => undefined);
      },
      incomingDir: path.join(await tempDir('recu'), '.incoming'),
      install: () => Promise.reject(new Error('rien à installer')),
      effectiveVersion: () => '1.0.0',
      isIdle: () => true,
      allowUrl: () => true,
      onInstalled: () => undefined,
      onStatus: (snapshot) => guest?.platform.setUpdates(snapshot),
      journal: quiet,
      staleAfterMs: 0,
    });
    const b = await bootMachine(net, 'Sacha', await tempDir('B'), {
      deps: {
        updates: {
          checkIfStale: () => {
            updater.checkIfStale();
          },
          retry: () => undefined,
          playAnyway: () => undefined,
        },
      },
    });
    guest = b;
    await together(net, a, b);
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'invitation', () => b.state().invitation !== null);
    expect(await b.platform.handleIntent('salon:join', null)).toEqual({ ok: true });
    expect(searches).toHaveLength(1);
    await until(net, 'au salon', () => a.state().salon?.peerSeat === 'joined');
    updater.stop();
    for (const one of [a, b]) await shutdown(net, one);
  });
});
