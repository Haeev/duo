// Trente-septième tranche du lot H (LE01 à LE05, LE10, LE14, LE19).
import type * as Fs from 'node:fs';
import type * as FsPromises from 'node:fs/promises';
import { readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createFakeBridge } from '../../src/renderer/fake-bridge';
import type { GameLibrary } from '../../src/main/games/library';
import type { GameUpdateView } from '../../src/shared/updates';
import { RETURNS_FILE } from '../../src/main/games/returns';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import {
  bootMachine,
  play,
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
/** Dossier tenu par un autre programme: il ne se déplace pas. */
let busy: string | null = null;
/** Ce que le système répond alors: `EINVAL` ne passe pas avec le temps. */
let refusal = 'EBUSY';
/** Fichier installé que le système refuse de lire. */
let held: string | null = null;
/** Relecture lente de ce fichier. */
let slowStat: string | null = null;
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof FsPromises>();
  return {
    ...real,
    stat: (async (file: string) => {
      if (held !== null && file.endsWith(held))
        throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
      if (slowStat !== null && file.endsWith(slowStat))
        await new Promise((resolve) => setTimeout(resolve, 400));
      return real.stat(file);
    }) as typeof real.stat,
    rename: async (from: string, to: string) => {
      if (busy !== null && from.endsWith(busy))
        throw Object.assign(new Error(refusal), { code: refusal });
      await real.rename(from, to);
      if (to === spoil) await real.writeFile(path.join(to, 'jeu.js'), '');
    },
  };
});
/** Un vrai jeu se relit en plusieurs secondes: la bibliothèque a le temps de se relire avant. */
let slowReading = false;
vi.mock('node:fs', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    createReadStream: (file: string, options?: object) =>
      real.createReadStream(file, {
        ...options,
        ...(slowReading && file.endsWith('jeu.js')
          ? {
              fs: {
                open: (...args: Parameters<typeof real.open>) => {
                  setTimeout(() => {
                    real.open(...args);
                  }, 400);
                },
                read: real.read,
                close: real.close,
              },
            }
          : {}),
      }),
  };
});

let packages: Packages;
/** Fournis avec Duo: la 1.1.0. */
let newest: Packages;
beforeAll(async () => {
  packages = await makePackages(['1.0.0', '1.1.0']);
  newest = await makePackages(['1.1.0', '1.0.0']);
});

const libraries: GameLibrary[] = [];
let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  spoil = null;
  slowReading = false;
  busy = null;
  held = null;
  slowStat = null;
  refusal = 'EBUSY';
  vi.restoreAllMocks();
  for (const library of libraries.splice(0)) library.stop();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});
const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });

type Options = Omit<Parameters<typeof makeLibrary>[0], 'packages' | 'host'> & {
  readonly packages?: Packages;
};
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
      isReturnAsked: (id) => library?.isReturnAsked(id) === true,
      isReturning: (id) => library?.isReturning(id) === true,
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

const good = (version: string): Promise<Buffer> =>
  readFile(path.join(path.dirname(packages.bundled), `site-${version}`, 'jeu.js'));

it('LE01: l’ancienne ne se répare pas, pour une raison qui dure: la récente mise de côté sert en dernier', async () => {
  const { b, next } = await setAside(2);
  refusal = 'EINVAL';
  busy = path.join(REAL_ID, '1.0.0');
  await writeFile(path.join(next.dir, '1.0.0', 'jeu.js'), '');
  next.library.recheck();
  await eventually(() => {
    expect(shown(b)?.version).toBe('1.1.0');
  });
  expect(b.state().brokenGames).toEqual([]);
});

it('LE02: installée fausse, et la même fournie avec Duo: elle se répare de son archive, sans un mot', async () => {
  const { b, shelf, relaunch } = await duo({ online: { up: false } });
  await shelf.library.importFile(packages.archive('1.1.0'));
  const next = await relaunch({ bundled: true, packages: newest });
  const file = path.join(next.dir, '1.1.0', 'jeu.js');
  await alter(file);
  next.library.recheck(REAL_ID, true);
  await eventually(async () => {
    expect(await readFile(file)).toEqual(await good('1.1.0'));
  });
  await eventually(() => {
    expect(shown(b)).toMatchObject({ version: '1.1.0', update: null });
  });
  expect(toast(b)).toBeUndefined();
});

