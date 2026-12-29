// Dix-septième tranche du lot H: constats SE et SF de la relecture du 29 décembre 2026, 20 h 30.
import { execFileSync, spawn } from 'node:child_process';
import {
  cp,
  link,
  mkdir,
  open,
  readFile,
  readdir,
  rm,
  stat,
  utimes,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createPackage } from '@duo/paquet';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { pruneCrashDumps } from '../../src/main/crash-dumps';
import { LocalHistory, type HistoryEntry } from '../../src/main/data/local-history';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import {
  abandon,
  hasAbandonedWork,
  patiently,
  withRetries,
  writeFileSafe,
} from '../../src/main/data/safe-write';
import { scanGames, type Catalog, type GameEntry } from '../../src/main/games/catalog';
import { GameInstaller } from '../../src/main/games/installer';
import { GameShelf } from '../../src/main/games/shelf';
import { GameUpdater, type UpdaterDeps } from '../../src/main/games/updater';
import { createJournal, createSanitizer, type Journal } from '../../src/main/journal';
import { StartupSign, startSafely } from '../../src/main/startup';
import {
  GAME_ID,
  bootMachine,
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

const [MAC, PC] = ['192.168.1.10', '192.168.1.20'];
const quiet: Journal = { write: () => undefined, flush: () => Promise.resolve() };
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

let running: { net: SimNetwork; machines: Machine[] } | null = null;
/** Tubes ouverts en lecture par un essai: les lâcher rend les fils du disque. */
const pipes: string[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  for (const pipe of pipes.splice(0)) {
    const handle = await open(pipe, 'r+');
    await pause(20);
    await handle.close();
  }
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});

/** Remplace `file` par un tube nommé: le lire ne répond jamais, et retient un vrai fil du disque. */
async function silence(file: string): Promise<void> {
  await rm(file, { force: true });
  execFileSync('mkfifo', [file]);
  pipes.push(file);
}

const FIXTURE = path.join(import.meta.dirname, '..', 'fixtures', 'jeux', 'essai-pont');
const KEY_FILE = path.join(
  import.meta.dirname,
  '../../../../packages/paquet/cle-test/duo-test.pem',
);
const KEY = { id: 'duo-test', publicKey: 'BykDvRBr0nsJcew7Ilc4Dc4KYzGIyXYyLlJPAqBQxfs=' };
const ID = 'essai-pont';

describe.skipIf(process.platform === 'win32')('SF01: fichier de jeu muet', () => {
  it('dix relectures: une seule lecture en suspens, et une sauvegarde s’écrit encore', async () => {
    const dir = path.join(await tempDir('A'), 'games');
    await mkdir(path.join(dir, 'jeu-muet'), { recursive: true });
    await silence(path.join(dir, 'jeu-muet', 'current.json'));
    for (let turn = 0; turn < 10; turn += 1) {
      const catalog = await within(scanGames([{ source: 'installed', dir }], 0));
      expect(catalog.held, String(turn)).toEqual(['jeu-muet']);
    }
    const file = path.join(await tempDir('B'), 'sauvegarde.json');
    await within(writeFileSafe(file, 'écrite', { backup: false }));
    expect(await within(readFile(file, 'utf8'))).toBe('écrite');
  });

  it('une opération du même nom attend la même réponse', async () => {
    let calls = 0;
    let answer: (value: string) => void = () => undefined;
    const slow = (): Promise<string> => {
      calls += 1;
      return new Promise((resolve) => {
        answer = resolve;
      });
    };
    await expect(patiently('essai', slow, 0)).rejects.toThrow('ne répond pas');
    expect(hasAbandonedWork()).toBe(true);
    const second = patiently('essai', slow, 5000);
    answer('lu');
    expect([await second, calls]).toEqual(['lu', 1]);
    await pause(5);
    expect(hasAbandonedWork()).toBe(false);
  });

  const within = <T>(work: Promise<T>): Promise<T> =>
    Promise.race([
      work,
      pause(4000).then(() => {
        throw new Error('plus aucun fil pour le disque');
      }),
    ]);
});

