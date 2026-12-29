/**
 * Les appuis de la barre et de l'action, dans l'ordre et à leur heure. Le SDK dit seulement si une
 * action a été enfoncée depuis le pas précédent: quand l'image se fige (un lieu qui charge), tout ce
 * qui a été tapé pendant le gel lui arrive en un seul pas, sans ordre ni nombre. La retenue des
 * touches données au noir (`retenue-au-noir.ts`) lit donc ce journal.
 */
import { type Input, isTypingTarget } from '@duo/sdk';
import type { GameAction } from '../actions';

export interface Press {
  readonly action: GameAction;
  /** Heure de l'appui (ms, `performance.now()`), pas celle où le jeu l'a lu. */
  readonly at: number;
}

export interface PressJournal {
  /** Les appuis depuis la dernière lecture. */
  take(): readonly Press[];
}

/** Les actions suivies: l'action et la barre. */
export const JOURNAL_ACTIONS: readonly GameAction[] = [
  'act',
  'slot-1',
  'slot-2',
  'slot-3',
  'slot-4',
  'slot-5',
  'slot-next',
  'stow',
];

export function createPressJournal(
  input: Pick<Input<GameAction>, 'keysOf'>,
  {
    target = window,
    passing = () => false,
  }: {
    readonly target?: Pick<EventTarget, 'addEventListener'>;
    /**
     * La vue change sous le joueur (porte, nuit): l'action tapée là visait ce qu'il voyait avant.
     * Rejouée à la lumière, elle ferait ressortir par la porte d'en face, ou se recoucher.
     */
    readonly passing?: () => boolean;
  } = {},
): PressJournal {
  let presses: Press[] = [];
  target.addEventListener(
    'keydown',
    (event) => {
      const { code, repeat, timeStamp } = event as KeyboardEvent;
      // Même filtre que le SDK: ce qu'on écrit dans une note ne joue pas.
      if (repeat || isTypingTarget(event)) return;
      for (const action of JOURNAL_ACTIONS)
        if (input.keysOf(action).includes(code) && !(action === 'act' && passing()))
          presses.push({ action, at: timeStamp });
    },
    { capture: true },
  );
  return {
    take() {
      const taken = presses;
      presses = [];
      return taken;
    },
  };
}
