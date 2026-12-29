// Seizième tranche du lot H: constats SC et SD de la relecture du 29 décembre 2026, 18 h 30.
import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeFailureOf } from '../../src/main/data/safe-write';
import { DEFAULT_SETTINGS, MachineStore } from '../../src/main/data/store';
import { scanGames, type Catalog } from '../../src/main/games/catalog';
import { GameShelf } from '../../src/main/games/shelf';
import { GameUpdater } from '../../src/main/games/updater';
import { createSanitizer, type Journal } from '../../src/main/journal';
import { StartupSign } from '../../src/main/startup';
import {
  GAME_ID,
  bootMachine,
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

const [MAC, PC] = ['192.168.1.10', '192.168.1.20'];

/** Fichiers tenus par un autre programme jusqu'à cette heure, ou qui ne répondent jamais. */
const held = new Map<string, number>();
const mute = new Set<string>();
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof fs>();
  return {
    ...real,
    readFile: (...args: Parameters<typeof real.readFile>) => {
      const name = typeof args[0] === 'string' ? path.basename(args[0]) : '';
      if (mute.has(name)) return new Promise(() => undefined);
      if ((held.get(name) ?? 0) > Date.now())
        return Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }));
      return real.readFile(...args);
    },
  };
});

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  held.clear();
  mute.clear();
  vi.restoreAllMocks();
  for (const machine of running?.machines ?? []) if (running) await shutdown(running.net, machine);
  running = null;
});

async function pair(): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
  const net = new SimNetwork({ seed: 10 });
  const a = await bootMachine(net, 'Camille', await tempDir('A'));
  const b = await bootMachine(net, 'Sacha', await tempDir('B'));
  running = { net, machines: [a, b] };
  await together(net, a, b);
  return { net, a, b };
}

/** Camille héberge, Sacha joue, puis le lien tombe des deux côtés. */
async function cutInMatch(): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
  const { net, a, b } = await pair();
  await openSalon(net, a, b);
  await play(net, a, b);
  net.cut(MAC, PC);
  await until(net, 'coupure vue', () =>
    [a, b].every((machine) => machine.state().match?.phase === 'link-lost'),
  );
  return { net, a, b };
}

/** Durée simulée jusqu'à `check`. */
async function took(net: SimNetwork, what: string, check: () => boolean): Promise<number> {
  const from = net.clock.now();
  await until(net, what, check);
  return net.clock.now() - from;
}

