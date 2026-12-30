// Vingt-sixième tranche du lot H, seconde partie: restes de la relecture du 30 décembre 2026 (DY02,
// DY06, DZ01 à DZ07, EB02, EB03, H4).
import type * as Fs from 'node:fs/promises';
import { readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { LocalHistory, type HistoryEntry } from '../../src/main/data/local-history';
import type { GameLibrary, LibraryHost } from '../../src/main/games/library';
import type { PlatformDeps } from '../../src/main/platform';
import { REAL_ID, makeLibrary, makePackages, type Packages, type Shelf } from './aides-jeux';
import {
  GAME_ID,
  bootMachine,
  settle,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from './aides-plateforme';

vi.setConfig({ testTimeout: 20_000 });

/** Pannes en cours, par fin de chemin: code du système. */
const faults = new Map<string, string>();
const reads: string[] = [];
const guard = (file: unknown): void => {
  for (const [name, code] of faults)
    if (String(file).endsWith(name)) throw Object.assign(new Error(code), { code });
};
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof Fs>();
  return {
    ...real,
    stat: (async (file: string) => {
      guard(file);
      return real.stat(file);
    }) as typeof real.stat,
    mkdir: (async (...args: Parameters<typeof real.mkdir>) => {
      guard(`mkdir ${args[0] as string}`);
      return real.mkdir(...args);
    }) as typeof real.mkdir,
    readFile: (async (...args: Parameters<typeof real.readFile>) => {
      reads.push(path.basename(args[0] as string));
      guard(args[0]);
      return real.readFile(...args);
    }) as typeof real.readFile,
  };
});

let packages: Packages;
beforeAll(async () => {
  packages = await makePackages(['1.0.0', '1.1.0']);
});

const libraries: GameLibrary[] = [];
let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  faults.clear();
  vi.restoreAllMocks();
  for (const library of libraries.splice(0)) library.stop();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});
const eventually = (check: () => void | Promise<void>): Promise<void> =>
  vi.waitFor(check, { timeout: 10_000 });

type Options = Omit<Parameters<typeof makeLibrary>[0], 'packages' | 'host'>;
interface Duo {
  readonly net: SimNetwork;
  readonly a: Machine;
  readonly b: Machine;
  readonly here: Shelf;
  readonly there: Shelf;
}
/** Deux vrais Duo, chacun sa vraie bibliothèque, branchés comme dans `index.ts`. */
async function duo(options: { a?: Options; b?: Options } = {}): Promise<Duo> {
  const net = new SimNetwork({ seed: 9 });
  const machines: Machine[] = [];
  running = { net, machines };
  const one = async (name: 'Camille' | 'Sacha', more: Options = {}): Promise<[Machine, Shelf]> => {
    let library: GameLibrary | null = null;
    const deps: Partial<PlatformDeps> = {
      brokenGames: () => library?.brokenDetails() ?? [],
      missingGame: (id) =>
        library?.missing(id) ?? { reading: false, name: null, unavailable: false },
      updates: {
        checkIfStale: () => undefined,
        retry: () => library?.retry(),
        playAnyway: (id) => library?.updater?.playAnyway(id),
      },
    };
    const machine = await bootMachine(net, name, await tempDir(name), { deps });
    machines.push(machine);
    const shelf = await makeLibrary({
      packages,
      host: (): LibraryHost => machine.platform,
      ...more,
    });
    ({ library } = shelf);
    libraries.push(library);
    return [machine, shelf];
  };
  const [a, here] = await one('Camille', options.a);
  const [b, there] = await one('Sacha', options.b);
  await together(net, a, b);
  return { net, a, b, here, there };
}
async function meet({ net, a, b }: Duo, host: Machine = a): Promise<void> {
  const guest = host === a ? b : a;
  await host.platform.handleIntent('salon:open', { gameId: REAL_ID });
  await until(net, 'invitation', () => guest.state().invitation !== null);
  await guest.platform.handleIntent('salon:join', null);
  await until(net, 'au salon', () => host.state().salon?.peerSeat === 'joined');
}
const kinds = (machine: Machine): string[] => machine.state().toasts.map(({ kind }) => kind);
const shown = (machine: Machine) => machine.state().games.find(({ id }) => id === REAL_ID);
const spoil = async (shelf: Shelf, version = '1.1.0'): Promise<void> => {
  await writeFile(path.join(shelf.dir, version, 'jeu.js'), '');
};

