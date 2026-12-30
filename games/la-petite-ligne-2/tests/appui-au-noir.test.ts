// Image au noir (relecture JW01 à JW08): un appui donné à l'aveugle ne répond jamais à une question
// que le joueur n'a pas vue, et l'interface n'écoute plus que le menu d'Échap.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameAction } from '../src/actions';
import { createControls, type Controls } from '../src/entrees/commandes';
import type { Press } from '../src/entrees/journal-des-touches';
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
  /** Tout ce qui part, dans l'ordre: une place de la barre, `null` (ranger), ou l'intention. */
  readonly played: (string | number | null)[];
  /** L'objet arrive en main (`slowHand`: l'hôte tarde). */
  take(slot: number | null): void;
  /** Une touche donnée, pas encore lue par un pas. */
  queue(action: GameAction): void;
  /** Toutes ces touches dans une même image figée. */
  journal(actions: readonly GameAction[]): void;
  readonly state: {
    slowHand: boolean;
    /** Ce que l'écran montre comme cible. */
    target: string | null;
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

/** `loading`: aucun pas encore joué, comme au sortir de l'écran de chargement. */
function bench(sim = newSim(content), loading = false): Bench {
  const sent: string[] = [];
  const hand: (number | null)[] = [];
  const played: (string | number | null)[] = [];
  let journal: Press[] = [];
  const take = (slot: number | null): void => {
    const me = sim.world.players[0];
    me.selected = slot;
  };
  const pressed = new Set<string>();
  const state = {
    veiled: true,
    lit: false,
    captured: false,
    time: 0,
    second: false,
    slowHand: false,
    target: 'pommier' as string | null,
  };
  const view = {
    content: sim.content,
    world: () => sim.world,
    localIndex: () => 0,
    aim: () => (state.second ? { second: {} } : null),
    send: (intent: { type: string; slot?: number | null }) => {
      sent.push(intent.type);
      played.push(intent.type === 'select_slot' ? (intent.slot ?? null) : intent.type);
      if (intent.type !== 'select_slot') return;
      hand.push(intent.slot ?? null);
      // L'hôte répond: la main change, comme à l'écran.
      if (!state.slowHand) take(intent.slot ?? null);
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
    shownTarget: { step: () => state.target, verb: () => undefined },
    journal: {
      take: () => {
        const taken = journal;
        journal = [];
        return taken;
      },
    },
  });
  const queue = (action: GameAction): void => {
    pressed.add(action);
    journal.push({ action, at: state.time });
  };
  if (!loading) controls.step();
  return {
    controls,
    sent,
    hand,
    played,
    state,
    take,
    queue,
    journal(actions) {
      for (const action of actions) queue(action);
      controls.step();
    },
    press(...actions) {
      for (const action of actions.length === 0 ? (['act'] as const) : actions) queue(action);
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
  // « C'est noté » s'écrit sur le noir: jamais pour une touche que la règle oublie.
  it.each<[string, (game: Bench) => void, boolean]>([
    ['rien', () => undefined, false],
    [
      'Espace sur une cible',
      (game) => {
        game.press();
      },
      true,
    ],
    [
      'une place de la barre',
      (game) => {
        game.press('slot-2');
      },
      true,
    ],
    [
      'Espace sans cible ni objet choisi',
      (game) => {
        game.state.target = null;
        game.press();
      },
      false,
    ],
    [
      'l’objet puis Espace, sans cible',
      (game) => {
        game.state.target = null;
        game.press('slot-2', 'act');
      },
      true,
    ],
    [
      'Espace au lit, où il répondrait au réveil',
      (game) => {
        game.state.second = true;
        game.press();
      },
      false,
    ],
    [
      'Espace, puis plus d’une seconde de noir',
      (game) => {
        game.press();
        game.dark(1100);
      },
      false,
    ],
    [
      'Espace, puis une pause',
      (game) => {
        game.press();
        game.controls.forget();
      },
      false,
    ],
  ])('dit que c’est noté si, et seulement si, la touche part à la lumière: %s', (_, act, noted) => {
    const game = bench();
    act(game);
    expect(game.controls.kept()).toBe(noted);
    const before = game.played.length;
    game.light();
    expect(game.played.length > before, 'ce qui part à la lumière').toBe(noted);
    expect(game.controls.kept(), 'plus rien à dire à la lumière').toBe(false);
  });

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

  it('n’est jamais joué quatre secondes après, même quand l’image se fige (JG01)', () => {
    for (const freezes of [[4000], [180_000], [5000, 5000, 5000], [1500, 1500, 1200]]) {
      for (const key of ['act', 'slot-1'] as const) {
        const t = bench();
        t.press(key);
        for (const ms of freezes) {
          t.state.time += ms;
          t.controls.step();
        }
        t.light();
        expect([key, freezes, t.sent]).toEqual([key, freezes, []]);
      }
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
      t.state.time += 400;
      t.controls.step();
    }
    expect(t.sent).toEqual([]);
    t.state.lit = true;
    t.controls.step();
    expect(t.sent).toEqual(['act']);
  });

  it('gel et fondu de plus de quatre secondes en tout: l’appui est oublié, main et action (JL08)', () => {
    // L'ancien cas des images de 600 ms: 2 s de gel, puis 4 x 600 ms de fondu, soit 4,4 s depuis
    // l'appui. La borne en temps réel (`veiledRealMs`) l'emporte: rien ne joue si tard.
    const t = bench();
    t.press();
    t.state.time += 2000;
    t.controls.step();
    t.state.veiled = false;
    for (let i = 0; i < 4; i++) {
      t.state.time += 600;
      t.controls.step();
    }
    t.state.lit = true;
    for (let i = 0; i < 30; i++) t.controls.step();
    expect(t.sent).toEqual([]);
  });

  it('la borne en temps réel est exacte: une milliseconde avant, l’appui joue; à la borne, il est oublié', () => {
    const limit = INPUT_TUNING.veiledRealMs ?? 0;
    expect(limit).toBeGreaterThan(0);
    for (const [age, sent] of [
      [limit - 1, ['act']],
      [limit, []],
    ] as const) {
      const t = bench();
      t.press();
      // Une seule image figée, puis la pleine lumière.
      t.state.time += age;
      t.state.veiled = false;
      t.state.lit = true;
      for (let i = 0; i < 3; i++) t.controls.step();
      expect(t.sent, `${String(age)} ms`).toEqual(sent);
    }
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

  it('garde l’ordre et le nombre des touches (JG04)', () => {
    const cases: [GameAction[], (string | number | null)[]][] = [
      [['slot-next', 'slot-next'], [1]],
      [['slot-next', 'slot-next', 'slot-next', 'slot-next', 'slot-next', 'slot-next'], [0]],
      [['stow', 'slot-2'], [1]],
      [['slot-2', 'stow'], [null]],
      [['slot-3', 'slot-next'], [3]],
      [
        ['act', 'slot-2'],
        ['act', 1],
      ],
      [
        ['slot-1', 'act', 'slot-2'],
        [0, 'act', 1],
      ],
      [
        ['slot-1', 'act', 'act'],
        [0, 'act'],
      ],
    ];
    for (const [keys, played] of cases) {
      // D'un pas à l'autre, puis toutes dans une même image figée (le journal des touches).
      const slow = bench();
      for (const key of keys) slow.press(key);
      slow.light();
      expect([keys, slow.played]).toEqual([keys, played]);
      const frozen = bench();
      frozen.journal(keys);
      frozen.light();
      expect([keys, frozen.played]).toEqual([keys, played]);
    }
  });

  it('une touche au noir puis Espace pendant le fondu: l’objet d’abord (JG03)', () => {
    const t = bench();
    t.press('slot-2');
    t.state.veiled = false;
    t.press();
    expect(t.played).toEqual([]);
    t.state.lit = true;
    t.controls.step();
    t.controls.step();
    expect(t.played).toEqual([1, 'act']);
  });

  it('l’action qui attend l’objet renonce une seconde après la lumière (JG06)', () => {
    for (const [late, played] of [
      [900, [1, 'act']],
      [1100, [1]],
    ] as const) {
      const t = bench();
      t.state.slowHand = true;
      t.press('slot-2');
      t.press();
      t.light();
      expect(t.played).toEqual([1]);
      t.dark(late);
      expect(t.played).toEqual([1]);
      t.take(1);
      t.controls.step();
      t.controls.step();
      expect([late, t.played]).toEqual([late, played]);
    }
  });

  it('sans cible à l’écran, l’objet et l’action partent ensemble, dans l’ordre', () => {
    const t = bench();
    Object.assign(t.state, { slowHand: true, target: null });
    t.press('slot-2');
    t.press();
    t.press('slot-3');
    t.light();
    expect(t.played).toEqual([1, 'act', 2]);
  });

  it('une pause ou une fenêtre quittée oublie aussi ce que le jeu n’a pas lu (JG05)', () => {
    for (const veiled of [true, false]) {
      const t = bench();
      t.state.veiled = veiled;
      t.state.lit = !veiled;
      t.controls.step();
      t.queue('act');
      t.queue('slot-1');
      t.controls.forget();
      t.controls.step();
      t.light();
      expect([veiled, t.played]).toEqual([veiled, []]);
      t.press();
      expect(t.played).toEqual(['act']);
    }
  });

  it('ce qui est tapé devant l’écran de chargement ne compte pas (JG05)', () => {
    const t = bench(newSim(content), true);
    t.queue('act');
    t.queue('slot-1');
    t.controls.step();
    t.light();
    expect(t.played).toEqual([]);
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
