/**
 * Les consignes des scènes (`consignes.ts`) sont dans un lot à part (`charge.ts`): il se charge dès
 * qu'une scène commence, avant son premier geste. La caméra, elle, suit la scène sans l'attendre.
 * Les événements reçus d'ici là attendent et sont rejoués.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { suggestFocus } from '../../rendu/regard';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { sceneView } from '../../simulation/scenes/lecture';
import { screensLot, type ScreensLot } from './charge';
import type { SceneOverlay, SceneOverlayOptions } from './consignes';
import { sceneCardModel } from './modele';

export function createSceneOverlay(
  options: SceneOverlayOptions,
  lot: ScreensLot = screensLot,
): SceneOverlay {
  let overlay: SceneOverlay | null = null;
  const early: (readonly [event: GameEvent, me: PlayerIndex])[] = [];

  return {
    frame(world, me, now) {
      suggestFocus(sceneView(world, options.content, me)?.camera ?? null);
      if (overlay === null) {
        if ((world.common.story?.scene ?? null) === null && early.length === 0) return;
        lot.load();
        overlay =
          lot
            .get()
            ?.createSceneCards(options, (w, player) =>
              sceneCardModel(w, options.content, player),
            ) ?? null;
      }
      overlay?.frame(world, me, now);
      if (overlay !== null)
        for (const [event, who] of early.splice(0)) overlay.onEvent(event, who, now);
    },
    onEvent(event, me, now) {
      if (overlay !== null) overlay.onEvent(event, me, now);
      else if (
        event.type === 'scene_gesture' ||
        (event.type === 'scene_ended' && event.missed) ||
        (event.type === 'talk_ended' && event.farewell)
      )
        early.push([event, me]);
    },
    active: () => overlay?.active() ?? false,
    dispose() {
      suggestFocus(null);
      overlay?.dispose();
    },
  };
}
