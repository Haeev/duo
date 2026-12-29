/** L'écho de la touche tenue ici, sur une consigne de scène: la carte répond sans attendre l'hôte. */
import type { RowState, SceneRowModel } from './modele';
import { HISTOIRE_SETTINGS } from './reglages';

/** Hors du rendez-vous, l'hôte ne compte pas le geste: la touche n'y répond pas non plus. */
export function answers(row: SceneRowModel): boolean {
  const target = row.gesture?.target ?? null;
  return row.who === 'me' && (target === null || target.distance <= target.radius);
}

/**
 * Avancement montré (0 à 1). Le joueur voit sa touche répondre tout de suite: tant qu'elle est
 * tenue, la jauge avance sans attendre l'état de l'hôte (qui peut arriver une image plus tard chez
 * l'invité), sans jamais afficher « fait » avant lui. `heldMs`: durée de la touche tenue ici
 * (`null`: relâchée).
 */
export function shownProgress(row: SceneRowModel, heldMs: number | null): number {
  const gesture = row.gesture;
  if (row.done) return 1;
  if (gesture === null) return 0;
  if (!answers(row) || heldMs === null) return gesture.progress;
  if (gesture.type === 'hold' && gesture.seconds !== null)
    return Math.max(
      gesture.progress,
      Math.min(HISTOIRE_SETTINGS.echoCap, heldMs / 1000 / gesture.seconds),
    );
  if (gesture.type === 'press' && heldMs <= HISTOIRE_SETTINGS.pressEchoMs) return 1;
  return gesture.progress;
}

/** État montré d'une consigne, avec l'écho de la touche tenue. */
export function shownState(row: SceneRowModel, heldMs: number | null): RowState {
  if (row.done) return 'done';
  if (row.state === 'active') return 'active';
  const echo =
    answers(row) &&
    heldMs !== null &&
    (row.gesture?.type === 'hold' || row.gesture?.type === 'press');
  return echo ? 'active' : 'idle';
}
