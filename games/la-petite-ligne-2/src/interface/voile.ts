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
/** Une touche tapée au noir partira à la lumière; celle que la règle oublierait n'a pas cette ligne. */
const KEPT = 'C’est noté\u00a0: dès que l’image revient.';

/** Ce que le jeu sait de ce noir. */
export interface DarkFacts {
  /**
   * Le moteur n'a pas pu lire de quoi montrer le tram. Sans cela, un long noir à bord n'est qu'une
   * reprise lente.
   */
  readonly rideFailed?: boolean;
  /** Une touche retenue partira à la lumière (`Controls.kept`). */
  readonly kept?: boolean;
}

export interface Veil {
  /** À chaque image; vrai tant que l'interface doit attendre. */
  frame(veiled: boolean, dt: number, view?: GameView, known?: DarkFacts): boolean;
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
    frame(veiled, dt, view, { rideFailed = false, kept = false } = {}) {
      since = veiled ? since + dt : 0;
      if (!veiled) askAt = VEIL_SETTINGS.rideAfter;
      layer.hidden = since < VEIL_SETTINGS.sayAfter;
      const lost = rideFailed && since >= VEIL_SETTINGS.rideAfter;
      const late = view !== undefined && lost ? rideText(view) : null;
      const text = `${late ?? TEXT}${kept ? `\n${KEPT}` : ''}`;
      setText(sign, text);
      said.say(layer.hidden ? '' : text);
      return veiled;
    },
  };
}
