// Le clavier est parti un long moment (autre fenêtre, carnet de séance de Duo): ce qui se note attend,
// et le geste lâché se dit. Le lâcher lui-même: `gestes-tenus.test.ts`.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as screens from '../src/interface/histoire/ecrans';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import { screenLot } from '../src/interface/ecrans-tardifs';
import { MUSIC_TEXTS } from '../src/interface/musique/textes';
import { FISHING_TEXTS } from '../src/interface/peche/textes';
import { createServiceScreen } from '../src/interface/service/index';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { serviceOf } from '../src/simulation/service/lecture';
import { dishGesture } from '../src/simulation/service/plats';
import { gameContent, newSim } from './aides';
import { installDom, type FakeElement, type FakePage } from './aides-dom';
import { Keys, kitchen, kitchenContent, machine, type Machine } from './aides-ecrans-tardifs';
import { openHautefonte } from './aides-hautefonte';
import { act, contentWith, wait } from './aides-l3';
import { brasserieAt, takeAprons } from './aides-midi';
import { rodInHand } from './aides-peche-a-deux';
import { aubruneContent, both, moveTo, open, playThrough, quietAubrune } from './aides-scenes';

afterEach(() => {
  vi.unstubAllGlobals();
});

const paused = { type: 'session_paused' } as unknown as GameEvent;

type Leave = (page: FakePage, keys: EventTarget) => void;
/** Le clavier part, et ne revient qu'à `comeBack`. */
const LEAVES: Readonly<Record<string, Leave>> = {
  'fenêtre quittée': (page, keys) => {
    page.focus(false);
    keys.dispatchEvent(new Event('blur'));
  },
  // La fenêtre garde la main: seul le champ qui a le clavier le dit.
  'carnet de séance': (_, keys) => {
    const note = document.createElement('textarea');
    Object.assign(document, { activeElement: note });
    keys.dispatchEvent(Object.defineProperty(new Event('focusin'), 'target', { value: note }));
  },
};
const leaves = Object.entries(LEAVES);
const comeBack = (page: FakePage): void => {
  page.focus(true);
  Object.assign(document, { activeElement: null });
};

const markIn = (root: FakeElement): boolean => root.querySelector('.lpl-cook-mark') !== null;
/** Images où une note de geste se lit, en `seconds`. */
function marks(seconds: number, frame: () => void, root: FakeElement): number {
  let seen = 0;
  for (let i = 0; i < seconds * 30; i++) {
    frame();
    if (markIn(root)) seen += 1;
  }
  return seen;
}