it('LE02: sans archive, la copie fausse n’est pas resservie au lancement suivant', async () => {
  const { shelf, relaunch } = await duo({ online: { up: false } });
  await shelf.library.importFile(packages.archive('1.1.0'));
  await rm(path.join(shelf.dir, '1.1.0.duogame'));
  const next = await relaunch({ bundled: true, packages: newest });
  await alter(path.join(next.dir, '1.1.0', 'jeu.js'));
  next.library.recheck(REAL_ID, true);
  await eventually(async () => {
    expect(await readdir(next.dir)).not.toContain('current.json');
  });
  const again = await relaunch({ bundled: true, packages: newest });
  expect(again.library.rootOf(REAL_ID)).toContain('fournis');
});

it.each([
  ['vus faux après la relecture', true],
  ['vus faux pendant la relecture', false],
])(
  'LE03: tombé pendant une coupure, fichiers %s: le salon se ferme au retour',
  async (_when, slow) => {
    const { net, a, b, shelf, peerHas } = await duo({ bundled: true, online: { up: false } });
    await peerHas('1.1.0');
    await shelf.library.importFile(packages.archive('1.1.0'));
    shelf.library.start();
    // Sans elle, la réparation passe pendant la coupure, et les deux versions restent les mêmes.
    await rm(path.join(shelf.dir, '1.1.0.duogame'));
    await alter(path.join(shelf.dir, '1.1.0', 'jeu.js'));
    await a.platform.handleIntent('salon:open', { gameId: REAL_ID });
    await until(net, 'invitation', () => b.state().invitation !== null);
    await b.platform.handleIntent('salon:join', null);
    await until(net, 'au salon', () => a.state().salon?.peerSeat === 'joined');
    await play(net, a, b);
    net.cut('192.168.1.10', '192.168.1.20');
    await settle(net, 500);
    slowReading = slow;
    b.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
    await eventually(() => {
      expect(b.platform.gameVersion(REAL_ID)).toBe('1.0.0');
    });
    net.restore('192.168.1.10', '192.168.1.20');
    await until(net, 'fini', () => a.state().match === null);
    await until(net, 'fermé', () => b.state().salon === null);
    await until(net, 'dit en face', () =>
      a.state().toasts.some(({ kind }) => kind === 'left-broken'),
    );
  },
);

it('LE04: fausse, et un fichier tenu pendant la relecture: elle ne se remontre pas', async () => {
  let known = false;
  const { b, shelf } = await duo({
    bundled: true,
    online: { up: false },
    onEvent: (event) => {
      if (event === 'game-files-altered') known = true;
    },
  });
  await shelf.library.importFile(packages.archive('1.1.0'));
  shelf.library.start();
  await rm(path.join(shelf.dir, '1.1.0.duogame'));
  await alter(path.join(shelf.dir, '1.1.0', 'jeu.js'));
  const sources: string[] = [];
  const set = b.platform.setGames.bind(b.platform);
  vi.spyOn(b.platform, 'setGames').mockImplementation(async (games) => {
    if (known) sources.push(...games.map(({ source }) => source));
    await set(games);
  });
  held = path.join(REAL_ID, '1.1.0', 'jeu.js');
  shelf.library.recheck(REAL_ID, true);
  await eventually(() => {
    expect(shown(b)).toMatchObject({ version: '1.0.0', newerBroken: 'waiting' });
  });
  // Une relecture commencée avant le verdict peut encore finir; après, plus jamais l'installée.
  expect(sources.slice(sources.indexOf('bundled'))).not.toContain('installed');
  expect(sources.filter((source) => source === 'installed').length).toBeLessThanOrEqual(1);
  // Reconnue fausse: ce n'est pas « retenue par un autre programme ».
  expect(shown(b)?.newerHeld).toBeUndefined();
});

