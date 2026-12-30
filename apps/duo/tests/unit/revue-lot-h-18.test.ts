// Dix-huitième tranche du lot H: constats SG01 à SG06, SF02, SF04, SC02, SH04 et SH05 de la relecture
// du 29 décembre 2026, 22 h 55.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import type * as Fs from 'node:fs/promises';
import {
  chmod,
  cp,
  mkdir,
  open,
  readFile,
  readdir,
  rm,
  stat,
  truncate,
  utimes,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { createPackage } from '@duo/paquet';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as v from 'valibot';
import { pruneCrashDumps } from '../../src/main/crash-dumps';
import { hasAbandonedWork, watchedReads } from '../../src/main/data/safe-write';
import { SaveMessageSchema } from '../../src/main/data/save-wire';
import { scanGames, type Catalog } from '../../src/main/games/catalog';
import { GameInstaller, type InstallOutcome } from '../../src/main/games/installer';
import { readReleaseNotes } from '../../src/main/games/release-notes';
import { GameShelf } from '../../src/main/games/shelf';
import { GameUpdater } from '../../src/main/games/updater';
import type { Journal } from '../../src/main/journal';
import { serveFile } from '../../src/main/protocols';
import { StartupSign } from '../../src/main/startup';
import {
  GAME_ID,
  bootMachine,
  settle,
  shutdown,
  tempDir,
  together,
  until,
} from './aides-plateforme';

vi.mock('electron', () => ({ protocol: {} }));

/** Fichiers et dossiers qu'un autre programme tient, comme l'antivirus de Windows, jusqu'à une heure. */
const held = new Map<string, number>();
/** Le disque est plein: contrairement à un fichier tenu, cela échoue tout de suite. */
let full = false;
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof Fs>();
  const guard = (operation: string, file: unknown): void => {
    for (const [name, end] of held)
      if (`${operation} ${String(file)}`.endsWith(name) && performance.now() < end)
        throw Object.assign(new Error('EBUSY: tenu'), { code: 'EBUSY' });
  };
  return {
    ...real,
    rm: async (...args: Parameters<typeof real.rm>) => {
      guard('rm', args[0]);
      await real.rm(...args);
    },
    rename: async (from: string, to: string) => {
      guard('rename', to);
      if (full && to.endsWith('current.json'))
        throw Object.assign(new Error('ENOSPC: plein'), { code: 'ENOSPC' });
      await real.rename(from, to);
    },
  };
});

const pipes: string[] = [];
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
afterEach(async () => {
  held.clear();
  full = false;
  vi.useRealTimers();
  for (const pipe of pipes.splice(0)) {
    const handle = await open(pipe, 'r+');
    await pause(20);
    await handle.close();
  }
});

const lines: string[] = [];
const journal: Journal = {
  write: (_level, _module, event) => {
    lines.push(event);
  },
  flush: () => Promise.resolve(),
};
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
  readonly dir: string;
  readonly installer: GameInstaller;
  readonly shelf: GameShelf;
  readonly updater: GameUpdater;
  readonly shown: () => string[];
  readonly told: string[];
  readonly asked: string[];
  readonly served: (version: string) => string;
  import(version: string): Promise<InstallOutcome>;
}