describe('SF02: jeu vraiment abîmé', () => {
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

  /** Le jeu installé en 1.1.0, et tout ce qui l'entoure dans Duo. */
  async function installed(): Promise<{
    games: string;
    served: string;
    shelf: GameShelf;
    installer: GameInstaller;
    shown: () => string[];
    told: string[];
    /** Manifeste tenu par un autre programme, tant que ce fichier-là est en place. */
    hold: () => Promise<void>;
  }> {
    const games = path.join(await tempDir('A'), 'games');
    let shown: Catalog = { games: [], problems: [], held: [] };
    const told: string[] = [];
    const manifestFile = path.join(games, ID, '1.1.0', 'duo-game.json');
    let heldInode = -1;
    const installer: GameInstaller = new GameInstaller({
      gamesDir: games,
      trustedKeys: [KEY],
      effectiveVersion: () => shown.games[0]?.manifest.version ?? null,
      isBroken: (id) => shelf.isBroken(id),
    });
    const shelf: GameShelf = new GameShelf({
      scan: async () => {
        const catalog = await scanGames([{ source: 'installed', dir: games }], 0);
        const inode = await stat(manifestFile).then(
          ({ ino }) => ino,
          () => 0,
        );
        return inode === heldInode ? { games: [], problems: [], held: [ID] } : catalog;
      },
      show: (catalog) => {
        shown = catalog;
        return Promise.resolve();
      },
      idle: () => true,
      repair: async (id) => {
        const done = (await installer.repair(id)) !== null;
        told.push(done ? 'réparé' : 'pas ici');
        return done;
      },
      broken: () => {
        told.push('abîmé');
      },
      journal: quiet,
      delayMs: 5,
    });
    expect(await installer.install({ archive: archiveOf('1.1.0'), move: false })).toMatchObject({
      ok: true,
    });
    await shelf.refresh();
    const served = path.join(games, ID, '1.1.0');
    return {
      games,
      served,
      shelf,
      installer,
      told,
      hold: async () => {
        heldInode = (await stat(manifestFile)).ino;
      },
      shown: () => shown.games.map((game) => game.manifest.version),
    };
  }

  for (const [name, spoil] of [
    ['(a) manifeste vide', (served: string) => writeFile(path.join(served, 'duo-game.json'), '')],
    ['(a) manifeste absent', (served: string) => rm(path.join(served, 'duo-game.json'))],
    ['(a) page d’entrée vide', (served: string) => writeFile(path.join(served, 'index.html'), '')],
    ['(a) page d’entrée absente', (served: string) => rm(path.join(served, 'index.html'))],
    [
      'pointeur invalide',
      (served: string) => writeFile(path.join(served, '..', 'current.json'), '{'),
    ],
  ] as const)
    it(`${name}: réparé depuis l’archive locale, sans réseau`, async () => {
      const { served, shelf, shown, told } = await installed();
      await spoil(served);
      await shelf.refresh();
      expect(shelf.isBroken(ID)).toBe(true);
      shelf.start();
      await vi.waitFor(() => {
        expect([shown(), told]).toEqual([['1.1.0'], ['réparé']]);
      });
      expect(shelf.isBroken(ID)).toBe(false);
      expect((await stat(path.join(served, 'index.html'))).size).toBeGreaterThan(0);
      expect((await readdir(path.join(served, '..'))).sort()).toEqual([
        '1.1.0',
        '1.1.0.duogame',
        'current.json',
      ]);
      shelf.stop();
    });

  for (const [name, file] of [
    ['(b) déjà montré, puis pointeur muet', 'current.json'],
    ['(c) pointeur lisible, manifeste tenu sans fin', null],
  ] as const)
    it.skipIf(process.platform === 'win32')(`${name}: réparé aussi`, async () => {
      const { games, shelf, shown, told, hold } = await installed();
      // Gardé aussi sous un autre nom: une fois remplacé, le tube se lâche encore.
      const pipe = path.join(games, '..', 'tube');
      if (file === null) await hold();
      else {
        await silence(path.join(games, ID, file));
        await link(path.join(games, ID, file), pipe);
        pipes.splice(0, pipes.length, pipe);
      }
      shelf.start();
      await shelf.refresh();
      expect(shown()).toEqual(['1.1.0']);
      await vi.waitFor(
        () => {
          expect(told).toEqual(['réparé']);
        },
        { timeout: 15_000 },
      );
      await vi.waitFor(() => {
        expect(shelf.isBroken(ID)).toBe(false);
      });
      expect(shown()).toEqual(['1.1.0']);
      shelf.stop();
    });

  it('pointeur illisible: la version présente à côté sert de plancher', async () => {
    const { games, installer } = await installed();
    await writeFile(path.join(games, ID, 'current.json'), '{');
    const fresh = new GameInstaller({
      gamesDir: games,
      trustedKeys: [KEY],
      effectiveVersion: () => null,
    });
    expect(await fresh.install({ archive: archiveOf('1.0.0'), move: false })).toMatchObject({
      ok: false,
      reason: 'not-newer',
      version: '1.1.0',
    });
    expect(await installer.install({ archive: archiveOf('1.1.0'), move: false })).toMatchObject({
      ok: true,
    });
  });

  it('abîmé, mais servi aussi récent par le jeu embarqué: rien à réparer ni à dire', async () => {
    const { games, served } = await installed();
    const bundled = path.join(await tempDir('ressources'), 'games');
    await cp(served, path.join(bundled, ID), { recursive: true });
    await writeFile(path.join(served, 'duo-game.json'), '');
    const roots = [
      { source: 'installed', dir: games },
      { source: 'bundled', dir: bundled },
    ] as const;
    const catalog = await scanGames(roots);
    expect(catalog.games.map((game) => game.source)).toEqual(['bundled']);
    expect(catalog.broken).toBeUndefined();
    const manifest = path.join(bundled, ID, 'duo-game.json');
    const content = JSON.parse(await readFile(manifest, 'utf8')) as Record<string, unknown>;
    await writeFile(manifest, JSON.stringify({ ...content, version: '1.0.0' }));
    expect((await scanGames(roots)).broken).toEqual([ID]);
  });

  it('salon ouvert pendant la réparation: la bibliothèque ne change pas sous les joueurs', async () => {
    let idle = true;
    let spoilt = true;
    let shows = 0;
    const repaired: string[] = [];
    const shelf = new GameShelf({
      scan: () =>
        Promise.resolve({
          games: [],
          problems: [],
          held: [],
          ...(spoilt ? { broken: ['un', 'deux'] } : {}),
        }),
      show: () => {
        shows += 1;
        return Promise.resolve();
      },
      idle: () => idle,
      repair: (id) => {
        repaired.push(id);
        idle = false;
        spoilt = false;
        return Promise.resolve(true);
      },
      broken: () => undefined,
      journal: quiet,
      delayMs: 5,
    });
    await shelf.refresh();
    shelf.start();
    await pause(80);
    expect([repaired, shows]).toEqual([['un'], 2]);
    idle = true;
    await vi.waitFor(() => {
      expect(shows).toBe(3);
    });
    shelf.stop();
  });

  it('jamais une version plus ancienne, même abîmé', async () => {
    const { served, shelf, installer } = await installed();
    await writeFile(path.join(served, 'duo-game.json'), '');
    await shelf.refresh();
    expect(await installer.install({ archive: archiveOf('1.0.0'), move: false })).toMatchObject({
      ok: false,
      reason: 'not-newer',
    });
  });

  it('sans archive locale: dit, puis réparé par la même version en ligne, une seule fois', async () => {
    const { games, served, shelf, installer, shown, told } = await installed();
    await rm(path.join(games, ID, '1.1.0.duogame'));
    await writeFile(path.join(served, 'duo-game.json'), '');
    await shelf.refresh();
    shelf.start();
    await vi.waitFor(() => {
      expect(told).toEqual(['pas ici', 'abîmé']);
    });
    const bytes = await readFile(archiveOf('1.1.0'));
    const { createHash } = await import('node:crypto');
    const asked: string[] = [];
    let refuse = true;
    const deps: UpdaterDeps = {
      catalogueUrl: 'https://exemple.invalid/catalogue.json',
      fetch: (url) => {
        asked.push(url);
        return Promise.resolve(
          new Response(
            url.endsWith('.json')
              ? JSON.stringify({
                  schema: 1,
                  jeux: [
                    {
                      id: ID,
                      version: '1.1.0',
                      manifeste: {
                        nom: 'Essai du pont',
                        description: 'Essai.',
                        mode: 'coop',
                        duree: [1, 10],
                        sdk: '1.0',
                      },
                      taille: bytes.byteLength,
                      url: 'https://exemple.invalid/essai-pont-1.1.0.duogame',
                      sha256: createHash('sha256').update(bytes).digest('hex'),
                    },
                  ],
                })
              : new Uint8Array(bytes),
          ),
        );
      },
      incomingDir: path.join(games, '.incoming'),
      install: (request) =>
        refuse
          ? Promise.resolve({ ok: false, reason: 'io', detail: 'tenu' })
          : installer.install(request),
      effectiveVersion: () => shown()[0] ?? null,
      isIdle: () => true,
      allowUrl: () => true,
      isHeld: (id) => shelf.isHeld(id),
      isBroken: (id) => shelf.isBroken(id),
      onInstalled: () => shelf.refresh(),
      journal: quiet,
      retryDelaysMs: [],
    };
    const updater = new GameUpdater(deps);
    for (let turn = 0; turn < 3; turn += 1) await updater.check();
    // Refusé une fois, le même paquet ne se retélécharge pas en boucle.
    expect(asked.filter((url) => url.endsWith('.duogame'))).toHaveLength(1);
    refuse = false;
    const again = new GameUpdater(deps);
    await again.check();
    expect(shown()).toEqual(['1.1.0']);
    updater.stop();
    again.stop();
    shelf.stop();
  });
});

