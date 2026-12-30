// Vingt-cinquième tranche du lot H (relecture du 30 décembre 2026, 5 h 20): réparation tenue par
// l'antivirus (DW01), jeux dits après la comparaison du code (DX01), mise à jour depuis le salon (DX03).
import type * as Fs from 'node:fs/promises';
import { readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameLibrary } from '../../src/main/games/library';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import {
  GAME_ID,
  bootMachine,
  gameEntry,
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
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('DW01: la 1.1.0 réparée, puis tenue par l’antivirus, la 1.0.0 fournie avec Duo', () => {
  async function repaired(): Promise<{ a: Machine; shelf: Shelf; events: string[] }> {
    const net = new SimNetwork({ seed: 9 });
    let library: GameLibrary | null = null;
    const a = await bootMachine(net, 'Camille', await tempDir('A'), {
      deps: { brokenGames: () => library?.brokenDetails() ?? [] },
    });
    running = { net, machines: [a] };
    const events: string[] = [];
    const shelf = await makeLibrary({
      packages,
      host: () => a.platform,
      bundled: true,
      online: { up: false },
      onEvent: (event) => {
        events.push(event);
        // L'antivirus examine ce qui vient d'être écrit.
        if (event === 'game-repaired') held.add(path.join(REAL_ID, '1.1.0', 'jeu.js'));
      },
    });
    ({ library } = shelf);
    libraries.push(library);
    await library.importFile(packages.archive('1.1.0'));
    await writeFile(path.join(shelf.dir, '1.1.0', 'jeu.js'), '');
    library.start();
    library.recheck();
    await eventually(() => {
      expect(events).toContain('game-repaired');
    });
    return { a, shelf, events };
  }
  const version = (a: Machine): string | undefined =>
    a.state().games.find(({ id }) => id === REAL_ID)?.version;
  const kinds = (a: Machine): string[] => a.state().toasts.map(({ kind }) => kind);

  it('rien ne s’efface, rien ne se dit réparé; lâchée, elle revient', async () => {
    const { a, shelf } = await repaired();
    await pause(30);
    expect(await readdir(shelf.dir)).toEqual(expect.arrayContaining(['1.1.0', '1.1.0.duogame']));
    expect(kinds(a)).not.toContain('game-repaired');
    held.clear();
    await eventually(() => {
      expect(version(a)).toBe('1.1.0');
      expect(kinds(a).filter((kind) => kind === 'game-repaired')).toHaveLength(1);
    });
    expect(await readdir(shelf.dir)).toEqual(expect.arrayContaining(['1.1.0', '1.1.0.duogame']));
  });

  it('tenue plus longtemps: toujours là', async () => {
    const { shelf } = await repaired();
    await pause(600);
    expect(await readdir(shelf.dir)).toEqual(expect.arrayContaining(['1.1.0', '1.1.0.duogame']));
  });
});

it('DX01: jeu mis à jour pendant la comparaison du code: aucun écart après l’accord', async () => {
  const net = new SimNetwork({ seed: 9 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const first = await bootMachine(net, 'Sacha', await tempDir('B'));
  await together(net, a, first);
  await until(net, 'duo formé', () => a.journal.some((line) => line.event === 'duo-forme'));
  await shutdown(net, first);
  for (const name of ['reseau.json', 'reseau.json.bak'])
    await rm(path.join(first.dir, name), { force: true });
  const b = await bootMachine(net, 'Sacha', first.dir);
  running = { net, machines: [a, b] };
  const code = (machine: Machine): string | null => machine.state().pairing?.code ?? null;
  await until(net, 'code aux deux', () => code(a) !== null && code(b) !== null);
  for (const machine of [a, b]) await machine.platform.setGames([gameEntry('1.1.0')]);
  for (const machine of [a, b])
    await machine.platform.handleIntent('pairing:accept', { code: code(machine) ?? '' });
  await together(net, a, b);
  await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
  await until(net, 'invité', () => b.state().invitation !== null);
  await b.platform.handleIntent('salon:join', null);
  await until(net, 'au salon', () => a.state().salon?.peerSeat === 'joined');
  net.clock.advance(1000);
  for (const machine of [a, b]) expect(machine.state().salon?.versionGap).toBeNull();
});

it('DX03: échec, « Jouer quand même », salon en écart, puis « Mettre à jour maintenant »', async () => {
  const net = new SimNetwork({ seed: 9 });
  let guest: GameLibrary | null = null;
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const b = await bootMachine(net, 'Sacha', await tempDir('B'), {
    deps: {
      brokenGames: () => guest?.brokenDetails() ?? [],
      updates: {
        checkIfStale: () => undefined,
        retry: () => guest?.retry(),
        playAnyway: (id) => guest?.updater?.playAnyway(id),
      },
    },
  });
  running = { net, machines: [a, b] };
  const host = await makeLibrary({ packages, host: () => a.platform });
  const shelf = await makeLibrary({ packages, host: () => b.platform, online: { status: 503 } });
  guest = shelf.library;
  libraries.push(host.library, guest);
  await host.library.importFile(packages.archive('1.1.0'));
  await guest.importFile(packages.archive('1.0.0'));
  await guest.updater?.check();
  await together(net, a, b);
  await b.platform.handleIntent('update:play-anyway', { gameId: REAL_ID });
  await a.platform.handleIntent('salon:open', { gameId: REAL_ID });
  await until(net, 'invité', () => b.state().invitation !== null);
  await b.platform.handleIntent('salon:join', null);
  await until(net, 'écart', () => b.state().salon?.versionGap?.kind === 'self-older');
  // Ce que le salon montre: l'échec accepté, sa cause, et de quoi réessayer (tests/e2e/jeu-abime).
  expect(b.state().salon?.game.update).toMatchObject({ kind: 'failed', playAnyway: true });
  shelf.online.status = 200;
  await b.platform.handleIntent('update:retry', null);
  await until(net, 'plus d’écart', () =>
    [a, b].every((machine) => machine.state().salon?.versionGap === null),
  );
  expect(b.state().salon?.game.version).toBe('1.1.0');
});
