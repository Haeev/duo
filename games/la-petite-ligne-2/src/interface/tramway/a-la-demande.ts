/**
 * L'écran du tramway est un lot à part: il se charge à l'entrée d'un lieu qui a un réseau. Les
 * événements reçus pendant le chargement ne se rejouent pas: ce ne sont que des avis.
 */
import type * as Screen from './index';
import type { TramScreen, TramScreenOptions } from './index';

const RETRY_MS = 5000;

export function createTramScreenOnDemand(
  options: TramScreenOptions,
  read: () => Promise<Pick<typeof Screen, 'createTramScreen'>> = () => import('./index'),
): TramScreen {
  let screen: TramScreen | null = null;
  let loading = false;
  /** Un lot qui ne se lit pas se redemande: sans lui, ni bandeau, ni panneau, ni prix. */
  let retryAt = 0;
  let disposed = false;
  return {
    isOpen: () => screen?.isOpen() ?? false,
    riding: () => screen?.riding() ?? false,
    onEvent: (event, me, now) => screen?.onEvent(event, me, now) ?? null,
    verb: (aim, refusal, world, me) => screen?.verb(aim, refusal, world, me) ?? null,
    frame(world, me, hidden) {
      if (screen !== null) {
        return screen.frame(world, me, hidden);
      }
      if (loading || performance.now() < retryAt) return null;
      if (options.content.time.trams[world.common.place] === undefined) return null;
      loading = true;
      read()
        .then(({ createTramScreen }) => {
          if (!disposed) screen = createTramScreen(options);
        })
        .catch(() => {
          loading = false;
          retryAt = performance.now() + RETRY_MS;
        });
      return null;
    },
    key: (code, now) => screen?.key(code, now) ?? false,
    dispose() {
      disposed = true;
      screen?.dispose();
    },
  };
}
