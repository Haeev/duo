/**
 * L'écran du tramway est un lot à part: il se charge à l'entrée d'un lieu qui a un réseau. Les
 * événements reçus pendant le chargement ne se rejouent pas: ce ne sont que des avis.
 */
import type { TramScreen, TramScreenOptions } from './index';

export function createTramScreenOnDemand(options: TramScreenOptions): TramScreen {
  let screen: TramScreen | null = null;
  let loading = false;
  let disposed = false;
  return {
    isOpen: () => screen?.isOpen() ?? false,
    riding: () => screen?.riding() ?? false,
    onEvent: (event, me, now) => screen?.onEvent(event, me, now) ?? null,
    verb: (aim, refusal, world, me) => screen?.verb(aim, refusal, world, me) ?? null,
    frame(world, me, hidden) {
      if (screen !== null) {
        screen.frame(world, me, hidden);
        return;
      }
      if (loading || options.content.time.trams[world.common.place] === undefined) return;
      loading = true;
      void import('./index').then(({ createTramScreen }) => {
        if (!disposed) screen = createTramScreen(options);
      });
    },
    key: (code, now) => screen?.key(code, now) ?? false,
    dispose() {
      disposed = true;
      screen?.dispose();
    },
  };
}
