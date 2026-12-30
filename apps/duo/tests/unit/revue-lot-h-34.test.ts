// Trente et unième tranche du lot H (GP01: fichier altéré lu en pleine partie; GL07).
import type * as Fs from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameLibrary } from '../../src/main/games/library';
import { gameToastText } from '../../src/renderer/textes';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import {
  bootMachine,
  play,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

/** Fichier installé dont la lecture ne répond plus. */
let silent: string | null = null;
vi.mock('node:fs', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    createReadStream: (file: string, options?: object) =>
      real.createReadStream(file, {
        ...options,
        ...(silent !== null && file.endsWith(silent)
          ? { fs: { open: real.open, close: real.close, read: () => undefined } }
          : {}),
      }),
  };
});

let packages: Packages;
beforeAll(async () => {
  packages = await makePackages(['1.1.0']);
});

const libraries: GameLibrary[] = [];
let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  silent = null;
  for (const library of libraries.splice(0)) library.stop();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});
const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });
const shown = (machine: Machine) => machine.state().games.find(({ id }) => id === REAL_ID);
const kinds = (machine: Machine): string[] => machine.state().toasts.map(({ kind }) => kind);

/** Les deux jouent; le jeu de Sacha tombe en pleine partie. */
async function crash(
  prepare: (shelf: Shelf, file: string) => Promise<void>,
  onEvent: (event: string, data?: Readonly<Record<string, unknown>>) => void = () => undefined,
): Promise<{ net: SimNetwork; a: Machine; b: Machine; shelf: Shelf; file: string }> {
  const net = new SimNetwork({ seed: 9 });
  let library: GameLibrary | null = null;
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const b = await bootMachine(net, 'Sacha', await tempDir('B'), {
    deps: {
      brokenGames: () => library?.brokenDetails() ?? [],
      recheckGames: (id, deep) => library?.recheck(id, deep),
    },
  });
  running = { net, machines: [a, b] };
  const host = await makeLibrary({ packages, host: () => a.platform, online: { up: false } });
  const shelf = await makeLibrary({
    packages,
    host: () => b.platform,
    online: { up: false },
    stallMs: 300,
    onEvent,
  });
  ({ library } = shelf);
  libraries.push(host.library, shelf.library);
  for (const each of [host, shelf]) await each.library.importFile(packages.archive('1.1.0'));
  shelf.library.start();
  const file = path.join(shelf.dir, '1.1.0', 'jeu.js');
  await prepare(shelf, file);
  await together(net, a, b);
  await a.platform.handleIntent('salon:open', { gameId: REAL_ID });
  await until(net, 'invitation', () => b.state().invitation !== null);
  await b.platform.handleIntent('salon:join', null);
  await until(net, 'au salon', () => a.state().salon?.peerSeat === 'joined');
  await play(net, a, b);
  b.platform.gameEvents.failure({ reason: 'crashed', detail: '' });
  expect(b.state().notice).toMatchObject({ kind: 'game-crashed' });
  await until(net, 'fini', () => a.state().match === null);
  return { net, a, b, shelf, file };
}
/** Même taille, autre contenu: rien ne le voit sans l'empreinte. */
const alter = async (file: string): Promise<void> => {
  await writeFile(file, Buffer.alloc((await readFile(file)).length, 'x'));
};

describe('GP01: le jeu tombe en pleine partie', () => {
  it('fichier altéré: dès la première fois, Duo le trouve et le répare', async () => {
    const { net, a, b, file } = await crash((_shelf, name) => alter(name));
    await until(net, 'salon fermé', () => a.state().salon?.peerSeat !== 'joined');
    await eventually(() => {
      expect(kinds(b)).toContain('game-repaired');
      expect(shown(b)?.version).toBe('1.1.0');
    });
    expect((await readFile(file, 'utf8')).startsWith('xxx')).toBe(false);
    expect(b.state().notice).toMatchObject({ kind: 'game-crashed', salonClosed: true });
  });

  it('sans archive ni Internet: la carte dit quoi faire, au lieu de replanter', async () => {
    const { b } = await crash(async (shelf, name) => {
      await alter(name);
      await rm(path.join(shelf.dir, '1.1.0.duogame'));
    });
    await eventually(() => {
      expect(b.state().brokenGames?.[0]).toMatchObject({ id: REAL_ID, state: 'offline' });
    });
    expect(shown(b)).toBeUndefined();
  });

  it('fichiers justes: le jeu n’est pas accusé, et le salon reste ouvert', async () => {
    // Sans archive: condamné à tort, il ne se réparerait pas en silence.
    const { a, b } = await crash((shelf) => rm(path.join(shelf.dir, '1.1.0.duogame')));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(b.state().brokenGames).toEqual([]);
    expect(b.state().salon).not.toBeNull();
    expect(a.state().salon?.peerSeat).toBe('joined');
  });

  it('la durée du contrôle va au journal, sans chemin ni nom d’utilisateur', async () => {
    const entries: Readonly<Record<string, unknown>>[] = [];
    const { shelf } = await crash(
      () => Promise.resolve(),
      (event, data) => {
        if (event === 'game-files-checked') entries.push(data ?? {});
      },
    );
    await eventually(() => {
      expect(entries).toEqual([
        { id: REAL_ID, version: '1.1.0', result: 'same', ms: expect.any(Number) as number },
      ]);
    });
    expect(entries[0]?.ms).toBeGreaterThanOrEqual(0);
    expect(JSON.stringify(entries)).not.toContain(path.dirname(shelf.dir));
  });

  it('contrôle muet: rien n’est condamné, et la file des installations se libère', async () => {
    const { b, shelf } = await crash((made) => {
      silent = path.join('1.1.0', 'jeu.js');
      return rm(path.join(made.dir, '1.1.0.duogame'));
    });
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(b.state().brokenGames).toEqual([]);
    silent = null;
    await b.platform.handleIntent('salon:leave', null);
    expect(await shelf.library.importFile(packages.archive('1.1.0'))).toMatchObject({
      reason: 'not-newer',
    });
  });
});

it('GL07: la phrase vaut pour l’hôte comme pour l’invité', () => {
  const text = gameToastText('install-busy', '', '');
  expect(text).toContain('Sors du salon');
  expect(text).not.toContain('Ferme');
});
