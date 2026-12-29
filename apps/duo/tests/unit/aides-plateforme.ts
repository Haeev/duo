// Deux Duo complets sans Electron: les vraies classes `Platform`, `NetworkLiaison`, `LocalSaves`
// et `LocalHistory`, sur de vrais dossiers, reliées par le réseau simulé (temps à la demande).
// Seules la fenêtre et la vue du jeu sont fausses: le jeu d'essai enregistre un compteur.
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { SimNetwork } from '@duo/liaison/sim';
import { GameStorageFiles } from '../../src/main/data/game-storage';
import { LocalHistory } from '../../src/main/data/local-history';
import { LocalSaves } from '../../src/main/data/local-saves';
import { MachineStore } from '../../src/main/data/store';
import type { InitMessage, PlatformMessage, SaveMoment } from '../../src/main/game-host/bridge';
import type { GameHost } from '../../src/main/game-host/game-host';
import type { GameEntry } from '../../src/main/games/catalog';
import type { Journal } from '../../src/main/journal';
import { NetworkLiaison } from '../../src/main/liaison/network-liaison';
import { Platform, type PlatformDeps } from '../../src/main/platform';
import type { AppWindow } from '../../src/main/window';
import type { AppState } from '../../src/shared/state';

export const GAME_ID = 'jeu-essai';

export function gameEntry(version = '1.0.0'): GameEntry {
  return {
    root: '/jeu-absent',
    source: 'dev',
    compatible: true,
    manifest: {
      schema: 1,
      id: GAME_ID,
      name: "Jeu d'essai",
      version,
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
      saves: { slots: 1, maxBytes: 4_194_304, moments: ['auto', 'exit'], autosaveSeconds: 300 },
      credits: null,
    },
  } as unknown as GameEntry;
}

/** Vue du jeu factice: ce que la plateforme lui dit, et un compteur qu'elle enregistre à la sortie. */
export class FakeGame {
  init: InitMessage | null = null;
  readonly sent: PlatformMessage[] = [];
  count = 0;
  /** `false`: le jeu ne répond pas à la demande de sauvegarde de sortie. */
  exitSave = true;
  /** Le jeu refuse la sauvegarde reçue, avec ce texte. */
  refuses: string | null = null;
  /** Vieux jeu (pont 1.2): commence une partie neuve et ne le dit qu'au journal. */
  ignoresSave = false;
  /** `false`: jeu d'avant le pont 1.3, sans résumé joint à ses sauvegardes. */
  tellsProgress = true;
  stats: { label: string; value: string }[] = [];
  progress = 0.25;
  private platform: Platform | null = null;

  bind(platform: Platform): void {
    this.platform = platform;
  }

  save(moment: SaveMoment, extra = ''): Promise<string> {
    const platform = this.platform;
    if (platform === null) throw new Error('jeu non branché');
    // Comme @duo/sdk: le résumé de la séance part avec chaque sauvegarde.
    if (this.tellsProgress)
      platform.gameEvents.sessionProgress({
        type: 'sessionProgress',
        stats: this.stats,
        progress: this.progress,
      });
    return platform.gameEvents.saveWrite({
      moment,
      label: `Compteur ${String(this.count)}`,
      progress: this.progress,
      dataSchema: 1,
      data: new TextEncoder().encode(JSON.stringify({ count: this.count, extra })),
    });
  }

  readonly host = {
    launch: (_id: string, _url: string, init: InitMessage): void => {
      this.init = init;
      this.count =
        init.save === null
          ? 0
          : (JSON.parse(new TextDecoder().decode(init.save.data)) as { count: number }).count;
      queueMicrotask(() => {
        if (init.save !== null && this.refuses !== null)
          this.platform?.gameEvents.saveRefused(this.refuses);
        else {
          if (init.save !== null && this.ignoresSave) this.platform?.gameEvents.saveIgnored();
          this.platform?.gameEvents.ready();
        }
      });
    },
    send: (message: PlatformMessage): void => {
      this.sent.push(message);
    },
    setBounds: (): void => undefined,
    focus: (): void => undefined,
    destroy: (): void => {
      this.init = null;
    },
    stop: async (_reason: string, save: boolean, awaitEnd = false): Promise<void> => {
      if (this.init?.role === 'host') {
        if (save && this.exitSave) await this.save('exit');
        if (awaitEnd)
          this.platform?.gameEvents.sessionEnd({
            type: 'sessionEnd',
            stats: this.stats,
            progress: this.progress,
            finished: false,
          });
      }
      this.init = null;
    },
  } as unknown as GameHost;
}

