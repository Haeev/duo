// Hébergement d'un jeu (ADR 0004): une WebContentsView par partie, sous la vue
// plateforme, dans une session non persistante; pont par MessagePort (le jeu dit
// `hello`, la plateforme répond `init`); battement de cœur; plantage, blocage et
// échec du chargement signalés une seule fois; Échap interceptée (pause, ou envoyée
// au jeu qui l'a prise, pont 1.2, ADR 0025); mise en veille de l'écran bloquée tant
// que la vue existe.
import {
  MessageChannelMain,
  WebContentsView,
  powerSaveBlocker,
  type BaseWindow,
  type MessagePortMain,
  type Rectangle,
  type Session,
} from 'electron';
import {
  parseBridgeVersion,
  type MenuPanel,
  type NotebookStatus,
  type StorageEntries,
} from '@duo/protocol';
import type { Journal } from '../journal';
import type { NotebookFile, NotebookStore } from '../notebook';
import type {
  BridgeCodec,
  GameMessage,
  InitMessage,
  PlatformMessage,
  SaveMoment,
  SaveStatus,
  StopReason,
} from './bridge';
import { EscapeGuard } from './escape-guard';
import { Watchdog, type WatchdogExpiry } from './watchdog';

export type GameFailureReason = 'crashed' | 'hung' | 'load-timeout' | 'load-failed' | 'fatal';

export interface GameFailure {
  readonly reason: GameFailureReason;
  readonly detail: string;
}

export interface SaveWriteRequest {
  readonly moment: SaveMoment;
  readonly label: string;
  readonly progress: number | null;
  readonly dataSchema: number;
  readonly data: Uint8Array;
}

export type MatchEndMessage = Extract<GameMessage, { type: 'matchEnd' }>;
export type SessionProgressMessage = Extract<GameMessage, { type: 'sessionProgress' }>;
export type SessionEndMessage = Extract<GameMessage, { type: 'sessionEnd' }>;

export interface GameHostEvents {
  loading(progress: number): void;
  ready(): void;
  failure(failure: GameFailure): void;
  /**
   * Pause commune demandée: Échap d'un jeu qui ne l'a pas prise, `pauseRequest` du jeu (bouton
   * Pause de son menu, pointeur rendu), ou garde-fou d'Échap (ADR 0025, A, point 2).
   */
  escape(): void;
  /** Vrai si Échap peut aller au jeu qui l'a prise: partie démarrée et pas en pause. */
  escapeRoutable(): boolean;
  /** Le jeu prend Échap ou la rend (pont 1.2): l'indice de partie en dépend. */
  escapeOwner(owned: boolean): void;
  /** Le menu du jeu demande un panneau local de la plateforme (pont 1.2). */
  menuRequest(panel: MenuPanel): void;
  toggleFullscreen(): void;
  /** Message pour l'instance du jeu sur l'autre machine: texte JSON relayé tel quel. */
  net(channel: number, mode: 'reliable' | 'latest', data: string): void;
  saveWrite(request: SaveWriteRequest): Promise<SaveStatus>;
  /** Sauvegarde qui n'est pas arrivée jusqu'ici: trop grosse, ou jeu en faute (pont 1.3). */
  saveFailed(moment: SaveMoment, status: 'too-large' | 'write-error'): void;
  /** Le jeu ne peut pas reprendre la sauvegarde de `init` (pont 1.3). */
  saveRefused(message: string): void;
  /** Un jeu d'avant le pont 1.3 a commencé une partie neuve faute de lire la sauvegarde. */
  saveIgnored(): void;
  /** Réglages que le jeu garde sur cette machine (pont 1.3). */
  storageWrite(entries: StorageEntries): void;
  /** Résumé de la séance à cette sauvegarde, qui suit aussitôt (pont 1.3). */
  sessionProgress(message: SessionProgressMessage): void;
  matchEnd(message: MatchEndMessage): void;
  sessionEnd(message: SessionEndMessage): void;
}

export interface GameHostDeps {
  readonly window: BaseWindow;
  readonly session: Session;
  readonly preload: string;
  readonly codec: BridgeCodec;
  readonly journal: Journal;
  readonly events: GameHostEvents;
  readonly isMac: boolean;
  readonly devTools: boolean;
  /** Carnet de séance (pont 1.1); absent dans les tests du pont. */
  readonly notebook?: NotebookStore;
  /** Versions et système joints à chaque note du carnet. */
  readonly notebookDetails?: () => Readonly<Record<string, unknown>>;
}

