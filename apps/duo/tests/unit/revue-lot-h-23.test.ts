// Vingt-troisième tranche du lot H: la cause d'un jeu abîmé, de la vraie bibliothèque jusqu'à la carte
// (FN01 à FN07, FP01 à FP08, VK05, VK07, VK08, VL03), 30 décembre 2026.
import { createHash } from 'node:crypto';
import type * as FsBase from 'node:fs';
import type * as Fs from 'node:fs/promises';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { createPackage } from '@duo/paquet';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameEntry } from '../../src/main/games/catalog';
import {
  createGameLibrary,
  type GameLibrary,
  type LibraryHost,
} from '../../src/main/games/library';
import type { UpdatesSnapshot } from '../../src/main/games/updater';
import type { Journal } from '../../src/main/journal';
import {
  bootMachine,
  openSalon,
  play,
  shutdown,
  tempDir,
  together,
  until,
  type Machine as Duo,
} from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

/** Pannes en cours, par opération et fin de chemin: code du système, et nombre de fois. */
const faults = new Map<string, { code: string; times: number }>();
function fail(operation: string, file: unknown): void {
  for (const [name, fault] of faults) {
    const names = [String(file), `${operation} ${path.basename(String(file))}`];
    if (!names.some((known) => known.endsWith(name)) || fault.times <= 0) continue;
    fault.times -= 1;
    throw Object.assign(new Error(`${fault.code}: panne d'essai`), { code: fault.code });
  }
}
vi.mock('node:fs', async (original) => {
  const real = await original<typeof FsBase>();
  const broken = <S extends FsBase.ReadStream | FsBase.WriteStream>(
    operation: string,
    file: unknown,
    stream: S,
  ): S => {
    try {
      fail(operation, file);
    } catch (error) {
      stream.destroy(error as Error);
    }
    return stream;
  };
  return {
    ...real,
    createWriteStream: (...args: Parameters<typeof real.createWriteStream>) =>
      broken('écrire', args[0], real.createWriteStream(...args)),
    createReadStream: (...args: Parameters<typeof real.createReadStream>) =>
      broken('lire', args[0], real.createReadStream(...args)),
  };
});
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    open: async (...args: Parameters<typeof real.open>) => {
      fail('open', args[0]);
      return real.open(...args);
    },
    readFile: (async (...args: Parameters<typeof real.readFile>) => {
      fail('readFile', args[0]);
      return real.readFile(...args);
    }) as typeof real.readFile,
  };
});

const FIXTURE = path.join(import.meta.dirname, '..', 'fixtures', 'jeux', 'essai-pont');
const KEY_FILE = path.join(
  import.meta.dirname,
  '../../../../packages/paquet/cle-test/duo-test.pem',
);
const KEY = { id: 'duo-test', publicKey: 'BykDvRBr0nsJcew7Ilc4Dc4KYzGIyXYyLlJPAqBQxfs=' };
const ID = 'essai-pont';
const NAME = 'Essai du pont';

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
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Ce que répond Internet, modifiable en cours d'essai. */
interface Net {
  up: boolean;
  /** Version au catalogue; `null`: ce jeu n'y est pas. */
  version: string | null;
  sdk: string;
  /** Contenu servi à la place du paquet, avec l'empreinte du catalogue accordée. */
  body: Buffer | null;
  status: number;
}

interface Bench {
  readonly library: GameLibrary;
  readonly net: Net;
  readonly dir: string;
  readonly told: string[];
  readonly log: string[];
  readonly searches: () => number;
  readonly downloads: () => number;
  readonly updates: () => UpdatesSnapshot | null;
  readonly shown: () => string[];
  /** États de la recherche publiés à l'écran. */
  readonly checks: string[];
}

const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });

const libraries: GameLibrary[] = [];
const duos: { net: SimNetwork; machines: Duo[] }[] = [];
afterEach(async () => {
  faults.clear();
  for (const library of libraries.splice(0)) library.stop();
  for (const { net, machines } of duos.splice(0))
    for (const machine of machines) await shutdown(net, machine);
});

