// Seizième tranche du lot H: constats SC et SD de la relecture du 29 décembre 2026, 18 h 30.
import { createHash } from 'node:crypto';
import * as fs from 'node:fs/promises';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SimNetwork } from '@duo/liaison/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameStorageFiles } from '../../src/main/data/game-storage';
import { LocalHistory, type HistoryEntry } from '../../src/main/data/local-history';
import { withRetries, writeFailureOf } from '../../src/main/data/safe-write';
import { DEFAULT_SETTINGS, MachineStore } from '../../src/main/data/store';
import { scanGames, type Catalog } from '../../src/main/games/catalog';
import { GameShelf } from '../../src/main/games/shelf';
import { GameUpdater } from '../../src/main/games/updater';
import { createSanitizer, type Journal } from '../../src/main/journal';
import { NetworkLiaison } from '../../src/main/liaison/network-liaison';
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
/** Écritures refusées jusqu'à cette heure. */
const unwritable = new Map<string, number>();
const busy = (names: Map<string, number>, file: unknown): boolean =>
  typeof file === 'string' && (names.get(path.basename(file)) ?? 0) > Date.now();
const EBUSY = (): Promise<never> =>
  Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }));
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof fs>();
  return {
    ...real,
    readFile: (...args: Parameters<typeof real.readFile>) => {
      const name = typeof args[0] === 'string' ? path.basename(args[0]) : '';
      if (mute.has(name)) return new Promise(() => undefined);
      return busy(held, args[0]) ? EBUSY() : real.readFile(...args);
    },
    open: (...args: Parameters<typeof real.open>) =>
      busy(unwritable, args[0]) ? EBUSY() : real.open(...args),
  };
});

