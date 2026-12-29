// Avis « déjà vus » de l'interface dans le stockage de la machine (audit, C26): le rappel de la
// course et l'accueil du mode déco ne reviennent pas à chaque partie.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RUN_HINT } from '../src/interface/astuce-course';
import type { DecoOptions } from '../src/interface/deco/deco';
import { createInterface } from '../src/interface/index';
import { gameContent, newSim } from './aides';
import { installDom } from './aides-dom';

const given = vi.hoisted((): { deco: Pick<DecoOptions, 'storage'>[] } => ({ deco: [] }));
vi.mock('../src/interface/deco/deco', async (original) => ({
  ...(await original()),
  createDecoMode: (options: DecoOptions) => {
    given.deco.push(options);
    return {
      open: () => undefined,
      close: () => undefined,
      isOpen: () => false,
      key: () => false,
      onEvent: () => false,
      frame: () => undefined,
      dispose: () => undefined,
    };
  },
}));
vi.mock('../src/interface/deco/logement', async (original) => ({
  ...(await original()),
  decoHousingFor: () => 'maison',
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("avis déjà vus de l'interface", () => {
  it('se lisent dans le stockage donné, jamais dans celui de la page', async () => {
    const page = installDom();
    const pageRead = vi.fn(() => null);
    vi.stubGlobal('localStorage', { getItem: pageRead, setItem: () => undefined });
    const storage = { getItem: vi.fn(() => null), setItem: () => undefined };
    const sim = newSim(gameContent());
    const root = document.createElement('div');
    page.body.append(root as never);
    let press: ((event: unknown) => void) | undefined;
    const ui = createInterface({
      root,
      view: {
        content: sim.content,
        world: () => sim.world,
        localIndex: () => 0,
        aim: () => null,
        onEvent: () => () => undefined,
      },
      send: () => undefined,
      cameraYaw: () => 0,
      editorAtStart: false,
      storage,
      keyTarget: {
        addEventListener: (type: string, listener: (event: unknown) => void) => {
          if (type === 'keydown') press = listener;
        },
        removeEventListener: () => undefined,
      },
    });
    expect(storage.getItem).toHaveBeenCalledWith(RUN_HINT.storageKey);
    press?.({
      code: 'KeyB',
      repeat: false,
      preventDefault: () => undefined,
      stopImmediatePropagation: () => undefined,
      stopPropagation: () => undefined,
    });
    await vi.waitFor(() => {
      ui.frame(0.1);
      expect(given.deco).toHaveLength(1);
    });
    expect(given.deco[0]?.storage).toBe(storage);
    expect(pageRead).not.toHaveBeenCalled();
    ui.dispose();
  });
});
