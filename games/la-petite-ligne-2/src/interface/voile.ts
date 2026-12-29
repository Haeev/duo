/**
 * Pendant que l'image est au noir (ouverture d'une partie, départ, arrivée), l'interface attend:
 * aucune réplique ne s'écrit sur du noir. Passé un instant, un mot dit ce qui se passe.
 */
import { el } from './dom';
import { createSpokenZone } from './zone-dite';

/** Au-delà (s), on le dit: les coupures ordinaires sont plus courtes. */
const SAY_AFTER_SECONDS = 1;
const TEXT = 'On prépare le décor...';

export interface Veil {
  /** À chaque image; vrai tant que l'interface doit attendre. */
  frame(veiled: boolean, dt: number): boolean;
}

export function createVeil(root: HTMLElement): Veil {
  const layer = el('div', { class: 'lpl-ui' }, [
    el('div', { class: 'lpl-voile', 'aria-hidden': 'true', text: TEXT }),
  ]);
  layer.hidden = true;
  const said = createSpokenZone('voile-dit');
  root.append(said.node, layer);
  let since = 0;
  return {
    frame(veiled, dt) {
      since = veiled ? since + dt : 0;
      layer.hidden = since < SAY_AFTER_SECONDS;
      said.say(layer.hidden ? '' : TEXT);
      return veiled;
    },
  };
}
