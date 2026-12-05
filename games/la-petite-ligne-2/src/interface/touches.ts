import manifest from '../../duo-game.json';
import type { GameAction } from '../actions';

/** Touches d'une action du manifeste (`duo.input.keysOf`), ou celles du manifeste livré. */
export type KeysOf = (action: GameAction) => readonly string[];

const DECLARED = new Map<string, readonly string[]>(manifest.actions.map((a) => [a.id, a.keys]));

/** Touches du manifeste livré: repli quand le SDK n'en donne pas (démos, tests). */
export const manifestKeys: KeysOf = (action) => DECLARED.get(action) ?? [];

/** Lecture des touches d'un écran: l'action d'un appui et le libellé de sa touche. */
export interface KeyReader {
  keysOf: KeysOf;
  /** Vrai si `code` est l'une des touches de l'action. */
  is(action: GameAction, code: string): boolean;
  /** Libellé (selon la disposition réelle) de la première touche de l'action. */
  label(action: GameAction): string;
}

/**
 * Touches réaffectées pour les démonstrations et les tests: `act:KeyJ,back:KeyK`. Les actions
 * non citées gardent la touche du manifeste.
 */
export function remapKeys(spec: string | null): KeysOf {
  const moved = new Map<string, string>();
  for (const part of (spec ?? '').split(',')) {
    const [action, code] = part.split(':');
    if (action !== undefined && code !== undefined && code !== '') moved.set(action, code);
  }
  return (action) => {
    const code = moved.get(action);
    return code === undefined ? manifestKeys(action) : [code];
  };
}

export function createKeyReader(
  keysOf: KeysOf | undefined,
  keyLabel: (code: string) => string,
): KeyReader {
  const read = keysOf ?? manifestKeys;
  return {
    keysOf: read,
    is: (action, code) => read(action).includes(code),
    label: (action) => keyLabel(read(action)[0] ?? ''),
  };
}
