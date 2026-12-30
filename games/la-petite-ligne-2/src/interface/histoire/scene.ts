/**
 * Les consignes des scènes (`consignes.ts`) sont dans un lot à part (`charge.ts`): il se charge dès
 * qu'une scène commence, avant son premier geste, ou qu'une fête s'ouvre: son ouverture manquée doit
 * se dire. La caméra, elle, suit la scène sans l'attendre.
 * Les événements reçus d'ici là attendent et sont rejoués.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import { suggestFocus } from '../../rendu/regard';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { feastBegun } from '../../simulation/quetes/lecture';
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

  /** Une fête a-t-elle commencé ici aujourd'hui ? Relu quand la minute de jeu change. */
  let looked = { minute: -1, here: false };
  function feastHere(world: ReadonlyWorld): boolean {
    const minute = Math.floor(world.minutes);
    if (minute !== looked.minute) looked = { minute, here: feastBegun(world, options.content) };
    return looked.here;
  }

  return {
    frame(world, me, now) {
      suggestFocus(sceneView(world, options.content, me)?.camera ?? null);
      const { talk } = world.players[me];
      if (talk !== null) talked = { villager: talk.villager, at: now };
      if (overlay === null) {
        const idle = (world.common.story?.scene ?? null) === null && early.length === 0;
        if (idle && !feastHere(world)) return;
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
