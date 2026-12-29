// Une touche tenue dont le relâchement se perd (Alt+Tab, pause): le geste se lâche sans rien coûter.
// Quand la fenêtre n'a plus le clavier, `keyup` part ailleurs: la canne tirait seule, le plat
// brûlait, la note de l'accordage dépassait le diapason.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gaugeHtml } from '../src/interface/cuisine/jauge';
import { createKeyRelay } from '../src/interface/a-la-demande';
import { screenLot } from '../src/interface/ecrans-tardifs';
import { createServiceScreen } from '../src/interface/service/index';
import { createMinigame, type Minigame } from '../src/simulation/cuisine/minijeu';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { createTuningGesture } from '../src/simulation/musique/accord';
import { serviceOf } from '../src/simulation/service/lecture';
import { dishGesture } from '../src/simulation/service/plats';
import { gameContent, newSim } from './aides';
import { installDom, type FakeElement } from './aides-dom';
import {
  heldLot,
  Keys,
  kitchen,
  kitchenContent,
  machine,
  type Machine,
} from './aides-ecrans-tardifs';
import { openHautefonte } from './aides-hautefonte';
import { act, contentWith, wait } from './aides-l3';
import { brasserieAt, takeAprons } from './aides-midi';
import { rodInHand } from './aides-peche-a-deux';

afterEach(() => {
  vi.unstubAllGlobals();
});

const paused = { type: 'session_paused' } as unknown as GameEvent;
/** Ctrl+N: le carnet de séance de Duo prend le clavier dans la même page, sans `blur`. */
const notebook = (): Event =>
  Object.defineProperty(new Event('focusin'), 'target', {
    value: document.createElement('textarea'),
  });
/** Les façons de perdre le clavier. */
const LOSSES = {
  'carnet de séance': (m: Machine) => m.keys.dispatchEvent(notebook()),
  'fenêtre quittée': (m: Machine) => m.keys.dispatchEvent(new Event('blur')),
  pause: (m: Machine) => {
    m.emit(paused);
  },
} as const;
const losses = Object.entries(LOSSES);