describe('lancement', () => {
  it('première lecture trop lente pour l’échéance: la bibliothèque se remplit dès l’ouverture', async () => {
    const game = { manifest: { id: 'jeu', version: '1.0.0' } } as unknown as GameEntry;
    let reads = 0;
    const shown: number[] = [];
    const shelf = new GameShelf({
      scan: async () => {
        reads += 1;
        if (reads === 1) await pause(60);
        return { games: [game], problems: [], held: [] };
      },
      show: (catalog) => {
        shown.push(catalog.games.length);
        return Promise.resolve();
      },
      idle: () => true,
      broken: () => undefined,
      journal: quiet,
    });
    expect((await shelf.first(20)).games).toEqual([]);
    // Rien ne se retélécharge tant que l'on ne sait pas ce qui est là.
    expect(shelf.isHeld('jeu')).toBe(true);
    await pause(100);
    shelf.start();
    await vi.waitFor(() => {
      expect(shown).toEqual([1]);
    });
    expect(shelf.isHeld('jeu')).toBe(false);
    shelf.stop();
  });

  it('petite fenêtre fermée à la croix: un second double-clic la remontre', () => {
    vi.useFakeTimers();
    let visible = false;
    const wait = vi.fn(() => {
      visible = true;
      return Object.assign(
        () => {
          visible = false;
        },
        { visible: () => visible },
      );
    });
    const sign = new StartupSign(wait);
    sign.show();
    sign.show();
    expect(wait).toHaveBeenCalledTimes(1);
    visible = false;
    sign.show();
    expect(wait).toHaveBeenCalledTimes(2);
    sign.end();
    expect(visible).toBe(false);
  });

  it('SF03: journal muet lui aussi: le message s’affiche, et la sortie est forcée', async () => {
    const steps: string[] = [];
    let release: () => void = () => undefined;
    await startSafely(() => Promise.reject(new Error('illisible')), {
      journal: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
      tell: () => {
        steps.push('dit');
      },
      leave: (stuck) => {
        steps.push(stuck ? 'sortie forcée' : 'sortie');
      },
    });
    expect(steps).toEqual(['dit', 'sortie forcée']);
    release();
  });

  it('SC05: heure du système reculée pendant l’attente: elle ne dure pas davantage', async () => {
    const real = Date.now.bind(Date);
    let back = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => real() - back);
    const from = performance.now();
    const work = withRetries(
      () => Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })),
      400,
    );
    setTimeout(() => {
      back = 3_600_000;
    }, 100);
    await expect(Promise.race([work, pause(3000)])).rejects.toThrow('EBUSY');
    expect(performance.now() - from).toBeLessThan(1500);
  });

  it('SF04: un travail abandonné se sait, jusqu’à ce qu’il réponde', async () => {
    let answer: () => void = () => undefined;
    abandon(
      new Promise<void>((resolve) => {
        answer = resolve;
      }),
    );
    expect(hasAbandonedWork()).toBe(true);
    answer();
    await pause(5);
    expect(hasAbandonedWork()).toBe(false);
  });

  it('SF08: rapports de plantage de plus de trente jours effacés, les autres gardés', async () => {
    const dir = await tempDir('A');
    await mkdir(path.join(dir, 'completed'));
    const old = new Date(Date.now() - 31 * 86_400_000);
    for (const name of ['completed/vieux.dmp', 'completed/vieux.meta', 'settings.dat'])
      await writeFile(path.join(dir, name), 'x').then(() => utimes(path.join(dir, name), old, old));
    await writeFile(path.join(dir, 'completed/recent.dmp'), 'x');
    expect(await pruneCrashDumps(dir)).toBe(2);
    expect((await readdir(dir, { recursive: true })).sort()).toEqual([
      'completed',
      path.join('completed', 'recent.dmp'),
      'settings.dat',
    ]);
    expect(await pruneCrashDumps(path.join(dir, 'absent'))).toBe(0);
  });
});

