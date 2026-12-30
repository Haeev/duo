// Un seul des deux ordinateurs passe à cette version, l'autre reste en Duo 0.4.0: une soirée entière,
// puis la mise à jour du second. Les deux programmes sont les vrais, sur un réseau simulé.
import { mkdir, readFile, readdir, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalSaves, type SaveWrite } from '../../src/main/data/local-saves';
import type { Journal } from '../../src/main/journal';
import { NetworkLiaison } from '../../src/main/liaison/network-liaison';
import type { AppWindow } from '../../src/main/window';
import {
  FakeGame,
  GAME_ID,
  backToSalon,
  bootMachine,
  closeSalon,
  eventually,
  gameEntry,
  openSalon,
  settle,
  shutdown,
  tempDir,
  together,
  until,
  type Machine,
} from '../unit/aides-plateforme';
import frozen from '../unit/donnees/dossiers-0-4-0.json';
import * as old from './ancien';

vi.setConfig({ testTimeout: 60_000 });

type Name = 'Camille' | 'Sacha';
type Files = Record<string, { modifie: string; texte: string }>;
const ADDRESSES = { Camille: '192.168.1.10', Sacha: '192.168.1.20' } as const;
const COLORS = { Camille: 'orb', Sacha: 'crescent' } as const;

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});

/** Demandes de code vues par l'un ou l'autre programme. */
const asked: string[] = [];
const journalOf = (name: string, lines: Machine['journal'][number][]): Journal => ({
  write: (level, _module, event, details) => {
    if (event === 'rattachement-demande') asked.push(name);
    lines.push(details === undefined ? { level, event } : { level, event, details });
  },
  flush: () => Promise.resolve(),
});

async function restore(name: Name): Promise<string> {
  const dir = await tempDir(name);
  for (const [file, { modifie, texte }] of Object.entries(frozen[name].fichiers as Files)) {
    const target = path.join(dir, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, texte);
    await utimes(target, new Date(modifie), new Date(modifie));
  }
  return dir;
}

/** Comme l'`index.ts` de la 0.4.0. */
async function stay(net: SimNetwork, name: Name, dir: string): Promise<Machine> {
  const store = new old.MachineStore(dir);
  const loaded = await store.load();
  if ('kind' in loaded) throw new Error('dossier trop récent');
  const lines: Machine['journal'][number][] = [];
  const journal = journalOf(name, lines);
  const liaison = new old.NetworkLiaison({
    journal,
    network: { peers: [], allowLoopback: false },
    storePath: path.join(dir, 'reseau.json'),
    computerName: name,
    driver: net.addHost(ADDRESSES[name]),
    displayNow: () => net.clock.now(),
  });
  const saves = new old.LocalSaves(dir);
  const history = new old.LocalHistory(dir);
  const game = new FakeGame();
  // Le pont 1.3 n'existe pas encore: pas de résumé joint aux sauvegardes.
  game.tellsProgress = false;
  const platform = new old.Platform({
    journal,
    store,
    saves,
    history,
    liaison,
    machineId: loaded.machineId,
    appVersion: old.OLD_VERSION,
    platform: 'linux',
    profile: { pseudo: name, color: COLORS[name] },
    settings: { ...loaded.settings, networkAccepted: true, setupDone: true },
    games: [gameEntry()],
    installFromFile: () => Promise.resolve(null),
    onIdleChange: () => undefined,
    updates: null,
    appUpdate: null,
    requestQuit: () => undefined,
  } as unknown as ConstructorParameters<typeof old.Platform>[0]);
  game.bind(platform);
  platform.attachGameHost(game.host);
  platform.attachWindow({
    alive: true,
    publish: () => undefined,
    setLayer: () => undefined,
    contentBounds: () => ({ x: 0, y: 0, width: 1280, height: 720 }),
  } as unknown as AppWindow);
  await platform.refreshSaveSummaries();
  await platform.startLiaisonIfAllowed();
  const { machineId } = loaded;
  const state = (): ReturnType<Machine['state']> => platform.snapshot();
  return { name, dir, machineId, platform, liaison, game, saves, history, journal: lines, state };
}

