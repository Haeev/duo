/**
 * Les consignes des scènes (`consignes.ts`) sont un lot à part, comme l'écran du service: il se
 * charge dès qu'une scène commence, avant son premier geste. La caméra, elle, suit la scène sans
 * l'attendre. Les événements reçus pendant le chargement attendent et sont rejoués.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { suggestFocus } from '../../rendu/regard';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { sceneView } from '../../simulation/scenes/lecture';
import type { SceneOverlay, SceneOverlayOptions } from './consignes';
import { sceneCardModel } from './modele';

export function createSceneOverlay(options: SceneOverlayOptions): SceneOverlay {
  let overlay: SceneOverlay | null = null;
  let loading = false;
  let disposed = false;
  const early: (readonly [event: GameEvent, me: PlayerIndex, now: number])[] = [];

  async function load(): Promise<void> {
    loading = true;
    const { createSceneCards } = await import('./ecrans');
    if (disposed) return;
    overlay = createSceneCards(options, (world, me) => sceneCardModel(world, options.content, me));
    for (const args of early.splice(0)) overlay.onEvent(...args);
  }

  return {
    frame(world, me, now) {
      suggestFocus(sceneView(world, options.content, me)?.camera ?? null);
      if (overlay !== null) overlay.frame(world, me, now);
      else if (!loading && (world.common.story?.scene ?? null) !== null) void load();
    },
    onEvent(event, me, now) {
      if (overlay !== null) overlay.onEvent(event, me, now);
      else if (loading && event.type === 'scene_gesture') early.push([event, me, now]);
    },
    active: () => overlay?.active() ?? false,
    dispose() {
      disposed = true;
      suggestFocus(null);
      overlay?.dispose();
    },
  };
}