describe('SC04: marqueur de la partie coupée', () => {
  it('l’effacer ne le perd pas: il s’inscrit d’abord', async () => {
    const dir = await tempDir('A');
    const entry: HistoryEntry = {
      schema: 1,
      matchId: 'coupee',
      gameId: GAME_ID,
      gameVersion: '1.0.0',
      play: 'session',
      role: 'host',
      endedAt: new Date().toISOString(),
      durationMs: 3_600_000,
      reason: 'crash',
      outcome: null,
      progress: null,
      stats: [],
    };
    await new LocalHistory(dir).keepLive(entry);
    const next = new LocalHistory(dir);
    await next.keepLive(null);
    expect((await next.all(GAME_ID)).map(({ matchId }) => matchId)).toEqual(['coupee']);
    expect(await new LocalHistory(dir).recoverLive()).toBeNull();
  });
});

describe('SF06, SC03: journal', () => {
  async function written(
    people: { homeDir: string; hostName: string; userName: string },
    details: Record<string, unknown>,
  ): Promise<string> {
    const dir = await tempDir('A');
    const journal = createJournal(dir, createSanitizer(people));
    journal.write('warn', 'user', 'duo-admin', details);
    await journal.flush();
    const [name] = await readdir(dir);
    return readFile(path.join(dir, name ?? ''), 'utf8');
  }

  it('compte nommé « user »: la structure reste lisible, les chemins sont masqués', async () => {
    const line = await written(
      { homeDir: 'C:\\Users\\user', hostName: 'duo', userName: 'user' },
      { user: 3, file: 'C:\\Users\\user\\AppData', list: [{ at: '/c/user/x' }] },
    );
    expect(JSON.parse(line)).toMatchObject({
      level: 'warn',
      module: 'user',
      event: 'duo-admin',
      details: { user: 3, file: '~\\AppData', list: [{ at: '/c/<compte>/x' }] },
    });
  });

  it('nom court de Windows, et compte de deux lettres', async () => {
    const line = await written(
      { homeDir: 'C:\\Users\\Lo', hostName: 'PC', userName: 'Lo' },
      {
        a: 'C:\\Users\\HLNEDU~1\\AppData\\Local',
        b: 'file:///C:/Users/HLNEDU%7E1/x',
        c: 'D:\\Sauvegardes\\Lo\\duo',
        d: 'Local et Logs restent',
      },
    );
    expect(line).not.toMatch(/HLNEDU|\\\\Lo\\\\/);
    expect(line).toContain('Local et Logs restent');
  });
});