/** Comme l'`index.ts` d'aujourd'hui: des sauvegardes déjà là n'admettent plus un inconnu. */
async function update(net: SimNetwork, name: Name, dir: string): Promise<Machine> {
  const played = await new LocalSaves(dir).any();
  const made: NetworkLiaison[] = [];
  const machine = await bootMachine(net, name, dir, {
    version: '1.0.0',
    deps: {
      // Lu après le pilote de `bootMachine`, qu'il remplace à la même adresse.
      get liaison() {
        const liaison = new NetworkLiaison({
          partnerExpected: () => played,
          journal: journalOf(name, []),
          network: { peers: [], allowLoopback: false },
          storePath: path.join(dir, 'reseau.json'),
          computerName: name,
          driver: net.addHost(ADDRESSES[name]),
          displayNow: () => net.clock.now(),
        });
        made.push(liaison);
        return liaison;
      },
      now: () => net.clock.now(),
    },
  });
  const [liaison] = made;
  if (liaison === undefined || made.length !== 1) throw new Error('une seule liaison attendue');
  return { ...machine, liaison };
}

/** Les deux sont prêts. Un salon de la 0.4.0 ne dit pas où en sont les sauvegardes: on rappuie. */
async function play(net: SimNetwork, ...pair: readonly [Machine, Machine]): Promise<void> {
  await eventually(net, 'partie commencée', async () => {
    for (const machine of pair)
      if (machine.state().match === null && machine.state().salon?.selfReady === false)
        await machine.platform.handleIntent('salon:ready', { ready: true });
    return pair.every((machine) => machine.state().match?.phase === 'playing');
  });
}

/** Toutes les sauvegardes du dossier, par leur contenu. */
async function counts(dir: string): Promise<number[]> {
  const slot = path.join(dir, 'sauvegardes-locales', GAME_ID, '1');
  const found = new Set<number>();
  for (const folder of [slot, path.join(slot, 'anciennes')])
    for (const file of await readdir(folder).catch((): string[] => []))
      if (/^[0-9a-f]{64}\.json$/.test(file)) {
        const read = JSON.parse(await readFile(path.join(folder, file), 'utf8')) as {
          count: number;
        };
        found.add(read.count);
      }
  return [...found].sort((a, b) => a - b);
}

async function sessions(dir: string): Promise<number> {
  const files = await readdir(path.join(dir, 'historique-local', GAME_ID));
  return files.filter((file) => file.endsWith('.json')).length;
}

