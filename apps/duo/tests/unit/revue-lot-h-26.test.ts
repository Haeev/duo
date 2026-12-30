// Vingt-cinquième tranche du lot H, les mineurs (relecture du 30 décembre 2026, 5 h 20).
import type * as Fs from 'node:fs/promises';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { LocalHistory, mergeEntries, type HistoryEntry } from '../../src/main/data/local-history';
import { GameInstaller } from '../../src/main/games/installer';
import type { BrokenGame, GameLibrary } from '../../src/main/games/library';
import type { PlatformDeps } from '../../src/main/platform';
import type { GameUpdateView } from '../../src/shared/updates';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import {
  GAME_ID,
  bootMachine,
  gameEntry,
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

/** Fichiers ou dossiers tenus, par fin de chemin. */
const held = new Set<string>();
const guard = (file: unknown): void => {
  if ([...held].some((name) => String(file).endsWith(name)))
    throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
};
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    stat: (async (file: string) => {
      guard(file);
      return real.stat(file);
    }) as typeof real.stat,
    readdir: (async (...args: Parameters<typeof real.readdir>) => {
      guard(args[0]);
      return real.readdir(...args);
    }) as typeof real.readdir,
    readFile: (async (...args: Parameters<typeof real.readFile>) => {
      guard(args[0]);
      return real.readFile(...args);
    }) as typeof real.readFile,
    open: async (...args: Parameters<typeof real.open>) => {
      guard(args[0]);
      return real.open(...args);
    },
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
  vi.restoreAllMocks();
  for (const library of libraries.splice(0)) library.stop();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});
const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });

