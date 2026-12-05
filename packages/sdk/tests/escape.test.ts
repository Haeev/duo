// Échap au jeu (pont 1.2, ADR 0025, partie A): gestionnaire, accusés, fusion avec le pointeur,
// écouteur de la page qui ne laisse jamais Échap aux écouteurs du jeu.
import type { GameMessage, InitMessage, PlatformMessage } from '@duo/protocol';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEscape, ESCAPE_MERGE_MS, type EscapeDeps } from '../src/escape';
import { createInput } from '../src/input';
import { connect, type DuoContext } from '../src/index';

function setup(
  available: boolean,
  running = true,
): {
  sent: GameMessage[];
  errors: string[];
  clock: { now: number };
  escape: ReturnType<typeof createEscape>;
} {
  const sent: GameMessage[] = [];
  const errors: string[] = [];
  const clock = { now: 1000 };
  const deps: EscapeDeps = {
    available,
    send: (message) => sent.push(message),
    error: (message) => errors.push(message),
    running: () => running,
    now: () => clock.now,
  };
  return { sent, errors, clock, escape: createEscape(deps) };
}

describe('Échap au jeu, côté SDK (ADR 0025)', () => {
  it('plateforme 1.1: aucun message, gestionnaire ignoré, pause immédiate', () => {
    const { sent, escape } = setup(false);
    const handler = vi.fn();
    const off = escape.setHandler(handler);
    expect(sent).toEqual([]);
    expect(escape.platform.available).toBe(false);
    escape.fromKey();
    expect(handler).not.toHaveBeenCalled();
    expect(sent).toEqual([{ type: 'pauseRequest' }]);
    off();
    expect(sent).toHaveLength(1);
  });

  it('plateforme 1.2: escapeOwner envoyé une fois, le dernier gestionnaire gagne', () => {
    const { sent, escape } = setup(true);
    const first = vi.fn();
    const second = vi.fn();
    const offFirst = escape.setHandler(first);
    escape.setHandler(second);
    expect(sent).toEqual([{ type: 'escapeOwner', owned: true }]);
    escape.fromPlatform(1);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    // Le retrait d'un gestionnaire remplacé ne rend pas Échap.
    offFirst();
    expect(sent).toHaveLength(2);
  });

  it('escape appelle le gestionnaire puis accuse réception', () => {
    const { sent, escape } = setup(true);
    const order: string[] = [];
    escape.setHandler(() => order.push('gestionnaire'));
    sent.length = 0;
    escape.fromPlatform(7);
    expect(order).toEqual(['gestionnaire']);
    expect(sent).toEqual([{ type: 'escapeAck', seq: 7, handled: true }]);
  });

  it('exception du gestionnaire: handled false et journal', () => {
    const { sent, errors, escape } = setup(true);
    escape.setHandler(() => {
      throw new Error('menu cassé');
    });
    sent.length = 0;
    escape.fromPlatform(2);
    expect(sent).toEqual([{ type: 'escapeAck', seq: 2, handled: false }]);
    expect(errors).toHaveLength(1);
  });

  it('retrait: escapeOwner false, puis Échap redevient la pause', () => {
    const { sent, escape } = setup(true);
    const handler = vi.fn();
    const off = escape.setHandler(handler);
    off();
    expect(sent).toEqual([
      { type: 'escapeOwner', owned: true },
      { type: 'escapeOwner', owned: false },
    ]);
    sent.length = 0;
    escape.fromKey();
    expect(sent).toEqual([{ type: 'pauseRequest' }]);
    // Message arrivé après le retrait: accusé négatif, la plateforme met en pause.
    sent.length = 0;
    escape.fromPlatform(3);
    expect(sent).toEqual([{ type: 'escapeAck', seq: 3, handled: false }]);
    expect(handler).not.toHaveBeenCalled();
  });

  it('perte du pointeur puis escape à moins de 300 ms: un seul appel', () => {
    const { sent, clock, escape } = setup(true);
    const handler = vi.fn();
    escape.setHandler(handler);
    sent.length = 0;
    escape.fromPointer();
    clock.now += ESCAPE_MERGE_MS - 1;
    escape.fromPlatform(1);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([{ type: 'escapeAck', seq: 1, handled: true }]);
    // Au-delà de l'écart, deux appuis distincts.
    clock.now += ESCAPE_MERGE_MS;
    escape.fromPointer();
    clock.now += ESCAPE_MERGE_MS;
    escape.fromPlatform(2);
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it('deux appuis rapides au clavier ne sont pas fusionnés', () => {
    const { clock, escape } = setup(true);
    const handler = vi.fn();
    escape.setHandler(handler);
    escape.fromPlatform(1);
    clock.now += 50;
    escape.fromPlatform(2);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('sans gestionnaire, le pointeur rendu ne met en pause qu’en partie (inchangé)', () => {
    const running = setup(true, true);
    running.escape.fromPointer();
    expect(running.sent).toEqual([{ type: 'pauseRequest' }]);
    const paused = setup(true, false);
    paused.escape.fromPointer();
    expect(paused.sent).toEqual([]);
  });

  it('boutons du menu: pause commune, réglages, quitter', () => {
    const { sent, escape } = setup(true);
    escape.platform.requestPause();
    escape.platform.openSettings();
    escape.platform.leave();
    expect(sent).toEqual([
      { type: 'pauseRequest' },
      { type: 'menuRequest', panel: 'settings' },
      { type: 'menuRequest', panel: 'leave' },
    ]);
    const old = setup(false);
    old.escape.platform.openSettings();
    old.escape.platform.leave();
    expect(old.sent).toEqual([]);
    const notRunning = setup(true, false);
    notRunning.escape.platform.requestPause();
    expect(notRunning.sent).toEqual([]);
  });
});

describe('écouteur d’Échap de la page (faux hôte)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function page(): { win: EventTarget; press: () => Event } {
    const win = new EventTarget();
    vi.stubGlobal('window', win);
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { body: {}, visibilityState: 'visible' }),
    );
    const press = (): Event => {
      const event = Object.assign(new Event('keydown', { cancelable: true }), {
        code: 'Escape',
        repeat: false,
      });
      win.dispatchEvent(event);
      return event;
    };
    return { win, press };
  }

  it('sans gestionnaire: pause seule, l’écouteur du jeu ne voit pas la touche', () => {
    const { win, press } = page();
    const { sent, escape } = setup(true);
    const input = createInput(
      [],
      {},
      {
        onEscape: () => {
          escape.fromKey();
        },
      },
    );
    const seen = vi.fn();
    win.addEventListener('keydown', seen);
    expect(press().defaultPrevented).toBe(true);
    input.dispose();
    expect(seen).not.toHaveBeenCalled();
    expect(sent).toEqual([{ type: 'pauseRequest' }]);
  });

  it('avec gestionnaire: le menu s’ouvre, sans pauseRequest', () => {
    const { win, press } = page();
    const { sent, escape } = setup(true);
    const input = createInput(
      [],
      {},
      {
        onEscape: () => {
          escape.fromKey();
        },
        setEscapeHandler: (handler) => escape.setHandler(handler),
      },
    );
    let menuOpen = false;
    input.onEscape(() => {
      menuOpen = !menuOpen;
    });
    const seen = vi.fn();
    win.addEventListener('keydown', seen);
    press();
    expect(menuOpen).toBe(true);
    press();
    expect(menuOpen).toBe(false);
    input.dispose();
    expect(seen).not.toHaveBeenCalled();
    expect(sent).toEqual([{ type: 'escapeOwner', owned: true }]);
  });
});

