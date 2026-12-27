/**
 * L'écran du service (`index.ts`) est un lot à part, comme les portraits: il se charge quand on
 * entre dans un lieu qui a un service, bien avant qu'un tablier soit pris. Les événements reçus
 * pendant le chargement attendent et sont rejoués.
 */
import type { GameEvent } from '../../simulation/noyau/evenements';
import type { ServiceScreen, ServiceScreenOptions } from './index';

export function createServiceScreenOnDemand(options: ServiceScreenOptions): ServiceScreen {
  let screen: ServiceScreen | null = null;
  let loading = false;
  let disposed = false;
  const early: GameEvent[] = [];

  async function load(): Promise<void> {
    loading = true;
    const { createServiceScreen } = await import('./index');
    if (disposed) return;
    screen = createServiceScreen(options);
    for (const event of early.splice(0)) screen.onEvent(event);
  }

  return {
    frame(dtMs) {
      if (screen !== null) {
        screen.frame(dtMs);
        return;
      }
      const place = options.content.places[options.world()?.common.place ?? ''];
      if (!loading && place !== undefined && Object.keys(place.services).length > 0) void load();
    },
    onEvent(event) {
      if (screen !== null) screen.onEvent(event);
      else if (event.type.startsWith('service_')) early.push(event);
    },
    isOpen: () => screen?.isOpen() ?? false,
    active: () => screen?.active() ?? false,
    dispose() {
      disposed = true;
      screen?.dispose();
    },
  };
}
