// Image au noir (relecture JW01 à JW08): un appui donné à l'aveugle ne répond jamais à une question
// que le joueur n'a pas vue, et l'interface n'écoute plus que le menu d'Échap.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameAction } from '../src/actions';
import { createControls, type Controls } from '../src/entrees/commandes';
import { INPUT_TUNING } from '../src/entrees/reglages';
import { createInterface } from '../src/interface/index';
import type { GameView } from '../src/session';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { gestureAsked } from '../src/simulation/scenes/attente';
import { gameContent, newSim } from './aides';
import { installDom } from './aides-dom';
import { contentWith, contextOf, wait } from './aides-l3';
import { aubruneContent, both, playThrough, quietAubrune } from './aides-scenes';

const content = gameContent();

interface Bench {
  readonly controls: Controls;
  readonly sent: string[];
  /** Les places de la barre demandées, `null`: ranger. */
  readonly hand: (number | null)[];
  readonly state: {
    veiled: boolean;
    lit: boolean;
    captured: boolean;
    time: number;
    second: boolean;
  };
  press(...actions: GameAction[]): void;
  light(): void;
  /** Le noir dure, image après image. */
  dark(ms: number): void;
}

function bench(sim = newSim(content)): Bench {
  const sent: string[] = [];
  const hand: (number | null)[] = [];
  const pressed = new Set<string>();
  const state = { veiled: true, lit: false, captured: false, time: 0, second: false };
  const view = {
    content: sim.content,
    world: () => sim.world,
    localIndex: () => 0,
    aim: () => (state.second ? { second: {} } : null),
    send: (intent: { type: string; slot?: number | null }) => {
      sent.push(intent.type);
      if (intent.type !== 'select_slot') return;
      hand.push(intent.slot ?? null);
      // L'hôte répond: la main change, comme à l'écran.
      const me = sim.world.players[0];
      me.selected = intent.slot ?? null;
    },
  } as unknown as GameView;
  const controls = createControls({
    input: {
      isDown: () => false,
      wasPressed: (action: GameAction) => pressed.delete(action),
      pointer: { right: false, movementX: 0, wheel: 0 },
    } as never,
    view,
    captured: () => state.captured,
    veiled: () => state.veiled,
    lit: () => state.lit,
    now: () => state.time,
  });
  return {
    controls,
    sent,
    hand,
    state,
    press(...actions) {
      for (const action of actions.length === 0 ? (['act'] as const) : actions) pressed.add(action);
      controls.step();
    },
    dark(ms) {
      for (let past = 0; past < ms; past += 50) {
        state.time += 50;
        controls.step();
      }
    },
    light() {
      state.veiled = false;
      controls.step();
      state.lit = true;
      controls.step();
      controls.step();
    },
  };
}