describe('Échap par le pont (connect)', () => {
  const manifest = {
    schema: 1,
    id: 'essai-echap',
    name: 'Essai Échap',
    version: '1.0.0',
    sdk: '1.0',
    view: '2d',
    engine: 'pixi',
    mode: 'coop',
    play: 'session',
    durationMinutes: [10, 60],
    network: 'host-authority',
    entry: 'index.html',
    thumbnail: 'vignette.webp',
    description: 'Essai.',
    whatsNew: '',
    actions: [{ id: 'act', label: 'Agir', keys: ['Space'] }],
    saves: null,
    credits: null,
  };
  const opened: DuoContext[] = [];
  afterEach(() => {
    for (const duo of opened.splice(0)) duo.dispose();
  });

  async function open(bridge: string): Promise<{
    duo: DuoContext;
    received: GameMessage[];
    send: (message: PlatformMessage) => void;
  }> {
    const channel = new MessageChannel();
    const received: GameMessage[] = [];
    const init: InitMessage = {
      type: 'init',
      bridge,
      matchId: 'partie-1',
      role: 'guest',
      localPlayerId: 'b',
      players: [
        { id: 'a', role: 'host', name: 'Alex', color: 'orb', colorHex: '#5CE1E6', local: false },
        { id: 'b', role: 'guest', name: 'Sacha', color: 'sun', colorHex: '#FC663F', local: false },
      ],
      seed: 1,
      game: { id: 'essai-echap', version: '1.0.0' },
      settings: {
        volumes: { master: 1, music: 1, effects: 1, interface: 1 },
        uiScale: 1,
        reducedMotion: false,
        bindings: {},
      },
      saveSlot: null,
      save: null,
      clockOffsetMs: 0,
    };
    channel.port1.onmessage = (event: MessageEvent<GameMessage>) => {
      received.push(event.data);
      if (event.data.type === 'hello') channel.port1.postMessage(init);
    };
    const duo = await connect({ manifest, port: channel.port2, timeoutMs: 2000 });
    opened.push(duo);
    return {
      duo,
      received,
      send: (message) => {
        channel.port1.postMessage(message);
      },
    };
  }

  it('Duo 1.1: platform.available faux, aucune annonce', async () => {
    const { duo, received } = await open('1.1');
    expect(duo.platform.available).toBe(false);
    duo.input.onEscape(() => undefined);
    duo.platform.openSettings();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(received.some((m) => m.type === 'escapeOwner' || m.type === 'menuRequest')).toBe(false);
  });

  it('Duo 1.2: annonce, escape, accusé', async () => {
    const { duo, received, send } = await open('1.2');
    expect(duo.platform.available).toBe(true);
    const handler = vi.fn();
    duo.input.onEscape(handler);
    send({ type: 'escape', seq: 5 });
    await expect
      .poll(() => received.find((m) => m.type === 'escapeAck'))
      .toEqual({ type: 'escapeAck', seq: 5, handled: true });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(received.filter((m) => m.type === 'escapeOwner')).toEqual([
      { type: 'escapeOwner', owned: true },
    ]);
  });
});
