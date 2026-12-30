/**
 * Pendant que l'image est au noir (ouverture d'une partie, départ, arrivée), l'interface attend:
 * aucune réplique ne s'écrit sur du noir. Passé un instant, un mot dit ce qui se passe.
 */
import type { GameView } from '../session';
import { rideOf } from '../simulation/tramway/places';
import { el, setText } from './dom';
import { VEIL_SETTINGS } from './reglages-voile';
import type * as Dark from './tramway/noir';
import { createSpokenZone } from './zone-dite';

const TEXT = 'On prépare le décor...';

export interface Veil {
  /**
   * À chaque image; vrai tant que l'interface doit attendre. `rideFailed`: le moteur n'a pas pu lire
   * de quoi montrer le tram. Sans cela, un long noir à bord n'est qu'une reprise lente.
   */
  frame(veiled: boolean, dt: number, view?: GameView, rideFailed?: boolean): boolean;
}

export function createVeil(
  root: HTMLElement,
  read: () => Promise<Pick<typeof Dark, 'darkText'>> = () => import('./tramway/noir'),
): Veil {
  const sign = el('div', { class: 'lpl-voile', 'aria-hidden': 'true', text: TEXT });
  const layer = el('div', { class: 'lpl-ui' }, [sign]);
  layer.hidden = true;
  const said = createSpokenZone('voile-dit');
  root.append(said.node, layer);
  let since = 0;
  /** Prochaine demande de ce que dit le noir du tram (s de noir). */
  let askAt = VEIL_SETTINGS.rideAfter;
  let dark: Pick<typeof Dark, 'darkText'> | null = null;

  /** Le voyageur au noir apprend que son voyage continue, et où il finit. */
  function rideText(view: GameView): string | null {
    const world = view.world();
    const me = view.localIndex() ?? 0;
    if (world === null || rideOf(world.places[world.common.place], me) === null) return null;
    if (dark === null && since >= askAt) {
      askAt = since + VEIL_SETTINGS.rideRetry;
      read().then(
        (lot) => {
          dark = lot;
        },
        () => undefined,
      );
    }
    return dark?.darkText(view.content, world, me) ?? null;
  }

  return {
    frame(veiled, dt, view, rideFailed = false) {
      since = veiled ? since + dt : 0;
      if (!veiled) askAt = VEIL_SETTINGS.rideAfter;
      layer.hidden = since < VEIL_SETTINGS.sayAfter;
      const lost = rideFailed && since >= VEIL_SETTINGS.rideAfter;
      const late = view !== undefined && lost ? rideText(view) : null;
      setText(sign, late ?? TEXT);
      said.say(layer.hidden ? '' : (late ?? TEXT));
      return veiled;
    },
  };
}