describe('appui retenu au noir', () => {
  it('attend la pleine lumière, pas la première lueur du fondu', () => {
    const t = bench();
    t.press();
    t.state.veiled = false;
    t.controls.step();
    expect(t.sent).toEqual([]);
    t.state.lit = true;
    t.state.time = 900;
    t.controls.step();
    expect(t.sent).toEqual(['act']);
  });

  it('laisse la place à un appui neuf donné pendant le fondu: un seul des deux agit (JN05)', () => {
    const t = bench();
    t.press();
    t.state.veiled = false;
    t.press();
    t.state.lit = true;
    t.controls.step();
    t.controls.step();
    expect(t.sent).toEqual(['act']);
    // Dans le train, à peine éclairé, cet appui-là voterait à l'aveugle.
    const riding = newSim(content);
    riding.world.common.phase = 'travel';
    const ride = bench(riding);
    ride.state.veiled = false;
    ride.press();
    expect(ride.sent).toEqual([]);
    ride.state.lit = true;
    ride.press();
    expect(ride.sent).toEqual(['act']);
  });

  it('est oublié au-delà d’une seconde, même après une longue attente', () => {
    expect(INPUT_TUNING.veiledActMs).toBe(1000);
    for (const wait of [1100, 4000, 180_000]) {
      const t = bench();
      t.press();
      t.dark(wait);
      t.light();
      expect([wait, t.sent]).toEqual([wait, []]);
    }
  });

  it('survit à une image figée par le chargement, et au fondu qui suit', () => {
    const t = bench();
    t.press();
    // Une seule image de deux secondes, puis un fondu saccadé.
    t.state.time += 2000;
    t.controls.step();
    t.state.veiled = false;
    for (let i = 0; i < 4; i++) {
      t.state.time += 600;
      t.controls.step();
    }
    expect(t.sent).toEqual([]);
    t.state.lit = true;
    t.controls.step();
    expect(t.sent).toEqual(['act']);
  });

  it('est oublié sur une pause, une reprise ou une fenêtre quittée', () => {
    const t = bench();
    t.press();
    t.controls.forget();
    t.light();
    expect(t.sent).toEqual([]);
  });

  it('ne passe ni d’une phase, ni d’un lieu à l’autre, et ne vote jamais', () => {
    const changes: ((sim: ReturnType<typeof newSim>) => void)[] = [
      (sim) => (sim.world.common.phase = 'arrival'),
      (sim) => (sim.world.common.place = 'essai-halte'),
      (sim) => {
        const place = sim.world.places[sim.world.common.place];
        if (place !== undefined) place.tramway = { rides: [{} as never, null] } as never;
      },
    ];
    for (const change of changes) {
      const sim = newSim(content);
      const t = bench(sim);
      t.press();
      change(sim);
      t.light();
      expect(t.sent).toEqual([]);
    }
    const riding = newSim(content);
    riding.world.common.phase = 'travel';
    const t = bench(riding);
    t.press();
    t.light();
    expect(t.sent).toEqual([]);
  });

  it('ne répond pas au réveil d’un joueur au lit', () => {
    const t = bench();
    t.state.second = true;
    t.press();
    t.light();
    expect(t.sent).toEqual([]);
  });

  it('ne fait pas le geste qu’une scène demande', () => {
    const story = aubruneContent();
    const sim = quietAubrune(story, 703, 3);
    both(sim, 'quai-e');
    queueScene(contextOf(sim), 'la-pendule-repart', 0, HOOKS);
    wait(sim, 0.1);
    let asked = 0;
    playThrough(sim, 'la-pendule-repart', {
      visit: () => {
        if (asked > 0 || gestureAsked({ world: sim.world, content: story }, 0) === null) return;
        asked += 1;
        const t = bench(sim);
        t.press();
        t.state.veiled = false;
        t.state.lit = true;
        expect(t.controls.step().act).toBe(false);
        expect(t.sent).toEqual([]);
      },
    });
    expect(asked).toBe(1);
  });

  it('n’est pas pris à un écran qui avait la touche, ouvert ou refermé au noir', () => {
    const t = bench();
    t.state.captured = true;
    t.press();
    t.state.captured = false;
    t.press();
    t.light();
    expect(t.sent).toEqual([]);
  });
});