async function bench(online: Partial<Net> = {}, host?: () => LibraryHost): Promise<Bench> {
  const games = path.join(await tempDir('A'), 'games');
  const net: Net = { up: true, version: '1.1.0', sdk: '1.0', body: null, status: 200, ...online };
  const told: string[] = [];
  const log: string[] = [];
  let searches = 0;
  let downloads = 0;
  let shown: readonly GameEntry[] = [];
  let updates: UpdatesSnapshot | null = null;
  const checks: string[] = [];
  const journal: Journal = {
    write: (_level, _scope, event) => {
      log.push(event);
    },
    flush: () => Promise.resolve(),
  };
  const own: LibraryHost = {
    gameVersion: () => shown[0]?.manifest.version ?? null,
    setGames: (list) => {
      shown = list;
      return Promise.resolve();
    },
    setUpdates: (snapshot) => {
      updates = snapshot;
      checks.push(snapshot.check.kind);
    },
    announceInstalled: ({ version }) => told.push(`installé ${version}`),
    announceRepaired: (_name, version) => told.push(`réparé ${version}`),
    announceUnreadable: () => told.push('abîmé'),
    mayReplaceGames: () => true,
    setInstalling: () => undefined,
    canUpdate: () => true,
    canRereadGames: () => true,
  };
  const library = createGameLibrary({
    roots: [{ source: 'installed', dir: games }],
    gamesDir: games,
    trustedKeys: [KEY],
    journal,
    delayMs: 5,
    patienceMs: 0,
    host: host ?? (() => own),
    online: {
      catalogueUrl: 'https://exemple.invalid/catalogue.json',
      allowUrl: () => true,
      retryDelaysMs: [],
      awaitingMs: 30,
      fetch: async (url) => {
        if (url.endsWith('.json')) searches += 1;
        else downloads += 1;
        if (!net.up) throw new Error('hors ligne');
        const bytes = net.body ?? (await readFile(archiveOf(net.version ?? '1.1.0')));
        if (url.endsWith('.duogame'))
          return new Response(new Uint8Array(bytes), { status: net.status });
        const game = {
          id: ID,
          version: net.version,
          manifeste: {
            nom: NAME,
            description: 'Essai.',
            mode: 'coop',
            duree: [1, 10],
            sdk: net.sdk,
          },
          taille: bytes.byteLength,
          url: `https://exemple.invalid/${ID}.duogame`,
          sha256: createHash('sha256').update(bytes).digest('hex'),
        };
        return new Response(
          JSON.stringify({ schema: 1, jeux: net.version === null ? [] : [game] }),
        );
      },
    },
  });
  libraries.push(library);
  return {
    library,
    net,
    dir: path.join(games, ID),
    told,
    log,
    searches: () => searches,
    downloads: () => downloads,
    updates: () => updates,
    checks,
    shown: () => shown.map((game) => game.manifest.version),
  };
}

/** Installé, puis abîmé, sans copie de secours: seul Internet, ou un fichier, le remet. */
async function spoil(duo: Bench, version = '1.1.0'): Promise<void> {
  await duo.library.importFile(archiveOf(version));
  await rm(path.join(duo.dir, `${version}.duogame`));
  await writeFile(path.join(duo.dir, version, 'jeu.js'), '');
  duo.told.length = 0;
  await duo.library.first(1000);
  duo.library.start();
}
const card = (duo: Bench) => duo.library.brokenDetails()[0];
const settled = (duo: Bench, cause: string | null): Promise<void> =>
  eventually(() => {
    expect(card(duo)).toMatchObject({ mending: false, cause });
  });

