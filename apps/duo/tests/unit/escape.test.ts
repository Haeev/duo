// Échap au jeu (pont 1.2, ADR 0025, partie A), côté principal: garde-fous G1 (accusé en 1 s) et
// G2 (Échap tenue 1 s) en horloge simulée, puis l'hébergement du jeu avec un faux Electron.
import { EventEmitter } from 'node:events';
import {
  InitMessageSchema,
  type GameMessage,
  type InitMessage,
  type PlatformMessage,
} from '@duo/protocol';
import * as v from 'valibot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ESCAPE_ACK_TIMEOUT_MS,
  ESCAPE_HOLD_MS,
  EscapeGuard,
  type EscapePauseCause,
} from '../../src/main/game-host/escape-guard';

/** Schéma strict de `init` tel que le jeu 0.24.0 l'embarque (pont 1.2), recopié: figé. */
const Whole = v.pipe(v.number(), v.integer());
const Slot12 = v.pipe(Whole, v.minValue(1), v.maxValue(10));
const Id12 = v.pipe(v.string(), v.minLength(1), v.maxLength(64));
const Part12 = v.pipe(v.number(), v.minValue(0), v.maxValue(1));
const Player12 = v.strictObject({
  id: Id12,
  role: v.picklist(['host', 'guest']),
  name: Id12,
  color: v.string(),
  colorHex: v.pipe(v.string(), v.hexColor()),
  local: v.boolean(),
});
const InitSchema12 = v.strictObject({
  type: v.literal('init'),
  bridge: v.string(),
  matchId: Id12,
  role: v.picklist(['host', 'guest']),
  localPlayerId: Id12,
  players: v.tuple([Player12, Player12]),
  seed: v.pipe(Whole, v.minValue(0), v.maxValue(0xffff_ffff)),
  game: v.strictObject({
    id: v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]{1,31}$/)),
    version: v.string(),
  }),
  settings: v.strictObject({
    volumes: v.strictObject({
      master: Part12,
      music: Part12,
      effects: Part12,
      interface: Part12,
    }),
    uiScale: v.picklist([1, 1.25, 1.5]),
    reducedMotion: v.boolean(),
    bindings: v.record(v.string(), v.pipe(v.array(v.string()), v.maxLength(4))),
  }),
  saveSlot: v.nullable(Slot12),
  save: v.nullable(
    v.strictObject({
      slot: Slot12,
      label: v.pipe(v.string(), v.maxLength(40)),
      progress: v.exactOptional(Part12),
      dataSchema: v.pipe(Whole, v.minValue(1)),
      gameVersion: v.string(),
      data: v.instance(ArrayBuffer),
    }),
  ),
  clockOffsetMs: v.pipe(v.number(), v.finite()),
  notebook: v.exactOptional(v.strictObject({ enabled: v.boolean() })),
});

class FakeContents extends EventEmitter {
  readonly posted: unknown[] = [];
  readonly setWindowOpenHandler = (): void => undefined;
  loadURL(): Promise<void> {
    return Promise.resolve();
  }
  postMessage(channel: string, message: unknown): void {
    this.posted.push({ channel, message });
  }
  readonly focus = (): void => undefined;
  isDestroyed(): boolean {
    return false;
  }
  readonly close = (): void => undefined;
  readonly forcefullyCrashRenderer = (): void => undefined;
  capturePage(): Promise<never> {
    return Promise.reject(new Error('pas de capture dans les tests'));
  }
}

class FakePort extends EventEmitter {
  readonly sent: PlatformMessage[] = [];
  postMessage(message: PlatformMessage): void {
    this.sent.push(message);
  }
  readonly start = (): void => undefined;
  readonly close = (): void => undefined;
}

const electron = vi.hoisted(() => ({ ports: [] as unknown[], views: [] as unknown[] }));

vi.mock('electron', () => ({
  WebContentsView: class {
    readonly webContents = new FakeContents();
    constructor() {
      electron.views.push(this);
    }
    readonly setBackgroundColor = (): void => undefined;
    readonly setBounds = (): void => undefined;
  },
  MessageChannelMain: class {
    readonly port1 = new FakePort();
    readonly port2 = {};
    constructor() {
      electron.ports.push(this.port1);
    }
  },
  powerSaveBlocker: { start: () => 1, stop: () => undefined },
}));

