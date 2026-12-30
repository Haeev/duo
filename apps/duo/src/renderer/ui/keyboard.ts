// Clavier de l'interface (UX 0.5, ADR 0012 point 6): Échap ferme la couche du
// dessus; anti-double-appui de 300 ms après un changement d'écran; une touche
// maintenue n'active jamais un bouton; focus par défaut de chaque écran.
import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

const GUARD_MS = 300;
let guardUntil = 0;
const escapeStack: { current: () => void }[] = [];

/** À appeler quand l'écran change: Entrée et Espace sont ignorés 300 ms. */
export function markScreenChange(): void {
  guardUntil = performance.now() + GUARD_MS;
}

function isActivationKey(event: KeyboardEvent): boolean {
  return event.key === 'Enter' || event.key === ' ';
}

export function installKeyboardGuards(): void {
  window.addEventListener(
    'keydown',
    (event) => {
      if (isActivationKey(event) && (event.repeat || performance.now() < guardUntil)) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key === 'Escape' && !event.repeat) {
        const top = escapeStack.at(-1);
        if (top !== undefined) {
          event.preventDefault();
          top.current();
        }
      }
    },
    true,
  );
  window.addEventListener(
    'keyup',
    (event) => {
      // Espace active un bouton au relâchement: même garde.
      if (event.key === ' ' && performance.now() < guardUntil) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );
}

/** Échap pour cette couche, tant qu'elle est affichée (la dernière montée l'emporte). */
export function useEscape(handler: (() => void) | null): void {
  const ref = useRef<() => void>(() => undefined);
  ref.current = handler ?? (() => undefined);
  const enabled = handler !== null;
  useEffect(() => {
    if (!enabled) return undefined;
    const entry = {
      current: () => {
        ref.current();
      },
    };
    escapeStack.push(entry);
    return () => {
      const index = escapeStack.indexOf(entry);
      if (index !== -1) escapeStack.splice(index, 1);
    };
  }, [enabled]);
}

/** Focus par défaut d'un écran ou d'une fenêtre, et garde contre le double appui. */
export function useInitialFocus<T extends HTMLElement>(key: unknown = null): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    markScreenChange();
    ref.current?.focus();
  }, [key]);
  return ref;
}

/** Retiré de l'écran, ou grisé: le joueur ne l'a pas quitté. */
const isGone = (element: HTMLElement): boolean =>
  !element.isConnected || element.matches(':disabled');

/**
 * Un bouton de `zone` disparaît alors qu'il avait le focus: `target` dit où celui-ci va, dès que l'endroit
 * peut le prendre. Quitté par le joueur (clic ailleurs, Tab), rien ne le ramène. `card`: `data-carte` du
 * bouton disparu.
 */
export function useFocusKeeper(
  zone: () => HTMLElement | null,
  target: (card: string | null) => HTMLElement | null,
): void {
  const last = useRef<{ readonly element: HTMLElement; readonly card: string | null } | null>(null);
  /** Perdu, et pas encore rendu: l'élément peut revenir (grisé puis réactivé), sans son focus. */
  const lost = useRef(false);
  const inside = useRef(zone);
  inside.current = zone;
  useEffect(() => {
    const follow = (element: EventTarget | null): void => {
      lost.current = false;
      const known = element instanceof HTMLElement && inside.current()?.contains(element) === true;
      last.current = known
        ? { element, card: element.closest<HTMLElement>('[data-carte]')?.dataset.carte ?? null }
        : null;
    };
    const onFocus = (event: FocusEvent): void => {
      follow(event.target);
    };
    // Donné à l'ouverture de l'écran, avant cette écoute.
    follow(document.activeElement);
    let pressing = false;
    const onBlur = (): void => {
      // Un clic ailleurs: le joueur s'en va, même si le bouton se grise au même instant.
      if (pressing) {
        last.current = null;
        return;
      }
      // Le retrait se lit une fois fait: sur le moment, l'élément est parfois encore là.
      setTimeout(() => {
        if (document.activeElement !== document.body) return;
        if (last.current === null || lost.current) return;
        if (isGone(last.current.element)) lost.current = true;
        else last.current = null;
      }, 0);
    };
    const onPress = (): void => {
      pressing = true;
      if (document.activeElement === document.body) last.current = null;
    };
    const onRelease = (): void => {
      pressing = false;
    };
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    document.addEventListener('pointerdown', onPress);
    document.addEventListener('pointerup', onRelease);
    document.addEventListener('pointercancel', onRelease);
    return () => {
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', onBlur);
      document.removeEventListener('pointerdown', onPress);
      document.removeEventListener('pointerup', onRelease);
      document.removeEventListener('pointercancel', onRelease);
    };
  }, []);
  useEffect(() => {
    if (last.current === null || document.activeElement !== document.body) return;
    lost.current ||= isGone(last.current.element);
    if (lost.current) target(last.current.card)?.focus();
  });
}

/** Un bandeau (`open`) se ferme: le focus revient où il était, ou à l'élément principal de l'écran. */
export function useFocusReturn(open: boolean): void {
  useEffect(() => {
    if (!open) return undefined;
    const before = document.activeElement;
    return () => {
      // Une fois le bandeau retiré, et si rien d'autre n'a pris le focus (un écran neuf, le joueur).
      setTimeout(() => {
        if (document.activeElement !== document.body) return;
        const usable =
          before instanceof HTMLElement && before !== document.body && !isGone(before)
            ? before
            : document.querySelector<HTMLElement>(
                'main .bouton-principal:not(:disabled), main .vignette:not(:disabled), main button:not(:disabled)',
              );
        usable?.focus();
      }, 0);
    };
  }, [open]);
}

/** Garde le focus dans une fenêtre de confirmation (Tab boucle) et le rend à la fermeture. */
export function useFocusTrap(container: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Tab' || container.current === null) return;
      const focusable = Array.from(
        container.current.querySelectorAll<HTMLElement>(
          // Une liste qui défile (historique, notes) se parcourt aux flèches, une fois atteinte.
          'button:not([disabled]), input:not([disabled]), [tabindex="0"]',
        ),
      );
      const first = focusable.at(0);
      const last = focusable.at(-1);
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (previous?.isConnected === true) previous.focus();
    };
  }, [container]);
}

/** Disposition réelle du clavier, pour les libellés des touches (AZERTY). */
export async function readKeyboardLayout(): Promise<ReadonlyMap<string, string> | null> {
  const keyboard = (
    navigator as Navigator & {
      keyboard?: { getLayoutMap?: () => Promise<ReadonlyMap<string, string>> };
    }
  ).keyboard;
  if (keyboard?.getLayoutMap === undefined) return null;
  try {
    return await keyboard.getLayoutMap();
  } catch {
    return null;
  }
}