describe('EB03 et DZ03: jeu trouvé abîmé pendant le salon, la raison arrive en face', () => {
  for (const [who, kind, wrong] of [
    ['l’invité', 'left-broken', 'left-salon'],
    ['l’hôte', 'closed-broken', 'closed-salon'],
  ] as const)
    it(`abîmé chez ${who}`, async () => {
      const both = await duo({ a: { online: { up: false } }, b: { online: { up: false } } });
      const { net, a, b, here, there } = both;
      for (const { library } of [here, there]) {
        await library.importFile(packages.archive('1.1.0'));
        library.start();
      }
      await meet(both);
      const [faulty, shelf, other] = who === 'l’hôte' ? [a, here, b] : [b, there, a];
      await spoil(shelf);
      shelf.library.recheck();
      await until(net, 'dit en face', () => kinds(other).includes(kind));
      expect(kinds(other)).not.toContain(wrong);
      expect(faulty.state().notice).toMatchObject({ kind: 'game-broken' });
      await until(net, 'salon', () => faulty.state().salon === null);
      if (who === 'l’hôte') expect(other.state().salon).toBeNull();
      else expect(other.state().salon?.peerSeat).toBe('waiting');
      // Réparé, on se retrouve; un départ ordinaire redevient un départ ordinaire.
      await eventually(() => {
        expect(shown(faulty)).toBeDefined();
      });
      if (who === 'l’hôte') await meet(both);
      else {
        await until(net, 'réinvité', () => b.state().invitation !== null);
        await b.platform.handleIntent('salon:join', null);
        await until(net, 'revenu', () => a.state().salon?.peerSeat === 'joined');
      }
      if (who === 'l’hôte') await a.platform.handleIntent('salon:close', null);
      else await b.platform.handleIntent('salon:leave', null);
      await until(net, 'ordinaire', () => kinds(other).includes(wrong));
    });
});

describe('DZ04: de la cause réelle à ce que lit la carte', () => {
  for (const [title, online, state, why] of [
    ['paquet mauvais', { bytes: Buffer.from('mauvais') }, 'failed', 'refused'],
    ['Duo trop ancien', { sdk: '9.0' }, 'failed', 'unsupported'],
    ['plus ancien au catalogue', { version: '1.0.0' }, 'failed', 'not-found'],
    ['adresse morte', { status: 404 }, 'failed', undefined],
    ['hors ligne', { up: false }, 'offline', undefined],
  ] as const)
    it(title, async () => {
      const { a, here } = await duo({ a: { online } });
      await here.library.importFile(packages.archive('1.1.0'));
      await rm(path.join(here.dir, '1.1.0.duogame'));
      await spoil(here);
      here.library.start();
      here.library.recheck();
      await eventually(() => {
        const [card] = a.state().brokenGames ?? [];
        expect([card?.state, card?.why]).toEqual([state, why]);
      });
    });

  it('disque plein, puis fichiers tenus', async () => {
    const { a, here } = await duo({ a: { online: { up: false } } });
    await here.library.importFile(packages.archive('1.1.0'));
    await spoil(here);
    faults.set(`mkdir ${here.dir}`, 'ENOSPC');
    here.library.start();
    here.library.recheck();
    const card = () => a.state().brokenGames?.[0];
    await eventually(() => {
      expect(card()).toMatchObject({ state: 'disk-full' });
    });
    faults.set(`mkdir ${here.dir}`, 'EACCES');
    await a.platform.handleIntent('update:retry', null);
    await eventually(() => {
      expect(card()).toMatchObject({ state: 'failed', why: 'held' });
    });
  });
});