/**
 * Un jeu d'avant le pont 1.3 (La Petite Ligne 0.24, Deux tabliers) ne sait dire qu'au journal
 * qu'il n'a pas repris la sauvegarde: « sauvegarde non reprise, partie neuve », « sauvegarde
 * illisible: nouvelle partie ».
 */
const IGNORED_SAVE_LOG = /^sauvegarde (non reprise|illisible)\b/;

/** Vrai si ce message du journal d'un jeu dit que la sauvegarde reçue n'a pas été reprise. */
export function saysSaveIgnored(message: string): boolean {
  return IGNORED_SAVE_LOG.test(message);
}

const STOP_SAVE_GRACE_MS = 2000;
export const BRIDGE_PORT_CHANNEL = 'duo:bridge-port';

export class GameHost {
  private view: WebContentsView | null = null;
  private port: MessagePortMain | null = null;
  private init: InitMessage | null = null;
  private blocker: number | null = null;
  private failed = false;
  private stopWaiter: (() => void) | null = null;
  /** Arrêt en cours qui attend le `sessionEnd` du jeu, pas seulement sa sauvegarde de sortie. */
  private awaitingEnd = false;
  private pendingSaves = 0;
  /** Carnet de séance ouvert dans le jeu: Échap lui revient (annuler la note). */
  private notebookTyping = false;
  /** Écran complet (interface du jeu comprise) pris à l'ouverture de la dernière note. */
  private notebookShot: Promise<Uint8Array | null> | null = null;
  /** `notebookShot` vient d'être pris sur Ctrl+N, pour la note qui s'ouvre. */
  private notebookShotFromKey = false;
  /** Le jeu en cours a reçu l'offre du carnet (pont 1.1). */
  private notebookOffered = false;
  /** Le jeu en cours sait rendre une sauvegarde qu'il ne peut pas reprendre (pont 1.3). */
  private refusesSaves = false;
  private readonly watchdog: Watchdog;
  /** Échap au jeu qui l'a prise, et ses garde-fous (pont 1.2). */
  private readonly escapeGuard: EscapeGuard;

  constructor(private readonly deps: GameHostDeps) {
    this.watchdog = new Watchdog((reason) => {
      this.onWatchdog(reason);
    });
    this.escapeGuard = new EscapeGuard({
      sendEscape: (seq) => {
        this.send({ type: 'escape', seq });
      },
      pause: (cause) => {
        this.deps.journal.write('warn', 'game-host', 'escape-guard', { cause });
        this.deps.events.escape();
      },
    });
  }

  get active(): boolean {
    return this.view !== null;
  }

