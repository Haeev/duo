/**
 * Zone d'annonce pour un lecteur d'écran: toujours présente, invisible à l'œil, on n'en change que le
 * texte. Un message écrit dans un cadre caché puis montré pourrait ne jamais se dire. Le cadre visible
 * porte `aria-hidden`, sinon le message se dirait deux fois.
 */
import { el, setText } from './dom';

/** Une phrase dite se ferme par un point. */
export const closed = (text: string): string => (/[.!?…»]$/u.test(text) ? text : `${text}.`);

export interface SpokenZone {
  readonly node: HTMLElement;
  /** Le message à dire; `''`: plus rien. Le même texte ne se redit pas. */
  say(text: string): void;
}

export function createSpokenZone(className: string): SpokenZone {
  const node = el('div', { class: `${className} sr-only`, role: 'status', 'aria-live': 'polite' });
  return {
    node,
    say(text) {
      setText(node, text);
    },
  };
}