describe('clavier absent', () => {
  it('FH07: le jeu oublie l’appui donné au noir à la pause, à la reprise et au départ du clavier', () => {
    // Le branchement: `main.ts` ne s'importe pas ici (canevas, plateforme), on lit ses lignes. Ce que
    // l'oubli fait est gardé par les essais des commandes, le départ du clavier par ceux d'ici.
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    expect(main.match(/^.*\bcontrols\.forget\b.*$/gm)).toEqual([
      "duo.on('pause', controls.forget);",
      "duo.on('resume', controls.forget);",
      'watchKeys(window, controls.forget);',
    ]);
  });

  it.each(leaves)('FA02: à la cuisine, %s 12 s: rien ne se note avant le retour', (_, leave) => {
    const page = installDom();
    const m = machine(newSim(kitchenContent), 0, screenLot);
    m.frames(2);
    m.emit(kitchen(0));
    m.emit({
      ...{ type: 'cook_started', player: 0, target: 'cuisiniere-1' },
      ...{ recipe: 'croque-du-terminus', part: 0, seed: 3 },
    } as unknown as GameEvent);
    m.frames(90);
    leave(page, m.keys);
    const frame = (): void => {
      m.frames();
    };
    expect(marks(12, frame, m.root)).toBe(0);
    comeBack(page);
    expect(marks(6, frame, m.root), 'de retour, la patience compte').toBeGreaterThan(0);
  });

  it.each(leaves)(
    'FA02: au service, %s 6 s, plus que la patience du feu: rien ne se note',
    async (_, leave) => {
      const page = installDom();
      const content = await openHautefonte();
      const sim = brasserieAt(content, 720, { seed: 7, wins: 0 });
      takeAprons(sim, 1);
      const state = serviceOf(sim)?.state;
      const dish = Object.values(content.recipes).find(
        (r) => r.service !== undefined && dishGesture(r).kind === 'heat',
      );
      if (state === undefined || dish === undefined) throw new Error('service ou plat absent');
      const ticket = {
        ...{ id: 1, client: 1, dish: dish.id, plain: false, state: 'gesture', station: 'feu' },
        ...{ grade: 0, garnished: false, until: 0, orphan: false, changed: false, rushed: false },
      };
      Object.assign(state, { tickets: [ticket] });
      const { tick } = sim.world;
      Object.assign(state.work, {
        0: { kind: 'gesture', target: 'feu', ticket: 1, seed: 5, since: tick, until: tick + 9999 },
      });
      const layer = document.createElement('div');
      const keys = new Keys();
      const screen = createServiceScreen({
        ...{ layer, content, keyTarget: keys, keyLabel: (code: string) => code },
        world: () => sim.world,
        local: () => 0,
        send: () => undefined,
      });
      const frame = (): void => {
        screen.frame(1000 / 30);
      };
      for (let i = 0; i < 61; i++) frame();
      leave(page, keys);
      const root = layer as unknown as FakeElement;
      expect(marks(6, frame, root)).toBe(0);
      comeBack(page);
      expect(marks(6, frame, root), 'de retour, la patience compte').toBeGreaterThan(0);
      screen.dispose();
    },
  );

  /** Le diapason sorti, au pupitre. */
  function tuning(): { m: Machine; page: FakePage; word: () => string } {
    const page = installDom();
    const content = contentWith((files) => {
      const objects = files['lieux/essai-gare/carte.json']?.objects as Record<string, unknown>[];
      objects.push({ id: 'pupitre-1', type: 'pupitre', x: 20, y: 20.9, rotation: 0 });
    });
    const sim = newSim(content);
    Object.assign(sim.world.players[0].body, { x: 18.5, y: 20 });
    sim.world.players[0].toolbar[0] = { item: 'cornet', count: 1, wear: 0 };
    sim.world.players[0].toolbar[1] = { item: 'diapason', count: 1 };
    sim.world.players[0].selected = 0;
    const m = machine(sim, 0, screenLot);
    m.frames(2);
    m.emit(...act(sim, 0, { type: 'use_brick', target: 'pupitre-1', brick: 'perform' }));
    m.frames(30);
    m.key('KeyQ');
    m.frames();
    const word = (): string => m.root.querySelector('.lpl-mus-tuneword')?.textContent ?? 'absent';
    return { m, page, word };
  }

  it.each(leaves)(
    'FC05: au diapason, %s: la note lâchée se dit jusqu’à l’appui suivant',
    (_, leave) => {
      const { m, page, word } = tuning();
      m.key('Space');
      m.frames(3);
      expect(word()).toBe('');
      leave(page, m.keys);
      m.frames(60);
      comeBack(page);
      m.frames(2);
      expect(word()).toBe(MUSIC_TEXTS.tuneDropped);
      m.key('Space');
      m.frames();
      expect(word()).toBe('');
    },
  );

  /** Une ligne jouée jusqu'au ferrage par les touches, l'hôte à côté. */
  function hooked(): { m: Machine; sim: Sim; page: FakePage; frames: (n: number) => void } {
    const page = installDom();
    const sim = newSim(gameContent());
    sim.world.common.day = 15;
    sim.world.minutes = 600;
    sim.world.common.weather = 'clear';
    rodInHand(sim, 0, { x: 6.5, y: 28.2, facing: Math.PI / 2 });
    wait(sim, 0.1);
    const m = machine(sim, 0, screenLot);
    let told = 0;
    const frames = (n: number): void => {
      for (let i = 0; i < n; i++) {
        m.frames();
        const sent = m.sent.slice(told);
        told = m.sent.length;
        m.emit(...act(sim, 0, ...sent));
      }
    };
    const tap = (): void => {
      m.key('Space');
      m.key('Space', 'keyup');
    };
    const overlay = (): FakeElement | null => m.root.querySelector('.lpl-peche');
    frames(2);
    tap();
    frames(1);
    tap();
    for (let i = 0; i < 1500 && overlay()?.dataset.phase !== 'fight'; i++) {
      frames(1);
      if (overlay()?.classList.contains('lpl-peche--plonge') === true) tap();
    }
    expect(overlay()?.dataset.phase, 'ferré').toBe('fight');
    return { m, sim, page, frames };
  }

  it.each(leaves)(
    'FC04: à la pêche, %s 8 s en plein combat: la ligne attend, le geste lâché se dit',
    (_, leave) => {
      const { m, page, frames } = hooked();
      const needle = (): string =>
        m.root.querySelector('.lpl-peche__aiguille')?.getAttribute('transform') ?? '';
      const results = (): number => m.sent.filter((i) => i.type === 'fish_result').length;
      const overlay = m.root.querySelector('.lpl-peche');
      m.key('KeyA');
      frames(3);
      expect(overlay?.classList.contains('lpl-peche--lache')).toBe(false);
      leave(page, m.keys);
      frames(1);
      const at = needle();
      frames(240);
      expect(needle(), 'l’aiguille attend').toBe(at);
      expect(results()).toBe(0);
      comeBack(page);
      frames(2);
      expect(overlay?.classList.contains('lpl-peche--lache')).toBe(true);
      expect(m.root.querySelector('.lpl-peche__consigne')?.textContent).toBe(FISHING_TEXTS.dropped);
      m.key('KeyD');
      frames(1);
      expect(overlay?.classList.contains('lpl-peche--lache'), 'repris').toBe(false);
      frames(1500);
      expect(results(), 'le combat a repris et fini').toBe(1);
    },
  );

  it.each([...leaves, ['pause', null] as const])(
    'FC02: carte d’une scène, %s: la touche ne reste pas affichée tenue',
    (_, leave) => {
      const page = installDom();
      const content = aubruneContent();
      const sim = quietAubrune(content, 311.8, 3);
      open(sim, 'aubrune.acte3.veillee');
      both(sim, 'pn-s');
      wait(sim, 1);
      playThrough(sim, 'l-autorail-creme', { until: 2 });
      moveTo(sim, 0, 'pn-s');
      moveTo(sim, 1, 'quai');
      const cards = createSceneOverlay(
        {
          ...{ root: page.body as unknown as HTMLElement, content, keyLabel: () => 'Espace' },
          ...{ keyTarget: window, busy: () => false },
        },
        { get: () => screens, load: () => undefined, lost: () => false },
      );
      const frame = (now: number): void => {
        cards.frame(sim.world, 0, now);
      };
      const held = (): boolean => page.body.querySelector('.key--down') !== null;
      frame(0);
      frame(5000);
      expect(held()).toBe(false);
      vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5000);
      page.key('keydown', 'Space');
      frame(5100);
      expect(held(), 'tenue').toBe(true);
      if (leave === null) cards.onEvent(paused, 0, 5200);
      else leave(page, page.window);
      frame(5300);
      expect(held(), 'lâchée').toBe(false);
      cards.dispose();
      vi.restoreAllMocks();
    },
  );

  it('pause: au diapason aussi, la note lâchée se dit', () => {
    const { m, word } = tuning();
    m.key('Space');
    m.frames(3);
    m.emit(paused);
    m.frames(2);
    expect(word()).toBe(MUSIC_TEXTS.tuneDropped);
  });
});