async function one(deps: Partial<PlatformDeps> = {}): Promise<{ net: SimNetwork; a: Machine }> {
  const net = new SimNetwork({ seed: 9 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'), { deps });
  running = { net, machines: [a] };
  return { net, a };
}
async function two(
  deps: { a?: Partial<PlatformDeps>; b?: Partial<PlatformDeps> } = {},
): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
  const { net, a } = await one(deps.a);
  const b = await bootMachine(net, 'Sacha', await tempDir('B'), { deps: deps.b ?? {} });
  running?.machines.push(b);
  await together(net, a, b);
  return { net, a, b };
}
/** Une plateforme et sa vraie bibliothèque. */
async function withLibrary(
  options: Omit<Parameters<typeof makeLibrary>[0], 'packages' | 'host'> = {},
): Promise<{ net: SimNetwork; a: Machine; shelf: Shelf }> {
  let library: GameLibrary | null = null;
  const { net, a } = await one({
    brokenGames: () => library?.brokenDetails() ?? [],
    gamesFolder: () => library?.folder() ?? null,
  });
  const shelf = await makeLibrary({ packages, host: () => a.platform, ...options });
  ({ library } = shelf);
  libraries.push(library);
  return { net, a, shelf };
}
const shown = (a: Machine) => a.state().games.find(({ id }) => id === REAL_ID);

describe('bibliothèque', () => {
  it('DW02: dossier installé disparu, plus ancienne fournie: un téléchargement, et la récente revient', async () => {
    const { a, shelf } = await withLibrary({ bundled: true });
    await shelf.library.importFile(packages.archive('1.1.0'));
    for (const name of ['1.1.0', '1.1.0.duogame'])
      await rm(path.join(shelf.dir, name), { recursive: true });
    await shelf.library.first(1000);
    shelf.library.start();
    await eventually(async () => {
      await shelf.library.updater?.check();
      expect(shown(a)?.version).toBe('1.1.0');
    });
    await shelf.library.updater?.check();
    expect(shelf.online.downloads).toBe(1);
  });

  it('DW03: un fichier tenu un instant ne ramène pas à la version fournie, plus ancienne', async () => {
    const { a, shelf } = await withLibrary({ bundled: true, online: { up: false } });
    await shelf.library.importFile(packages.archive('1.1.0'));
    held.add(path.join(REAL_ID, '1.1.0', 'jeu.js'));
    const seen: (string | undefined)[] = [];
    const set = a.platform.setGames.bind(a.platform);
    vi.spyOn(a.platform, 'setGames').mockImplementation(async (games) => {
      seen.push(games.find(({ manifest }) => manifest.id === REAL_ID)?.manifest.version);
      if (seen.length === 2) held.clear();
      await set(games);
    });
    shelf.library.start();
    shelf.library.recheck();
    await eventually(() => {
      expect(seen.length).toBeGreaterThan(2);
    });
    expect(new Set(seen)).toEqual(new Set(['1.1.0']));
  });

  it('DW04: paquet refusé d’un jeu sain: l’échec reste d’une recherche à l’autre', async () => {
    const { a, shelf } = await withLibrary({ online: { bytes: Buffer.from('mauvais') } });
    await shelf.library.importFile(packages.archive('1.0.0'));
    for (let turn = 0; turn < 3; turn += 1) {
      await shelf.library.updater?.check();
      expect(shown(a)?.update).toMatchObject({ kind: 'failed', why: 'refused' });
    }
    expect(shelf.online.downloads).toBe(1);
  });

  it('DW05: paquet retiré par un autre programme: tenu, et non mauvais', async () => {
    const dir = await tempDir('installeur');
    const installer = new GameInstaller({
      gamesDir: path.join(dir, 'games'),
      trustedKeys: [],
      effectiveVersion: () => null,
    });
    const archive = path.join(dir, 'parti.duogame');
    expect(await installer.install({ archive, move: true })).toMatchObject({
      reason: 'io',
      cause: 'locked',
    });
    // Un fichier choisi par le joueur, lui, n'est simplement pas bon.
    expect(await installer.install({ archive, move: false })).toMatchObject({ reason: 'invalid' });
  });

  it('DW06: téléchargement muet: abandonné, et dit', async () => {
    const { a, shelf } = await withLibrary({
      downloadStallMs: 60,
      online: {
        body: () =>
          new ReadableStream({
            start: (controller) => {
              controller.enqueue(new Uint8Array(10));
            },
          }),
      },
    });
    await shelf.library.importFile(packages.archive('1.0.0'));
    expect(await shelf.library.updater?.check()).toMatchObject({
      kind: 'failed',
      step: 'download',
    });
    expect(shown(a)?.update).toMatchObject({ kind: 'failed', cause: 'download' });
  });

  it('H1: un catalogue qui répond mal n’accuse pas Internet', async () => {
    const { a, shelf } = await withLibrary({ online: { catalogueStatus: 503 } });
    await shelf.library.updater?.check();
    expect(a.state().updateCheck).toEqual({ kind: 'unreachable', answered: true });
    shelf.online.up = false;
    await shelf.library.updater?.check();
    expect(a.state().updateCheck).toEqual({ kind: 'unreachable' });
  });

  it('EB06: dossier des jeux tenu, puis illisible: jamais « aucun jeu »', async () => {
    const { a, shelf } = await withLibrary();
    await mkdir(path.dirname(shelf.dir), { recursive: true });
    held.add('games');
    await shelf.library.first(1000);
    expect(a.state().gamesFolder).toBe('reading');
    shelf.library.start();
    await eventually(() => {
      expect(a.state().gamesFolder).toBe('unreadable');
    });
    held.clear();
    shelf.library.retry();
    await eventually(() => {
      expect(a.state().gamesFolder).toBeNull();
    });
  });
});

describe('salon', () => {
  const check = { kind: 'ok' } as const;
  const failed: GameUpdateView = {
    kind: 'failed',
    version: '1.1.0',
    playAnyway: false,
    cause: 'install',
    why: 'disk-full',
  };

  it('DX02: la version d’en face demande un Duo plus récent', async () => {
    const { shelf } = await withLibrary({ online: { sdk: '9.0' } });
    await shelf.library.updater?.check();
    expect(shelf.library.needsNewerDuo(REAL_ID)).toBe(true);
    expect(shelf.library.needsNewerDuo('inconnu')).toBe(false);
    for (const machine of running?.machines ?? [])
      if (running) await shutdown(running.net, machine);
    const { net, a, b } = await two({ b: { needsNewerDuo: () => true } });
    await openSalon(net, a, b);
    expect(b.state().salon?.versionGap).toBeNull();
    await a.platform.setGames([gameEntry('1.1.0')]);
    await until(net, 'écart', () => (b.state().salon?.versionGap ?? null) !== null);
    expect(b.state().salon?.versionGap).toMatchObject({ kind: 'self-older', needsDuo: true });
  });

  it('DX04: « C’est parti » revient quand « Jouer quand même » accepte l’échec', async () => {
    const { net, a } = await two();
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    await a.platform.handleIntent('salon:ready', { ready: true });
    a.platform.setInstalling(GAME_ID, '1.1.0', true);
    a.platform.setUpdates({
      check,
      games: new Map([[GAME_ID, { kind: 'installing', version: '1.1.0' }]]),
    });
    a.platform.setInstalling(GAME_ID, '1.1.0', false);
    a.platform.setUpdates({ check, games: new Map([[GAME_ID, failed]]) });
    expect(a.state().salon?.selfReady).toBe(false);
    a.platform.setUpdates({ check, games: new Map([[GAME_ID, { ...failed, playAnyway: true }]]) });
    expect(a.state().salon?.selfReady).toBe(true);
  });

  it('DX04: s’il a dit « Pas encore » entre-temps, rien ne revient', async () => {
    const { net, a } = await two();
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'comparées', () => a.state().salon?.saveSyncing === false);
    await a.platform.handleIntent('salon:ready', { ready: true });
    a.platform.setInstalling(GAME_ID, '1.1.0', true);
    await a.platform.handleIntent('salon:ready', { ready: false });
    a.platform.setInstalling(GAME_ID, '1.1.0', false);
    expect(a.state().salon?.selfReady).toBe(false);
  });

  it('DX05: « Rejoindre » pendant une recherche passe; pendant une mise à jour, non', async () => {
    const { net, a, b } = await two();
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'invitation', () => b.state().invitation !== null);
    b.platform.setUpdates({
      check,
      games: new Map([[GAME_ID, { kind: 'available', version: '1.1.0' }]]),
    });
    expect(await b.platform.handleIntent('salon:join', null)).toMatchObject({ ok: false });
    b.platform.setUpdates({ check: { kind: 'checking' }, games: new Map() });
    expect(await b.platform.handleIntent('salon:join', null)).toEqual({ ok: true });
  });

  it('EB03 et EB07: jeu trouvé abîmé au salon: la fenêtre dit qu’il s’est fermé', async () => {
    let list: BrokenGame[] = [];
    const { net, a, b } = await two({ a: { brokenGames: () => list } });
    await openSalon(net, a, b);
    list = [{ id: GAME_ID, name: 'Jeu d’essai', mending: false, cause: 'stuck' }];
    await a.platform.setGames([]);
    await until(net, 'fermé', () => b.state().salon === null);
    expect(a.state().notice).toEqual({ kind: 'game-broken', gameName: 'Jeu d’essai' });
    expect(a.state().brokenGames?.[0]).toMatchObject({ state: 'failed', why: 'stuck' });
  });

  it('EB05: l’import raté dit sa cause', async () => {
    for (const [cause, kind] of [
      ['disk-full', 'install-failed'],
      ['locked', 'install-held'],
      ['other', 'install-error'],
    ] as const) {
      const { net, a } = await one({
        installFromFile: () => Promise.resolve({ ok: false, reason: 'io', detail: '', cause }),
      });
      await a.platform.handleIntent('library:install-file', null);
      expect(a.state().toasts.at(-1)?.kind).toBe(kind);
      await shutdown(net, a);
      running = null;
    }
  });
});