describe('invité, pendant une coupure', () => {
  it('« Arrêter la partie »: tout de suite, à l’accueil, et l’historique le garde', async () => {
    const { net, a, b } = await cutInMatch();
    await b.platform.handleIntent('match:stop', null);
    expect(await took(net, 'arrêtée', () => b.state().match === null)).toBeLessThan(2000);
    expect(b.state().salon).toBeNull();
    await until(net, 'fin', () => b.game.init === null);
    await settle(net, 500);
    expect((await b.history.all(GAME_ID)).map(({ reason }) => reason)).toEqual(['disconnect-stop']);
    expect(b.state().toasts.map(({ kind }) => kind)).not.toContain('quit-duo');
    // L'hôte, lui, attend toujours.
    expect(a.state().match?.phase).toBe('link-lost');
  });

  it('au retour du lien, l’hôte l’apprend, et rien ne se relance', async () => {
    const { net, a, b } = await cutInMatch();
    const launched = vi.spyOn(b.game.host, 'launch');
    await b.platform.handleIntent('match:stop', null);
    await settle(net, 3000);
    net.restore(MAC, PC);
    await until(net, 'fin chez l’hôte', () => a.state().match === null);
    await settle(net, 3000);
    expect(launched).not.toHaveBeenCalled();
    expect([b.state().match, b.state().salon]).toEqual([null, null]);
    expect(a.state().salon?.peerSeat).toBe('waiting');
    for (const machine of [a, b])
      expect((await machine.history.all(GAME_ID)).map(({ reason }) => reason)).toEqual([
        'disconnect-stop',
      ]);
    // Et l'on rejoue, comme après n'importe quel arrêt.
    await b.platform.handleIntent('salon:join', null);
    await until(net, 'revenu', () => a.state().salon?.peerSeat === 'joined');
    await play(net, a, b);
  });

  it('l’hôte a arrêté de son côté pendant la coupure: aucun ordre ne part pour une autre partie', async () => {
    const { net, a, b } = await cutInMatch();
    await b.platform.handleIntent('match:stop', null);
    await a.platform.handleIntent('match:stop', null);
    await settle(net, 1000);
    net.restore(MAC, PC);
    await until(net, 'place libre', () => a.state().salon?.peerSeat === 'waiting');
    await b.platform.handleIntent('salon:join', null);
    await until(net, 'revenu', () => a.state().salon?.peerSeat === 'joined');
    await play(net, a, b);
    await settle(net, 3000);
    expect([a.state().match?.phase, b.state().match?.phase]).toEqual(['playing', 'playing']);
  });

  it('arrêt demandé juste avant que la coupure ne se voie: il vaut quand même', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    await play(net, a, b);
    net.cut(MAC, PC);
    net.clock.advance(200);
    await b.platform.handleIntent('match:stop', null);
    expect(await took(net, 'arrêtée', () => b.state().match === null)).toBeLessThan(3000);
    expect(b.state().salon).toBeNull();
  });

  it('« Quitter le salon »: tout de suite aussi, et l’hôte retrouve une place libre', async () => {
    const { net, a, b } = await pair();
    await openSalon(net, a, b);
    net.cut(MAC, PC);
    await until(net, 'coupure vue', () => b.state().salon?.peerSeat === 'lost');
    await b.platform.handleIntent('salon:leave', null);
    expect(b.state().salon).toBeNull();
    net.restore(MAC, PC);
    await until(net, 'place libre', () => a.state().salon?.peerSeat === 'waiting');
    expect(b.state().salon).toBeNull();
  });
});

describe('présence d’un partenaire éteint pendant une coupure', () => {
  for (const [name, stopper] of [
    ['l’invité arrête', 'guest'],
    ['l’hôte arrête et ferme son salon', 'host'],
  ] as const)
    it(`${name}: l’accueil ne le dit plus là`, async () => {
      const { net, a, b } = await cutInMatch();
      const [here, gone] = stopper === 'guest' ? [b, a] : [a, b];
      await shutdown(net, gone);
      running = { net, machines: [here] };
      await here.platform.handleIntent('match:stop', null);
      await until(net, 'arrêtée', () => here.state().match === null);
      if (stopper === 'host') await here.platform.handleIntent('salon:close', null);
      expect(await took(net, 'absent', () => here.state().peer.status !== 'present')).toBeLessThan(
        10_000,
      );
    });

  it('son ordinateur remplacé se présente: la fenêtre de code s’ouvre', async () => {
    const { net, a, b } = await cutInMatch();
    await shutdown(net, b);
    net.restore(MAC, PC);
    running = { net, machines: [a] };
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'arrêtée', () => a.state().match === null);
    await a.platform.handleIntent('salon:close', null);
    const other = await bootMachine(net, 'Sacha', await tempDir('C'));
    running = { net, machines: [a, other] };
    await until(net, 'code', () => (a.state().pairing?.code ?? null) !== null, 15_000);
    expect(a.state().pairing).toMatchObject({ kind: 'unknown' });
  });
});