describe('gestes tenus: cuire', () => {
  function heating(): Minigame {
    const game = createMinigame({ steps: [{ kind: 'heat', count: 2 }], seed: 3, windowScale: 1 });
    while (game.view().leadIn) game.update(0.05);
    game.key('Space', true);
    game.update(0.2);
    return game;
  }

  it('lâcher sans noter: ni note, ni brûlé, et la cuisson reprend de zéro', () => {
    const game = heating();
    expect(game.view()).toMatchObject({ holding: true, done: 0 });
    const zone = game.view().zone;
    game.drop();
    expect(game.view()).toMatchObject({ holding: false, gauge: 0, done: 0, lastMark: null });
    expect(game.view().zone, 'la même zone à viser').toEqual(zone);
    // Le relâchement arrivé en retard ne note rien non plus.
    game.key('Space', false);
    game.update(0.2);
    expect(game.view()).toMatchObject({ holding: false, done: 0, lastMark: null });
    game.key('Space', true);
    game.update(0.2);
    game.key('Space', false);
    expect(game.view().done, 'une vraie cuisson compte').toBe(1);
  });

  it('FA04: un feu déjà raté reste raté; dans les temps, il se reprend sans rien perdre', () => {
    const game = heating();
    const { zone } = game.view();
    while (game.view().gauge <= (zone?.to ?? 1)) game.update(0.02);
    game.drop();
    expect(game.view(), 'trop tard: noté comme lâché là').toMatchObject({ done: 1, lastMark: 1 });
    expect(game.view().holding).toBe(false);
    expect(game.view().zone, 'une autre zone à viser').not.toEqual(zone);
  });

  it('FA03: la touche encore tenue ne compte plus, et l’écran dit de rappuyer', () => {
    installDom();
    const game = heating();
    expect(gaugeHtml(game, (code) => code)).toContain('relâche dans l’or');
    game.drop();
    game.update(0.1);
    expect(gaugeHtml(game, (code) => code)).toContain('feu lâché: rappuie');
    game.key('Space', true);
    expect(gaugeHtml(game, (code) => code)).toContain('relâche dans l’or');
  });

  it('FA02: fenêtre quittée longtemps, aucun geste n’est noté; au retour, la partie reprend', () => {
    const page = installDom();
    const recipe = 'croque-du-terminus';
    const m = machine(newSim(kitchenContent), 0, screenLot);
    m.frames(2);
    m.emit(kitchen(0));
    m.emit({
      ...{ type: 'cook_started', player: 0, target: 'cuisiniere-1' },
      ...{ recipe, part: 0, seed: 3 },
    } as unknown as GameEvent);
    m.frames(90);
    const marks = (seconds: number): number => {
      let seen = 0;
      for (let i = 0; i < seconds * 30; i++) {
        m.frames();
        if (m.root.querySelector('.lpl-cook-mark') !== null) seen += 1;
      }
      return seen;
    };
    page.focus(false);
    m.keys.dispatchEvent(new Event('blur'));
    expect(marks(12)).toBe(0);
    page.focus(true);
    expect(marks(6), 'de retour, la patience compte de nouveau').toBeGreaterThan(0);
  });

  it.each(losses)('à la cuisine, %s: le plat ne brûle pas', (_, lose) => {
    installDom();
    const recipe = 'croque-du-terminus';
    const onlyHeat = contentWith((files) => {
      const objects = files['lieux/essai-gare/carte.json']?.objects as Record<string, unknown>[];
      objects.push({ id: 'cuisiniere-1', type: 'cuisiniere', x: 21.5, y: 21.5, rotation: 0 });
      const file = files[`commun/recettes/${recipe}.json`] ?? {};
      Object.assign(file, { steps: [{ kind: 'heat', count: 8 }] });
    });
    const m = machine(newSim(onlyHeat), 0, screenLot);
    m.frames(2);
    m.emit(kitchen(0));
    m.emit({
      ...{ type: 'cook_started', player: 0, target: 'cuisiniere-1' },
      ...{ recipe, part: 0, seed: 3 },
    } as unknown as GameEvent);
    m.frames(90);
    const marked = (): boolean => m.root.querySelector('.lpl-cook-mark') !== null;
    expect(marked(), 'rien encore').toBe(false);
    m.key('Space');
    m.frames(4);
    lose(m);
    // Assez pour brûler si le feu restait tenu, pas assez pour lasser la patience.
    for (let i = 0; i < 75; i++) {
      m.frames();
      expect(marked(), 'ni note, ni brûlé').toBe(false);
    }
  });
});

describe('gestes tenus: le service', () => {
  it.each(['fenêtre quittée', 'carnet de séance', 'pause'])(
    'en cuisine, %s: le plat ne brûle pas',
    async (how) => {
      installDom();
      const content = await openHautefonte();
      const sim = brasserieAt(content, 720, { seed: 7, wins: 0 });
      takeAprons(sim, 1);
      const state = serviceOf(sim)?.state;
      const dish = Object.values(content.recipes).find(
        (r) => r.service !== undefined && dishGesture(r).kind === 'heat',
      );
      if (state === undefined || dish === undefined) throw new Error('service ou plat absent');
      Object.assign(state, {
        tickets: [
          {
            ...{ id: 1, client: 1, dish: dish.id, plain: false, state: 'gesture', station: 'feu' },
            ...{
              grade: 0,
              garnished: false,
              until: 0,
              orphan: false,
              changed: false,
              rushed: false,
            },
          },
        ],
      });
      Object.assign(state.work, {
        0: {
          ...{ kind: 'gesture', target: 'feu', ticket: 1, seed: 5 },
          ...{ since: sim.world.tick, until: sim.world.tick + 9999 },
        },
      });
      const layer = document.createElement('div');
      const keys = new Keys();
      const sent: Intent[] = [];
      const screen = createServiceScreen({
        ...{ layer, content, keyTarget: keys, keyLabel: (code: string) => code },
        world: () => sim.world,
        local: () => 0,
        send: (intent) => sent.push(intent),
      });
      const frames = (n: number): void => {
        for (let i = 0; i < n; i++) screen.frame(1000 / 30);
      };
      const marked = (): boolean =>
        (layer as unknown as FakeElement).querySelector('.lpl-cook-mark') !== null;
      frames(1);
      expect(screen.isOpen(), 'le geste est à l’écran').toBe(true);
      frames(60);
      keys.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      frames(4);
      if (how === 'pause') screen.onEvent(paused);
      else keys.dispatchEvent(how === 'fenêtre quittée' ? new Event('blur') : notebook());
      for (let i = 0; i < 75; i++) {
        frames(1);
        expect(marked(), 'ni note, ni brûlé').toBe(false);
      }
      screen.dispose();
      expect(keys.listening, 'aucun écouteur laissé').toBe(0);
    },
  );
});