export interface Machine {
  readonly name: string;
  readonly dir: string;
  readonly machineId: string;
  readonly platform: Platform;
  readonly liaison: NetworkLiaison;
  readonly game: FakeGame;
  readonly saves: LocalSaves;
  readonly history: LocalHistory;
  readonly journal: { level: string; event: string; details?: Record<string, unknown> }[];
  state(): AppState;
}

export async function tempDir(label: string): Promise<string> {
  return mkdtemp(path.join(tmpdir(), `duo d'Hélène ${label} `));
}

const PROFILES = {
  Camille: { address: '192.168.1.10', color: 'orb', offset: 0 },
  Sacha: { address: '192.168.1.20', color: 'crescent', offset: 5000 },
} as const;

/** Allume une machine sur un dossier (neuf ou déjà rempli). */
export async function bootMachine(
  net: SimNetwork,
  name: keyof typeof PROFILES,
  dir: string,
  options: { version?: string; deps?: Partial<PlatformDeps> } = {},
): Promise<Machine> {
  const { address, color, offset } = PROFILES[name];
  const store = new MachineStore(dir);
  const loaded = await store.load();
  if ('kind' in loaded) throw new Error('dossier trop récent');
  const lines: Machine['journal'][number][] = [];
  const journal: Journal = {
    write: (level, _module, event, details) => {
      lines.push(details === undefined ? { level, event } : { level, event, details });
    },
    flush: () => Promise.resolve(),
  };
  // Un seul pilote par adresse: une machine rallumée reprend le sien.
  const driver = hosts.get(net)?.get(address) ?? net.addHost(address, { clockOffsetMs: offset });
  if (!hosts.has(net)) hosts.set(net, new Map());
  hosts.get(net)?.set(address, driver);
  const liaison = new NetworkLiaison({
    journal,
    network: { peers: [], allowLoopback: false },
    // Comme `index.ts`: une machine rallumée garde la clé du duo.
    storePath: path.join(dir, 'reseau.json'),
    computerName: name,
    driver,
    displayNow: () => driver.clock.now(),
  });
  const saves = new LocalSaves(dir);
  const history = new LocalHistory(dir);
  const profile = { pseudo: name, color };
  const game = new FakeGame();
  const platform = new Platform({
    journal,
    store,
    saves,
    history,
    gameStorage: new GameStorageFiles(dir, () => undefined),
    liaison,
    machineId: loaded.machineId,
    appVersion: '0.4.1',
    platform: 'linux',
    profile,
    settings: { ...loaded.settings, networkAccepted: true, setupDone: true },
    games: [gameEntry(options.version)],
    installFromFile: () => Promise.resolve(null),
    onIdleChange: () => undefined,
    updates: null,
    appUpdate: null,
    requestQuit: () => undefined,
    now: () => driver.clock.now(),
    ...options.deps,
  });
  game.bind(platform);
  platform.attachGameHost(game.host);
  platform.attachWindow({
    alive: true,
    publish: () => undefined,
    setLayer: () => undefined,
    contentBounds: () => ({ x: 0, y: 0, width: 1280, height: 720 }),
  } as unknown as AppWindow);
  await platform.recoverInterrupted();
  await platform.refreshSaveSummaries();
  await platform.startLiaisonIfAllowed();
  return {
    name,
    dir,
    machineId: loaded.machineId,
    platform,
    liaison,
    game,
    saves,
    history,
    journal: lines,
    state: () => platform.snapshot(),
  };
}
const hosts = new WeakMap<SimNetwork, Map<string, ReturnType<SimNetwork['addHost']>>>();

