// Vingt-sixième tranche du lot H (GF01 à GF05, et le détail d'un jeu qui s'arrête), 30 décembre 2026.
import type * as Fs from 'node:fs/promises';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameLibrary } from '../../src/main/games/library';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import {
  bootMachine,
  openSalon,
  play,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

/** Fichiers tenus par un autre programme, par fin de chemin. */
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
  for (const library of libraries.splice(0)) library.stop();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});
const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });

interface Evening {
  readonly net: SimNetwork;
  readonly a: Machine;
  readonly b: Machine;
  readonly shelf: Shelf;
}

/** Camille héberge la 1.1.0; Sacha a la 1.0.0, une vraie bibliothèque, et choisit la 1.1.0 au besoin. */
async function evening(
  online: Partial<Shelf['online']>,
  onEvent: (event: string) => void = () => undefined,
): Promise<Evening> {
  const net = new SimNetwork({ seed: 9 });
  let library: GameLibrary | null = null;
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const b = await bootMachine(net, 'Sacha', await tempDir('B'), {
    deps: {
      brokenGames: () => library?.brokenDetails() ?? [],
      offeredVersion: (id) => library?.offeredVersion(id),
      settlingVersion: (id) => library?.settlingVersion(id) ?? null,
      installFromFile: () =>
        library?.importFile(packages.archive('1.1.0')) ?? Promise.resolve(null),
      updates: {
        checkIfStale: () => undefined,
        retry: () => library?.retry(),
        playAnyway: (id) => library?.updater?.playAnyway(id),
      },
    },
  });
  running = { net, machines: [a, b] };
  const host = await makeLibrary({ packages, host: () => a.platform });
  const shelf = await makeLibrary({ packages, host: () => b.platform, online, onEvent });
  ({ library } = shelf);
  libraries.push(host.library, library);
  await host.library.importFile(packages.archive('1.1.0'));
  await library.importFile(packages.archive('1.0.0'));
  library.start();
  await together(net, a, b);
  await a.platform.handleIntent('salon:open', { gameId: REAL_ID });
  await join({ net, b });
  await until(net, 'écart', () => gap(b)?.kind === 'self-older');
  return { net, a, b, shelf };
}
const gap = (machine: Machine) => machine.state().salon?.versionGap ?? null;
async function join({ net, b }: Pick<Evening, 'net' | 'b'>): Promise<void> {
  await until(net, 'invitation', () => b.state().invitation !== null);
  await b.platform.handleIntent('salon:join', null);
  await until(net, 'au salon', () => b.state().salon !== null);
}

describe('salon entre deux versions', () => {
  it('GF02: hors ligne, quitter, installer depuis un fichier, revenir: rien ne barre le chemin', async () => {
    const { net, a, b, shelf } = await evening({ up: false });
    await shelf.library.updater?.check();
    expect(b.state().updateCheck).toEqual({ kind: 'unreachable' });
    // Au salon, le fichier ne se pose pas: la phrase dit d'en sortir.
    await b.platform.handleIntent('library:install-file', null);
    expect(b.state().toasts.at(-1)?.kind).toBe('install-busy');
    await b.platform.handleIntent('salon:leave', null);
    await until(net, 'sorti', () => b.state().salon === null && b.state().invitation !== null);
    await b.platform.handleIntent('library:install-file', null);
    expect(b.state().toasts.at(-1)?.kind).toBe('game-updated');
    await join({ net, b });
    await until(net, 'même version', () => [a, b].every((machine) => gap(machine) === null));
  });

  it('GF01: la neuve, tenue par l’antivirus, se relit sans fermer le salon, et c’est dit', async () => {
    const { net, a, b } = await evening({}, (event) => {
      if (event === 'game-installed') held.add(path.join(REAL_ID, '1.1.0', 'jeu.js'));
    });
    await b.platform.handleIntent('update:retry', null);
    await until(net, 'tenue', () => gap(b)?.settling === true);
    expect(b.state().salon?.game.version).toBe('1.0.0');
    held.clear();
    await until(net, 'même version', () => [a, b].every((machine) => gap(machine) === null));
    expect(a.state().salon?.peerSeat).toBe('joined');
  });

  it('GF03: le catalogue n’a pas la version d’en face', async () => {
    const { b, shelf } = await evening({ version: '1.0.0' });
    expect(gap(b)?.notFound).toBeUndefined();
    await shelf.library.updater?.check();
    expect(gap(b)).toMatchObject({ notFound: true });
    // Internet perdu ensuite: c'est lui qui manque, pas la version.
    shelf.online.up = false;
    await shelf.library.updater?.check();
    expect(gap(b)?.notFound).toBeUndefined();
  });
});