const { GameHost, forBridge } = await import('../../src/main/game-host/game-host');
const { bridgeCodec } = await import('../../src/main/game-host/bridge');

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('garde-fous d’Échap (EscapeGuard)', () => {
  function guard(bridge = '1.2'): {
    guard: EscapeGuard;
    sent: number[];
    pauses: EscapePauseCause[];
  } {
    const sent: number[] = [];
    const pauses: EscapePauseCause[] = [];
    const g = new EscapeGuard({
      sendEscape: (seq) => sent.push(seq),
      pause: (cause) => pauses.push(cause),
    });
    g.setGameBridge(bridge);
    g.setOwner(true);
    return { guard: g, sent, pauses };
  }

  it('jeu sans annonce: chemin de la pause, aucun message', () => {
    const g = new EscapeGuard({ sendEscape: vi.fn(), pause: vi.fn() });
    g.setGameBridge('1.2');
    expect(g.keyDown(true)).toBe('pause');
  });

  it('annonce d’un jeu dont hello dit 1.1: ignorée', () => {
    const { guard: g, sent } = guard('1.1');
    expect(g.gameOwnsEscape).toBe(false);
    expect(g.keyDown(true)).toBe('pause');
    expect(sent).toEqual([]);
  });

  it('jeu qui a pris Échap: escape envoyé, numéros croissants, pas de pause', () => {
    const { guard: g, sent, pauses } = guard();
    expect(g.keyDown(true)).toBe('game');
    g.keyUp();
    g.ack(1, true);
    expect(g.keyDown(true)).toBe('game');
    g.keyUp();
    g.ack(2, true);
    vi.advanceTimersByTime(5000);
    expect(sent).toEqual([1, 2]);
    expect(pauses).toEqual([]);
  });

  it('partie en pause ou en chargement: chemin actuel', () => {
    const { guard: g, sent } = guard();
    expect(g.keyDown(false)).toBe('pause');
    expect(sent).toEqual([]);
  });

  it('G1: handled false, pause aussitôt', () => {
    const { guard: g, pauses } = guard();
    g.keyDown(true);
    g.keyUp();
    g.ack(1, false);
    expect(pauses).toEqual(['ack-negative']);
  });

  it('G1: pas d’accusé en 1 s, pause; accusé tardif ignoré, une seule pause', () => {
    const { guard: g, pauses } = guard();
    g.keyDown(true);
    g.keyUp();
    vi.advanceTimersByTime(ESCAPE_ACK_TIMEOUT_MS - 1);
    expect(pauses).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(pauses).toEqual(['ack-timeout']);
    g.ack(1, false);
    g.ack(1, true);
    vi.advanceTimersByTime(5000);
    expect(pauses).toEqual(['ack-timeout']);
  });

  it('G1: deux appuis sans réponse, une seule pause', () => {
    const { guard: g, pauses } = guard();
    g.keyDown(true);
    g.keyUp();
    vi.advanceTimersByTime(500);
    g.keyDown(true);
    g.keyUp();
    vi.advanceTimersByTime(5000);
    expect(pauses).toEqual(['ack-timeout']);
  });

  it('G2: Échap tenue 1 s avec accusé, pause', () => {
    const { guard: g, pauses } = guard();
    g.keyDown(true);
    g.ack(1, true);
    vi.advanceTimersByTime(ESCAPE_HOLD_MS - 1);
    expect(pauses).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(pauses).toEqual(['held']);
  });

  it('G2: keyUp avant 1 s, pas de pause', () => {
    const { guard: g, pauses } = guard();
    g.keyDown(true);
    g.ack(1, true);
    vi.advanceTimersByTime(ESCAPE_HOLD_MS - 10);
    g.keyUp();
    vi.advanceTimersByTime(5000);
    expect(pauses).toEqual([]);
  });

  it('G2: perte de focus pendant l’appui, pas de pause', () => {
    const { guard: g, pauses } = guard();
    g.keyDown(true);
    g.ack(1, true);
    vi.advanceTimersByTime(300);
    g.blur();
    vi.advanceTimersByTime(5000);
    expect(pauses).toEqual([]);
  });

  it('rendre Échap ou annuler (pause, arrêt) efface les minuteurs', () => {
    const { guard: g, pauses } = guard();
    g.keyDown(true);
    g.cancel();
    vi.advanceTimersByTime(5000);
    g.keyDown(true);
    expect(g.setOwner(false)).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(pauses).toEqual([]);
    expect(g.keyDown(true)).toBe('pause');
  });
});

