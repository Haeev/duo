// Point d'entrée du processus principal (ADR 0003). Ordre imposé: dossier de
// données (`--duo-data-dir`), puis verrou d'instance unique (pris dans ce
// dossier), puis protocoles privilégiés, puis tout le reste après `ready`.
import os from 'node:os';
import path from 'node:path';
import {
  BaseWindow,
  BrowserWindow,
  Menu,
  app,
  crashReporter,
  dialog,
  ipcMain,
  net,
  powerMonitor,
  session,
  shell,
  type IpcMainInvokeEvent,
} from 'electron';
import {
  IPC_GET_STATE,
  IPC_INTENT_PREFIX,
  INTENT_CHANNELS,
  type IntentChannel,
} from '../shared/ipc';
import { parseCommandLine } from './args';
import { GameStorageFiles } from './data/game-storage';
import { LocalHistory } from './data/local-history';
import { LocalSaves } from './data/local-saves';
import { SCORE_RULES } from './data/score';
import { hasAbandonedWork, sharedPatience, within } from './data/safe-write';
import { pruneCrashDumps } from './crash-dumps';
import { MachineStore, START_LIMIT_MS } from './data/store';
import { GameShelf } from './games/shelf';
import { scanGames, type Catalog, type GameEntry, type GameRoot } from './games/catalog';
import { GameInstaller, type InstallOutcome } from './games/installer';
import { trustedKeys } from './games/trusted-keys';
import { CATALOGUE_URL, GameUpdater } from './games/updater';
import { bridgeCodec } from './game-host/bridge';
import { GameHost } from './game-host/game-host';
import { checkIntent } from './ipc-schemas';
import { createJournal, systemSanitizer, type Journal } from './journal';
import { NetworkLiaison } from './liaison/network-liaison';
import { buildApplicationMenu } from './menu';
import { createNotebookStore } from './notebook';
import { Platform } from './platform';
import { APP_ORIGIN, handleAppProtocol, handleGameProtocol, registerSchemes } from './protocols';
import { hardenSession } from './security';
import { AppVersionChecker, REPOSITORY_URL, VERSION_FILE_URL } from './versions';
import { StartupSign, startSafely, type ShownSign, type StartupExits } from './startup';
import { AppWindow } from './window';

const APP_USER_MODEL_ID = 'io.github.haeev.duo';
const GAME_PARTITION = 'duo-jeux';
const STEP_MIN_MS = 500;
const NOTEBOOK_MS = 3000;

const options = parseCommandLine(process.argv, process.cwd());
if (options.dataDir !== null) {
  app.setPath('userData', options.dataDir);
}
app.setAppUserModelId(APP_USER_MODEL_ID);

/** Ce que fait un second double-clic: montrer l'attente, puis la fenêtre dès qu'elle existe. */
let openWindow: () => void = () => undefined;
/** `activate` vient aussi au tout premier lancement: l'attente ne se montre alors pas d'avance. */
let reopenWindow: () => void = () => undefined;
/** Avant, la fenêtre d'attente peut se fermer seule sans que Duo s'arrête. */
let windowShown = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  registerSchemes();
  crashReporter.start({ uploadToServer: false });
  app.on('second-instance', () => {
    openWindow();
  });
  // Mac: relancer Duo, ou cliquer son icône du Dock, passe par ici et non par `second-instance`.
  app.on('activate', () => {
    reopenWindow();
  });
  app.on('window-all-closed', () => {
    if (windowShown && !isMac) app.quit();
  });
  // Posé avant toute lecture. Une opération restée sans réponse retiendrait encore le processus, et
  // son verrou: Duo ne pourrait plus se relancer.
  app.on('quit', () => {
    if (hasAbandonedWork()) process.kill(process.pid, 'SIGKILL');
  });
  void app.whenReady().then(() => {
    const sign = new StartupSign(showWaiting);
    openWindow = () => {
      sign.show();
    };
    reopenWindow = () => {
      sign.showAgain();
    };
    const exits: StartupExits = {
      journal: async (message) => {
        const journal = createJournal(
          path.join(app.getPath('userData'), 'logs'),
          systemSanitizer(),
        );
        journal.write('error', 'app', 'start-failed', { message });
        await journal.flush();
      },
      tell: (title, body) => {
        // La boîte attend un clic, que personne ne donne pendant un essai.
        if (DUO_TEST) process.stderr.write(`${title}\n${body}\n`);
        else dialog.showErrorBox(title, body);
      },
      leave: (stuck) => {
        // Une lecture que le système ne rend jamais bloquerait la sortie ordinaire, verrou gardé.
        if (stuck) process.kill(process.pid, 'SIGKILL');
        app.exit(1);
      },
    };
    return startSafely(
      () =>
        start(() => {
          sign.end();
        }),
      exits,
      sign,
    );
  });
}

