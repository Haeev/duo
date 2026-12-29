/**
 * Le clavier part ailleurs pendant qu'une touche est tenue: sa levée n'arrivera jamais. Deux façons:
 * la fenêtre est quittée (Alt+Tab), ou un champ de saisie prend les touches dans la même page (le
 * carnet de séance de Duo, Ctrl+N), sans que la fenêtre le dise.
 */
type EventTargetLike = Pick<Window, 'addEventListener' | 'removeEventListener'>;

/** Les événements qui peuvent dire que le clavier part. */
export const LOSS_EVENTS = ['blur', 'focusin'] as const;

function takesTyping(node: unknown): boolean {
  return (
    node instanceof HTMLElement &&
    (/^(input|textarea)$/i.test(node.tagName) || node.isContentEditable)
  );
}

/** Cet événement (`LOSS_EVENTS`) retire-t-il le clavier au jeu ? */
export function losesKeys(event: Event): boolean {
  return event.type === 'blur' || (event.type === 'focusin' && takesTyping(event.target));
}

export interface KeyWatch {
  /** Le clavier est parti et n'est pas revenu: rien de ce qui se note ne doit avancer. */
  away(): boolean;
  dispose(): void;
}

/** Appelle `onLost` à chaque départ du clavier: les touches tenues se lâchent, sans pénalité. */
export function watchKeys(target: EventTargetLike, onLost: () => void): KeyWatch {
  let away = false;
  const heard = (event: Event): void => {
    if (!losesKeys(event)) return;
    away = true;
    onLost();
  };
  for (const type of LOSS_EVENTS) target.addEventListener(type, heard);
  return {
    away() {
      // Un champ retiré de la page ne prévient pas toujours: on regarde où en est le clavier.
      if (away && document.hasFocus() && !takesTyping(document.activeElement)) away = false;
      return away;
    },
    dispose() {
      for (const type of LOSS_EVENTS) target.removeEventListener(type, heard);
    },
  };
}