describe('un seul ordinateur mis à jour', () => {
  for (const first of ['Camille', 'Sacha'] as const)
    it(`${first} d’abord: la soirée se joue comme avant, puis l’autre se met à jour`, async () => {
      asked.length = 0;
      const net = new SimNetwork({ seed: 10 });
      const dirs = { Camille: await restore('Camille'), Sacha: await restore('Sacha') };
      const boot = (name: Name, updated: boolean): Promise<Machine> =>
        (updated ? update : stay)(net, name, dirs[name]);
      const a = await boot('Camille', first === 'Camille');
      const b = await boot('Sacha', first === 'Sacha');
      running = { net, machines: [a, b] };
      await together(net, a, b);
      await openSalon(net, a, b);
      expect(a.state().salon?.save?.label).toBe('Compteur 5');
      await play(net, a, b);
      expect(a.game.count).toBe(5);
      a.game.count = 6;
      await backToSalon(net, a, b);
      await closeSalon(net, a, b);
      expect((await a.saves.summary(GAME_ID))?.label).toBe('Compteur 6');
      for (const machine of [a, b]) expect(await sessions(machine.dir), machine.name).toBe(2);
      expect([a.state().pairing ?? null, b.state().pairing ?? null, asked]).toEqual([
        null,
        null,
        [],
      ]);
      const before = await counts(dirs.Camille);
      expect(before).toEqual([1, 2, 3, 4, 5, 6]);

      for (const machine of [a, b]) await shutdown(net, machine);
      running = null;
      const again = [await boot('Camille', true), await boot('Sacha', true)] as const;
      running = { net, machines: [...again] };
      await together(net, ...again);
      await settle(net, 10_000);
      await openSalon(net, ...again);
      await until(net, 'copiée', () => again[0].state().salon?.peerCopy === 'up-to-date');
      expect((await again[1].saves.head(GAME_ID))?.label).toBe('Compteur 6');
      expect(await counts(dirs.Camille)).toEqual(before);
      expect(again[0].state().salon?.saveNote ?? null).toBeNull();
      expect(again.map((machine) => machine.state().pairing)).toEqual([null, null]);
      for (const machine of again)
        expect(machine.state().salon?.total).toMatchObject({ sessions: 1, ignored: 1 });
      expect(asked).toEqual([]);
    });

  it('tête d’aujourd’hui, avec ses champs neufs: la 0.4.0 la relit et continue la partie', async () => {
    const dir = await restore('Camille');
    const save = (count: number): SaveWrite => ({
      label: `Compteur ${String(count)}`,
      progress: 0.5,
      dataSchema: 7,
      gameVersion: '1.0.0',
      data: new TextEncoder().encode(JSON.stringify({ count })),
    });
    const today = await new LocalSaves(dir).write(GAME_ID, save(6), { clocks: 'agree' });
    expect(today.checkedAt).toBe(today.writtenAt);
    const before = new old.LocalSaves(dir);
    expect((await before.summary(GAME_ID))?.label).toBe('Compteur 6');
    await before.write(GAME_ID, save(7));
    // Puis Duo se remet à jour: rien n'est perdu.
    const again = new LocalSaves(dir);
    expect((await again.head(GAME_ID))?.label).toBe('Compteur 7');
    expect(await counts(dir)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});

describe('deux versions du même jeu, et un seul Duo à jour (VL02)', () => {
  /** `updated` a le Duo d'aujourd'hui; Camille héberge en 1.1.0, Sacha a la 1.0.0. */
  async function meet(updated: Name): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
    const net = new SimNetwork({ seed: 10 });
    const boot = async (name: Name): Promise<Machine> =>
      (updated === name ? update : stay)(net, name, await restore(name));
    const a = await boot('Camille');
    const b = await boot('Sacha');
    running = { net, machines: [a, b] };
    await together(net, a, b);
    return { net, a, b };
  }
  async function join(net: SimNetwork, a: Machine, b: Machine): Promise<void> {
    await a.platform.handleIntent('salon:open', { gameId: GAME_ID });
    await until(net, 'invitation', () => b.state().invitation !== null);
    await b.platform.handleIntent('salon:join', null);
    await until(net, 'au salon', () => a.state().salon?.peerSeat === 'joined');
  }

  it('invité à jour, hôte en 0.4.0: l’hôte a beau rappuyer, rien ne part', async () => {
    const { net, a, b } = await meet('Sacha');
    await a.platform.setGames([gameEntry('1.1.0')]);
    await join(net, a, b);
    for (let turn = 0; turn < 3; turn += 1) {
      await a.platform.handleIntent('salon:ready', { ready: true });
      await settle(net, 5000);
      expect([a.state().match, b.state().match]).toEqual([null, null]);
      expect([a.state().notice, b.state().notice]).toEqual([null, null]);
    }
    expect(b.state().salon?.versionGap).toEqual({
      kind: 'self-older',
      peerVersion: '1.1.0',
      selfVersion: '1.0.0',
    });
    expect(a.state().salon?.peerReady).toBe(false);
  });

  it('barrière finale face à un hôte 0.4.0: il lit l’échec de démarrage qu’il connaît', async () => {
    const { net, a, b } = await meet('Sacha');
    await join(net, a, b);
    await eventually(net, 'décompte', async () => {
      for (const machine of [a, b])
        if (machine.state().salon?.selfReady === false)
          await machine.platform.handleIntent('salon:ready', { ready: true });
      return (b.state().salon?.countdownEndsAt ?? null) !== null;
    });
    const guest = b.platform as unknown as {
      games: Map<string, unknown>;
      withdrawReady(): void;
    };
    guest.games.set(GAME_ID, gameEntry('1.1.0'));
    guest.withdrawReady = () => undefined;
    await until(net, 'refus', () => b.state().notice !== null);
    await until(net, 'dit à l’hôte', () => a.state().notice !== null);
    expect(b.state().notice).toMatchObject({ kind: 'versions-differ' });
    expect(a.state().notice).toMatchObject({ kind: 'load-failed', where: 'peer' });
    expect([a.state().match, b.state().match]).toEqual([null, null]);
  });

  it('hôte à jour, invité en 0.4.0: l’invité lit l’écart, l’hôte ne peut pas le savoir', async () => {
    const { net, a, b } = await meet('Camille');
    await a.platform.setGames([gameEntry('1.1.0')]);
    await join(net, a, b);
    await settle(net, 1000);
    // Un Duo 0.4.0 n'annonce aucune version: limite connue, le jeu compare lui-même une fois lancé.
    expect(a.state().salon?.versionGap).toBeNull();
    expect(b.state().salon?.versionGap).toMatchObject({ kind: 'self-older' });
    // Le salon qui change de version, jeu mis à jour en cours de route, se comprend aussi.
    await a.platform.setGames([gameEntry('1.0.0')]);
    await until(net, 'accordés', () => b.state().salon?.versionGap === null);
    await play(net, a, b);
  });
});