describe('gestes tenus: le diapason', () => {
  it('lâcher sans juger: la note reste où elle est, rien n’est accordé ni refusé', () => {
    const gesture = createTuningGesture(-40, 3);
    gesture.press();
    gesture.advance(200);
    const cents = gesture.cents();
    gesture.drop();
    gesture.advance(5000);
    expect(gesture.cents(), 'elle ne glisse plus').toBe(cents);
    expect(gesture.holding()).toBe(false);
    expect(gesture.done()).toBe(false);
    expect(gesture.release(), 'le relâchement en retard ne juge rien').toBeNull();
  });

  it.each(losses)('au pupitre, %s: la note cesse, sans verdict', (_, lose) => {
    installDom();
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
    const panel = (): FakeElement | null => m.root.querySelector('.lpl-mus-tuning');
    expect(panel(), 'le diapason est sorti').not.toBeNull();
    m.key('Space');
    m.frames();
    expect(panel()?.dataset.holding).toBe('oui');
    lose(m);
    m.frames();
    expect(panel()?.dataset.holding).toBe('non');
    expect(panel()?.dataset.result).toBe('');
    m.key('Space', 'keyup');
    m.frames();
    expect(panel()?.dataset.result, 'le relâchement en retard ne juge rien').toBe('');
  });
});

describe('gestes tenus: la pêche', () => {
  const atWater = (): ReturnType<typeof newSim> => {
    const sim = newSim(gameContent());
    sim.world.common.day = 15;
    sim.world.minutes = 600;
    sim.world.common.weather = 'clear';
    rodInHand(sim, 0, { x: 6.5, y: 28.2, facing: Math.PI / 2 });
    wait(sim, 0.1);
    return sim;
  };
  const down = (m: Machine, side: 'g' | 'd'): boolean =>
    m.root.querySelector(`.lpl-peche__touche-${side}`)?.classList.contains('lpl-peche--appui') ===
    true;

  it.each(losses)('%s: la canne ne penche plus toute seule', (_, lose) => {
    installDom();
    const m = machine(atWater(), 0, screenLot);
    m.frames(2);
    m.key('Space');
    m.key('Space', 'keyup');
    m.frames();
    m.key('KeyA');
    m.frames();
    expect(down(m, 'g'), 'tenue').toBe(true);
    lose(m);
    m.frames();
    expect(down(m, 'g'), 'lâchée').toBe(false);
    m.key('KeyD');
    m.frames();
    expect(down(m, 'd'), 'un appui neuf compte').toBe(true);
  });

  it('fenêtre quittée avant l’arrivée de l’écran: rien ne reste enfoncé', async () => {
    installDom();
    const held = heldLot();
    const m = machine(atWater(), 0, held.lot);
    m.frames(3);
    m.key('Space');
    m.key('Space', 'keyup');
    m.key('KeyA');
    m.keys.dispatchEvent(new Event('blur'));
    await held.arrive();
    m.frames(2);
    expect(m.root.querySelector('.lpl-peche')?.dataset.phase).toBe('aim');
    expect(down(m, 'g')).toBe(false);
  });
});

describe('gestes tenus: le relais des écrans à la demande', () => {
  it('transmet la perte de la fenêtre, et ne laisse aucun écouteur', () => {
    installDom();
    const keys = new Keys();
    const relay = createKeyRelay(
      keys,
      () => undefined,
      () => true,
    );
    const heard = vi.fn();
    relay.target.addEventListener('blur', heard);
    keys.dispatchEvent(new Event('blur'));
    expect(heard).toHaveBeenCalledTimes(1);
    relay.target.removeEventListener('blur', heard);
    keys.dispatchEvent(new Event('blur'));
    expect(heard).toHaveBeenCalledTimes(1);
    relay.dispose();
    expect(keys.listening).toBe(0);
  });
});