describe('invité et coupure', () => {
  async function pair(): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
    const net = new SimNetwork({ seed: 10 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    await together(net, a, b);
    return { net, a, b };
  }

  it('SE01: « Rejoindre » cliqué quand l’hôte ne répond plus s’oublie', async () => {
    for (const waitMs of [100, 3000]) {
      const { net, a, b } = await pair();
      await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
      await until(net, 'invitation', () => b.state().invitation !== null);
      net.cut(MAC, PC);
      net.clock.advance(waitMs);
      await b.platform.handleIntent('salon:join', null);
      await settle(net, 4000);
      net.restore(MAC, PC);
      await until(net, 'revu', () => b.state().invitation !== null);
      await settle(net, 3000);
      expect(b.state().salon, String(waitMs)).toBeNull();
      expect(a.state().salon?.peerSeat, String(waitMs)).toBe('waiting');
      // Et « Rejoindre » marche encore.
      await b.platform.handleIntent('salon:join', null);
      await until(net, 'au salon', () => a.state().salon?.peerSeat === 'joined');
      await until(net, 'vu', () => b.state().salon !== null);
      for (const machine of [a, b]) await shutdown(net, machine);
      running = null;
    }
  });

  it('SE02: l’hôte n’a pas vu la coupure: il apprend le départ dès le retour du lien', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    // Ici seulement, le lien passe pour perdu; l'hôte, lui, n'enverra aucun état.
    const send = vi
      .spyOn(a.liaison as unknown as { sendOwnSession(): void }, 'sendOwnSession')
      .mockImplementation(() => undefined);
    net.cut(MAC, PC);
    await until(net, 'coupure vue', () => b.state().match?.phase === 'link-lost');
    await b.platform.handleIntent('match:stop', null);
    net.restore(MAC, PC);
    await until(net, 'fin chez l’hôte', () => a.state().match === null);
    expect(a.state().salon?.peerSeat).toBe('waiting');
    send.mockRestore();
  });

  it('SE04: « Quitter le salon » cliqué avant que la coupure ne se voie vaut quand même', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    net.cut(MAC, PC);
    net.clock.advance(200);
    await b.platform.handleIntent('salon:leave', null);
    await until(net, 'sorti', () => b.state().salon === null);
    net.restore(MAC, PC);
    await until(net, 'place libre', () => a.state().salon?.peerSeat === 'waiting');
    await settle(net, 2000);
    expect(b.state().salon).toBeNull();
  });
});

