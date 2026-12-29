/**
 * L'écran du service (`index.ts`) est un lot à part, comme les portraits: il se charge quand on
 * entre dans un lieu qui a un service, bien avant qu'un tablier soit pris. Les événements reçus
 * pendant le chargement attendent et sont rejoués.
 */
import type { GameEvent } from '../../simulation/noyau/evenements';
import type { ServiceScreen, ServiceScreenOptions } from './index';

/** Après un échec de lecture, l'essai suivant (ms). */
const RETRY_MS = 3000;

export function createServiceScreenOnDemand(options: ServiceScreenOptions): ServiceScreen {
  let screen: ServiceScreen | null = null;
  let loading = false;
  let disposed = false;
  let retryIn = 0;
  let missing: HTMLElement | null = null;
  const early: GameEvent[] = [];

  async function load(): Promise<void> {
    loading = true;
    let create: (options: ServiceScreenOptions) => ServiceScreen;
    try {
      create = (await import('./index')).createServiceScreen;
    } catch (error) {
      // Une promesse rejetée arrêterait la partie: on le note, on le dit, et on réessaie.
      // eslint-disable-next-line no-console -- vraie panne, relevée par le carnet du SDK
      console.error('Écran du service non chargé', error);
      retryIn = RETRY_MS;
      loading = false;
      return;
    }
    if (disposed) return;
    missing?.remove();
    screen = create(options);
    for (const event of early.splice(0)) screen.onEvent(event);
  }

  return {
    frame(dtMs) {
      if (screen !== null) {
        screen.frame(dtMs);
        return;
      }
      const place = options.content.places[options.world()?.common.place ?? ''];
      retryIn -= dtMs;
      if (loading || retryIn > 0) return;
      if (place !== undefined && Object.keys(place.services).length > 0) void load();
    },
    onEvent(event) {
      if (screen !== null) screen.onEvent(event);
      else if (event.type.startsWith('service_')) {
        early.push(event);
        if (event.type !== 'service_opened' || retryIn <= 0 || missing !== null) return;
        missing = document.createElement('p');
        missing.className = 'lpl-notice';
        missing.textContent = 'L’écran du service ne s’affiche pas. Nouvel essai dans un instant.';
        options.layer.append(missing);
      }
    },
    isOpen: () => screen?.isOpen() ?? false,
    active: () => screen?.active() ?? false,
    dispose() {
      disposed = true;
      missing?.remove();
      screen?.dispose();
    },
  };
}