describe('hébergement du jeu: Échap au jeu (faux Electron)', () => {
  interface Harness {
    host: InstanceType<typeof GameHost>;
    contents: FakeContents;
    port: FakePort;
    events: {
      escape: ReturnType<typeof vi.fn>;
      escapeOwner: ReturnType<typeof vi.fn>;
      menuRequest: ReturnType<typeof vi.fn>;
      saveIgnored: ReturnType<typeof vi.fn>;
      saveRefused: ReturnType<typeof vi.fn>;
    };
    routable: { value: boolean };
    fromGame(message: GameMessage): void;
    key(type: 'keyDown' | 'keyUp', options?: { repeat?: boolean }): { prevented: boolean };
    escapes(): number[];
  }

  function fullInit(save: InitMessage['save']): InitMessage {
    return {
      type: 'init',
      bridge: '1.2',
      matchId: 'partie-1',
      role: 'host',
      localPlayerId: 'a',
      players: [
        { id: 'a', role: 'host', name: 'Alex', color: 'orb', colorHex: '#5CE1E6', local: true },
        {
          id: 'b',
          role: 'guest',
          name: 'Sacha',
          color: 'sun',
          colorHex: '#FC663F',
          local: false,
        },
      ],
      seed: 1,
      game: { id: 'jeu-essai', version: '1.0.0' },
      settings: {
        volumes: { master: 1, music: 1, effects: 1, interface: 1 },
        uiScale: 1,
        reducedMotion: false,
        bindings: {},
      },
      saveSlot: null,
      save,
      clockOffsetMs: 0,
    };
  }

  function launch(gameBridge: string, save: InitMessage['save'] = null): Harness {
    electron.ports.length = 0;
    electron.views.length = 0;
    const routable = { value: true };
    const events = {
      escape: vi.fn(),
      escapeOwner: vi.fn(),
      menuRequest: vi.fn(),
      saveIgnored: vi.fn(),
      saveRefused: vi.fn(),
    };
    const host = new GameHost({
      window: { contentView: { addChildView: vi.fn(), removeChildView: vi.fn() } } as never,
      session: { clearStorageData: () => Promise.resolve() } as never,
      preload: 'preload.cjs',
      codec: bridgeCodec,
      journal: { write: vi.fn(), flush: () => Promise.resolve() },
      isMac: false,
      devTools: false,
      notebook: {
        available: true,
        enabled: () => true,
        setEnabled: () => Promise.resolve(),
        write: () => Promise.resolve('ok'),
      },
      events: {
        loading: vi.fn(),
        ready: vi.fn(),
        failure: vi.fn(),
        toggleFullscreen: vi.fn(),
        net: vi.fn(),
        saveWrite: () => Promise.resolve('ok'),
        saveFailed: vi.fn(),
        sessionProgress: vi.fn(),
        storageWrite: vi.fn(),
        matchEnd: vi.fn(),
        sessionEnd: vi.fn(),
        escapeRoutable: () => routable.value,
        ...events,
      },
    });
    host.launch('jeu-essai', 'duo-game://jeu-essai/index.html', fullInit(save), {
      x: 0,
      y: 0,
      width: 800,
      height: 600,
    });
    const view = electron.views[0] as { webContents: FakeContents };
    const port = electron.ports[0] as FakePort;
    const fromGame = (message: GameMessage): void => {
      port.emit('message', { data: message });
    };
    fromGame({ type: 'hello', bridge: gameBridge, sdk: '1.2.0' });
    return {
      host,
      contents: view.webContents,
      port,
      events,
      routable,
      fromGame,
      key(type, options = {}) {
        let prevented = false;
        view.webContents.emit(
          'before-input-event',
          {
            preventDefault: () => {
              prevented = true;
            },
          },
          {
            type,
            code: 'Escape',
            key: 'Escape',
            isAutoRepeat: options.repeat === true,
            control: false,
            shift: false,
            alt: false,
            meta: false,
          },
        );
        return { prevented };
      },
      escapes: () =>
        port.sent.flatMap((message) => (message.type === 'escape' ? [message.seq] : [])),
    };
  }

  it('HR08: un vieux jeu qui dit au journal n’avoir pas repris la sauvegarde est entendu', () => {
    const save = {
      slot: 1,
      label: 'Jour 40',
      dataSchema: 2,
      gameVersion: '0.24.0',
      data: new ArrayBuffer(2),
    };
    const say = (h: ReturnType<typeof launch>, message: string): void => {
      h.fromGame({ type: 'log', level: 'warn', message });
    };
    const h = launch('1.2', save);
    say(h, 'rendu léger');
    expect(h.events.saveIgnored).not.toHaveBeenCalled();
    say(h, 'sauvegarde non reprise, partie neuve {"reason":"damaged"}');
    say(h, 'sauvegarde illisible: nouvelle partie');
    expect(h.events.saveIgnored).toHaveBeenCalledTimes(2);
    // Partie neuve choisie: il n'y avait rien à reprendre.
    const fresh = launch('1.2');
    say(fresh, 'sauvegarde illisible: nouvelle partie');
    expect(fresh.events.saveIgnored).not.toHaveBeenCalled();
  });

  it('HS14: une seule ligne de journal ne vaut pas refus pour un jeu qui a `saveRefused`', () => {
    const save = {
      slot: 1,
      label: 'Jour 40',
      dataSchema: 2,
      gameVersion: '0.25.0',
      data: new ArrayBuffer(2),
    };
    const h = launch('1.3', save);
    h.fromGame({ type: 'log', level: 'warn', message: 'sauvegarde illisible: refusée' });
    expect(h.events.saveIgnored).not.toHaveBeenCalled();
    h.fromGame({ type: 'saveRefused', message: 'Format inconnu.' });
    expect(h.events.saveRefused).toHaveBeenCalledWith('Format inconnu.');
  });

  it('HR11: chaque champ de `init` est connu du pont 1.2, ou retiré par `forBridge`', () => {
    const added = Object.keys(InitMessageSchema.entries).filter(
      (key) => !(key in InitSchema12.entries),
    );
    // Un champ neuf doit être ajouté ici ET retiré par `forBridge`: le jeu 0.24.0 le refuserait.
    expect(added).toEqual(['storage']);
    const full = Object.fromEntries(added.map((key) => [key, {}]));
    const sent = forBridge({ ...fullInit(null), ...full }, '1.2');
    for (const key of added) expect(sent).not.toHaveProperty(key);
  });

  it('HR11: l’`init` vraiment envoyé à un jeu 1.2, sauvegarde et carnet compris, tient dans son schéma', () => {
    const save = {
      slot: 1,
      label: 'Jour 40',
      progress: 0.4,
      dataSchema: 2,
      gameVersion: '0.24.0',
      data: new ArrayBuffer(2),
    };
    const h = launch('1.2', save);
    const sent = h.port.sent.find((message) => message.type === 'init');
    expect(sent).toHaveProperty('notebook');
    expect(sent).toHaveProperty('save.label', 'Jour 40');
    expect(v.is(InitSchema12, sent)).toBe(true);
  });

  it('HR11: un `init` complet, passé par `forBridge`, tient dans le schéma strict du pont 1.2', () => {
    const init = { ...fullInit(null), storage: { reglages: '1' } };
    expect(v.is(InitSchema12, init)).toBe(false);
    expect(v.is(InitSchema12, forBridge(init, '1.2'))).toBe(true);
    for (const bridge of ['1.2', '1.3', '1.4']) expect(bridgeCodec.accepts(bridge)).toBe(true);
    expect(bridgeCodec.accepts('2.0')).toBe(false);
  });

  it('jeu du pont 1.1 (pas d’annonce): pause immédiate, aucun message escape', () => {
    const h = launch('1.1');
    expect(h.key('keyDown').prevented).toBe(true);
    h.key('keyUp');
    expect(h.events.escape).toHaveBeenCalledTimes(1);
    expect(h.escapes()).toEqual([]);
    h.host.destroy();
  });

  it('jeu du pont 1.1 qui envoie quand même escapeOwner: ignoré, pause immédiate', () => {
    const h = launch('1.1');
    h.fromGame({ type: 'escapeOwner', owned: true });
    expect(h.events.escapeOwner).not.toHaveBeenCalled();
    h.key('keyDown');
    expect(h.events.escape).toHaveBeenCalledTimes(1);
    expect(h.escapes()).toEqual([]);
    h.host.destroy();
  });

  it('jeu 1.2 qui a pris Échap: escape envoyé, accusé, pas de pause; répétitions ignorées', () => {
    const h = launch('1.2');
    h.fromGame({ type: 'escapeOwner', owned: true });
    expect(h.events.escapeOwner).toHaveBeenCalledWith(true);
    expect(h.key('keyDown').prevented).toBe(true);
    h.key('keyDown', { repeat: true });
    h.key('keyDown', { repeat: true });
    expect(h.escapes()).toEqual([1]);
    h.fromGame({ type: 'escapeAck', seq: 1, handled: true });
    h.key('keyUp');
    vi.advanceTimersByTime(5000);
    expect(h.events.escape).not.toHaveBeenCalled();
    h.host.destroy();
  });

  it('jeu figé: pas d’accusé en 1 s, pause commune', () => {
    const h = launch('1.2');
    h.fromGame({ type: 'escapeOwner', owned: true });
    h.key('keyDown');
    h.key('keyUp');
    vi.advanceTimersByTime(ESCAPE_ACK_TIMEOUT_MS);
    expect(h.events.escape).toHaveBeenCalledTimes(1);
    h.host.destroy();
  });

  it('Échap tenue 1 s malgré l’accusé: pause; blur de la vue l’annule', () => {
    const h = launch('1.2');
    h.fromGame({ type: 'escapeOwner', owned: true });
    h.key('keyDown');
    h.fromGame({ type: 'escapeAck', seq: 1, handled: true });
    vi.advanceTimersByTime(ESCAPE_HOLD_MS);
    expect(h.events.escape).toHaveBeenCalledTimes(1);
    h.key('keyUp');
    h.key('keyDown');
    h.fromGame({ type: 'escapeAck', seq: 2, handled: true });
    h.contents.emit('blur');
    vi.advanceTimersByTime(5000);
    expect(h.events.escape).toHaveBeenCalledTimes(1);
    h.host.destroy();
  });

  it('partie en pause ou en chargement: chemin actuel, sans message', () => {
    const h = launch('1.2');
    h.fromGame({ type: 'escapeOwner', owned: true });
    h.routable.value = false;
    h.key('keyDown');
    expect(h.events.escape).toHaveBeenCalledTimes(1);
    expect(h.escapes()).toEqual([]);
    h.host.destroy();
  });

  it('carnet en saisie: Échap passe au jeu comme en 1.1', () => {
    const h = launch('1.2');
    h.fromGame({ type: 'escapeOwner', owned: true });
    h.fromGame({ type: 'notebookTyping', active: true });
    expect(h.key('keyDown').prevented).toBe(false);
    expect(h.escapes()).toEqual([]);
    expect(h.events.escape).not.toHaveBeenCalled();
    h.host.destroy();
  });

  it('pause envoyée au jeu: les garde-fous en attente sont annulés', () => {
    const h = launch('1.2');
    h.fromGame({ type: 'escapeOwner', owned: true });
    h.key('keyDown');
    h.host.send({ type: 'pause', reason: 'request', by: 'a' });
    vi.advanceTimersByTime(5000);
    expect(h.events.escape).not.toHaveBeenCalled();
    h.host.destroy();
  });

  it('menuRequest et pauseRequest remontent à la plateforme', () => {
    const h = launch('1.2');
    h.fromGame({ type: 'menuRequest', panel: 'settings' });
    h.fromGame({ type: 'menuRequest', panel: 'leave' });
    h.fromGame({ type: 'pauseRequest' });
    expect(h.events.menuRequest.mock.calls).toEqual([['settings'], ['leave']]);
    expect(h.events.escape).toHaveBeenCalledTimes(1);
    h.host.destroy();
  });

  it('destroy annule les minuteurs', () => {
    const h = launch('1.2');
    h.fromGame({ type: 'escapeOwner', owned: true });
    h.key('keyDown');
    h.host.destroy();
    vi.advanceTimersByTime(5000);
    expect(h.events.escape).not.toHaveBeenCalled();
  });
});