describe('SE03: quel ordinateur est à la mauvaise heure', () => {
  const YEAR = 365 * 86_400_000;
  const save = (count: number): SaveWrite => ({
    label: `Compteur ${String(count)}`,
    progress: 0.5,
    dataSchema: 1,
    gameVersion: '1.0.0',
    data: new TextEncoder().encode(JSON.stringify({ count })),
  });

  it('dernière sauvegarde venue d’une horloge en avance: personne n’est accusé', async () => {
    const net = new SimNetwork({ seed: 10 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    // Hier, l'horloge d'ici avançait d'un an; elle est juste aujourd'hui, et celle d'en face retarde.
    await a.saves.write(GAME_ID, save(1), { now: new Date(Date.now() + YEAR) });
    await a.platform.refreshSaveSummaries();
    const send = b.liaison.sendSave.bind(b.liaison);
    b.liaison.sendSave = (message) =>
      send(message.k === 'clock' ? { ...message, at: message.at + YEAR } : message);
    await together(net, a, b);
    expect(a.state().clocks).toMatchObject({ wrong: 'unknown' });
  });

  it('la date d’accord suit la partie, sauvegarde après sauvegarde, et sa reprise', async () => {
    const saves = new LocalSaves(await tempDir('A'));
    const agreed = await saves.write(GAME_ID, save(1), { clocks: 'agree' });
    expect(agreed.checkedAt).toBe(agreed.writtenAt);
    const next = await saves.write(GAME_ID, save(2), { now: new Date(Date.now() + YEAR) });
    expect(next.checkedAt).toBe(agreed.writtenAt);
    expect((await saves.restore(GAME_ID, agreed.sha256))?.checkedAt).toBe(agreed.writtenAt);
  });
});

describe('SF04: sortie forcée', () => {
  it('une sauvegarde en cours d’écriture n’est jamais coupée au milieu', async () => {
    const file = path.join(await tempDir('A'), 'sauvegarde.json');
    const size = 3_000_000;
    await writeFileSafe(file, '0'.repeat(size), { backup: false });
    const script = `
      const { writeFileSafe } = await import(process.argv[1]);
      process.stdout.write('prêt');
      for (let turn = 1; ; turn += 1)
        await writeFileSafe(process.argv[2], String(turn % 10).repeat(${String(size)}), { backup: false });`;
    const seen = new Set<string>();
    for (let round = 0; round < 12; round += 1) {
      const child = spawn(
        process.execPath,
        [
          '--experimental-strip-types',
          '--no-warnings',
          '--input-type=module',
          '-e',
          script,
          pathToFileURL(path.join(import.meta.dirname, '../../src/main/data/safe-write.ts')).href,
          file,
        ],
        { cwd: path.join(import.meta.dirname, '../..'), stdio: ['ignore', 'pipe', 'inherit'] },
      );
      await new Promise((resolve) => child.stdout.once('data', resolve));
      await pause(5 + round * 7);
      const ended = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGKILL');
      await ended;
      const text = await readFile(file, 'utf8');
      expect(text.length, String(round)).toBe(size);
      expect(new Set(text).size, String(round)).toBe(1);
      seen.add(text[0] ?? '');
    }
    // Des écritures ont bien eu lieu entre-temps.
    expect(seen.size).toBeGreaterThan(1);
  });
});
