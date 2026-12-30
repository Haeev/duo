// Vingt-huitième tranche du lot H (réponses du 30 décembre 2026, 6 h 49).
import type * as Fs from 'node:fs';
import type * as FsPromises from 'node:fs/promises';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameLibrary } from '../../src/main/games/library';
import { de } from '../../src/renderer/textes';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import { bootMachine, shutdown, tempDir, type Machine } from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

/** Le disque ne répond plus aux écritures d'un téléchargement: le vrai flux de Node attend sa réponse. */
let mute = false;
/** Relecture de ce qui est déjà reçu: muette, ou lente mais vivante. */
let reread: 'sound' | 'mute' | 'slow' = 'sound';
vi.mock('node:fs', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    createWriteStream: (file: string, options: { flags: string }) =>
      real.createWriteStream(file, {
        ...options,
        ...(mute
          ? {
              fs: {
                open: real.open,
                close: real.close,
                write: () => undefined,
                writev: () => undefined,
              },
            }
          : {}),
      }),
    createReadStream: (file: string, options?: object) => {
      if (reread === 'sound' || !file.includes('.incoming'))
        return real.createReadStream(file, options);
      const read = (...args: Parameters<typeof real.read>): void => {
        if (reread === 'slow')
          setTimeout(() => {
            real.read(...args);
          }, 60);
      };
      return real.createReadStream(file, {
        ...options,
        ...(reread === 'slow' ? { highWaterMark: 50 } : {}),
        fs: { open: real.open, close: real.close, read },
      });
    },
  };
});

/** Dossier de version qu'un antivirus abîme à chaque pose. */
let spoil: string | null = null;
/** Appel qui ne répond plus dans `.incoming`, le temps de l'essai; `asked` dit qu'il a eu lieu. */
let silent: {
  readonly call: 'mkdir' | 'stat' | 'rename' | 'readdir' | 'rm';
  asked: boolean;
} | null = null;
const answer: (() => void)[] = [];
const release = (): void => {
  silent = null;
  for (const go of answer.splice(0)) go();
};
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof FsPromises>();
  const quiet = <A extends [unknown, ...unknown[]], T>(
    call: 'mkdir' | 'stat' | 'rename' | 'readdir' | 'rm',
    act: (...args: A) => Promise<T>,
  ) => {
    return async (...args: A): Promise<T> => {
      if (silent?.call === call && String(args[0]).includes('.incoming')) {
        silent.asked = true;
        await new Promise<void>((resolve) => answer.push(resolve));
      }
      return act(...args);
    };
  };
  return {
    ...real,
    mkdir: quiet('mkdir', real.mkdir),
    stat: quiet('stat', real.stat),
    readdir: quiet('readdir', real.readdir as (dir: string) => Promise<string[]>),
    rm: quiet('rm', real.rm),
    rename: quiet('rename', async (from: string, to: string) => {
      await real.rename(from, to);
      if (to === spoil) await real.writeFile(path.join(to, 'jeu.js'), '');
    }),
  };
});

let packages: Packages;
beforeAll(async () => {
  packages = await makePackages(['1.0.0', '1.1.0']);
});

let running: { net: SimNetwork; a: Machine; library: GameLibrary } | null = null;
afterEach(async () => {
  mute = false;
  reread = 'sound';
  spoil = null;
  release();
  vi.useRealTimers();
  running?.library.stop();
  if (running !== null) await shutdown(running.net, running.a);
  running = null;
});
const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });

type Options = Omit<Parameters<typeof makeLibrary>[0], 'packages' | 'host'>;
async function alone(options: Options = {}): Promise<{ a: Machine; shelf: Shelf }> {
  const net = new SimNetwork({ seed: 9 });
  let library: GameLibrary | null = null;
  const a = await bootMachine(net, 'Camille', await tempDir('A'), {
    deps: {
      brokenGames: () => library?.brokenDetails() ?? [],
      installFromFile: () =>
        library?.importFile(packages.archive('1.0.0')) ?? Promise.resolve(null),
      installOlder: () => library?.installOlder() ?? Promise.resolve(null),
    },
  });
  const shelf = await makeLibrary({ packages, host: () => a.platform, ...options });
  ({ library } = shelf);
  running = { net, a, library };
  return { a, shelf };
}
const shown = (a: Machine) => a.state().games.find(({ id }) => id === REAL_ID);

