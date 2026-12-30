/**
 * Cet événement vient-il d'un champ de saisie (prénom, note du carnet) ? Il garde ses touches: les
 * entrées du SDK les écartent, et un jeu qui écoute le clavier lui-même doit faire pareil.
 */
export function isTypingTarget(event: Event): boolean {
  // Sans DOM (tests dans Node), aucun champ.
  if (typeof HTMLElement === 'undefined') return false;
  const el = event.target;
  return (
    el instanceof HTMLInputElement ||
    el instanceof HTMLTextAreaElement ||
    (el instanceof HTMLElement && el.isContentEditable)
  );
}
