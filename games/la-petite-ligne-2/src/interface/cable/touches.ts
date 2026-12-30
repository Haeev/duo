/**
 * Un seul clavier pour deux: une seule fenêtre a le clavier à la fois, donc chacune lit les touches
 * des deux joueurs. Le clic gauche maintenu vaut « maintenir » pour le joueur de la fenêtre.
 */
import type { CableInput, Seat } from '../../simulation/cable/moteur';

interface Keys {
  readonly left: string;
  readonly right: string;
  readonly hold: string;
  readonly pull: string;
}
/** Codes physiques: sur un clavier AZERTY, `KeyA` est la touche Q. */
export const KEYS: readonly [Keys, Keys] = [
  { left: 'KeyA', right: 'KeyD', hold: 'KeyE', pull: 'Space' },
  { left: 'ArrowLeft', right: 'ArrowRight', hold: 'ArrowUp', pull: 'Enter' },
];
const NAMES: Readonly<Record<string, string>> = {
  KeyA: 'Q',
  KeyD: 'D',
  KeyE: 'E',
  Space: 'Espace',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  Enter: 'Entrée',
};

interface LayoutNavigator {
  readonly keyboard?: { getLayoutMap(): Promise<ReadonlyMap<string, string>> };
}

/** Le nom des touches selon la disposition réelle; à défaut, celui d'un clavier AZERTY. */
export async function keyNames(): Promise<(code: string) => string> {
  // `navigator.keyboard` n'existe que dans Chromium et manque aux types du DOM.
  const layout = await (navigator as LayoutNavigator).keyboard
    ?.getLayoutMap()
    .catch(() => undefined);
  return (code) => layout?.get(code)?.toUpperCase() ?? NAMES[code] ?? code;
}

export interface Hands {
  /** Les touches des deux joueurs depuis la dernière lecture. */
  read(): readonly [CableInput, CableInput];
}

export function listenHands(target: Window, seat: Seat): Hands {
  const down = new Set<string>();
  /** Un appui bref entre deux lectures compte quand même. */
  const tapped = new Set<string>();
  const used = new Set(KEYS.flatMap((keys) => Object.values(keys) as string[]));
  target.addEventListener('keydown', (event) => {
    // Sur la page d'accueil, Entrée et Espace gardent leur rôle sur les boutons.
    if (!used.has(event.code) || event.target instanceof HTMLButtonElement) return;
    event.preventDefault();
    if (!event.repeat) tapped.add(event.code);
    down.add(event.code);
  });
  target.addEventListener('keyup', (event) => down.delete(event.code));
  target.addEventListener('mousedown', (event) => {
    if (event.button === 0) down.add('souris');
  });
  target.addEventListener('mouseup', (event) => {
    if (event.button === 0) down.delete('souris');
  });
  target.addEventListener('blur', () => {
    down.clear();
  });
  const one = (which: Seat): CableInput => {
    const keys = KEYS[which];
    const left = down.has(keys.left);
    return {
      move: left === down.has(keys.right) ? 0 : left ? -1 : 1,
      hold: down.has(keys.hold) || (which === seat && down.has('souris')),
      pull: down.has(keys.pull) || tapped.has(keys.pull),
    };
  };
  return {
    read() {
      const inputs = [one(0), one(1)] as const;
      tapped.clear();
      return inputs;
    },
  };
}