describe('mise à jour d’un jeu sain, de bout en bout', () => {
  it('DZ05: Internet n’est en cause que si le catalogue ne répond pas', async () => {
    const { a, here } = await duo({ a: { online: { status: 404 } } });
    await here.library.importFile(packages.archive('1.0.0'));
    await here.library.updater?.check();
    expect([shown(a)?.update, a.state().updateCheck]).toMatchObject([
      { kind: 'failed', cause: 'download' },
      { kind: 'ok' },
    ]);
    here.online.up = false;
    await here.library.updater?.check();
    expect([shown(a)?.update, a.state().updateCheck]).toMatchObject([
      { kind: 'failed', cause: 'download' },
      { kind: 'unreachable' },
    ]);
  });

  it('DZ01: paquet refusé: « Réessayer » reste à l’écran, et le redemande', async () => {
    const { a, here } = await duo({ a: { online: { bytes: Buffer.from('mauvais') } } });
    await here.library.importFile(packages.archive('1.0.0'));
    for (let turn = 0; turn < 3; turn += 1) await here.library.updater?.check();
    // Le bandeau, et son bouton, tiennent à cet état.
    expect(shown(a)?.update).toMatchObject({ kind: 'failed', playAnyway: false });
    expect(here.online.downloads).toBe(1);
    here.online.bytes = null;
    await a.platform.handleIntent('update:retry', null);
    await eventually(() => {
      expect(shown(a)?.version).toBe('1.1.0');
    });
    expect(here.online.downloads).toBe(2);
  });
});

describe('version fournie avec Duo, jouée à la place de la récente', () => {
  async function spoilt(): Promise<Duo> {
    const both = await duo({
      a: { bundled: true, online: { up: false } },
      b: { bundled: true, online: { up: false } },
    });
    const { a, here, there } = both;
    await here.library.importFile(packages.archive('1.1.0'));
    await there.library.first(1000).then(({ games }) => both.b.platform.setGames(games));
    await rm(path.join(here.dir, '1.1.0.duogame'));
    await spoil(here);
    here.library.start();
    here.library.recheck();
    await eventually(() => {
      expect(shown(a)).toMatchObject({ version: '1.0.0', newerBroken: 'waiting' });
    });
    return both;
  }

  it('H4: l’avis dit ce qui se joue, et n’envoie pas chercher un jeu abîmé', async () => {
    const { a } = await spoilt();
    expect(a.state().toasts).toContainEqual(
      expect.objectContaining({ kind: 'game-newer-unreadable', version: '1.0.0' }),
    );
    expect(kinds(a)).not.toContain('game-unreadable');
  });

  it('DZ07: M-34 avec l’invité présent et prêt: rien ne part, rien n’est remplacé', async () => {
    const both = await spoilt();
    const { net, a, b } = both;
    // Le jeu de l'essai n'a pas de sauvegarde: on lui en donne, comme au manifeste.
    for (const machine of [a, b]) {
      const { games } = machine.platform as unknown as {
        games: Map<string, { manifest: { saves: unknown } }>;
      };
      const game = games.get(REAL_ID);
      if (game !== undefined)
        game.manifest.saves = {
          slots: 1,
          maxBytes: 4_194_304,
          moments: ['auto', 'exit'],
          autosaveSeconds: 300,
        };
    }
    await a.saves.write(REAL_ID, {
      label: 'Soirée 1.1',
      progress: null,
      dataSchema: 3,
      gameVersion: '1.1.0',
      data: new TextEncoder().encode('{"count":7}'),
    });
    await a.platform.refreshSaveSummaries();
    const before = await a.saves.head(REAL_ID);
    await meet(both);
    await until(net, 'invité prêt', () => a.state().salon?.saveSyncing === false);
    await b.platform.handleIntent('salon:ready', { ready: true });
    await until(net, 'prêt', () => a.state().salon?.peerReady === true);
    expect(a.state().salon?.saveNote).toEqual({ kind: 'newer', version: '1.1.0' });
    expect(await a.platform.handleIntent('salon:ready', { ready: true })).toMatchObject({
      ok: false,
    });
    await settle(net, 8000);
    expect([a.state().match, b.state().match]).toEqual([null, null]);
    expect(await a.saves.head(REAL_ID)).toEqual(before);
  });
});

