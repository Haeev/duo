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
import { HISTOIRE_SETTINGS } from './reglages';

export function createSceneOverlay(
  options: SceneOverlayOptions,
  lot: ScreensLot = screensLot,
): SceneOverlay {
  let overlay: SceneOverlay | null = null;
  /** Le dernier habitant à qui ce joueur parlait, et quand (ms). */
  let talked: { readonly villager: string; readonly at: number } | null = null;
  const early: (readonly [event: GameEvent, me: PlayerIndex, masked: boolean])[] = [];

  return {
    frame(world, me, now) {
      suggestFocus(sceneView(world, options.content, me)?.camera ?? null);
      const { talk } = world.players[me];
      if (talk !== null) talked = { villager: talk.villager, at: now };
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
        for (const [event, who, masked] of early.splice(0))
          overlay.onEvent(event, who, now, masked);
    },
    onEvent(event, me, now) {
      // Un congé ne passe pas par-dessus un écran ouvert, sauf celui de la conversation qu'il ferme:
      // il se lira quand l'écran se ferme. Celui de l'autre ne regarde pas ce joueur.
      const farewell = event.type === 'talk_ended' && event.farewell !== undefined;
      if (farewell && event.player !== me) return;
      const masked =
        farewell &&
        options.busy() &&
        !(talked?.villager === event.villager && now - talked.at < HISTOIRE_SETTINGS.ownTalkMs);
      if (overlay !== null) overlay.onEvent(event, me, now, masked);
      else if (
        event.type === 'scene_gesture' ||
        (event.type === 'scene_ended' && event.missed) ||
        farewell
      )
        early.push([event, me, masked]);
    },
    active: () => overlay?.active() ?? false,
    dispose() {
      suggestFocus(null);
      overlay?.dispose();
    },
  };
}