describe('une cause vraie par échec', () => {
  it('disque plein pendant le téléchargement: la place, pas Internet', async () => {
    const duo = await bench();
    faults.set(`écrire ${ID}-1.1.0.duogame.part`, { code: 'ENOSPC', times: 99 });
    await spoil(duo);
    await settled(duo, 'disk-full');
    expect(duo.updates()?.games.get(ID)).toMatchObject({ kind: 'failed', cause: 'install' });
  });

  for (const [title, online, cause] of [
    ['paquet mauvais', { body: Buffer.from('pas un paquet') }, 'refused'],
    ['Duo trop ancien', { sdk: '9.0' }, 'unsupported'],
    ['absent du catalogue', { version: null }, 'not-found'],
    ['plus ancien au catalogue', { version: '1.0.0' }, 'not-found'],
    ['adresse du paquet morte', { status: 404 }, 'download'],
  ] as const)
    it(title, async () => {
      const duo = await bench(online);
      await spoil(duo);
      await settled(duo, cause);
      expect(card(duo)?.name).toBe(NAME);
    });

  it('un échec de connexion n’efface pas ce qui empêche la réparation d’ici', async () => {
    const duo = await bench({ status: 404 });
    await duo.library.importFile(archiveOf('1.1.0'));
    await writeFile(path.join(duo.dir, '1.1.0', 'jeu.js'), '');
    faults.set('écrire jeu.js', { code: 'ENOSPC', times: 99 });
    await duo.library.first(1000);
    duo.library.start();
    await eventually(() => {
      expect(duo.downloads()).toBe(1);
    });
    await settled(duo, 'disk-full');
  });
});

describe('Internet promis: une recherche par minute, sans bruit, et seulement pour cela', () => {
  it('elle remet le jeu dès le retour, puis s’arrête', async () => {
    const duo = await bench({ up: false });
    await spoil(duo);
    await eventually(() => {
      expect(duo.searches()).toBeGreaterThan(5);
    });
    expect(card(duo)).toMatchObject({ mending: false, cause: 'no-copy' });
    // Chaque essai raté reste muet: ni journal, ni « vérification » à l'écran.
    expect(duo.log.filter((event) => event === 'awaiting-network')).toHaveLength(1);
    expect(duo.log).not.toContain('update-failed');
    duo.checks.length = 0;
    const known = duo.searches();
    await eventually(() => {
      expect(duo.searches()).toBeGreaterThan(known + 2);
    });
    expect(duo.checks).not.toContain('checking');
    duo.net.up = true;
    await eventually(() => {
      expect(duo.shown()).toEqual(['1.1.0']);
      expect(duo.library.brokenDetails()).toEqual([]);
    });
    await eventually(() => {
      expect(duo.log).toContain('awaiting-network-over');
    });
    const before = duo.searches();
    duo.net.up = false;
    await pause(300);
    expect(duo.searches()).toBe(before);
  });

  it('remis depuis un fichier: elle s’arrête aussi', async () => {
    const duo = await bench({ up: false });
    await spoil(duo);
    await eventually(() => {
      expect(duo.log).toContain('awaiting-network');
    });
    expect(await duo.library.importFile(archiveOf('1.1.0'))).toMatchObject({ ok: true });
    await pause(100);
    const before = duo.searches();
    await pause(300);
    expect(duo.searches()).toBe(before);
    expect(duo.log.filter((event) => event === 'awaiting-network-over')).toHaveLength(1);
    expect(duo.log).not.toContain('update-failed');
  });

  it('jeu sain et pas d’Internet: aucune recherche de plus', async () => {
    const duo = await bench({ up: false });
    await duo.library.importFile(archiveOf('1.1.0'));
    await duo.library.updater?.check();
    await pause(300);
    expect(duo.searches()).toBe(1);
  });
});