it('LE05: la récente revient par « Réessayer »: l’ancienne reste jusqu’au lancement où elle est encore saine', async () => {
  const { b, next, relaunch } = await setAside(2);
  next.library.retry();
  await eventually(() => {
    expect(shown(b)?.version).toBe('1.1.0');
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(await readdir(next.dir)).toEqual(
    expect.arrayContaining(['1.0.0', '1.0.0.duogame', '1.1.0']),
  );
  const again = await relaunch();
  await eventually(async () => {
    expect(await readdir(again.dir)).not.toContain('1.0.0');
  });
  expect(shown(b)?.version).toBe('1.1.0');
});

it('LE10, LE14: « Réessayer »: Duo dit qu’il la remet, puis ce qui manque, et elle revient avec Internet', async () => {
  const { b, next } = await setAside(2);
  const seen: (boolean | undefined)[] = [];
  const kept = path.join(next.dir, '1.1.0.duogame');
  await writeFile(kept, 'faux');
  expect(shown(b)).toMatchObject({ version: '1.0.0', parkedVersion: '1.1.0' });
  expect(shown(b)?.returnAsked).toBeUndefined();
  await b.platform.handleIntent('update:retry', null);
  seen.push(shown(b)?.returning);
  expect(shown(b)?.returnAsked).toBe(true);
  await eventually(() => {
    expect(shown(b)?.returning).toBeUndefined();
    expect(b.state().updateCheck.kind).toBe('unreachable');
  });
  expect(seen).toEqual([true]);
  expect(shown(b)).toMatchObject({ parkedVersion: '1.1.0', returnAsked: true });
  next.online.up = true;
  await next.library.updater?.check();
  await eventually(() => {
    expect(shown(b)?.version).toBe('1.1.0');
  });
  expect(shown(b)?.parkedVersion).toBeUndefined();
  expect(shown(b)?.returnAsked).toBeUndefined();
});

it('LE19: reconnue fausse pendant une relecture: le jeu ne disparaît jamais de la bibliothèque', async () => {
  let known = false;
  const { b, shelf } = await duo({
    bundled: true,
    online: { up: false },
    onEvent: (event) => {
      if (event === 'game-files-altered') known = true;
    },
  });
  await shelf.library.importFile(packages.archive('1.1.0'));
  shelf.library.start();
  await rm(path.join(shelf.dir, '1.1.0.duogame'));
  await alter(path.join(shelf.dir, '1.1.0', 'jeu.js'));
  const counts: number[] = [];
  const set = b.platform.setGames.bind(b.platform);
  vi.spyOn(b.platform, 'setGames').mockImplementation(async (games) => {
    counts.push(games.length);
    await set(games);
  });
  // L'installée vient d'être lue, et celle de Duo pas encore: c'est là que le verdict tombe.
  slowStat = path.join('fournis', REAL_ID, 'duo-game.json');
  shelf.library.recheck(REAL_ID, true);
  await eventually(() => {
    expect(known).toBe(true);
  });
  // La relecture commencée avant le verdict n'a pas encore fini.
  expect(counts).toEqual([]);
  await eventually(() => {
    expect(shown(b)?.version).toBe('1.0.0');
  });
  expect(counts).not.toContain(0);
});

/** Suite des états publiés, sans les répétitions ni l'avancement. */
function follow(seen: string[], update: GameUpdateView | null | undefined, check: string): void {
  const accepted = update !== null && update !== undefined && 'playAnyway' in update;
  const step = `${check} ${update?.kind ?? 'rien'}${accepted && update.playAnyway ? ' (accord)' : ''}`;
  if (seen.at(-1) !== step) seen.push(step);
}

it('LE13: « Réessayer » après « Jouer quand même »: le faux pont des écrans suit la vraie recherche', async () => {
  const { b, shelf } = await duo({ online: { status: 500 } });
  await shelf.library.importFile(packages.archive('1.0.0'));
  shelf.library.start();
  await shelf.library.updater?.check();
  expect(shown(b)?.update?.kind).toBe('failed');
  await b.platform.handleIntent('update:play-anyway', { gameId: REAL_ID });
  shelf.online.status = 200;
  const real: string[] = [];
  const set = b.platform.setUpdates.bind(b.platform);
  vi.spyOn(b.platform, 'setUpdates').mockImplementation((snapshot) => {
    follow(real, snapshot.games.get(REAL_ID), snapshot.check.kind);
    set(snapshot);
  });
  await shelf.library.updater?.retry();

  const bridge = createFakeBridge('invitation-maj-ratee');
  const fake: string[] = [];
  await bridge.invoke('update:play-anyway', { gameId: 'jeu-temoin' });
  bridge.onState(({ invitation, updateCheck }) => {
    follow(fake, invitation?.game.update, updateCheck.kind);
  });
  await bridge.invoke('update:retry', null);
  await eventually(() => {
    expect(fake.at(-1)).toContain('done');
  });
  expect(real).toEqual([
    'checking failed (accord)',
    'ok failed (accord)',
    'ok downloading (accord)',
    'ok installing',
    'ok done',
  ]);
  expect(fake).toEqual(real);
});
