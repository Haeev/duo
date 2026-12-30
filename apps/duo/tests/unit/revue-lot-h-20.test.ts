// Vingtième tranche du lot H: constats IT01 à IT07 et IU01 à IU08 de la relecture du 30 décembre 2026,
// 1 h 25. Le branchement éprouvé est celui de Duo (`games/library.ts`), pas une copie.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import type * as FsBase from 'node:fs';
import type * as Fs from 'node:fs/promises';
import { cp, open, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createPackage } from '@duo/paquet';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameEntry } from '../../src/main/games/catalog';
import { createGameLibrary, type GameLibrary } from '../../src/main/games/library';
import type { UpdatesSnapshot } from '../../src/main/games/updater';
import type { Journal } from '../../src/main/journal';
import { serveFile } from '../../src/main/protocols';
import { listenEarly } from '../../src/main/startup';
import {
  GAME_ID,
  bootMachine,
  openSalon,
  play,
  shutdown,
  tempDir,
  together,
  until,
} from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });
vi.mock('electron', () => ({ protocol: {} }));

/** Pannes en cours, par opération: code du système, et heure de la fin. */
const faults = new Map<string, { code: string; until: number; times?: number }>();
/** Tube nommé qui se fait passer pour un vrai fichier, celui-là. */
const sameSizeAs = new Map<string, string>();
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
      return real.stat(sameSizeAs.get(file) ?? file);
    }) as typeof real.stat,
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
const FOREVER = Number.POSITIVE_INFINITY;
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
const libraries: GameLibrary[] = [];
afterEach(() => {
  faults.clear();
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
  /** Partie ou décompte en cours. */
  busy: boolean;
}

/** Duo autour de ses jeux; en ligne, le catalogue propose `online` (`null`: pas d'Internet). */
async function machine(online: string | null = null, dir?: string): Promise<Machine> {
  const games = dir ?? path.join(await tempDir('A'), 'games');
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
    patienceMs: 0,
    host: () => ({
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
      mayReplaceGames: () => !made.busy,
      setInstalling: () => undefined,
      canUpdate: () => true,
      canRereadGames: () => true,
    }),
    online: {
      catalogueUrl: 'https://exemple.invalid/catalogue.json',
      fetch: (url) => {
        if (online === null) return Promise.reject(new Error('hors ligne'));
        if (url.endsWith('.duogame')) asked.push(url);
        return Promise.resolve(
          new Response(url.endsWith('.json') ? JSON.stringify(catalogue) : new Uint8Array(bytes)),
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
  };
  return made;
}
const script = (duo: Machine, version = '1.1.0'): string => path.join(duo.dir, version, 'jeu.js');
const incoming = (duo: Machine): Promise<string[]> =>
  readdir(path.join(duo.dir, '..', '.incoming')).catch(() => []);

describe('IT01 et IU01: une panne du disque n’accuse pas le paquet', () => {
  for (const [name, fault] of [
    ['écriture d’un fichier extrait', () => 'jeu.js'],
    [
      'ouverture de l’archive',
      ({ dir }: Machine) => `stat ${path.join(dir, '..', '.incoming', `${ID}-1.1.0.duogame`)}`,
    ],
  ] as const)
    for (const code of ['ENOSPC', 'EBUSY'])
      it(`${code}, ${name}: le paquet reçu est gardé, puis repris sans se retélécharger`, async () => {
        const duo = await machine('1.1.0');
        faults.set(fault(duo), { code, until: FOREVER });
        await duo.library.updater?.check();
        expect([duo.update(), duo.shown(), duo.asked.length]).toEqual(['failed', [], 1]);
        expect(await incoming(duo)).toHaveLength(1);
        expect(duo.library.causeOf(ID)).toBe(code === 'ENOSPC' ? 'disk-full' : 'locked');
        faults.clear();
        // Sans « Réessayer »: la recherche suivante suffit.
        await duo.library.updater?.check();
        expect([duo.shown(), duo.asked.length]).toEqual([['1.1.0'], 1]);
        expect(await incoming(duo)).toEqual([]);
      });

  it('tenu un instant: l’installation patiente et aboutit du premier coup', async () => {
    const duo = await machine('1.1.0');
    faults.set('jeu.js', { code: 'EBUSY', until: performance.now() + 600 });
    await duo.library.updater?.check();
    expect(duo.told).toEqual(['installé 1.1.0']);
  });

  it('import, disque plein: jamais « fichier invalide »', async () => {
    const duo = await machine();
    faults.set('jeu.js', { code: 'ENOSPC', until: FOREVER });
    expect(await duo.library.importFile(archiveOf('1.1.0'))).toMatchObject({
      ok: false,
      reason: 'io',
      cause: 'disk-full',
    });
  });
});

describe('SG01, reste 1: rien n’efface le jeu qui marche avant que le neuf soit relu sain', () => {
  it('la neuve reprise par l’antivirus: l’ancienne reste, et part une fois la neuve réparée', async () => {
    const duo = await machine();
    await duo.library.importFile(archiveOf('1.0.0'));
    // L'antivirus vide le script de la version neuve dès sa pose, puis finit par lâcher.
    let greedy = true;
    const watcher = setInterval(() => {
      if (greedy) void rm(script(duo), { force: true });
    }, 1);
    await vi.waitFor(async () => {
      await duo.library.importFile(archiveOf('1.1.0'));
      expect(duo.library.brokenGames()).toHaveLength(1);
    });
    expect(await readdir(duo.dir)).toEqual(expect.arrayContaining(['1.0.0', '1.0.0.duogame']));
    greedy = false;
    clearInterval(watcher);
    duo.library.start();
    await vi.waitFor(() => {
      expect(duo.told).toContain('réparé 1.1.0');
    });
    await vi.waitFor(async () => {
      expect((await readdir(duo.dir)).sort()).toEqual(['1.1.0', '1.1.0.duogame', 'current.json']);
    });
  });
});

describe('IT03 et IU03: réparation locale, sans Internet', () => {
  it('disque plein pendant trois essais: abîmé, puis « Réessayer » répare d’ici', async () => {
    const duo = await machine();
    await duo.library.importFile(archiveOf('1.1.0'));
    await writeFile(script(duo), '');
    faults.set('duo-files.json.tmp', { code: 'ENOSPC', until: FOREVER });
    await duo.library.first(1000);
    duo.library.start();
    await vi.waitFor(() => {
      expect(duo.told).toEqual(['abîmé']);
    });
    expect(duo.library.brokenGames()).toEqual([{ id: ID, mending: false }]);
    expect(duo.library.causeOf(ID)).toBe('disk-full');
    faults.clear();
    duo.library.retry();
    await vi.waitFor(() => {
      expect([duo.told, duo.shown()]).toEqual([['abîmé', 'réparé 1.1.0'], ['1.1.0']]);
    });
    expect(duo.library.brokenGames()).toEqual([]);
  });

  it('deux échecs, puis la place revient: réparé sans rien demander ni annoncer', async () => {
    const duo = await machine();
    await duo.library.importFile(archiveOf('1.1.0'));
    await writeFile(script(duo), '');
    faults.set('duo-files.json.tmp', { code: 'ENOSPC', until: FOREVER, times: 2 });
    await duo.library.first(1000);
    duo.library.start();
    await vi.waitFor(() => {
      expect(duo.told).toEqual(['réparé 1.1.0']);
    });
  });

  it('archive tenue un instant: la réparation patiente, sans rien annoncer', async () => {
    const duo = await machine();
    await duo.library.importFile(archiveOf('1.1.0'));
    await writeFile(script(duo), '');
    faults.set('open ' + path.join(duo.dir, '1.1.0.duogame'), {
      code: 'EBUSY',
      until: performance.now() + 700,
    });
    await duo.library.first(1000);
    duo.library.start();
    await vi.waitFor(
      () => {
        expect(duo.told).toEqual(['réparé 1.1.0']);
      },
      { timeout: 6000 },
    );
  });

  it('réimporté à la main, aussitôt repris: l’avis se redit', async () => {
    const duo = await machine();
    await duo.library.importFile(archiveOf('1.1.0'));
    await rm(script(duo));
    await rm(path.join(duo.dir, '1.1.0.duogame'));
    await duo.library.first(1000);
    duo.library.start();
    await vi.waitFor(() => {
      expect(duo.told).toEqual(['abîmé']);
    });
    const watcher = setInterval(() => void rm(script(duo), { force: true }), 1);
    await vi.waitFor(async () => {
      expect(await duo.library.importFile(archiveOf('1.1.0'))).toBeNull();
    });
    await vi.waitFor(
      () => {
        expect(duo.told.filter((line) => line === 'abîmé').length).toBeGreaterThan(1);
      },
      { timeout: 6000 },
    );
    clearInterval(watcher);
  });
});

describe('IT04 et IU04: ni partie pendant une installation, ni l’inverse', () => {
  it('une partie se joue: rien ne s’installe, et le paquet reste pour après', async () => {
    const duo = await machine('1.1.0');
    duo.busy = true;
    expect(await duo.library.importFile(archiveOf('1.1.0'))).toEqual({ ok: false, reason: 'busy' });
    expect(await duo.library.updater?.check()).toEqual({ kind: 'deferred' });
    expect(await incoming(duo)).toHaveLength(1);
    duo.busy = false;
    await duo.library.updater?.check();
    expect([duo.shown(), duo.asked.length]).toEqual([['1.1.0'], 1]);
  });

  it('le jeu s’installe: « C’est parti » se retire, et personne ne lance', async () => {
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    await together(net, a, b);
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'prêt', () => a.state().salon?.saveSyncing === false);
    await a.platform.handleIntent('salon:ready', { ready: true });
    a.platform.setInstalling(GAME_ID, '1.0.0', true);
    expect(a.state().salon?.selfReady).toBe(false);
    expect(await a.platform.handleIntent('salon:ready', { ready: true })).toMatchObject({
      ok: false,
    });
    await until(net, 'invitation', () => b.state().invitation !== null);
    b.platform.setInstalling(GAME_ID, '1.0.0', true);
    expect(b.state().invitation?.game.update).toMatchObject({ kind: 'installing' });
    expect(await b.platform.handleIntent('salon:join', null)).toMatchObject({ ok: false });
    for (const one of [a, b]) one.platform.setInstalling(GAME_ID, '1.0.0', false);
    await a.platform.handleIntent('salon:close', null);
    await until(net, 'fermé', () => b.state().invitation === null);
    await openSalon(net, a, b);
    expect(a.platform.mayReplaceGames()).toBe(true);
    await play(net, a, b);
    expect([a, b].map((one) => one.platform.mayReplaceGames())).toEqual([false, false]);
    for (const one of [a, b]) await shutdown(net, one);
  });
});

describe('IT05: jeu installé par Duo 0.4.0, sans liste', () => {
  it('sa liste signée se refait depuis l’archive: abîmé, il se voit et se répare', async () => {
    const duo = await machine();
    await duo.library.importFile(archiveOf('1.1.0'));
    const list = path.join(duo.dir, '1.1.0', 'duo-files.json');
    await rm(list);
    await duo.library.first(1000);
    expect(JSON.parse(await readFile(list, 'utf8'))).toMatchObject({ id: ID, version: '1.1.0' });
    await rm(list);
    await writeFile(script(duo), '');
    await duo.library.first(1000);
    expect(duo.library.brokenGames()).toHaveLength(1);
    duo.library.start();
    await vi.waitFor(() => {
      expect(duo.told).toEqual(['réparé 1.1.0']);
    });
  });
});

describe('IT06, IT07, IU05, IU06 et IU08', () => {
  it('réimport dont la copie échoue: le jeu est réparé, et la bonne archive reste entière', async () => {
    const duo = await machine();
    await duo.library.importFile(archiveOf('1.1.0'));
    const kept = path.join(duo.dir, '1.1.0.duogame');
    const good = await readFile(kept);
    await writeFile(script(duo), '');
    faults.set('1.1.0.duogame.tmp', { code: 'ENOSPC', until: FOREVER });
    expect(await duo.library.importFile(archiveOf('1.1.0'))).toMatchObject({ ok: true });
    expect((await stat(script(duo))).size).toBeGreaterThan(0);
    expect((await readFile(kept)).equals(good)).toBe(true);
  });

  it('archive reçue impossible à forcer sur le disque: le jeu s’installe, sans retéléchargement', async () => {
    const duo = await machine('1.1.0');
    faults.set('open ' + path.join(duo.dir, '1.1.0.duogame'), { code: 'EROFS', until: FOREVER });
    await duo.library.updater?.check();
    await duo.library.updater?.check();
    expect([duo.shown(), duo.asked.length]).toEqual([['1.1.0'], 1]);
  });

  it('jeu en réparation locale: le paquet déjà reçu n’est pas effacé par la recherche', async () => {
    const duo = await machine('1.1.0');
    faults.set('jeu.js', { code: 'ENOSPC', until: FOREVER });
    await duo.library.updater?.check();
    faults.clear();
    await duo.library.importFile(archiveOf('1.0.0'));
    await writeFile(script(duo, '1.0.0'), '');
    await duo.library.first(1000);
    expect(duo.library.brokenGames()).toEqual([{ id: ID, mending: true }]);
    await duo.library.updater?.check();
    expect(await incoming(duo)).toHaveLength(1);
  });

  it('Duo se ferme pendant la recherche: rien ne commence plus', async () => {
    const duo = await machine('1.1.0');
    const search = duo.library.updater?.check();
    duo.library.stop();
    expect(await search).toEqual({ kind: 'deferred' });
    expect(await duo.library.importFile(archiveOf('1.1.0'))).toEqual({ ok: false, reason: 'busy' });
    expect(duo.asked).toEqual([]);
  });
});

describe('SG02, SG06 et SF04: ce que rien ne gardait', () => {
  it('chaque fichier, la liste et l’archive sont forcés sur le disque avant le pointeur', async () => {
    const duo = await machine();
    steps.length = 0;
    await duo.library.importFile(archiveOf('1.1.0'));
    const pointer = steps.indexOf('pose current.json');
    expect(pointer).toBeGreaterThan(0);
    for (const name of [
      'jeu.js',
      'index.html',
      'duo-game.json',
      'duo-files.json.tmp',
      '1.1.0.duogame',
    ])
      expect(steps.slice(0, pointer), name).toContain(`forcé ${name}`);
  });

  it.skipIf(process.platform === 'win32')(
    'image servie depuis un disque muet: quitter force la sortie, et seulement alors',
    async () => {
      const app = new EventEmitter();
      const calls: string[] = [];
      listenEarly(app, {
        open: () => calls.push('ouvre'),
        reopen: () => calls.push('remontre'),
        kill: () => calls.push('force'),
      });
      app.emit('second-instance');
      app.emit('activate');
      app.emit('quit');
      expect(calls).toEqual(['ouvre', 'remontre']);
      const dir = await tempDir('muet');
      const file = path.join(dir, 'image.png');
      const whole = path.join(dir, 'modele.png');
      await writeFile(whole, 'image');
      sameSizeAs.set(file, whole);
      execFileSync('mkfifo', [file]);
      const response = await serveFile(file, new Request('https://exemple.invalid/'), '');
      const reading = response.text().catch(() => null);
      await pause(50);
      app.emit('quit');
      expect(calls.at(-1)).toBe('force');
      const handle = await open(file, 'r+');
      await pause(20);
      await handle.close();
      await reading;
    },
  );
});