describe('EB02: invitation à un jeu absent, que rien ne permet d’installer', () => {
  it('disque plein, fichiers tenus, puis Duo trop ancien: chacun sa raison', async () => {
    const both = await duo();
    const { net, a, b, here, there } = both;
    await here.library.importFile(packages.archive('1.1.0'));
    faults.set(`mkdir ${there.dir}`, 'ENOSPC');
    await there.library.updater?.check();
    await a.platform.handleIntent('salon:open', { gameId: REAL_ID });
    await until(net, 'invitation', () => (b.state().blockedInvitation ?? null) !== null);
    expect(b.state().blockedInvitation).toMatchObject({ reason: 'unavailable', why: 'disk-full' });
    faults.set(`mkdir ${there.dir}`, 'EACCES');
    await there.library.updater?.retry();
    expect(b.state().blockedInvitation).toMatchObject({ reason: 'unavailable', why: 'held' });
    faults.clear();
    there.online.sdk = '9.0';
    await there.library.updater?.check();
    expect(b.state().blockedInvitation).toMatchObject({
      reason: 'unavailable',
      why: 'unsupported',
    });
    there.online.sdk = '1.0';
    await b.platform.handleIntent('update:retry', null);
    await until(net, 'installé', () => b.state().invitation !== null);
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

describe('historique dont une séance est tenue', () => {
  it('DY02: écrire ne relit pas les autres, et ne patiente pas de nouveau', async () => {
    const dir = await tempDir('A');
    const seed = new LocalHistory(dir);
    for (const matchId of ['une', 'deux', 'trois']) await seed.record(entry({ matchId }));
    faults.set('-deux.json', 'EBUSY');
    const history = new LocalHistory(dir);
    expect(await history.all(GAME_ID)).toHaveLength(2);
    reads.length = 0;
    const from = performance.now();
    for (let turn = 0; turn < 5; turn += 1)
      await history.record(entry({ matchId: `neuve-${String(turn)}` }));
    // Une patience d'une seconde par écriture en demanderait cinq.
    expect(performance.now() - from).toBeLessThan(900);
    expect(reads.filter((name) => /-(une|trois)\.json$/.test(name))).toEqual([]);
    expect(await history.all(GAME_ID)).toHaveLength(7);
    faults.clear();
    const all = await history.all(GAME_ID);
    expect(all).toHaveLength(8);
    expect(history.isPartial(GAME_ID)).toBe(false);
  });

  it('DY02: une séance complétée pendant ce temps se relit complétée', async () => {
    const dir = await tempDir('A');
    const seed = new LocalHistory(dir);
    for (const matchId of ['une', 'deux']) await seed.record(entry({ matchId }));
    faults.set('-deux.json', 'EBUSY');
    const history = new LocalHistory(dir);
    await history.all(GAME_ID);
    await history.assign(GAME_ID, ['a', 'b'], new Set(['une']));
    expect((await history.all(GAME_ID))[0]?.members).toEqual(['a', 'b']);
  });

  it('DY06: lecture incomplète: une horloge fausse ne change pas l’ordre', async () => {
    const dir = await tempDir('A');
    const seed = new LocalHistory(dir);
    // La dernière jouée, datée de travers ici et juste en face.
    await seed.record(
      entry({
        matchId: 'derniere',
        endedAt: '2026-01-01T00:00:00.000Z',
        otherEnd: '2026-12-29T22:00:00.000Z',
        progress: 0.9,
      }),
    );
    await seed.record(entry({ matchId: 'avant', progress: 0.5 }));
    await seed.record(
      entry({ matchId: 'ancienne', endedAt: '2026-12-20T20:00:00.000Z', progress: 0.1 }),
    );
    const net = new SimNetwork({ seed: 9 });
    const a = await bootMachine(net, 'Camille', dir);
    running = { net, machines: [a] };
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    const ends = (): unknown => a.state().salon?.history.map(({ progress }) => progress);
    await until(net, 'lues', () => a.state().salon?.history.length === 3);
    const whole = ends();
    expect(whole).toEqual([0.9, 0.5, 0.1]);
    faults.set('-ancienne.json', 'EBUSY');
    (a.history as unknown as { loaded: Map<string, unknown> }).loaded.clear();
    const platform = a.platform as unknown as { loadHistory(gameId: string): void };
    platform.loadHistory(GAME_ID);
    await eventually(() => {
      expect(a.history.isPartial(GAME_ID)).toBe(true);
    });
    await settle(net, 300);
    expect(ends()).toEqual(whole);
    expect(await readdir(path.join(dir, 'historique-local', GAME_ID))).toHaveLength(3);
  });
});