const entry = (more: Partial<HistoryEntry> = {}): HistoryEntry => ({
  schema: 1,
  matchId: 'seance',
  gameId: GAME_ID,
  gameVersion: '1.0.0',
  play: 'session',
  role: 'host',
  endedAt: '2026-12-29T20:00:00.000Z',
  durationMs: 3_600_000,
  reason: 'stopped',
  outcome: null,
  progress: 0.3,
  stats: [],
  measured: true,
  ...more,
});

describe('historique', () => {
  it('DY01: un marqueur d’arrêt périmé ne raccourcit pas la vraie fin de cette machine', () => {
    const marker = entry({ reason: 'crash', durationMs: 600_000 });
    for (const [a, b] of [
      [marker, entry()],
      [entry(), marker],
    ] as const)
      expect(mergeEntries(a, b)).toMatchObject({ durationMs: 3_600_000, reason: 'stopped' });
    // D'une machine à l'autre, la règle de l'ADR 0030 ne change pas.
    expect(mergeEntries(entry(), marker, 'peer').durationMs).toBe(600_000);
  });

  it('DY03: une vraie fin qui n’a pas pu s’inscrire se retrouve au lancement suivant, sans arrêt brutal', async () => {
    const { net, a, b } = await two();
    await openSalon(net, a, b);
    await play(net, a, b);
    const refused = Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
    const record = vi.spyOn(a.history, 'record').mockRejectedValue(refused);
    // Ni d'ici, ni venue de l'autre ordinateur.
    vi.spyOn(a.history, 'absorb').mockRejectedValue(refused);
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'fin', () => a.state().end !== null);
    await settle(net, 3000);
    expect(record).toHaveBeenCalled();
    const { dir } = a;
    await shutdown(net, b);
    await shutdown(net, a);
    running = null;
    vi.restoreAllMocks();
    const again = await bootMachine(net, 'Camille', dir);
    running = { net, machines: [again] };
    expect((await again.history.all(GAME_ID)).map(({ reason }) => reason)).toEqual(['stopped']);
    expect(again.state().notice).toBeNull();
  });

  it('DY04: tenue pendant l’échange, une séance d’ici ne se fait pas remplacer', async () => {
    const dir = await tempDir('A');
    const mine = entry({ stats: [{ label: 'Jours vécus', value: '9' }] });
    await new LocalHistory(dir).record(mine);
    held.add('-seance.json');
    const history = new LocalHistory(dir);
    expect(await history.all(GAME_ID)).toEqual([]);
    const theirs = { ...entry({ role: 'guest' }), members: ['a', 'b'] };
    expect(await history.absorb(GAME_ID, [theirs])).toBe(0);
    held.clear();
    expect(await history.all(GAME_ID)).toEqual([mine]);
  });

  it('DY05: une séance tenue reste montrée quand l’autre ordinateur s’en va', async () => {
    const dir = await tempDir('A');
    for (const matchId of ['une', 'deux'])
      await new LocalHistory(dir).record(entry({ matchId, members: undefined }));
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', dir);
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    await together(net, a, b);
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'deux séances', () => a.state().salon?.history.length === 2);
    held.add('-deux.json');
    (a.history as unknown as { loaded: Map<string, unknown> }).loaded.clear();
    await shutdown(net, b);
    running = { net, machines: [a] };
    await until(net, 'parti', () => a.state().peer.status !== 'present', 60_000);
    await settle(net, 500);
    expect(a.state().salon?.history).toHaveLength(2);
  });
});