/** Petite fenêtre du lancement, sans la page de Duo: ses fichiers ne sont pas encore lus. */
function showWaiting(text: string): ShownSign {
  const waiting = new BrowserWindow({
    width: 460,
    height: 150,
    useContentSize: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    autoHideMenuBar: true,
    title: 'Duo',
    webPreferences: { sandbox: true, contextIsolation: true, javascript: false },
  });
  const page = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Duo</title>
<style>body{margin:0;height:100vh;display:grid;place-items:center;padding:0 24px;box-sizing:border-box;
font:16px system-ui,sans-serif;text-align:center;background:#1b1d2a;color:#fff}</style>
<p role="status">${text}</p></html>`;
  void waiting.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`);
  return Object.assign(
    () => {
      if (!waiting.isDestroyed()) waiting.destroy();
    },
    { visible: () => !waiting.isDestroyed() },
  );
}

const isMac = process.platform === 'darwin';
const devTools = !app.isPackaged;
const outDir = path.resolve(import.meta.dirname, '..');

function gameRoots(): GameRoot[] {
  const roots: GameRoot[] = [];
  if (options.gamesDir !== null) roots.push({ source: 'extra', dir: options.gamesDir });
  if (!app.isPackaged) {
    // Développement: jeux construits du dépôt (apps/duo/out/main vers la racine).
    roots.push({ source: 'dev', dir: path.resolve(outDir, '../../../games') });
  }
  roots.push({ source: 'installed', dir: installedGamesDir() });
  roots.push({ source: 'bundled', dir: path.join(process.resourcesPath, 'games') });
  return roots;
}

/**
 * Racine du carnet de séance: `Documents/Duo/carnet-de-seance`. Une version de test peut la
 * déplacer et l'activer hors de macOS (`DUO_TEST_CARNET_DIR`).
 */
function notebookRoot(): { root: string; available: boolean } {
  if (DUO_TEST && process.env.DUO_TEST_CARNET_DIR !== undefined) {
    return { root: process.env.DUO_TEST_CARNET_DIR, available: true };
  }
  return { root: path.join(app.getPath('documents'), 'Duo', 'carnet-de-seance'), available: isMac };
}

function installedGamesDir(): string {
  return path.join(app.getPath('userData'), 'games');
}

/**
 * Adresse du catalogue. Une version de test ne lit que `DUO_TEST_CATALOGUE_URL`
 * (faux catalogue local), et ne cherche rien sans elle: tests reproductibles.
 */
function catalogueUrl(): string | null {
  if (DUO_TEST) return process.env.DUO_TEST_CATALOGUE_URL ?? null;
  return CATALOGUE_URL;
}

/**
 * Fichier de version de Duo (ADR 0011). Une version de test ne lit que
 * `DUO_TEST_VERSION_URL` (fichier servi en local), et rien sans elle.
 */
function versionFileUrl(): string | null {
  if (DUO_TEST) return process.env.DUO_TEST_VERSION_URL ?? null;
  return VERSION_FILE_URL;
}

/** Paquets téléchargés en https; une version de test admet aussi la boucle locale. */
function allowPackageUrl(url: string): boolean {
  if (url.startsWith('https://')) return true;
  return DUO_TEST && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(url);
}

function platformName(): 'darwin' | 'win32' | 'linux' {
  return process.platform === 'darwin' || process.platform === 'win32' ? process.platform : 'linux';
}

function registerIpc(
  platform: Platform,
  journal: Journal,
  isPlatformSender: (event: IpcMainInvokeEvent) => boolean,
): void {
  ipcMain.handle(IPC_GET_STATE, (event) => {
    if (!isPlatformSender(event)) throw new Error('émetteur refusé');
    return platform.snapshot();
  });
  for (const channel of INTENT_CHANNELS) {
    ipcMain.handle(`${IPC_INTENT_PREFIX}${channel}`, async (event, raw: unknown) => {
      if (!isPlatformSender(event)) {
        journal.write('warn', 'ipc', 'sender-refused', { channel });
        return { ok: false, error: 'émetteur refusé' };
      }
      return handle(platform, journal, channel, raw);
    });
  }
}