  launch(gameId: string, entryUrl: string, init: InitMessage, bounds: Rectangle): void {
    this.destroy();
    this.failed = false;
    this.notebookTyping = false;
    this.notebookShot = null;
    this.notebookOffered = false;
    this.refusesSaves = false;
    this.escapeGuard.reset();
    this.init = init;
    const { journal } = this.deps;
    const view = new WebContentsView({
      webPreferences: {
        preload: this.deps.preload,
        session: this.deps.session,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: true,
        webviewTag: false,
        spellcheck: false,
        backgroundThrottling: false,
        devTools: this.deps.devTools,
      },
    });
    this.view = view;
    view.setBackgroundColor('#0E1126');
    view.setBounds(bounds);
    // Index 0: la vue jeu passe sous la vue plateforme.
    this.deps.window.contentView.addChildView(view, 0);

    const contents = view.webContents;
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    contents.on('will-navigate', (event) => {
      event.preventDefault();
    });
    contents.on('render-process-gone', (_event, details) => {
      if (this.view !== view) return;
      this.fail({ reason: 'crashed', detail: details.reason });
    });
    contents.on('did-fail-load', (_event, code, description, _url, isMainFrame) => {
      if (this.view !== view || !isMainFrame) return;
      this.fail({ reason: 'load-failed', detail: `${code} ${description}` });
    });
    contents.on('before-input-event', (event, input) => {
      if (
        input.type === 'keyDown' &&
        input.code === 'KeyN' &&
        input.control &&
        !input.shift &&
        !input.alt &&
        !input.meta &&
        !input.isAutoRepeat &&
        this.notebookOffered &&
        !this.notebookTyping &&
        this.deps.notebook?.enabled() === true
      ) {
        // Ctrl+N: l'écran est pris avant que le jeu n'affiche la zone de saisie par-dessus.
        this.notebookShot = this.captureScreen();
        this.notebookShotFromKey = true;
      }
      if (input.code === 'Escape') {
        if (this.notebookTyping) return;
        event.preventDefault();
        if (input.type === 'keyUp') {
          this.escapeGuard.keyUp();
        } else if (input.type === 'keyDown' && !input.isAutoRepeat) {
          const route = this.escapeGuard.keyDown(this.deps.events.escapeRoutable());
          if (route === 'pause') this.deps.events.escape();
        }
      } else if (input.code === 'F11' && !this.deps.isMac) {
        event.preventDefault();
        if (input.type === 'keyDown' && !input.isAutoRepeat) this.deps.events.toggleFullscreen();
      }
    });
    contents.on('blur', () => {
      if (this.view === view) this.escapeGuard.blur();
    });
    contents.on('console-message', (event) => {
      if (event.level === 'error' || event.level === 'warning') {
        journal.write(event.level === 'error' ? 'error' : 'warn', 'game', 'console', {
          game: gameId,
          message: event.message.slice(0, 2000),
        });
      }
    });

    const { port1, port2 } = new MessageChannelMain();
    this.port = port1;
    port1.on('message', (event) => {
      if (this.view === view) this.onMessage(gameId, event.data);
    });
    port1.start();
    contents.once('dom-ready', () => {
      if (this.view === view) contents.postMessage(BRIDGE_PORT_CHANNEL, null, [port2]);
    });

    this.watchdog.start();
    this.blocker = powerSaveBlocker.start('prevent-display-sleep');
    journal.write('info', 'game-host', 'game-loading', { game: gameId });
    contents.loadURL(entryUrl).catch((error: unknown) => {
      if (this.view !== view) return;
      this.fail({
        reason: 'load-failed',
        detail: error instanceof Error ? error.message : String(error),
      });
    });
  }

  send(message: PlatformMessage): void {
    // Partie figée ou arrêtée: les garde-fous d'Échap n'ont plus d'objet.
    if (message.type === 'pause' || message.type === 'stop') this.escapeGuard.cancel();
    this.port?.postMessage(this.deps.codec.encode(message));
  }

  setBounds(bounds: Rectangle): void {
    this.view?.setBounds(bounds);
  }

  focus(): void {
    this.view?.webContents.focus();
  }

  /**
   * Arrête le jeu; avec `save`, lui laisse 2 s pour écrire avant de détruire la vue. Avec
   * `awaitEnd` (hôte d'un jeu `session`), attend aussi son `sessionEnd`, qui porte le résumé
   * de la séance, dans le même délai.
   */
  async stop(reason: StopReason, save: boolean, awaitEnd = false): Promise<void> {
    if (this.view === null) return;
    if (!this.failed) {
      this.send({ type: 'stop', reason, save });
      if (save || awaitEnd) {
        this.awaitingEnd = awaitEnd;
        await new Promise<void>((resolve) => {
          const timer = setTimeout(done, STOP_SAVE_GRACE_MS);
          function done(): void {
            clearTimeout(timer);
            resolve();
          }
          this.stopWaiter = done;
        });
        this.stopWaiter = null;
        this.awaitingEnd = false;
      }
    }
    this.destroy();
  }

  destroy(): void {
    this.watchdog.stop();
    this.stopWaiter = null;
    this.init = null;
    this.escapeGuard.reset();
    const view = this.view;
    this.view = null;
    this.port?.close();
    this.port = null;
    if (this.blocker !== null) {
      powerSaveBlocker.stop(this.blocker);
      this.blocker = null;
    }
    if (view !== null) {
      this.deps.window.contentView.removeChildView(view);
      if (!view.webContents.isDestroyed()) view.webContents.close();
      // Session non persistante, mais vivante tant que Duo tourne: on la vide à chaque partie.
      this.deps.session.clearStorageData().catch(() => undefined);
      this.deps.journal.write('info', 'game-host', 'game-view-destroyed');
    }
  }

  private fail(failure: GameFailure): void {
    if (this.failed) return;
    this.failed = true;
    this.watchdog.stop();
    this.deps.journal.write('error', 'game-host', 'game-failure', { ...failure });
    this.deps.events.failure(failure);
  }