/** Duo autour d'un jeu, branché comme dans `index.ts`; en ligne, le catalogue propose `online`. */
async function machine(online = '1.1.0'): Promise<Machine> {
  const games = path.join(await tempDir('A'), 'games');
  let shown: Catalog = { games: [], problems: [], held: [] };
  const told: string[] = [];
  const asked: string[] = [];
  const bytes = await readFile(archiveOf(online));
  const effectiveVersion = (): string | null => shown.games[0]?.manifest.version ?? null;
  const installer: GameInstaller = new GameInstaller({
    gamesDir: games,
    trustedKeys: [KEY],
    effectiveVersion,
    isBroken: (id) => shelf.isBroken(id),
    journal,
  });
  const shelf: GameShelf = new GameShelf({
    scan: () => scanGames([{ source: 'installed', dir: games }], 0),
    show: (catalog) => {
      shown = catalog;
      return Promise.resolve();
    },
    idle: () => true,
    repair: async (id) => (await installer.repair(id))?.ok === true,
    repaired: ({ manifest }) => {
      told.push(`réparé ${manifest.version}`);
      void updater.checkAnew();
    },
    broken: () => {
      told.push('abîmé');
      void updater.checkAnew();
    },
    journal,
    delayMs: 5,
  });
  const entry = {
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
    url: `https://exemple.invalid/${ID}-${online}.duogame`,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  const updater: GameUpdater = new GameUpdater({
    catalogueUrl: 'https://exemple.invalid/catalogue.json',
    fetch: (url) => {
      if (url.endsWith('.duogame')) asked.push(url);
      return Promise.resolve(
        new Response(
          url.endsWith('.json')
            ? JSON.stringify({ schema: 1, jeux: [entry] })
            : new Uint8Array(bytes),
        ),
      );
    },
    incomingDir: path.join(games, '.incoming'),
    install: (request) => installer.install(request),
    effectiveVersion,
    isIdle: () => true,
    allowUrl: () => true,
    isHeld: (id) => shelf.isHeld(id),
    isBroken: (id) => shelf.isBroken(id),
    onPresent: (id, version) => shelf.present(id, version),
    onInstalled: () => shelf.refresh(),
    journal,
    retryDelaysMs: [],
  });
  return {
    dir: path.join(games, ID),
    installer,
    shelf,
    updater,
    told,
    asked,
    shown: () => shown.games.map((game) => game.manifest.version),
    served: (version) => path.join(games, ID, version),
    import: async (version) => {
      const outcome = await installer.install({
        archive: archiveOf(version),
        move: false,
        again: true,
      });
      if (outcome.ok) await shelf.refresh();
      return outcome;
    },
  };
}
const FOREVER = Number.POSITIVE_INFINITY;

describe('SG01: ancienne version tenue', () => {
  it('mise à jour réussie: la bibliothèque passe à la version neuve, le ménage attend', async () => {
    const duo = await machine();
    await duo.import('1.0.0');
    held.set(`rm ${duo.served('1.0.0')}`, FOREVER);
    lines.length = 0;
    expect(await duo.updater.check()).toEqual({ kind: 'done', installed: 1 });
    expect(duo.shown()).toEqual(['1.1.0']);
    expect(lines).toContain('old-files-kept');
    expect((await readdir(duo.dir)).sort()).toEqual([
      '1.0.0',
      '1.1.0',
      '1.1.0.duogame',
      'current.json',
    ]);
    await duo.updater.check();
    expect(duo.asked).toHaveLength(1);
  });

  it('dossier écarté tenu après une réparation: réparé quand même, et encore la fois suivante', async () => {
    const duo = await machine();
    await duo.import('1.1.0');
    held.set(`rm ${duo.served('1.1.0.ancien.tmp')}`, FOREVER);
    for (let turn = 1; turn <= 2; turn += 1) {
      await writeFile(path.join(duo.served('1.1.0'), 'duo-game.json'), '');
      await duo.shelf.refresh();
      expect(await duo.installer.repair(ID), String(turn)).toMatchObject({ ok: true });
      await duo.shelf.refresh();
      expect([duo.shown(), duo.shelf.isBroken(ID)]).toEqual([['1.1.0'], false]);
    }
  });

  it('version annoncée différente de celle montrée: la bibliothèque se relit', async () => {
    const duo = await machine();
    await duo.import('1.0.0');
    // Installé, sans que la bibliothèque l'ait su.
    await duo.installer.install({ archive: archiveOf('1.1.0'), move: false });
    expect(duo.shown()).toEqual(['1.0.0']);
    await duo.updater.check();
    expect(duo.shown()).toEqual(['1.1.0']);
  });
});

describe('SG02: un fichier du jeu, autre que sa page', () => {
  for (const [name, spoil] of [
    ['script vidé', (file: string) => writeFile(file, '')],
    ['script tronqué', (file: string) => truncate(file, 100)],
    ['script absent', (file: string) => rm(file)],
  ] as const)
    it(`${name}: réparé depuis l’archive, sans réseau`, async () => {
      const duo = await machine();
      await duo.import('1.1.0');
      const script = path.join(duo.served('1.1.0'), 'jeu.js');
      const whole = await readFile(script, 'utf8');
      await spoil(script);
      await duo.shelf.refresh();
      expect(duo.shelf.isBroken(ID)).toBe(true);
      duo.shelf.start();
      await vi.waitFor(() => {
        expect(duo.told).toEqual(['réparé 1.1.0']);
      });
      expect(await readFile(script, 'utf8')).toBe(whole);
      expect([duo.shown(), duo.asked]).toEqual([['1.1.0'], []]);
      duo.shelf.stop();
      duo.updater.stop();
    });

  it('liste vidée par la même coupure: abîmé; absente (Duo plus ancien): rien à en dire', async () => {
    const duo = await machine();
    await duo.import('1.1.0');
    const list = path.join(duo.served('1.1.0'), 'duo-files.json');
    await writeFile(list, '');
    await duo.shelf.refresh();
    expect(duo.shelf.isBroken(ID)).toBe(true);
    await rm(list);
    await duo.shelf.refresh();
    expect([duo.shelf.isBroken(ID), duo.shown()]).toEqual([false, ['1.1.0']]);
  });

  it('même version réimportée: saine, rien à installer; changée sans changer de taille, réparée', async () => {
    const duo = await machine();
    await duo.import('1.1.0');
    expect(await duo.import('1.1.0')).toMatchObject({ ok: false, reason: 'not-newer' });
    const script = path.join(duo.served('1.1.0'), 'jeu.js');
    const whole = await readFile(script);
    await writeFile(script, Buffer.alloc(whole.byteLength));
    expect(await duo.import('1.1.0')).toMatchObject({ ok: true, previous: '1.1.0' });
    expect((await readFile(script)).equals(whole)).toBe(true);
  });
});

describe('SG03, SG05 et suite de SF02: réparation en ligne', () => {
  /** Abîmé, et sans archive locale: seul le réseau peut le réparer. */
  async function alone(): Promise<Machine> {
    const duo = await machine();
    await duo.import('1.1.0');
    await rm(path.join(duo.dir, '1.1.0.duogame'));
    await writeFile(path.join(duo.served('1.1.0'), 'jeu.js'), '');
    await duo.shelf.refresh();
    return duo;
  }

  it('échec passager: le paquet reçu resservira, sans relancer Duo ni le retélécharger', async () => {
    const duo = await alone();
    full = true;
    duo.shelf.start();
    await vi.waitFor(
      () => {
        expect(duo.updater.snapshot().games.get(ID)).toMatchObject({ kind: 'failed' });
      },
      { timeout: 4000 },
    );
    full = false;
    await duo.updater.retry();
    expect([duo.shown(), duo.shelf.isBroken(ID)]).toEqual([['1.1.0'], false]);
    expect(duo.asked).toHaveLength(1);
    expect(await readdir(path.join(duo.dir, '..', '.incoming'))).toEqual([]);
    duo.shelf.stop();
    duo.updater.stop();
  });

  it('l’antivirus reprend le fichier après chaque pose: un seul téléchargement, et jamais « réparé »', async () => {
    const duo = await machine();
    await duo.import('1.1.0');
    await writeFile(path.join(duo.served('1.1.0'), 'jeu.js'), '');
    const install = duo.installer.install.bind(duo.installer);
    vi.spyOn(duo.installer, 'install').mockImplementation(async (request) => {
      const outcome = await install(request);
      await rm(path.join(duo.served('1.1.0'), 'jeu.js'), { force: true });
      return outcome;
    });
    await duo.shelf.refresh();
    duo.shelf.start();
    await vi.waitFor(() => {
      expect([duo.told, duo.asked.length]).toEqual([['abîmé'], 1]);
    });
    await vi.waitFor(() => {
      expect(duo.updater.snapshot().games.get(ID)).toMatchObject({ kind: 'failed' });
    });
    for (let turn = 0; turn < 3; turn += 1) await duo.updater.check();
    expect([duo.told, duo.asked.length]).toEqual([['abîmé'], 1]);
    // « Réessayer » reste proposé tant que le jeu manque.
    expect(duo.updater.snapshot().games.get(ID)).toMatchObject({ kind: 'failed' });
    duo.shelf.stop();
    duo.updater.stop();
  });

  it('sain, puis repris par l’antivirus juste après sa mise à jour: réparé sans relancer Duo', async () => {
    const duo = await machine();
    await duo.import('1.0.0');
    duo.shelf.start();
    const install = duo.installer.install.bind(duo.installer);
    vi.spyOn(duo.installer, 'install').mockImplementationOnce(async (request) => {
      const outcome = await install(request);
      await rm(path.join(duo.served('1.1.0'), 'jeu.js'));
      return outcome;
    });
    await duo.updater.check();
    await vi.waitFor(() => {
      expect([duo.told, duo.shown()]).toEqual([['réparé 1.1.0'], ['1.1.0']]);
    });
    expect(duo.asked).toHaveLength(1);
    duo.shelf.stop();
    duo.updater.stop();
  });

  it('recherche lancée avant la réparation locale: rien ne se télécharge, rien n’est dit abîmé', async () => {
    const duo = await machine();
    await duo.import('1.1.0');
    await writeFile(path.join(duo.served('1.1.0'), 'jeu.js'), '');
    await duo.shelf.refresh();
    const search = duo.updater.check();
    duo.shelf.start();
    await search;
    await vi.waitFor(() => {
      expect(duo.told).toEqual(['réparé 1.1.0']);
    });
    await duo.updater.checkAnew();
    expect(duo.asked).toEqual([]);
    duo.shelf.stop();
    duo.updater.stop();
  });

  it('réparé en 1.0.0, une version plus récente l’attendait en ligne: elle s’installe ensuite', async () => {
    const duo = await machine('1.1.0');
    await duo.import('1.0.0');
    await writeFile(path.join(duo.served('1.0.0'), 'jeu.js'), '');
    await duo.shelf.refresh();
    duo.shelf.start();
    await duo.updater.check();
    await vi.waitFor(() => {
      expect(duo.shown()).toEqual(['1.1.0']);
    });
    expect(duo.told).toEqual(['réparé 1.0.0']);
    duo.shelf.stop();
    duo.updater.stop();
  });
});

describe('import d’un fichier', () => {
  it('en lecture seule: la copie gardée, elle, se réécrit', async () => {
    const duo = await machine();
    const file = path.join(await tempDir('cle-usb'), 'jeu.duogame');
    await cp(archiveOf('1.1.0'), file);
    await chmod(file, 0o444);
    expect(await duo.installer.install({ archive: file, move: false })).toMatchObject({ ok: true });
    const { mode } = await stat(path.join(duo.dir, '1.1.0.duogame'));
    expect(mode & 0o200).toBe(0o200);
  });
});

describe('SG04: renommages tenus un instant', () => {
  for (const name of ['1.1.0', '1.1.0.ancien.tmp', '1.1.0.duogame', 'current.json'])
    it(`${name}: l’installation patiente et aboutit`, async () => {
      const duo = await machine();
      await duo.import('1.1.0');
      if (name === '1.1.0.duogame') await rm(path.join(duo.dir, name));
      await writeFile(path.join(duo.served('1.1.0'), 'jeu.js'), '');
      await duo.shelf.refresh();
      held.set(`rename ${duo.served(name)}`, performance.now() + 1500);
      expect(
        await duo.installer.install({
          archive: await copyOf(archiveOf('1.1.0')),
          move: true,
        }),
      ).toMatchObject({ ok: true });
      await duo.shelf.refresh();
      expect(duo.shelf.isBroken(ID)).toBe(false);
    });

  async function copyOf(file: string): Promise<string> {
    const copy = path.join(await tempDir('recu'), 'paquet.duogame');
    await cp(file, copy);
    return copy;
  }
});

describe('SF04, SG06 et SC02: fermeture et attente', () => {
  it.skipIf(process.platform === 'win32')(
    'image du jeu et notes de version muettes: la sortie le sait',
    async () => {
      const dir = await tempDir('muet');
      const image = path.join(dir, 'image.png');
      await writeFile(image, 'image');
      await mkdir(path.join(dir, 'donnees'));
      const request = new Request('https://exemple.invalid/');
      const whole = await serveFile(image, request, '');
      expect(await whole.text()).toBe('image');
      const range = await serveFile(
        image,
        new Request(request, { headers: { range: 'bytes=1-3' } }),
        '',
      );
      expect(await range.text()).toBe('mag');
      expect(hasAbandonedWork()).toBe(false);
      for (const [name, read] of [
        [path.join('donnees', 'notes-de-version.json'), () => readReleaseNotes(dir)],
        ['image.png', async () => (await import('node:stream/consumers')).text(stream())],
      ] as const) {
        const file = path.join(dir, name);
        await rm(file, { force: true });
        execFileSync('mkfifo', [file]);
        const work = read();
        await pause(2200);
        expect(hasAbandonedWork(), name).toBe(true);
        const handle = await open(file, 'r+');
        await pause(20);
        await handle.close();
        await work;
        await pause(5);
        expect(hasAbandonedWork(), name).toBe(false);
      }

      function stream(): NodeJS.ReadableStream {
        return createReadStream(image, { end: 4, fs: watchedReads });
      }
    },
  );

  it('un rapport tenu ne retient pas le ménage des autres', async () => {
    const dir = await tempDir('rapports');
    const old = new Date(Date.now() - 40 * 86_400_000);
    for (const name of ['a.dmp', 'b.dmp']) {
      await writeFile(path.join(dir, name), 'x');
      await utimes(path.join(dir, name), old, old);
    }
    held.set(`rm ${path.join(dir, 'a.dmp')}`, FOREVER);
    expect(await pruneCrashDumps(dir)).toBe(1);
    expect(await readdir(dir)).toEqual(['a.dmp']);
  });

  it('Mac, icône cliquée: la petite fenêtre fermée revient, et ne vient jamais d’avance', () => {
    vi.useFakeTimers();
    let visible = false;
    const wait = vi.fn(() => {
      visible = true;
      return Object.assign(() => undefined, { visible: () => visible });
    });
    const sign = new StartupSign(wait);
    // `activate` vient aussi au premier lancement.
    sign.showAgain();
    expect(wait).not.toHaveBeenCalled();
    vi.advanceTimersByTime(3000);
    expect(wait).toHaveBeenCalledTimes(1);
    visible = false;
    sign.showAgain();
    expect(wait).toHaveBeenCalledTimes(2);
    sign.end();
    sign.showAgain();
    expect(wait).toHaveBeenCalledTimes(2);
  });
});

describe('SH04 et SH05: entre les deux ordinateurs', () => {
  it('« Rejoindre » cliqué juste avant que la coupure ne se voie: l’oubli est dit', async () => {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    await together(net, a, b);
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'invitation', () => b.state().invitation !== null);
    net.cut('192.168.1.10', '192.168.1.20');
    net.clock.advance(100);
    await b.platform.handleIntent('salon:join', null);
    await until(net, 'avis', () => b.state().toasts.some(({ kind }) => kind === 'join-late'));
    net.restore('192.168.1.10', '192.168.1.20');
    await settle(net, 3000);
    for (const one of [a, b]) await shutdown(net, one);
  });

  it('une heure impossible ne passe pas; une horloge fausse, si', () => {
    const passes = (at: number): boolean => v.is(SaveMessageSchema, { k: 'clock', at });
    expect([Number.MAX_SAFE_INTEGER, 8.64e15, Date.UTC(10_000, 0), -1e15].map(passes)).toEqual([
      false,
      false,
      false,
      false,
    ]);
    expect([Date.now(), Date.UTC(1980, 0), Date.UTC(2099, 0), 0].map(passes)).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });
});
