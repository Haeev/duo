/**
 * L'écran des quilles (`index.ts`) est un lot à part, hors du démarrage: il se charge en entrant
 * dans un lieu qui a un jeu de quilles, bien avant la première boule. D'ici là, la partie avance
 * sans lui et les événements reçus sont rejoués. Un échec ne casse rien: on réessaie plus tard.
 */
import type { GameEvent } from '../../simulation/noyau/evenements';
import type * as Skittles from './index';
import type { SkittlesOverlay, SkittlesOverlayOptions } from './index';

/** Délai avant de retenter un chargement qui a échoué (s). */
const RETRY_S = 5;

type Lot = typeof Skittles;

export function createSkittlesOverlayOnDemand(
  options: SkittlesOverlayOptions,
  read: () => Promise<Lot> = () => import('./index'),
): SkittlesOverlay {
  let screen: SkittlesOverlay | null = null;
  let loading = false;
  let wait = 0;
  let disposed = false;
  const early: GameEvent[] = [];

  async function load(): Promise<void> {
    loading = true;
    try {
      const { createSkittlesOverlay } = await read();
      if (disposed) return;
      screen = createSkittlesOverlay(options);
      // Partie finie entre-temps: sa fin seule compte. Rejouer son début effacerait, dans la table
      // déjà à jour, la fin que la carte montre: elle ne se fermerait plus.
      const last = early.findLastIndex((event) => event.type === 'skittles_ended');
      for (const event of early.splice(0).slice(Math.max(0, last))) screen.onEvent(event);
    } catch {
      wait = RETRY_S;
    } finally {
      loading = false;
    }
  }

  return {
    frame(dt) {
      if (screen !== null) {
        screen.frame(dt);
        return;
      }
      options.table.frame(dt);
      wait = Math.max(0, wait - dt);
      const place = options.content.places[options.world()?.common.place ?? ''];
      const wanted = early.length > 0 || Object.keys(place?.games ?? {}).length > 0;
      if (!loading && wait <= 0 && wanted) void load();
    },
    capturing: () => screen?.capturing() ?? false,
    onEvent(event) {
      if (screen !== null) screen.onEvent(event);
      else if (event.type.startsWith('skittles_')) early.push(event);
    },
    dispose() {
      disposed = true;
      screen?.dispose();
    },
  };
}
