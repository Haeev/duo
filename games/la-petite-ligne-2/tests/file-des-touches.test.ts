// La file des touches données au noir, constat par constat (relecture du lot J: JK01, JK02, JK04 à
// JK06, JG04, KK04). Une action ne part jamais avec un autre objet, sur une autre cible, ni pour un
// plat qu'aucune bulle n'a proposé; et rien de ce qu'on tape ne se perd en silence.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GameAction } from '../src/actions';
import { createControls } from '../src/entrees/commandes';
import type { Press } from '../src/entrees/journal-des-touches';
import type { GameView } from '../src/session';
import { gameContent, newSim } from './aides';

const content = gameContent();
const TOOL = Object.values(content.items).find((item) => item.tool !== null)?.id ?? '';

function bench() {
  const sim = newSim(content);
  const me = sim.world.players[0];
  me.selected = 0;
  const played: (string | number | null)[] = [];
  let journal: Press[] = [];
  const pressed = new Set<string>();
  const state = {
    veiled: true,
    lit: false,
    time: 0,
    slowHand: false,
    target: 'pommier' as string | null,
  };
  const view = {
    content,
    world: () => sim.world,
    localIndex: () => 0,
    aim: () => null,
    send: (intent: { type: string; slot?: number | null }) => {
      played.push(intent.type === 'select_slot' ? (intent.slot ?? null) : intent.type);
      if (intent.type === 'select_slot' && !state.slowHand) me.selected = intent.slot ?? null;
    },
  } as unknown as GameView;
  const controls = createControls({
    input: {
      isDown: () => false,
      wasPressed: (action: GameAction) => pressed.delete(action),
      pointer: { right: false, movementX: 0, wheel: 0 },
    } as never,
    view,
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
  /** Avance du temps, image par image. */
  const pass = (ms: number): void => {
    for (let t = 0; t < ms; t += 50) {
      state.time += 50;
      controls.step();
    }
  };
  controls.step();
  return {
    me,
    played,
    state,
    pass,
    /** Toutes ces touches dans la même image. */
    press(...actions: GameAction[]): void {
      for (const action of actions) {
        pressed.add(action);
        journal.push({ action, at: state.time });
      }
      controls.step();
    },
    fade(): void {
      state.veiled = false;
      controls.step();
    },
    light(): void {
      state.veiled = false;
      state.lit = true;
      controls.step();
    },
  };
}

describe('l’objet de l’action', () => {
  it('JK01: la touche de l’objet est trop vieille: l’action est oubliée avec elle', () => {
    for (const target of ['pommier', null]) {
      const t = bench();
      t.state.target = target;
      t.press('slot-2');
      t.pass(800);
      t.press('act');
      t.pass(300);
      t.light();
      t.pass(200);
      expect([target, t.played]).toEqual([target, []]);
    }
  });

  it('JK01: une touche plus récente dit l’objet: l’action part', () => {
    const t = bench();
    t.press('slot-2');
    t.pass(800);
    t.press('slot-3', 'act');
    t.pass(300);
    t.light();
    t.pass(100);
    expect(t.played).toEqual([2, 'act']);
    // « La suivante » dépend de la touche d'avant, trop vieille: on ne sait plus laquelle.
    const next = bench();
    next.press('slot-2');
    next.pass(800);
    next.press('slot-next', 'act');
    next.pass(300);
    next.light();
    next.pass(100);
    expect(next.played).not.toContain('act');
  });

  it('JK02: la cible a changé quand l’objet arrive: l’action renonce', () => {
    for (const [now, played] of [
      ['pommier', [1, 'act']],
      ['four', [1]],
      [null, [1]],
    ] as const) {
      const t = bench();
      t.state.slowHand = true;
      t.press('slot-2', 'act');
      t.light();
      t.pass(200);
      t.state.target = now;
      t.me.selected = 1;
      t.pass(100);
      expect([now, t.played]).toEqual([now, played]);
    }
  });

  it('KK04: au noir, un plat en main ne se mange pas sans bulle vue, sauf choisi juste avant', () => {
    const t = bench();
    t.state.target = null;
    t.press('act');
    t.light();
    t.pass(100);
    expect(t.played).toEqual([]);
    // En pleine lumière, la bulle « Manger » est là: Espace mange.
    t.press('act');
    expect(t.played).toEqual(['act']);
    const chosen = bench();
    chosen.state.target = null;
    chosen.press('slot-1', 'act');
    chosen.light();
    chosen.pass(100);
    expect(chosen.played.at(-1)).toBe('act');
  });
});

describe('rien ne se perd en silence', () => {
  it('JK04: la suivante au noir, puis pendant le fondu: deux cases', () => {
    const t = bench();
    t.press('slot-next');
    t.fade();
    t.press('slot-next');
    t.light();
    expect(t.played).toEqual([2]);
  });

  it('JG03: une touche lue au premier pas de pleine lumière complète celles du noir', () => {
    const t = bench();
    t.press('slot-2');
    t.state.veiled = false;
    t.state.lit = true;
    t.press('act');
    t.pass(100);
    expect(t.played).toEqual([1, 'act']);
  });

  it('JK06: pendant que l’action attend son objet, un second Espace ou la barre ne l’efface pas', () => {
    for (const [key, played] of [
      ['act', [1, 'act']],
      ['slot-3', [1, 'act', 2]],
      ['stow', [1, 'act', null]],
      ['slot-next', [1, 'act', 2]],
    ] as const) {
      const t = bench();
      t.state.slowHand = true;
      t.press('slot-2', 'act');
      t.light();
      expect(t.played).toEqual([1]);
      t.press(key);
      t.pass(100);
      expect([key, t.played]).toEqual([key, [1]]);
      t.me.selected = 1;
      t.pass(200);
      expect([key, t.played]).toEqual([key, played]);
    }
  });
});

describe('l’ordre, partout', () => {
  it('JK05: en pleine lumière, une image figée garde l’ordre des touches', () => {
    for (const [keys, played] of [
      [['stow', 'slot-2'], [1]],
      [['slot-2', 'stow'], [null]],
      [
        ['slot-2', 'act'],
        [1, 'act'],
      ],
      [
        ['act', 'slot-2'],
        ['act', 1],
      ],
    ] as const) {
      for (const target of ['pommier', null]) {
        const t = bench();
        t.light();
        t.state.target = target;
        t.press(...keys);
        t.pass(100);
        expect([keys, target, t.played]).toEqual([keys, target, played]);
      }
    }
  });

  it('JG04: « Espace puis 2 », hache en main: l’objet 2 attend la fin du coup', () => {
    const t = bench();
    t.me.toolbar[0] = { item: TOOL, count: 1 };
    t.press('act', 'slot-2');
    t.light();
    expect(t.played).toEqual(['act']);
    t.me.gesture = { clip: 'chop', target: 'pommier', until: 1e6 } as never;
    t.pass(1500);
    expect(t.played, 'le coup se finit avec la hache').toEqual(['act']);
    t.me.gesture = null;
    t.pass(50);
    expect(t.played).toEqual(['act', 1]);
  });

  it('JG04: une touche neuve pendant le coup l’emporte sur celle qui attendait', () => {
    const t = bench();
    t.me.toolbar[0] = { item: TOOL, count: 1 };
    t.press('act', 'slot-2');
    t.light();
    t.me.gesture = { clip: 'chop', target: 'pommier', until: 1e6 } as never;
    t.press('slot-3');
    t.me.gesture = null;
    t.pass(100);
    expect(t.played).toEqual(['act', 2]);
  });
});

it('JG04: le journal des touches est branché dans le jeu', () => {
  // Le champ est facultatif: sans cette ligne, l'ordre se perdrait sans qu'un type ni une partie
  // d'essai ne le disent.
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const call = /createControls\(\{([\s\S]*?)\n\}\);/.exec(main)?.[1] ?? '';
  expect(call).toMatch(/^\s*journal: createPressJournal\(duo\.input,/m);
});

it('JK03: le jeu dit au journal quand une porte ou la nuit change la vue', () => {
  // Facultatif aussi: sans lui, une action tapée dans le fondu se rejouerait à la lumière.
  const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
  const call = /createPressJournal\(([\s\S]*?)\),\n/.exec(main)?.[1] ?? '';
  expect(call).toMatch(/passing: \(\) => renderer\?\.passing\(\) \?\? false/);
  expect(main).toMatch(/veiled: \(\) => renderer\?\.blind\(\) \?\? false/);
});
