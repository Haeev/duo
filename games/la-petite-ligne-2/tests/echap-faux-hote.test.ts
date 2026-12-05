import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEscape } from '../../../packages/sdk/src/escape';
import { createInput } from '../../../packages/sdk/src/input';
import { handleEscape, type EscapeResult } from '../src/interface/menu-jeu/echap';

/** Message du jeu vers Duo (type du SDK, le jeu n'importe pas le protocole). */
type GameMessage = Parameters<Parameters<typeof createEscape>[0]['send']>[0];

/**
 * Échap appartient au jeu (cahier D53, ADR 0025 partie A). Le vrai SDK (`createInput` et
 * `createEscape`, câblés comme `connect`) arrête la touche avant les écouteurs de la page et
 * appelle le gestionnaire du jeu: un appui ferme l'écran ouvert, sinon ouvre ou referme le menu
 * du jeu. La pause de Duo ne part que de l'entrée Pause du menu (`platform.requestPause`).
 */
function setup(initial: { screen: boolean; menu: boolean }) {
  const win = new EventTarget();
  vi.stubGlobal('window', win);
  vi.stubGlobal(
    'document',
    Object.assign(new EventTarget(), { body: {}, visibilityState: 'visible' }),
  );
  const sent: GameMessage[] = [];
  const escape = createEscape({
    available: true,
    send: (message) => sent.push(message),
    error: () => undefined,
    running: () => true,
  });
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
  const state = { screen: initial.screen, menu: initial.menu };
  const results: EscapeResult[] = [];
  input.onEscape(() => {
    results.push(
      handleEscape({
        screenOpen: () => state.screen,
        closeScreen: () => {
          state.screen = false;
        },
        menuOpen: () => state.menu,
        openMenu: () => {
          state.menu = true;
        },
        closeMenu: () => {
          state.menu = false;
        },
      }),
    );
  });
  // Un écouteur du jeu sur la page: il ne doit jamais voir Échap (sinon un appui ferme deux fois).
  let seenByPage = 0;
  win.addEventListener('keydown', () => {
    seenByPage += 1;
  });
  const press = (): void => {
    win.dispatchEvent(
      Object.assign(new Event('keydown', { cancelable: true }), { code: 'Escape', repeat: false }),
    );
  };
  const pauses = (): number => sent.filter((m) => m.type === 'pauseRequest').length;
  return { state, results, input, escape, press, pauses, seenByPage: () => seenByPage, sent };
}

describe('Échap, menu du jeu (D53, ADR 0025)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('avec un écran ouvert, un appui le ferme: ni menu ni pause', () => {
    const t = setup({ screen: true, menu: false });
    t.press();
    expect(t.results).toEqual(['screen-closed']);
    expect(t.state).toEqual({ screen: false, menu: false });
    expect(t.pauses()).toBe(0);
    expect(t.seenByPage()).toBe(0);
    t.input.dispose();
  });

  it('avec le menu du jeu ouvert, un appui le ferme et ne demande aucune pause', () => {
    const t = setup({ screen: false, menu: true });
    t.press();
    expect(t.results).toEqual(['menu-closed']);
    expect(t.state.menu).toBe(false);
    expect(t.pauses()).toBe(0);
    t.input.dispose();
  });

  it('sans écran ouvert, un appui ouvre le menu du jeu, le suivant le referme', () => {
    const t = setup({ screen: false, menu: false });
    t.press();
    expect(t.state.menu).toBe(true);
    t.press();
    expect(t.state.menu).toBe(false);
    expect(t.results).toEqual(['menu-opened', 'menu-closed']);
    expect(t.pauses()).toBe(0);
    t.input.dispose();
  });

  it("l'entrée Pause du menu demande la pause commune, et seulement elle", () => {
    const t = setup({ screen: false, menu: false });
    t.press();
    expect(t.pauses()).toBe(0);
    t.escape.platform.requestPause();
    expect(t.pauses()).toBe(1);
    t.input.dispose();
  });

  it('un écran passe avant le menu: un niveau à la fois', () => {
    const t = setup({ screen: true, menu: false });
    t.press();
    t.press();
    expect(t.results).toEqual(['screen-closed', 'menu-opened']);
    t.input.dispose();
  });

  it('face à un Duo ancien, Échap reste la pause et rien ne casse', () => {
    const win = new EventTarget();
    vi.stubGlobal('window', win);
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { body: {}, visibilityState: 'visible' }),
    );
    const sent: GameMessage[] = [];
    const escape = createEscape({
      available: false,
      send: (message) => sent.push(message),
      error: () => undefined,
      running: () => true,
    });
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
    // Le jeu ne pose aucun gestionnaire quand `platform.available` est faux (voir `main.ts`).
    expect(escape.platform.available).toBe(false);
    win.dispatchEvent(
      Object.assign(new Event('keydown', { cancelable: true }), { code: 'Escape', repeat: false }),
    );
    expect(sent.map((m) => m.type)).toEqual(['pauseRequest']);
    input.dispose();
  });
});