describe('touches de la barre au noir', () => {
  it('retient 1 à 5, X et la suivante, et les joue à la pleine lumière', () => {
    for (const [key, slot] of [
      ['slot-1', 0],
      ['slot-5', 4],
      ['stow', null],
      ['slot-next', 0],
    ] as const) {
      const t = bench();
      t.press(key);
      expect(t.hand).toEqual([]);
      t.light();
      expect([key, t.hand]).toEqual([key, [slot]]);
    }
  });

  it('joue la dernière donnée, et laisse la place à une touche neuve du fondu', () => {
    const t = bench();
    t.press('slot-1');
    t.press('stow');
    t.press('slot-3');
    t.light();
    expect(t.hand).toEqual([2]);
    const late = bench();
    late.press('slot-1');
    late.state.veiled = false;
    late.press('slot-2');
    late.state.lit = true;
    late.controls.step();
    expect(late.hand).toEqual([1]);
  });

  it('prend l’objet avant d’agir, quand les deux touches sont données au noir', () => {
    const t = bench();
    t.press('slot-2');
    t.press();
    t.light();
    expect(t.sent).toEqual(['select_slot', 'act']);
  });

  it('suit les règles de l’action: une seconde, le même moment, pas d’écran, pas de pause', () => {
    const old = bench();
    old.press('slot-1');
    old.dark(1100);
    old.light();
    expect(old.hand).toEqual([]);

    const sim = newSim(content);
    const moved = bench(sim);
    moved.press('slot-1');
    sim.world.common.place = 'essai-halte';
    moved.light();
    expect(moved.hand).toEqual([]);

    const paused = bench();
    paused.press('slot-1');
    paused.controls.forget();
    paused.light();
    expect(paused.hand).toEqual([]);

    const screen = bench();
    screen.state.captured = true;
    screen.press('slot-1');
    screen.state.captured = false;
    screen.light();
    expect(screen.hand).toEqual([]);
  });

  it('ne choisit jamais à l’aveugle la réponse d’une scène', () => {
    const story = contentWith((files) => {
      files['lieux/essai-gare/scenes/fils.json'] = {
        schema: 1,
        id: 'fils',
        title: 'Les fils',
        together: false,
        roles: { a: 'Aux fils', b: 'À la fenêtre' },
        trigger: null,
        beats: [
          {
            do: 'await',
            parts: [
              {
                role: 'a',
                hint: 'Choisis un fil.',
                done: [],
                gesture: {
                  type: 'choose',
                  options: [
                    { label: 'Rouge', says: { a: 'Rien.', b: 'Rien.' } },
                    { label: 'Bleu' },
                  ],
                  answer: 1,
                },
              },
            ],
          },
          { do: 'wait', seconds: 0.1 },
        ],
      };
    });
    const sim = newSim(story);
    wait(sim, 0.2);
    const progress = sim.world.common.story;
    if (progress !== undefined) Object.assign(progress, { scene: null, queue: [] });
    queueScene(contextOf(sim), 'fils', 0, HOOKS);
    const t = bench(sim);
    t.press('slot-1');
    t.state.veiled = false;
    t.press('slot-2');
    t.state.lit = true;
    t.controls.step();
    t.controls.step();
    expect(t.sent).toEqual([]);
    // En pleine lumière, la même touche choisit.
    t.press('slot-1');
    expect(t.sent).toEqual(['scene_choose']);
  });
});

describe('interface au noir', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function machine(): {
    page: ReturnType<typeof installDom>;
    ui: ReturnType<typeof createInterface>;
    sent: string[];
    state: { veiled: boolean; lying: boolean };
  } {
    const page = installDom();
    const sim = newSim(content);
    const sent: string[] = [];
    const state = { veiled: true, lying: true };
    const ui = createInterface({
      storage: null,
      root: page.body as unknown as HTMLElement,
      view: {
        content: sim.content,
        world: () => sim.world,
        localIndex: () => 0,
        aim: () => (state.lying ? ({ second: {} } as never) : null),
        onEvent: () => () => undefined,
      } as never,
      send: (intent) => sent.push(intent.type),
      cameraYaw: () => 0,
      editorAtStart: false,
      veiled: () => state.veiled,
      gameMenu: {
        requestPause: () => undefined,
        openSettings: () => undefined,
        leave: () => undefined,
      },
    });
    return { page, ui, sent, state };
  }

  it('n’écoute que le menu d’Échap, qui répond, et se tait ailleurs', () => {
    const { page, ui, sent, state } = machine();
    ui.frame(0.1);
    // Au lit, Entrée vaut « Dormir sans réveil »: au noir, rien ne part; Tab n'ouvre pas le carnet.
    for (const code of ['Enter', 'Space', 'Tab', 'KeyR']) page.key('keydown', code);
    expect(sent).toEqual([]);
    expect(ui.capturing()).toBe(false);
    ui.escape();
    expect(ui.capturing()).toBe(true);
    for (let i = 0; i < 10; i++) ui.frame(0.1);
    page.key('keydown', 'ArrowDown');
    page.key('keydown', 'Enter');
    expect(ui.capturing()).toBe(false);
    state.veiled = false;
    state.lying = false;
    ui.frame(0.1);
    state.lying = true;
    page.key('keydown', 'Enter');
    expect(sent).toEqual(['alarm_decline']);
    ui.dispose();
  });

  it('un écran resté ouvert derrière le noir ne retient pas Échap (JN04)', () => {
    const { page, ui, state } = machine();
    const menu = (): boolean => page.body.querySelector('.lpl-gmenu-layer')?.hidden === false;
    state.veiled = false;
    state.lying = false;
    ui.frame(0.1);
    page.key('keydown', 'KeyC');
    expect(ui.capturing()).toBe(true);
    state.veiled = true;
    ui.escape();
    expect(menu()).toBe(true);
    ui.dispose();
  });
});