  private onWatchdog(reason: WatchdogExpiry): void {
    const view = this.view;
    if (view === null) return;
    if (reason === 'hung' && !view.webContents.isDestroyed()) {
      view.webContents.forcefullyCrashRenderer();
    }
    this.fail({ reason, detail: reason === 'hung' ? 'battement de cœur absent' : 'ready absent' });
  }

  private onMessage(gameId: string, data: unknown): void {
    const message = this.deps.codec.decode(data);
    if (message === null) {
      this.deps.journal.write('warn', 'game-host', 'bridge-invalid-message', {
        game: gameId,
        type:
          typeof data === 'object' && data !== null && 'type' in data
            ? String(data.type)
            : typeof data,
        keys: typeof data === 'object' && data !== null ? Object.keys(data).join(',') : '',
        detail:
          typeof data === 'object' && data !== null && 'data' in data
            ? Object.prototype.toString.call(data.data)
            : '',
      });
      return;
    }
    const { events } = this.deps;
    switch (message.type) {
      case 'hello':
        this.watchdog.heartbeat();
        if (!this.deps.codec.accepts(message.bridge)) {
          this.fail({
            reason: 'fatal',
            detail: `pont ${message.bridge} du jeu incompatible avec ${this.deps.codec.version}`,
          });
          return;
        }
        this.deps.journal.write('info', 'game-host', 'bridge-hello', {
          game: gameId,
          bridge: message.bridge,
          sdk: message.sdk,
        });
        this.escapeGuard.setGameBridge(message.bridge);
        this.refusesSaves = atLeast13(message.bridge);
        if (this.init !== null) {
          this.send(this.withNotebook(forBridge(this.init, message.bridge), message.bridge));
        }
        return;
      case 'loading':
        this.watchdog.heartbeat();
        events.loading(message.progress);
        return;
      case 'ready':
        this.watchdog.ready();
        events.ready();
        return;
      case 'heartbeat':
        this.watchdog.heartbeat();
        return;
      case 'perf':
        return;
      case 'pauseRequest':
        events.escape();
        return;
      case 'escapeOwner':
        if (this.escapeGuard.setOwner(message.owned)) {
          events.escapeOwner(this.escapeGuard.gameOwnsEscape);
        }
        this.deps.journal.write('info', 'game-host', 'escape-owner', {
          game: gameId,
          asked: message.owned,
          owned: this.escapeGuard.gameOwnsEscape,
        });
        return;
      case 'escapeAck':
        this.escapeGuard.ack(message.seq, message.handled);
        return;
      case 'menuRequest':
        events.menuRequest(message.panel);
        return;
      case 'saveWrite':
        this.pendingSaves += 1;
        void events
          .saveWrite({
            moment: message.moment,
            label: message.label,
            progress: message.progress ?? null,
            dataSchema: message.dataSchema,
            data: new Uint8Array(message.data),
          })
          .then((status) => {
            this.send({ type: 'saveResult', requestId: message.requestId, status });
          })
          .finally(() => {
            this.pendingSaves -= 1;
            // Sauvegarde de sortie écrite: le jeu n'a plus rien à dire avant sa destruction,
            // sauf le résumé de la séance (`sessionEnd`), qui part juste après.
            if (message.moment === 'exit' && this.pendingSaves === 0 && !this.awaitingEnd) {
              this.stopWaiter?.();
            }
          });
        return;
      case 'saveFailed':
        events.saveFailed(message.moment, message.status);
        return;
      case 'saveRefused':
        events.saveRefused(message.message);
        return;
      case 'storageWrite':
        events.storageWrite(message.entries);
        return;
      case 'sessionProgress':
        events.sessionProgress(message);
        return;
      case 'matchEnd':
        events.matchEnd(message);
        return;
      case 'sessionEnd':
        events.sessionEnd(message);
        if (this.pendingSaves === 0) this.stopWaiter?.();
        return;
      case 'fatal':
        this.fail({ reason: 'fatal', detail: message.message.slice(0, 500) });
        return;
      case 'log':
        this.deps.journal.write(message.level, 'game', 'log', {
          game: gameId,
          message: message.message,
        });
        // Un jeu du pont 1.3 le dit par `saveRefused`.
        if (
          !this.refusesSaves &&
          (this.init?.save ?? null) !== null &&
          saysSaveIgnored(message.message)
        )
          events.saveIgnored();
        return;
      case 'net':
        events.net(message.channel, message.mode, message.data);
        return;
      case 'notebookTyping':
        this.notebookTyping = message.active && this.deps.notebook?.enabled() === true;
        // Repli quand la touche n'est pas passée par le principal (touches simulées des tests).
        if (this.notebookTyping) {
          if (!this.notebookShotFromKey) this.notebookShot = this.captureScreen();
          this.notebookShotFromKey = false;
        }
        this.deps.journal.write('debug', 'game-host', 'notebook-typing', {
          active: this.notebookTyping,
        });
        return;
      case 'notebookEnable':
        void this.deps.notebook?.setEnabled(message.enabled).catch(() => undefined);
        this.deps.journal.write('info', 'game-host', 'notebook-enable', {
          enabled: message.enabled,
        });
        return;
      case 'notebookWrite': {
        const store = this.deps.notebook;
        const files: NotebookFile[] = message.files.map((file) => ({
          name: file.name,
          data: new Uint8Array(file.data),
        }));
        const done = (status: NotebookStatus): void => {
          this.send({ type: 'notebookResult', requestId: message.requestId, status });
          this.deps.journal.write('info', 'game-host', 'notebook-write', {
            game: gameId,
            files: files.length,
            status,
          });
        };
        if (!store?.available) {
          done('disabled');
          return;
        }
        // Le canevas ne montre pas l'interface du jeu (HTML): la plateforme joint l'écran entier,
        // à l'ouverture de la note (premier envoi) et à la fin des images d'après (dernier envoi).
        const first = files.some((file) => file.name === 'note.txt');
        const last = files.some((file) => file.name === 'images.json');
        const shot = first ? this.notebookShot : last ? this.captureScreen() : null;
        if (first) this.notebookShot = null;
        void (shot ?? Promise.resolve(null))
          .then((jpeg) => {
            if (jpeg !== null) {
              files.push({ name: first ? 'ecran-ouverture.jpg' : 'ecran-fin.jpg', data: jpeg });
            }
          })
          .then(() =>
            store.write(
              {
                gameId,
                details: {
                  ...(this.deps.notebookDetails?.() ?? {}),
                  jeu: this.init?.game ?? { id: gameId },
                  role: this.init?.role ?? null,
                },
              },
              message.entry,
              files,
            ),
          )
          .then(done, () => {
            done('write-error');
          });
        return;
      }
    }
  }