async function handle(
  platform: Platform,
  journal: Journal,
  channel: IntentChannel,
  raw: unknown,
): Promise<unknown> {
  const check = checkIntent(channel, raw);
  if (!check.ok) {
    journal.write('warn', 'ipc', 'invalid-argument', { channel, error: check.error });
    return { ok: false, error: 'argument invalide' };
  }
  try {
    return await platform.handleIntent(channel, check.value);
  } catch (error) {
    journal.write('error', 'ipc', 'intent-failed', {
      channel,
      message: error instanceof Error ? error.message : String(error),
    });
    return { ok: false, error: 'échec' };
  }
}

async function start(shown: () => void): Promise<void> {
  // Une seule échéance pour tout le lancement. Passée, chaque étape garde de quoi répondre si son disque
  // va bien.
  const patience = sharedPatience(START_LIMIT_MS);
  const left = (): number => Math.max(STEP_MIN_MS, patience());
  const userData = app.getPath('userData');
  const journal = createJournal(path.join(userData, 'logs'), systemSanitizer());
  journal.write('info', 'app', 'starting', {
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    platform: process.platform,
    arch: process.arch,
    test: DUO_TEST,
  });

  Menu.setApplicationMenu(isMac ? buildApplicationMenu() : null);

  const notebookDetails = (): Record<string, unknown> => ({
    duo: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    systeme: `${process.platform} ${os.release()}`,
    arch: process.arch,
  });

  const store = new MachineStore(userData);
  const loaded = await store.load(left());
  if ('kind' in loaded) {
    // M-29 (données d'une version plus récente): écran dédié au lot L9.
    journal.write('error', 'data', 'format-too-new', { format: loaded.format });
    app.quit();
    return;
  }
  for (const file of loaded.recovered) journal.write('warn', 'data', 'file-recovered', { file });

  // Après l'indispensable, et sans le retenir: le dossier Documents est parfois sur un réseau.
  const notebook = await within(
    createNotebookStore({
      ...notebookRoot(),
      settingsFile: path.join(userData, 'carnet-de-seance.json'),
    }),
    Math.min(NOTEBOOK_MS, left()),
  ).catch((error: unknown) => {
    journal.write('warn', 'app', 'notebook-unavailable', { message: String(error) });
    return null;
  });
  let gameRootById = new Map<string, string>();
  const loadCatalog = async (): Promise<Catalog> => {
    const scanned = await scanGames(gameRoots());
    for (const problem of scanned.problems) {
      journal.write('warn', 'games', 'manifest-invalid', {
        folder: problem.folder,
        problems: problem.problems,
      });
    }
    journal.write('info', 'games', 'catalog', {
      games: scanned.games.map(
        (game: GameEntry) => `${game.manifest.id}@${game.manifest.version} (${game.source})`,
      ),
    });
    return scanned;
  };
  /** Les dossiers servis suivent ce que la bibliothèque montre, jamais une lecture encore en cours. */
  const serve = (read: Catalog): void => {
    gameRootById = new Map(read.games.map((game) => [game.manifest.id, game.root]));
  };
  const shelf: GameShelf = new GameShelf({
    scan: loadCatalog,
    show: (read) => {
      serve(read);
      return platform.setGames(read.games);
    },
    // Salon ouvert, un jeu retiré le fermerait sous les joueurs.
    idle: () => platform.canUpdate() && platform.snapshot().salon === null,
    repair: async (id) => {
      const outcome = await installer.repair(id);
      if (outcome?.ok !== true) return false;
      journal.write('info', 'games', 'game-repaired', { id, version: outcome.version });
      return true;
    },
    repaired: ({ manifest }) => {
      platform.announceRepaired(manifest.name, manifest.version);
      // Écarté de la recherche en ligne le temps de sa réparation: une version neuve l'attend peut-être.
      void updater?.checkAnew();
    },
    broken: () => {
      platform.announceUnreadable();
      void updater?.checkAnew();
    },
    journal,
  });
  const catalog = await shelf.first(left());
  serve(catalog);

  const defaultSession = session.defaultSession;
  const gameSession = session.fromPartition(GAME_PARTITION);
  hardenSession(defaultSession, { allowGamePermissions: false });
  hardenSession(gameSession, { allowGamePermissions: true });

  const rendererDir = path.join(outDir, 'renderer');
  handleAppProtocol(defaultSession, rendererDir);
  // Vignettes dans le lanceur et pages des jeux dans leur session.
  handleGameProtocol(defaultSession, (id) => gameRootById.get(id) ?? null);
  handleGameProtocol(gameSession, (id) => gameRootById.get(id) ?? null);

  for (const option of options.network.invalid) {
    journal.write('warn', 'app', 'option-invalide', { option: option.split('=')[0] });
  }
  const saves = new LocalSaves(userData, (event, gameId, error) => {
    journal.write('warn', 'saves', event, {
      game: gameId,
      message: error instanceof Error ? error.message : String(error),
    });
  });
  // Relu une fois, au lancement: les sauvegardes faites ensuite le sont avec un partenaire connu.
  // Sans réponse, on fait comme s'il y en avait: un inconnu passera par le code.
  const played = await within(saves.any(), left()).catch(() => true);
  // Réseau local de dev-reseau (ADR 0007 et 0008). Rien n'écoute avant l'accord de E03:
  // `start()` est appelé par `startLiaisonIfAllowed`.
  const liaison = new NetworkLiaison({
    partnerExpected: () => played,
    journal,
    network: options.network,
    storePath: path.join(userData, 'reseau.json'),
    computerName: os.hostname(),
    electron: process.versions.electron,
    os: process.platform,
    arch: process.arch,
  });

  const gamesDir = installedGamesDir();
  const installer = new GameInstaller({
    gamesDir,
    trustedKeys: trustedKeys(),
    effectiveVersion: (id) => platform.gameVersion(id),
    isBroken: (id) => shelf.isBroken(id),
    journal,
  });
  /** Installation réussie: catalogue relu (Duo est au repos), puis bibliothèque publiée. */
  const afterInstall = async (outcome: InstallOutcome): Promise<void> => {
    if (outcome.ok) await shelf.refresh();
    else if (outcome.reason === 'not-newer') await shelf.present(outcome.id, outcome.version);
  };
  const pickPackage = async (): Promise<string | null> => {
    // Version de test: fichier désigné par l'essai, sans boîte de dialogue.
    if (DUO_TEST && process.env.DUO_TEST_FICHIER_JEU !== undefined) {
      return process.env.DUO_TEST_FICHIER_JEU;
    }
    const parent = appWindow?.window;
    const options: Electron.OpenDialogOptions = {
      title: 'Installer un jeu depuis un fichier',
      filters: [{ name: 'Jeu Duo', extensions: ['duogame'] }],
      properties: ['openFile'],
    };
    const chosen =
      parent === undefined
        ? await dialog.showOpenDialog(options)
        : await dialog.showOpenDialog(parent, options);
    return chosen.canceled ? null : (chosen.filePaths[0] ?? null);
  };
  const installFromFile = async (): Promise<InstallOutcome | null> => {
    const file = await pickPackage();
    if (file === null) return null;
    const outcome = await installer.install({ archive: file, move: false, again: true });
    journal.write(outcome.ok ? 'info' : 'warn', 'games', 'import', {
      ok: outcome.ok,
      ...(outcome.ok
        ? { id: outcome.id, version: outcome.version }
        : { reason: outcome.reason, ...('detail' in outcome ? { detail: outcome.detail } : {}) }),
    });
    await afterInstall(outcome);
    // Aussitôt repris par l'antivirus: la bibliothèque tente la réparation, et dit ce qu'il en est.
    if (outcome.ok && shelf.isBroken(outcome.id)) return null;
    return outcome;
  };
  const url = catalogueUrl();
  const updater: GameUpdater | null =
    url === null
      ? null
      : new GameUpdater({
          catalogueUrl: url,
          // `net.fetch`: pile réseau de Chromium, avec le mandataire du système.
          fetch: (target, init) => net.fetch(target, { signal: init.signal }),
          incomingDir: path.join(gamesDir, '.incoming'),
          install: (request) => installer.install(request),
          effectiveVersion: (id) => platform.gameVersion(id),
          isIdle: () => platform.canUpdate(),
          isHeld: (id) => shelf.isHeld(id),
          isBroken: (id) => shelf.isBroken(id),
          onPresent: (id, version) => shelf.present(id, version),
          allowUrl: allowPackageUrl,
          onStatus: (snapshot) => {
            platform.setUpdates(snapshot);
          },
          onInstalled: async (outcome) => {
            await afterInstall(outcome);
            if (!shelf.isBroken(outcome.id)) platform.announceInstalled(outcome);
          },
          journal,
        });
  let updaterStarted = false;

  /** Liens ouverts par l'avis de version dans une version de test, au lieu du navigateur. */
  const openedLinks: string[] = [];
  const versionUrl = versionFileUrl();
  const versionChecker: AppVersionChecker | null =
    versionUrl === null
      ? null
      : new AppVersionChecker({
          url: versionUrl,
          fetch: (target, init) => net.fetch(target, { signal: init.signal }),
          machine: {
            appVersion: app.getVersion(),
            platform: process.platform,
            arch: process.arch,
            systemVersion: process.getSystemVersion(),
          },
          journal,
          onChange: (view) => {
            platform.setAppUpdate(view);
          },
        });
  const openDownload = (): void => {
    const link = versionChecker?.downloadUrl();
    // Seules les adresses du dépôt de Duo s'ouvrent (déjà validées à la lecture).
    if (!link?.startsWith(REPOSITORY_URL)) return;
    journal.write('info', 'versions', 'open-download', { url: link });
    if (DUO_TEST) {
      openedLinks.push(link);
      return;
    }
    void shell.openExternal(link).catch((error: unknown) => {
      journal.write('warn', 'versions', 'open-failed', {
        message: error instanceof Error ? error.message : String(error),
      });
    });
  };

  const platform: Platform = new Platform({
    journal,
    store,
    saves,
    history: new LocalHistory(userData),
    gameStorage: new GameStorageFiles(userData, (gameId, error) => {
      journal.write('error', 'platform', 'game-storage-write-failed', {
        game: gameId,
        message: error instanceof Error ? error.message : String(error),
      });
      platform.announceSettingsFailure(gameId);
    }),
    liaison,
    machineId: loaded.machineId,
    appVersion: app.getVersion(),
    platform: platformName(),
    profile: loaded.profile,
    settings: loaded.settings,
    games: catalog.games,
    installFromFile,
    updates:
      updater === null
        ? null
        : {
            checkIfStale: () => {
              updater.checkIfStale();
            },
            retry: () => {
              void updater.retry();
            },
            playAnyway: (gameId) => {
              updater.playAnyway(gameId);
            },
          },
    appUpdate:
      versionChecker === null
        ? null
        : {
            download: openDownload,
            later: () => {
              versionChecker.later();
            },
          },
    onIdleChange: (idle) => {
      if (idle) updater?.resume();
      else updater?.suspend();
    },
    requestQuit: () => {
      app.quit();
    },
    // Version de test: les séances y durent quelques secondes.
    ...(DUO_TEST && process.env.DUO_TEST_SCORE_MIN_MS !== undefined
      ? { scoreRules: { ...SCORE_RULES, minSessionMs: Number(process.env.DUO_TEST_SCORE_MIN_MS) } }
      : {}),
  });
  await platform.recoverInterrupted(left());
  // Chaque salon relit la sienne: un disque lent ne retient pas la fenêtre pour autant.
  await within(platform.refreshSaveSummaries(), left()).catch((error: unknown) => {
    journal.write('warn', 'saves', 'summaries-late', { message: String(error) });
  });

  let appWindow: AppWindow | null = null;
  const devServer = process.env.ELECTRON_RENDERER_URL;
  const launcherUrl =
    !app.isPackaged && devServer !== undefined ? devServer : `${APP_ORIGIN}/index.html`;

  const isPlatformSender = (event: IpcMainInvokeEvent): boolean => {
    const frameUrl = event.senderFrame?.url ?? '';
    const expected = appWindow?.platformView.webContents;
    return (
      expected !== undefined &&
      event.sender === expected &&
      frameUrl.startsWith(launcherUrl.replace(/index\.html$/, ''))
    );
  };
  registerIpc(platform, journal, isPlatformSender);

  let onSystemEnd: (event: { preventDefault(): void } | null) => void = () => undefined;
  const createWindow = (): void => {
    if (appWindow?.alive === true) {
      appWindow.window.focus();
      return;
    }
    const created = new AppWindow({
      platformPreload: path.join(outDir, 'preload', 'platform.cjs'),
      launcherUrl,
      fullscreen: loaded.settings.fullscreen,
      devTools,
      isMac,
      onClose: (event) => {
        if (platform.interceptClose('window')) event.preventDefault();
      },
      onSystemEnd: (event) => {
        onSystemEnd(event);
      },
      onClosed: () => {
        gameHost.destroy();
        platform.detachWindow();
        appWindow = null;
      },
      onLauncherLoaded: () => {
        journal.write('info', 'app', 'launcher-ready');
        // Recherche des jeux une fois le lanceur affiché (CA-PF-088), une seule fois par lancement.
        if (!updaterStarted) {
          updaterStarted = true;
          updater?.start();
          versionChecker?.start();
        }
      },
      onFullscreenChange: (fullscreen) => {
        platform.onFullscreenChange(fullscreen);
      },
      onResize: (bounds) => {
        platform.onResize(bounds);
      },
    });
    appWindow = created;
    gameHost = new GameHost({
      window: created.window,
      session: gameSession,
      preload: path.join(outDir, 'preload', 'game.cjs'),
      codec: bridgeCodec,
      journal,
      events: platform.gameEvents,
      isMac,
      devTools,
      ...(notebook === null ? {} : { notebook, notebookDetails }),
    });
    platform.attachGameHost(gameHost);
    platform.attachWindow(created);
    platform.publish();
  };

  let gameHost: GameHost;
  createWindow();
  openWindow = createWindow;
  reopenWindow = createWindow;
  windowShown = true;
  shown();
  shelf.start();
  void pruneCrashDumps(app.getPath('crashDumps')).catch((error: unknown) => {
    journal.write('warn', 'app', 'crash-dumps-kept', { message: String(error) });
  });

  let shutdownDone = false;
  app.on('before-quit', (event) => {
    if (shutdownDone) return;
    event.preventDefault();
    // ⌘Q pendant une partie: même confirmation que la fermeture de la fenêtre (M-15).
    if (platform.interceptClose('quit')) return;
    shelf.stop();
    updater?.stop();
    versionChecker?.stop();
    void platform.shutdown().finally(() => {
      shutdownDone = true;
      app.quit();
    });
  });

  /**
   * Arrêt, redémarrage ou fermeture de session. Windows n'émet pas `before-quit`: la fenêtre
   * demande un délai (`query-session-end`) et Duo se ferme lui-même dès que tout est rangé.
   */
  const endWithSystem = (event: { preventDefault(): void } | null): void => {
    if (shutdownDone) return;
    // Au salon ou à la bibliothèque, rien ne retient le système.
    if (platform.busy) event?.preventDefault();
    journal.write('info', 'app', 'system-ending');
    shelf.stop();
    updater?.stop();
    versionChecker?.stop();
    void platform.systemShutdown().finally(() => {
      shutdownDone = true;
      app.quit();
    });
  };
  onSystemEnd = endWithSystem;
  // Mac: l'événement porte `preventDefault`, absent des types d'Electron.
  powerMonitor.on('shutdown', (event?: Electron.Event) => {
    endWithSystem(event ?? null);
  });
  powerMonitor.on('suspend', () => {
    platform.suspend();
  });
  powerMonitor.on('resume', () => {
    platform.wake();
  });

  if (DUO_TEST) {
    // Crochets de test (ADR 0013): absents des versions publiées.
    (globalThis as { __duoTest?: unknown }).__duoTest = {
      state: () => platform.snapshot(),
      liaison: () => liaison.stats(),
      dataDir: userData,
      checkGames: () => updater?.check() ?? null,
      checkAppVersion: () => versionChecker?.check() ?? null,
      openedLinks: () => [...openedLinks],
      platformView: () => ({
        visible: appWindow?.platformView.getVisible() ?? null,
        bounds: appWindow?.platformView.getBounds() ?? null,
        windows: BaseWindow.getAllWindows().length,
      }),
    };
  }

  // En dernier: la mémoire du réseau peut se faire attendre, et Duo doit déjà savoir se fermer.
  await platform.startLiaisonIfAllowed();
}
