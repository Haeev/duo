import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInput } from '../../../packages/sdk/src/input';
import { isBack } from '../src/interface/touches';

/**
 * Coque de développement (faux hôte `sdk-dev`): l'écouteur d'Échap du SDK ouvre la pause sans
 * arrêter la propagation, et l'écouteur des menus du jeu (`onKey`, `isBack`) ne lit pas
 * `defaultPrevented`. Un appui sur Échap avec un menu ouvert le ferme ET demande la pause.
 * Dans Duo, la touche n'arrive jamais à la page (ADR 0025, faits 2 et 3), donc seul le faux hôte est
 * touché. Attendu après l'ADR 0025: un appui fait l'un ou l'autre, jamais les deux. Le test est
 * marqué en échec attendu tant que le SDK n'est pas corrigé (hors périmètre de ce lot).
 */
describe('Échap dans le faux hôte (ADR 0025)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.fails('un appui avec un menu ouvert ferme le menu sans ouvrir la pause', () => {
    const win = new EventTarget();
    vi.stubGlobal('window', win);
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { body: {}, visibilityState: 'visible' }),
    );
    let pauses = 0;
    const input = createInput(
      [],
      {},
      {
        onEscape: () => {
          pauses += 1;
        },
      },
    );
    let menuOpen = true;
    let closed = false;
    win.addEventListener('keydown', (raw) => {
      const code = (raw as Event & { code: string }).code;
      if (menuOpen && isBack(code)) {
        menuOpen = false;
        closed = true;
        raw.preventDefault();
      }
    });

    const press = Object.assign(new Event('keydown', { cancelable: true }), {
      code: 'Escape',
      repeat: false,
    });
    win.dispatchEvent(press);
    input.dispose();

    expect(closed).toBe(true);
    expect(pauses).toBe(0);
  });
});