  /**
   * Écran de la vue jeu, réduit à 1280 pixels de large, en JPEG. L'encodage est synchrone dans
   * le principal (quelques millisecondes), mais n'a lieu que deux fois par note.
   */
  private captureScreen(): Promise<Uint8Array | null> {
    const view = this.view;
    if (view === null || view.webContents.isDestroyed()) return Promise.resolve(null);
    return view.webContents
      .capturePage()
      .then((image) => {
        if (image.isEmpty()) return null;
        const width = image.getSize().width;
        const scaled = width > 1280 ? image.resize({ width: 1280, quality: 'good' }) : image;
        return new Uint8Array(scaled.toJPEG(80));
      })
      .catch(() => null);
  }

  /**
   * `init` porte l'état du carnet de séance pour un jeu qui annonce le pont 1.1 ou plus; un jeu
   * du pont 1.0 reçoit `init` sans ce champ, que son schéma strict refuserait.
   */
  private withNotebook(init: InitMessage, gameBridge: string): InitMessage {
    const store = this.deps.notebook;
    const version = parseBridgeVersion(gameBridge);
    if (store === undefined || !store.available || version === null || version.minor < 1) {
      return init;
    }
    this.notebookOffered = true;
    return { ...init, notebook: { enabled: store.enabled() } };
  }
}

/** `init` sans les champs que le schéma strict d'un jeu plus ancien refuserait (pont 1.3: `storage`). */
export function forBridge(init: InitMessage, gameBridge: string): InitMessage {
  if (atLeast13(gameBridge)) return init;
  const older: InitMessage = { ...init };
  delete older.storage;
  return older;
}

function atLeast13(bridge: string): boolean {
  const version = parseBridgeVersion(bridge);
  return version !== null && (version.major > 1 || version.minor >= 3);
}