/** Avance le réseau simulé en laissant passer les vraies écritures sur disque. */
export async function until(
  net: SimNetwork,
  what: string,
  check: () => boolean,
  maxRealMs = 6000,
): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > maxRealMs) throw new Error(`non atteint: ${what}`);
    net.clock.advance(5);
    await new Promise((resolve) => setImmediate(resolve));
  }
}

/** Comme `until`, pour ce qui se lit sur le disque: le réseau simulé avance entre deux lectures. */
export async function eventually(
  net: SimNetwork,
  what: string,
  check: () => Promise<boolean>,
): Promise<void> {
  const start = Date.now();
  while (!(await check())) {
    if (Date.now() - start > 6000) throw new Error(`non atteint: ${what}`);
    await settle(net, 50);
  }
}

/** Laisse passer `simMs` de réseau simulé (et les écritures en cours). */
export async function settle(net: SimNetwork, simMs = 1500): Promise<void> {
  const end = net.clock.now() + simMs;
  await until(net, 'repos', () => net.clock.now() >= end);
  await new Promise((resolve) => setTimeout(resolve, 20));
}

/** Éteint proprement une machine (adieux du réseau simulé compris). */
export async function shutdown(net: SimNetwork, machine: Machine): Promise<void> {
  let done = false;
  void machine.platform.shutdown().then(() => {
    done = true;
  });
  await until(net, `arrêt de ${machine.name}`, () => done);
}

export async function together(net: SimNetwork, a: Machine, b: Machine): Promise<void> {
  await until(
    net,
    'les deux se voient',
    () => a.state().peer.status === 'present' && b.state().peer.status === 'present',
  );
  await settle(net, 300);
}

/** L'hôte ouvre le salon, l'invité le rejoint. */
export async function openSalon(net: SimNetwork, host: Machine, guest: Machine): Promise<void> {
  await host.platform.handleIntent('salon:open', { gameId: GAME_ID });
  await until(net, 'invitation', () => guest.state().invitation !== null);
  await guest.platform.handleIntent('salon:join', null);
  await until(net, 'invité au salon', () => host.state().salon?.peerSeat === 'joined');
}

/** Les deux sont prêts: la partie démarre. */
export async function play(net: SimNetwork, host: Machine, guest: Machine): Promise<void> {
  // Comme l'interface: le bouton « C'est parti » attend la fin de la comparaison.
  await until(net, 'sauvegardes comparées', () => host.state().salon?.saveSyncing === false);
  // Un choix de sauvegarde qui arrive remet chacun à « Pas encore »: comme un joueur, on rappuie.
  await eventually(net, 'partie commencée', async () => {
    const [mine, theirs] = [host.state(), guest.state()];
    if (mine.match?.phase === 'playing' && theirs.match?.phase === 'playing') return true;
    if (mine.match === null && mine.salon?.selfReady === false)
      await host.platform.handleIntent('salon:ready', { ready: true });
    if (theirs.match === null && theirs.salon?.selfReady === false)
      await guest.platform.handleIntent('salon:ready', { ready: true });
    return false;
  });
}

/** « Retour au salon », puis écran de fin fermé des deux côtés. */
export async function backToSalon(net: SimNetwork, host: Machine, guest: Machine): Promise<void> {
  await host.platform.handleIntent('match:stop', null);
  await until(net, 'fin', () => host.state().end !== null && guest.state().end !== null);
  // Arrêt du jeu, sauvegarde de sortie et relecture de l'emplacement: de vraies écritures.
  await eventually(net, 'jeu arrêté', () => Promise.resolve(host.platform.canUpdate()));
  await settle(net);
  await new Promise((resolve) => setTimeout(resolve, 50));
}

export async function closeSalon(net: SimNetwork, host: Machine, guest: Machine): Promise<void> {
  await host.platform.handleIntent('end:dismiss', null);
  await guest.platform.handleIntent('end:dismiss', null);
  await host.platform.handleIntent('salon:close', null);
  await until(net, 'salon fermé', () => guest.state().salon === null);
}