describe('GL06: plus rien n’avance, disque ou connexion', () => {
  const update = async (
    disk: 'mute' | 'sound',
    respond: (bytes: Buffer) => Response,
    bytes: Buffer | null = null,
  ) => {
    const { a, shelf } = await alone({ downloadStallMs: 150 });
    await shelf.library.importFile(packages.archive('1.0.0'));
    shelf.online.bytes = bytes;
    shelf.online.respond = (sent) => {
      mute = disk === 'mute';
      return respond(sent);
    };
    await shelf.library.updater?.check();
    return shown(a)?.update;
  };
  const whole = (bytes: Buffer): Response => new Response(new Uint8Array(bytes));

  it('le disque ne prend plus rien, et le paquet arrive encore: c’est le disque', async () => {
    const seen = await update('mute', whole, Buffer.alloc(400_000));
    expect(seen).toMatchObject({ kind: 'failed', cause: 'install', why: 'stuck' });
  });

  it('le paquet, petit, est arrivé en entier: c’est encore le disque', async () => {
    expect(await update('mute', whole)).toMatchObject({
      kind: 'failed',
      cause: 'install',
      why: 'stuck',
    });
  });

  it('le disque a tout pris, et rien ne vient plus: c’est la connexion', async () => {
    const seen = await update(
      'sound',
      (bytes) =>
        new Response(
          new ReadableStream({
            start: (controller) => {
              controller.enqueue(new Uint8Array(bytes.subarray(0, 200)));
            },
          }),
        ),
    );
    expect(seen).toMatchObject({ kind: 'failed', cause: 'download', why: 'slow' });
  });
});

describe('relecture de ce qui était déjà reçu', () => {
  /** Une version 1.1.0 dont `count` octets attendent dans `.incoming`; tous si absent. */
  async function waiting(count?: number): Promise<{ a: Machine; shelf: Shelf }> {
    const both = await alone({ downloadStallMs: 200 });
    const { shelf } = both;
    await shelf.library.importFile(packages.archive('1.0.0'));
    const incoming = path.join(path.dirname(shelf.dir), '.incoming');
    await mkdir(incoming, { recursive: true });
    const bytes = await readFile(packages.archive('1.1.0'));
    await writeFile(path.join(incoming, `${REAL_ID}-1.1.0.duogame.part`), bytes.subarray(0, count));
    return both;
  }
  for (const [name, count] of [
    ['le début', 200],
    ['tout le paquet', undefined],
  ] as const)
    it(`${name} ne se relit plus: c’est le disque, et rien ne reste figé`, async () => {
      const { a, shelf } = await waiting(count);
      reread = 'mute';
      await shelf.library.updater?.check();
      expect(shown(a)?.update).toMatchObject({ kind: 'failed', cause: 'install', why: 'stuck' });
      // Le disque répond de nouveau: l'essai suivant aboutit.
      reread = 'sound';
      await shelf.library.updater?.check();
      expect(shown(a)?.version).toBe('1.1.0');
    });

  it('relecture lente mais vivante: plus longue que le silence toléré, elle aboutit', async () => {
    const { a, shelf } = await waiting(400);
    shelf.online.respond = (bytes, range) =>
      new Response(new Uint8Array(bytes.subarray(range === null ? 0 : 400)), {
        status: range === null ? 200 : 206,
        headers: range === null ? {} : { 'content-range': 'bytes 400-1/2' },
      });
    reread = 'slow';
    const from = performance.now();
    await shelf.library.updater?.check();
    expect(performance.now() - from).toBeGreaterThan(400);
    expect(shown(a)?.version).toBe('1.1.0');
  });
});

