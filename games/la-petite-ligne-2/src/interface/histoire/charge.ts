/**
 * Le lot des écrans de l'histoire (`ecrans.ts`), chargé une fois pour toute la séance et partagé
 * par `replique.ts`, `scene.ts` et `fin-chapitre.ts`. Un échec ne remonte jamais: le SDK arrêterait
 * la partie chez les deux joueurs. On réessaie quelques fois, puis le joueur le lit (`lost`).
 */
import type * as Screens from './ecrans';
import { HISTOIRE_SETTINGS } from './reglages';

export interface ScreensLot {
  get(): typeof Screens | null;
  /** Charge le lot s'il ne l'est pas; sans effet pendant un chargement ou juste après un échec. */
  load(): void;
  /** Tous les essais ont échoué. */
  lost(): boolean;
}

export function createScreensLot(
  read: () => Promise<typeof Screens> = () => import('./ecrans'),
  now: () => number = () => performance.now(),
): ScreensLot {
  let lot: typeof Screens | null = null;
  let loading = false;
  let tries = 0;
  let retryAt = Number.NEGATIVE_INFINITY;
  const lost = (): boolean => lot === null && !loading && tries >= HISTOIRE_SETTINGS.loadTries;
  return {
    get: () => lot,
    load() {
      if (lot !== null || loading || lost() || now() < retryAt) return;
      loading = true;
      tries += 1;
      read().then(
        (loaded) => {
          lot = loaded;
          loading = false;
        },
        () => {
          loading = false;
          retryAt = now() + HISTOIRE_SETTINGS.retryMs;
        },
      );
    },
    lost,
  };
}

export const screensLot = createScreensLot();