describe('FP01: remis d’ici, il se lance', () => {
  it('téléchargement raté, puis import sans Internet: plus d’échec affiché', async () => {
    const duo = await bench({ status: 404 });
    await spoil(duo);
    await eventually(() => {
      expect(duo.updates()?.games.get(ID)?.kind).toBe('failed');
    });
    duo.net.up = false;
    await duo.library.importFile(archiveOf('1.1.0'));
    expect(duo.shown()).toEqual(['1.1.0']);
    expect(duo.updates()?.games.has(ID)).toBe(false);
  });

  it('une mise à jour plus récente qui a échoué, elle, reste dite', async () => {
    const duo = await bench({ status: 404 });
    await duo.library.importFile(archiveOf('1.0.0'));
    await duo.library.updater?.check();
    await duo.library.importFile(archiveOf('1.0.0'));
    expect(duo.updates()?.games.get(ID)).toMatchObject({ kind: 'failed', version: '1.1.0' });
  });
});

describe('« Réessayer », du bouton au jeu réparé', () => {
  it('le disque s’est vidé: la réparation d’ici aboutit', async () => {
    const duo = await bench({ up: false });
    await duo.library.importFile(archiveOf('1.1.0'));
    await writeFile(path.join(duo.dir, '1.1.0', 'jeu.js'), '');
    faults.set('écrire jeu.js', { code: 'ENOSPC', times: 99 });
    await duo.library.first(1000);
    duo.library.start();
    await settled(duo, 'disk-full');
    faults.clear();
    duo.library.retry();
    expect(card(duo)?.mending).toBe(true);
    await eventually(() => {
      expect(duo.library.brokenDetails()).toEqual([]);
    });
    expect(duo.told).toContain('réparé 1.1.0');
  });
});

describe('paquets reçus', () => {
  it('VK07: refusé pour un jeu sain, il ne se retélécharge pas à chaque recherche', async () => {
    const duo = await bench({ body: Buffer.from('pas un paquet') });
    await duo.library.importFile(archiveOf('1.0.0'));
    for (let turn = 0; turn < 3; turn += 1) await duo.library.updater?.check();
    expect([duo.shown(), duo.downloads()]).toEqual([['1.0.0'], 1]);
    // « Réessayer » le redemande.
    await duo.library.updater?.retry();
    expect(duo.downloads()).toBe(2);
  });

  it('VK08: gardé, et tenu un instant à sa relecture: pas de second téléchargement', async () => {
    const duo = await bench();
    faults.set('écrire jeu.js', { code: 'ENOSPC', times: 1 });
    await duo.library.updater?.check();
    expect(duo.downloads()).toBe(1);
    faults.set(`lire ${ID}-1.1.0.duogame`, { code: 'EBUSY', times: 6 });
    await duo.library.updater?.check();
    expect([duo.shown(), duo.downloads()]).toEqual([['1.1.0'], 1]);
  });

  it('VK05: neuve tenue juste après sa pose: annoncée, et l’ancienne effacée, une fois montrée', async () => {
    const duo = await bench();
    await duo.library.importFile(archiveOf('1.0.0'));
    duo.library.start();
    faults.set(path.join('1.1.0', 'duo-game.json'), { code: 'EBUSY', times: 3 });
    await duo.library.updater?.check();
    expect(duo.shown()).toEqual(['1.0.0']);
    expect(duo.told).toEqual([]);
    expect(duo.updates()?.games.get(ID)).toBeUndefined();
    await eventually(() => {
      expect([duo.shown(), duo.told]).toEqual([['1.1.0'], ['installé 1.1.0']]);
    });
    await eventually(async () => {
      expect(await readdir(duo.dir)).not.toContain('1.0.0');
    });
  });
});