describe('jeu dont un fichier est tenu au lancement', () => {
  const write = vi.fn<Journal['write']>();
  const journal: Journal = { write, flush: () => Promise.resolve() };

  /** Un jeu installé, comme l'installateur le range. */
  async function installed(): Promise<string> {
    const games = path.join(await tempDir('A'), 'games');
    const served = path.join(games, 'jeu-tenu', '1.0.0');
    await mkdir(served, { recursive: true });
    const manifest = {
      schema: 1,
      id: 'jeu-tenu',
      name: 'Jeu tenu',
      version: '1.0.0',
      sdk: '1.0',
      view: '2d',
      engine: 'none',
      mode: 'coop',
      play: 'session',
      durationMinutes: [10, 60],
      network: 'host-authority',
      entry: 'index.html',
      thumbnail: 'vignette.png',
      description: 'Essai.',
      whatsNew: '',
      actions: [{ id: 'act', label: 'Agir', keys: ['Space'] }],
      saves: null,
      credits: null,
    };
    await writeFile(path.join(served, 'duo-game.json'), JSON.stringify(manifest));
    await writeFile(path.join(served, 'index.html'), '');
    await writeFile(
      path.join(games, 'jeu-tenu', 'current.json'),
      JSON.stringify({ schema: 1, version: '1.0.0', sha256: null }),
    );
    return games;
  }
  const ids = (catalog: Catalog): string[] => catalog.games.map((game) => game.manifest.id);

  for (const name of ['current.json', 'duo-game.json'])
    it(`${name} tenu deux secondes: le jeu est là`, async () => {
      const dir = await installed();
      held.set(name, Date.now() + 2000);
      const catalog = await scanGames([{ source: 'installed', dir }]);
      expect(ids(catalog)).toEqual(['jeu-tenu']);
      expect(catalog.held).toEqual([]);
    });

  it('tenu plus longtemps: dit au journal, puis relu, sans interrompre une partie', async () => {
    const dir = await installed();
    held.set('current.json', Number.POSITIVE_INFINITY);
    const shown: string[][] = [];
    let idle = false;
    const shelf = new GameShelf({
      scan: () => scanGames([{ source: 'installed', dir }], 50),
      show: (catalog) => {
        shown.push(ids(catalog));
        return Promise.resolve();
      },
      idle: () => idle,
      journal,
      delayMs: 20,
    });
    expect(ids(await shelf.read())).toEqual([]);
    expect(shelf.isHeld('jeu-tenu')).toBe(true);
    expect(write).toHaveBeenCalledWith('warn', 'games', 'game-files-held', {
      games: ['jeu-tenu'],
    });
    held.clear();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(shown).toEqual([]);
    idle = true;
    await vi.waitFor(() => {
      expect(shown).toEqual([['jeu-tenu']]);
    });
    expect(shelf.isHeld('jeu-tenu')).toBe(false);
    shelf.stop();
  });

  /** Catalogue en ligne d'un seul jeu, et un installateur qui le dit déjà là. */
  function check(isHeld: boolean): { done: Promise<unknown>; asked: string[]; present: string[] } {
    const [asked, present]: [string[], string[]] = [[], []];
    const body = JSON.stringify({
      schema: 1,
      jeux: [
        {
          id: 'jeu-tenu',
          version: '1.0.0',
          manifeste: {
            nom: 'Jeu tenu',
            description: 'Essai.',
            mode: 'coop',
            duree: [1, 10],
            sdk: '1.0',
          },
          taille: 4,
          url: 'https://exemple.invalid/jeu-tenu-1.0.0.duogame',
          sha256: createHash('sha256').update('jeux').digest('hex'),
        },
      ],
    });
    const updater = new GameUpdater({
      catalogueUrl: 'https://exemple.invalid/catalogue.json',
      fetch: (url) => {
        asked.push(url);
        return Promise.resolve(new Response(url.endsWith('.json') ? body : 'jeux'));
      },
      incomingDir: path.join(tmpdir(), `duo-essai-tenu-${String(isHeld)}`),
      install: () =>
        Promise.resolve({
          ok: false,
          reason: 'not-newer',
          id: 'jeu-tenu',
          name: 'Jeu tenu',
          version: '1.0.0',
        }),
      effectiveVersion: () => null,
      isIdle: () => true,
      allowUrl: () => true,
      isHeld: () => isHeld,
      onPresent: (id) => {
        present.push(id);
      },
      onInstalled: () => undefined,
      journal,
      retryDelaysMs: [],
    });
    return { done: updater.check(), asked, present };
  }

  it('tenu: rien ne se retélécharge; déjà installé: la bibliothèque est prévenue', async () => {
    const waiting = check(true);
    await waiting.done;
    expect([waiting.asked.length, waiting.present]).toEqual([1, []]);
    const missing = check(false);
    await missing.done;
    expect([missing.asked.length, missing.present]).toEqual([2, ['jeu-tenu']]);
  });

  it('un jeu vraiment absent ne fait rien attendre', async () => {
    const dir = await installed();
    await fs.rm(path.join(dir, 'jeu-tenu', 'current.json'));
    const from = Date.now();
    expect(await scanGames([{ source: 'installed', dir }])).toEqual({
      games: [],
      problems: [],
      held: [],
    });
    expect(Date.now() - from).toBeLessThan(1000);
  });
});