let running: { net: SimNetwork; machines: Machine[] } | null = null;
afterEach(async () => {
  held.clear();
  mute.clear();
  unwritable.clear();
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

describe('adieu de l’hôte pendant la coupure, puis arrêt par l’invité', () => {
  it('la séance garde sa raison, et aucune invitation fantôme ne revient', async () => {
    const { net, a, b } = await cutInMatch();
    // Seul l'adieu, en UDP, passe encore: aucune connexion ne se rétablit.
    net.breakConnections(MAC, PC);
    net.blockIncoming(MAC, PC);
    net.blockIncoming(PC, MAC);
    net.restore(MAC, PC);
    await shutdown(net, a);
    await settle(net, 500);
    expect(b.state().match?.phase).toBe('link-lost');
    await b.platform.handleIntent('match:stop', null);
    await until(net, 'fin', () => b.state().match === null && b.game.init === null);
    await settle(net, 1000);
    expect((await b.history.all(GAME_ID)).map(({ reason }) => reason)).toEqual(['disconnect-stop']);
    expect([b.state().salon, b.state().invitation]).toEqual([null, null]);
    running = { net, machines: [b] };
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
    await writeFile(path.join(served, 'index.html'), '<!doctype html>');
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
      broken: () => undefined,
      journal,
      delayMs: 20,
    });
    expect(ids(await shelf.read())).toEqual([]);
    expect(shelf.isHeld('jeu-tenu')).toBe(true);
    expect(write).toHaveBeenCalledWith('warn', 'games', 'game-files-held', {
      games: ['jeu-tenu'],
    });
    held.clear();
    shelf.start();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(shown).toEqual([]);
    idle = true;
    await vi.waitFor(() => {
      expect(shown).toEqual([['jeu-tenu']]);
    });
    expect(shelf.isHeld('jeu-tenu')).toBe(false);
    shelf.stop();
  });

  it('tenu à la relecture, un jeu déjà montré reste; illisible pour de bon, il peut se remplacer', async () => {
    const dir = await installed();
    let tries = 0;
    let broken = 0;
    let last: string[] = [];
    const shelf = new GameShelf({
      scan: () => {
        tries += 1;
        return scanGames([{ source: 'installed', dir }], 0);
      },
      show: (catalog) => {
        last = ids(catalog);
        return Promise.resolve();
      },
      idle: () => true,
      broken: () => {
        broken += 1;
      },
      journal,
      delayMs: 5,
    });
    shelf.note(await shelf.read());
    held.set('current.json', Number.POSITIVE_INFINITY);
    await shelf.refresh();
    expect(last).toEqual(['jeu-tenu']);
    expect([shelf.isHeld('jeu-tenu'), shelf.isBroken('jeu-tenu')]).toEqual([true, false]);
    shelf.start();
    await vi.waitFor(() => {
      expect(shelf.isBroken('jeu-tenu')).toBe(true);
    });
    expect(shelf.isHeld('jeu-tenu')).toBe(false);
    await vi.waitFor(() => {
      expect(tries).toBeGreaterThan(8);
    });
    expect([broken, last]).toEqual([1, ['jeu-tenu']]);
    shelf.stop();
  });

  it('fichier de jeu qui ne répond jamais: le lancement continue sans lui', async () => {
    const dir = await installed();
    mute.add('current.json');
    expect((await scanGames([{ source: 'installed', dir }], 100)).held).toEqual(['jeu-tenu']);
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

  it('nom d’ordinateur sans son suffixe, et chemin cité deux fois', () => {
    const sanitize = createSanitizer({
      homeDir: 'C:\\Users\\Lo',
      hostName: 'MacBook-de-Zoe.local',
      userName: 'Lo',
    });
    const quoted = JSON.stringify({ file: 'C:\\Users\\Lo\\AppData' });
    const clean = sanitize(JSON.stringify({ message: `MacBook-de-Zoe: ${quoted}` }));
    expect(clean).not.toMatch(/Zoe|Users|Lo\b/);
  });
});

describe('arrêt du système: la clé d’abord', () => {
  it('SA04: écriture tenue trois secondes: la clé neuve est sur le disque avant la fin', async () => {
    const net = new SimNetwork({ seed: 10 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    unwritable.set('reseau.json.tmp', Number.POSITIVE_INFINITY);
    await together(net, a, b);
    await until(net, 'relié', () => a.journal.some((line) => line.event === 'duo-forme'));
    // L'essai en cours échoue: la clé attend maintenant son prochain essai.
    await new Promise((resolve) => setTimeout(resolve, 5600));
    // Un autre rangement ne répond plus: la clé ne doit pas attendre son tour derrière lui.
    vi.spyOn(GameStorageFiles.prototype, 'flush').mockReturnValue(new Promise(() => undefined));
    const from = Date.now();
    unwritable.set('reseau.json.tmp', from + 3000);
    // Le réseau simulé n'avance pas: aucun nouvel essai périodique ne vient aider.
    await a.platform.systemShutdown();
    expect(Date.now() - from).toBeLessThan(4700);
    const kept = JSON.parse(await fs.readFile(path.join(a.dir, 'reseau.json'), 'utf8')) as {
      pairings: unknown[];
    };
    expect(kept.pairings).toHaveLength(1);
  });
});

describe('SB01: la liaison sait qu’une partie est en cours', () => {
  it('partenaire perdu en pleine partie: aucun inconnu ne prend sa place avant l’arrêt', async () => {
    const { net, a } = await cutInMatch();
    net.removeHost(PC);
    const dir = await tempDir('C');
    const driver = net.addHost('192.168.1.66');
    const quiet: Journal = { write: () => undefined, flush: () => Promise.resolve() };
    const other = await bootMachine(net, 'Sacha', dir, {
      deps: {
        liaison: new NetworkLiaison({
          journal: quiet,
          network: { peers: [], allowLoopback: false },
          storePath: path.join(dir, 'reseau.json'),
          computerName: 'Sacha',
          driver,
          displayNow: () => driver.clock.now(),
        }),
      },
    });
    running = { net, machines: [a, other] };
    await settle(net, 60_000);
    expect(a.state().match?.phase).toBe('link-lost');
    expect(a.state().pairing).toBeNull();
    await a.platform.handleIntent('match:stop', null);
    await until(net, 'arrêtée', () => a.state().match === null);
    await a.platform.handleIntent('salon:close', null);
    await until(net, 'code', () => (a.state().pairing?.code ?? null) !== null, 15_000);
  });
});

describe('fichiers du lancement', () => {
  it('marqueur de la partie coupée, tenu au lancement: inscrite avant d’être recouverte', async () => {
    const dir = await tempDir('A');
    const entry = (matchId: string): HistoryEntry => ({
      schema: 1,
      matchId,
      gameId: GAME_ID,
      gameVersion: '1.0.0',
      play: 'session',
      role: 'host',
      endedAt: new Date().toISOString(),
      durationMs: 3_600_000,
      reason: 'crash',
      outcome: null,
      progress: null,
      stats: [],
    });
    await new LocalHistory(dir).keepLive(entry('coupee'));
    held.set('en-cours.json', Number.POSITIVE_INFINITY);
    const history = new LocalHistory(dir);
    await expect(history.recoverLive(50)).rejects.toThrow();
    await expect(history.keepLive(entry('neuve'))).rejects.toThrow();
    held.clear();
    await history.keepLive(entry('neuve'));
    expect((await history.all(GAME_ID)).map(({ matchId }) => matchId)).toEqual(['coupee']);
    expect((await new LocalHistory(dir).recoverLive())?.entry.matchId).toBe('neuve');
  });

  it('pseudo et identifiant: leur copie naît avec eux, et se répare', async () => {
    const dir = await tempDir('A');
    const first = new MachineStore(dir);
    const loaded = await first.load();
    await first.saveProfile({ pseudo: 'Camille', color: 'orb' });
    for (const name of ['profile.json', 'machine.json'])
      expect(await fs.readFile(path.join(dir, `${name}.bak`), 'utf8'), name).toBe(
        await fs.readFile(path.join(dir, name), 'utf8'),
      );
    // Copie à moitié écrite par une coupure: refaite au lancement, et bonne le jour venu.
    for (const name of ['profile.json', 'machine.json'])
      await writeFile(path.join(dir, `${name}.bak`), '{');
    await new MachineStore(dir).load();
    for (const name of ['profile.json', 'machine.json']) await writeFile(path.join(dir, name), '{');
    expect(await new MachineStore(dir).load()).toMatchObject({
      machineId: 'machineId' in loaded ? loaded.machineId : '',
      profile: { pseudo: 'Camille' },
    });
  });

  it('attente comptée sans l’horloge du système: remise à l’heure, elle ne dure pas', async () => {
    const dir = await tempDir('A');
    await new MachineStore(dir).load();
    held.set('machine.json', Number.POSITIVE_INFINITY);
    const real = Date.now.bind(Date);
    vi.spyOn(Date, 'now').mockImplementation(() => real() - 3_600_000);
    const from = performance.now();
    await expect(new MachineStore(dir).load(400)).rejects.toThrow();
    expect(performance.now() - from).toBeLessThan(1000);
  });

  it('erreur de disque passagère, quelle qu’elle soit: Duo patiente', async () => {
    let failures = 3;
    const value = await withRetries(() => {
      failures -= 1;
      return failures >= 0
        ? Promise.reject(Object.assign(new Error('EIO'), { code: 'EIO' }))
        : Promise.resolve('lu');
    });
    expect(value).toBe('lu');
  });
});

describe('deux ordinateurs qui ne sont pas à la même heure', () => {
  const YEAR = 365 * 86_400_000;

  async function apart(byMs: number): Promise<{ net: SimNetwork; a: Machine; b: Machine }> {
    const net = new SimNetwork({ seed: 10 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'));
    running = { net, machines: [a, b] };
    await a.saves.write(
      GAME_ID,
      {
        label: 'Compteur 1',
        progress: 0.5,
        dataSchema: 1,
        gameVersion: '1.0.0',
        data: new TextEncoder().encode('{"count":1}'),
      },
      { clocks: 'agree' },
    );
    await a.platform.refreshSaveSummaries();
    offset.ms = byMs;
    const send = b.liaison.sendSave.bind(b.liaison);
    b.liaison.sendSave = (message) =>
      send(message.k === 'clock' ? { ...message, at: message.at + offset.ms } : message);
    await together(net, a, b);
    return { net, a, b };
  }
  const offset = { ms: 0 };

  it('l’heure d’avant les sauvegardes est la fausse; sinon, rien ne le dit', async () => {
    const { a } = await apart(-YEAR);
    expect(a.state().clocks).toMatchObject({ wrong: 'peer' });
    const other = await apart(YEAR);
    expect(other.a.state().clocks).toMatchObject({ wrong: 'unknown' });
  });

  it('d’accord, ou l’autre absent: rien ne s’affiche', async () => {
    const { net, a, b } = await apart(0);
    expect(a.state().clocks).toBeNull();
    await shutdown(net, b);
    running = { net, machines: [a] };
    await until(net, 'absent', () => a.state().peer.status !== 'present');
    expect(a.state().clocks).toBeNull();
  });

  it('corrigée pendant la soirée: l’avis s’en va', async () => {
    const { net, a, b } = await apart(-YEAR);
    offset.ms = 0;
    b.liaison.sendSave({ k: 'clock', at: Date.now() });
    await until(net, 'corrigée', () => (a.state().clocks ?? null) === null);
  });

  it('corrigée ici: l’autre l’apprend, et son avis suit, même corrigée à moitié', async () => {
    const { net, a, b } = await apart(0);
    const real = Date.now.bind(Date);
    const seen = { ms: 0 };
    // Les deux Duo partagent l'horloge de l'essai: seule l'annonce de Camille porte sa dérive.
    const send = a.liaison.sendSave.bind(a.liaison);
    a.liaison.sendSave = (message) =>
      send(message.k === 'clock' ? { ...message, at: real() + seen.ms } : message);
    const answers = vi.spyOn(b.liaison, 'sendSave');
    for (const [ms, wrong] of [
      [-YEAR, 'peer'],
      [-YEAR / 2, 'peer'],
      [0, null],
    ] as const) {
      seen.ms = ms;
      answers.mockClear();
      a.liaison.sendSave({ k: 'clock', at: 0 });
      await until(net, String(ms), () => answers.mock.calls.length > 0);
      if (wrong === null) expect(b.state().clocks).toBeNull();
      else expect(b.state().clocks).not.toBeNull();
    }
    await settle(net, 2000);
    // Aucune boucle: une réponse par changement.
    expect(answers.mock.calls.filter(([message]) => message.k === 'clock').length).toBe(1);
  });

  it('l’heure d’ici est la fausse: c’est cet ordinateur qui est nommé', async () => {
    const { a } = await apart(YEAR);
    // Sauvegarde sûre, faite avant que l'heure d'ici ne recule.
    await a.saves.write(
      GAME_ID,
      {
        label: 'Compteur 2',
        progress: 0.5,
        dataSchema: 1,
        gameVersion: '1.0.0',
        data: new TextEncoder().encode('{"count":2}'),
      },
      { now: new Date(Date.now() + YEAR / 2), clocks: 'agree' },
    );
    await a.platform.refreshSaveSummaries();
    expect(a.state().clocks).toMatchObject({ wrong: 'self' });
  });
});

describe('Duo 0.4 en face', () => {
  it('un message de sauvegarde venu de cette liaison en clair ne rouvre pas le partage', async () => {
    const net = new SimNetwork({ seed: 10 });
    const a = await bootMachine(net, 'Camille', await tempDir('A'));
    const b = await bootMachine(net, 'Sacha', await tempDir('B'), {
      deps: { appVersion: '0.4.0' },
    });
    running = { net, machines: [a, b] };
    await together(net, a, b);
    await openSalon(net, a, b);
    expect(a.state().salon?.peerCopy).toBe('unsupported');
    b.liaison.sendSave({ k: 'busy' });
    await settle(net, 1000);
    expect(a.state().salon?.peerCopy).toBe('unsupported');
  });
});