describe('GF04: restes d’une fermeture en plein ménage', () => {
  async function leftovers(): Promise<{ machine: Machine; shelf: Shelf }> {
    const net = new SimNetwork({ seed: 9 });
    const machine = await bootMachine(net, 'Camille', await tempDir('A'));
    running = { net, machines: [machine] };
    const shelf = await makeLibrary({
      packages,
      host: () => machine.platform,
      online: { up: false },
    });
    libraries.push(shelf.library);
    await shelf.library.importFile(packages.archive('1.0.0'));
    // Même file que le ménage: une fois répondu, il est fini.
    await shelf.library.importFile(packages.archive('1.0.0'));
    for (const name of ['0.9.0', '1.0.0.ancien.tmp']) {
      await mkdir(path.join(shelf.dir, name));
      await writeFile(path.join(shelf.dir, name, 'jeu.js'), 'vieux');
    }
    return { machine, shelf };
  }
  /** Un nouveau lancement, sur le même dossier. */
  async function relaunch(machine: Machine, shelf: Shelf): Promise<GameLibrary> {
    const again = await makeLibrary({
      packages,
      host: () => machine.platform,
      online: { up: false },
      gamesDir: path.dirname(shelf.dir),
    });
    libraries.push(again.library);
    const catalog = await again.library.first(1000);
    await machine.platform.setGames(catalog.games);
    again.library.start();
    return again.library;
  }

  it('au lancement, le jeu lu sain: ils s’effacent', async () => {
    const { machine, shelf } = await leftovers();
    await relaunch(machine, shelf);
    await eventually(async () => {
      expect((await readdir(shelf.dir)).sort()).toEqual(['1.0.0', '1.0.0.duogame', 'current.json']);
    });
  });

  it('tenu, puis lu sain: ils attendent jusque-là', async () => {
    const { machine, shelf } = await leftovers();
    held.add(path.join(REAL_ID, '1.0.0', 'jeu.js'));
    await relaunch(machine, shelf);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await readdir(shelf.dir)).toContain('0.9.0');
    held.clear();
    await eventually(async () => {
      expect(await readdir(shelf.dir)).not.toContain('0.9.0');
    });
  });

  it('avant une installation, les dossiers de passage laissent leur place', async () => {
    const { shelf } = await leftovers();
    await mkdir(path.join(shelf.dir, '0.8.0.tmp'));
    // L'installation échoue juste après: rien d'autre n'a pu les effacer.
    held.add('.tmp');
    expect(await shelf.library.importFile(packages.archive('1.1.0'))).toMatchObject({
      ok: false,
      reason: 'io',
    });
    expect((await readdir(shelf.dir)).filter((name) => name.endsWith('.tmp'))).toEqual([]);
    expect(await readdir(shelf.dir)).toContain('0.9.0');
  });
});

describe('jeu qui s’arrête sur une erreur nommée', () => {
  for (const [reason, detail] of [
    ['fatal', 'Fiche fausse: tarte'],
    ['crashed', undefined],
  ] as const)
    it(`${reason}: ${detail === undefined ? 'rien de plus' : 'le détail suit'}`, async () => {
      const net = new SimNetwork({ seed: 9 });
      const a = await bootMachine(net, 'Camille', await tempDir('A'));
      const b = await bootMachine(net, 'Sacha', await tempDir('B'));
      running = { net, machines: [a, b] };
      await together(net, a, b);
      await openSalon(net, a, b);
      await play(net, a, b);
      a.platform.gameEvents.failure({ reason, detail: ' Fiche fausse: tarte ' });
      const { notice } = a.state();
      expect(notice?.kind === 'game-crashed' && notice.detail).toBe(detail);
    });
});
