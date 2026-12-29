// Les appuis dans l'ordre et à leur heure, même quand l'image se fige (JG04).
import { expect, it } from 'vitest';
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
    target,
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

it('chaque action suivie a sa place dans la file', () => {
  for (const action of JOURNAL_ACTIONS) expect(handKeyOf(action), action).not.toBeNull();
  expect(handKeyOf('up')).toBeNull();
});
