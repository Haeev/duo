/**
 * Les fiches s'écrivent sans espace devant les deux-points, et avec une espace simple devant
 * « ; ! ? ». À l'écran, c'est une espace insécable partout: la ligne ne commence jamais par un signe.
 */
export function spaced(text: string): string {
  return text.replace(/([^\s]) ?([:;!?])(?=\s|$)/g, '$1\u00a0$2');
}
