// Les appuis dans l'ordre et à leur heure, même quand l'image se fige (JG04).
import { afterEach, expect, it, vi } from 'vitest';
import type { GameAction } from '../src/actions';
import { createPressJournal, JOURNAL_ACTIONS } from '../src/entrees/journal-des-touches';
import { handKeyOf } from '../src/entrees/retenue-au-noir';

const KEYS: Partial<Record<GameAction, string[]>> = {
  act: ['Space'],
  'slot-2': ['Digit2'],
  'slot-next': ['Tab'],
};

it('garde chaque appui, dans l’ordre, à l’heure du clavier; ni répétition, ni autre touche', () => {
  const target = new EventTarget();
  const journal = createPressJournal(
    { keysOf: (action: GameAction) => KEYS[action] ?? [] },
    { target },
  );
  const down = (code: string, at: number, repeat = false): void => {
    const event = Object.assign(new Event('keydown'), { code, repeat });
    Object.defineProperty(event, 'timeStamp', { value: at });
    target.dispatchEvent(event);
  };
  down('Tab', 10);
  down('Tab', 20);
  down('Tab', 25, true);
  down('KeyC', 30);
  down('Space', 40);
  down('Digit2', 50);
  expect(journal.take()).toEqual([
    { action: 'slot-next', at: 10 },
    { action: 'slot-next', at: 20 },
    { action: 'act', at: 40 },
    { action: 'slot-2', at: 50 },
  ]);
  expect(journal.take()).toEqual([]);
});

it('l’action tapée pendant le fondu d’une porte visait la vue d’avant: elle ne compte pas (JK03)', () => {
  const target = new EventTarget();
  let passing = false;
  const journal = createPressJournal(
    { keysOf: (action: GameAction) => KEYS[action] ?? [] },
    { target, passing: () => passing },
  );
  const down = (code: string): void => {
    target.dispatchEvent(Object.assign(new Event('keydown'), { code, repeat: false }));
  };
  down('Space');
  passing = true;
  down('Space');
  down('Digit2');
  passing = false;
  // La barre, elle, ne vise rien: la touche est gardée.
  expect(journal.take().map((press) => press.action)).toEqual(['act', 'slot-2']);
});

it('chaque action suivie a sa place dans la file', () => {
  for (const action of JOURNAL_ACTIONS) expect(handKeyOf(action), action).not.toBeNull();
  expect(handKeyOf('up')).toBeNull();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

it('un champ de saisie garde ses touches: une note écrite au noir ne joue rien', () => {
  class Element extends EventTarget {
    isContentEditable = false;
  }
  class Field extends Element {}
  class Note extends Element {}
  vi.stubGlobal('HTMLElement', Element);
  vi.stubGlobal('HTMLInputElement', Field);
  vi.stubGlobal('HTMLTextAreaElement', Note);
  const target = new EventTarget();
  const journal = createPressJournal(
    { keysOf: (action: GameAction) => KEYS[action] ?? [] },
    { target },
  );
  const typed = (from: EventTarget): void => {
    const event = Object.assign(new Event('keydown'), { code: 'Space', repeat: false });
    // La cible est l'élément qui a le focus; l'écouteur, lui, est sur la fenêtre.
    Object.defineProperty(event, 'target', { value: from });
    target.dispatchEvent(event);
  };
  const free = new Element();
  free.isContentEditable = true;
  for (const from of [new Field(), new Note(), free]) typed(from);
  expect(journal.take()).toEqual([]);
  typed(new Element());
  expect(journal.take()).toHaveLength(1);
});