describe('disque muet autour du téléchargement', () => {
  for (const [name, call] of [
    ['création du dossier', 'mkdir'],
    ['lecture de la taille', 'stat'],
    ['mise en place du paquet reçu', 'rename'],
  ] as const)
    it(`${name}: c’est le disque, et l’essai suivant aboutit`, async () => {
      const { a, shelf } = await alone();
      await shelf.library.importFile(packages.archive('1.0.0'));
      const asked = { call, asked: false };
      silent = asked;
      // Seul le délai est simulé: le reste du disque est le vrai.
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const search = shelf.library.updater?.check();
      while (!asked.asked) await new Promise((resolve) => setImmediate(resolve));
      vi.advanceTimersByTime(6000);
      await search;
      expect(shown(a)?.update).toMatchObject({ kind: 'failed', cause: 'install', why: 'stuck' });
      vi.useRealTimers();
      release();
      await shelf.library.updater?.check();
      expect(shown(a)?.version).toBe('1.1.0');
    });

  for (const [name, call] of [
    ['liste du dossier', 'readdir'],
    ['effacement d’un reste', 'rm'],
  ] as const)
    it(`ménage, ${name}: il se passe, et la mise à jour aboutit`, async () => {
      const { a, shelf } = await alone();
      await shelf.library.importFile(packages.archive('1.0.0'));
      const incoming = path.join(path.dirname(shelf.dir), '.incoming');
      await mkdir(incoming, { recursive: true });
      await writeFile(path.join(incoming, 'autre-1.0.0.duogame'), 'reste');
      const asked = { call, asked: false };
      silent = asked;
      await shelf.library.updater?.check();
      expect(asked.asked).toBe(true);
      expect(shown(a)?.version).toBe('1.1.0');
    });
});

describe('une version plus ancienne remise à la place d’un jeu abîmé', () => {
  async function older(options: Options): Promise<{ a: Machine; shelf: Shelf }> {
    const both = await alone(options);
    const { a, shelf } = both;
    await shelf.library.importFile(packages.archive('1.1.0'));
    await rm(path.join(shelf.dir, '1.1.0.duogame'));
    await writeFile(path.join(shelf.dir, '1.1.0', 'jeu.js'), '');
    shelf.library.start();
    shelf.library.recheck();
    await eventually(() => {
      expect(a.state().brokenGames?.[0]?.state).toBe('offline');
    });
    await a.platform.handleIntent('library:install-file', null);
    await a.platform.handleIntent('library:install-older', null);
    expect(shown(a)?.version).toBe('1.0.0');
    return both;
  }

  it('Internet revient: la récente revient d’elle-même, sans clic', async () => {
    const { a, shelf } = await older({ online: { up: false }, awaitingMs: 50 });
    // Encore hors ligne un moment: la recherche ne s'arrête pas pour autant.
    const before = shelf.online.searches;
    await eventually(() => {
      expect(shelf.online.searches).toBeGreaterThan(before + 2);
    });
    shelf.online.up = true;
    await eventually(() => {
      expect(shown(a)?.version).toBe('1.1.0');
    });
    // Revenue: plus rien ne presse.
    const after = shelf.online.searches;
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(shelf.online.searches).toBeLessThanOrEqual(after + 1);
  });

  it('la récente vient d’échouer à le réparer: elle ne chasse pas en boucle l’ancienne qui marche', async () => {
    const { a, shelf } = await alone();
    // Un antivirus vide un fichier de la 1.1.0 dès qu'elle est posée.
    spoil = path.join(shelf.dir, '1.1.0');
    await shelf.library.importFile(packages.archive('1.1.0'));
    shelf.library.start();
    shelf.library.recheck();
    const downloaded = (): number => shelf.online.downloads;
    await eventually(() => {
      expect(downloaded()).toBe(1);
      expect(a.state().brokenGames?.[0]?.state).toBe('failed');
    });
    await a.platform.handleIntent('library:install-file', null);
    await a.platform.handleIntent('library:install-older', null);
    expect(shown(a)?.version).toBe('1.0.0');
    for (let turn = 0; turn < 3; turn += 1) await shelf.library.updater?.check();
    expect([downloaded(), shown(a)?.version]).toEqual([1, '1.0.0']);
    // Demandé par le joueur, et l'antivirus réglé: elle revient.
    spoil = null;
    shelf.library.retry();
    await eventually(() => {
      expect(shown(a)?.version).toBe('1.1.0');
    });
  });
});

it('l’élision suit le prénom', () => {
  expect(['Sacha', 'Élise', 'Alex'].map(de)).toEqual(['de Sacha', 'd’Élise', 'd’Alex']);
});