describe('l’invité, et le salon', () => {
  async function pair(online: Partial<Net> = {}): Promise<{
    net: SimNetwork;
    a: Duo;
    b: Duo;
    duo: Bench;
  }> {
    const net = new SimNetwork({ seed: 9 });
    let library: GameLibrary | null = null;
    const wired = {
      brokenGames: () => library?.brokenDetails() ?? [],
      missingGame: (id: string) =>
        library?.missing(id) ?? { reading: false, name: null, unavailable: false },
      recheckGames: () => library?.recheck(),
    };
    const a = await bootMachine(net, 'Camille', await tempDir('A'), {});
    const b = await bootMachine(net, 'Sacha', await tempDir('B'), { deps: wired });
    duos.push({ net, machines: [a, b] });
    const duo = await bench(online, () => b.platform);
    library = duo.library;
    await together(net, a, b);
    return { net, a, b, duo };
  }
  /** Camille a le jeu, et ouvre un salon. */
  async function invite(net: SimNetwork, a: Duo, b: Duo): Promise<void> {
    const other = await bench({}, () => a.platform);
    await other.library.importFile(archiveOf('1.1.0'));
    await a.platform.handleIntent('salon:open', { gameId: ID });
    await until(net, 'invitation', () => {
      const { invitation, blockedInvitation } = b.state();
      return invitation !== null || (blockedInvitation ?? null) !== null;
    });
  }
  const reason = (b: Duo): string | undefined => b.state().blockedInvitation?.reason;

  it('en lecture, absent, introuvable, puis là', async () => {
    const { net, a, b, duo } = await pair({ up: false });
    await mkdir(duo.dir, { recursive: true });
    await writeFile(
      path.join(duo.dir, 'current.json'),
      '{"schema":1,"version":"1.1.0","sha256":null}',
    );
    faults.set(path.join(duo.dir, 'current.json'), { code: 'EBUSY', times: 99 });
    await duo.library.first(1000);
    await invite(net, a, b);
    expect(reason(b)).toBe('reading');
    faults.clear();
    await rm(duo.dir, { recursive: true });
    await duo.library.first(1000);
    expect(reason(b)).toBe('absent');
    duo.net.up = true;
    duo.net.version = null;
    await duo.library.updater?.check();
    expect(reason(b)).toBe('unavailable');
    duo.net.version = '1.1.0';
    await duo.library.updater?.check();
    expect(b.state()).toMatchObject({ blockedInvitation: null, invitation: { game: { id: ID } } });
  });

  it('VL03: abîmé pendant le salon, il se ferme chez les deux, et la réparation passe', async () => {
    const { net, a, b, duo } = await pair({ up: false });
    await duo.library.importFile(archiveOf('1.1.0'));
    duo.library.start();
    await invite(net, a, b);
    await b.platform.handleIntent('salon:join', null);
    await until(net, 'au salon', () => a.state().salon?.peerSeat === 'joined');
    await writeFile(path.join(duo.dir, '1.1.0', 'jeu.js'), '');
    // Comme après un plantage du jeu.
    duo.library.recheck();
    await until(net, 'sorti', () => a.state().salon?.peerSeat !== 'joined');
    await eventually(() => {
      expect(b.state().games.map(({ id }) => id)).toEqual([ID]);
      expect(b.state().toasts.map(({ kind }) => kind)).toContain('game-repaired');
    });
  });

  it('FP08: un fichier plus ancien que le jeu abîmé est refusé pour ce qu’il est', async () => {
    const { b, duo } = await pair({ up: false });
    const importing = vi.fn(() => duo.library.importFile(archiveOf('1.0.0')));
    (b.platform as unknown as { deps: { installFromFile: unknown } }).deps.installFromFile =
      importing;
    await spoil(duo);
    await settled(duo, 'no-copy');
    await b.platform.handleIntent('library:install-file', null);
    expect(b.state().toasts.at(-1)).toMatchObject({ kind: 'install-older', version: '1.1.0' });
  });

  it('FP05: un jeu qui plante se fait relire', async () => {
    const recheckGames = vi.fn();
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'), { deps: { recheckGames } });
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    duos.push({ net, machines: [a, b] });
    await together(net, a, b);
    await openSalon(net, a, b);
    await play(net, a, b);
    expect(recheckGames).not.toHaveBeenCalled();
    a.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
    expect(recheckGames).toHaveBeenCalledOnce();
  });
});