describe('lancement: jamais muet', () => {
  async function used(): Promise<string> {
    const dir = await tempDir('A');
    const store = new MachineStore(dir);
    await store.load();
    await store.saveProfile({ pseudo: 'Camille', color: 'orb' });
    await store.saveSettings({ ...DEFAULT_SETTINGS, setupDone: true });
    return dir;
  }

  it('lecture qui ne répond jamais: l’erreur remonte, avec sa raison', async () => {
    const dir = await used();
    mute.add('profile.json');
    const error = await new MachineStore(dir).load(300).catch((reason: unknown) => reason);
    expect(writeFailureOf(error)).toBe('stuck');
  });

  it('quatre fichiers tenus l’un après l’autre: une seule attente pour tous', async () => {
    const dir = await used();
    const names = ['format.json', 'machine.json', 'profile.json', 'settings.json'];
    const now = Date.now();
    names.forEach((name, rank) => held.set(name, now + (rank + 1) * 300));
    expect(await new MachineStore(dir).load(3000)).toMatchObject({
      profile: { pseudo: 'Camille' },
    });
    names.forEach((name, rank) => held.set(name, Date.now() + (rank + 1) * 300));
    const from = performance.now();
    await expect(new MachineStore(dir).load(700)).rejects.toThrow();
    expect(performance.now() - from).toBeLessThan(1000);
  });

  it('le signe d’attente: après un délai, tout de suite si le joueur insiste, jamais après', () => {
    vi.useFakeTimers();
    const closed = vi.fn();
    const wait = vi.fn<(text: string) => () => void>(() => closed);
    const slow = new StartupSign(wait);
    vi.advanceTimersByTime(2900);
    expect(wait).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(wait).toHaveBeenCalledExactlyOnceWith(
      'Duo attend qu’un autre programme libère ses fichiers.',
    );
    slow.show();
    expect(wait).toHaveBeenCalledOnce();
    slow.end();
    expect(closed).toHaveBeenCalledOnce();
    const eager = new StartupSign(wait);
    eager.show();
    expect(wait).toHaveBeenCalledTimes(2);
    eager.end();
    eager.show();
    vi.advanceTimersByTime(10_000);
    expect(wait).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});

describe('journal: une pile d’erreur ne nomme personne', () => {
  const people = { hostName: 'PC-de-Zoé', userName: 'Hélène Dupont' };
  for (const [name, homeDir, trace] of [
    [
      'Windows',
      'C:\\Users\\Hélène Dupont',
      'at start (file:///C:/Users/H%C3%A9l%C3%A8ne%20Dupont/AppData/Local/Programs/Duo/index.js:3:1)',
    ],
    [
      'macOS',
      '/Users/Hélène Dupont'.normalize('NFD'),
      `at start (${encodeURI('file:///Users/Hélène Dupont/Duo/index.js'.normalize('NFD'))}:3:1)`,
    ],
  ] as const)
    it(name, () => {
      const sanitize = createSanitizer({ homeDir, ...people });
      const texts = [
        trace,
        trace.normalize('NFC'),
        decodeURI(trace),
        decodeURI(trace).normalize('NFC'),
        `dossier ${homeDir}, chez ${encodeURIComponent('Hélène Dupont')}, sur ${encodeURIComponent('PC-de-Zoé')}`,
      ];
      for (const text of texts) {
        const clean = sanitize(JSON.stringify({ message: text }));
        expect(decodeURI(clean).normalize('NFC')).not.toMatch(/Hélène|Dupont|Zoé/i);
      }
      expect(sanitize(trace)).toContain('~/');
    });
});
