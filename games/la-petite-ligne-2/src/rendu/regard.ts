/**
 * Point que la scène en cours propose de regarder (temps `camera`), chez cette machine. L'interface
 * des scènes le dit à chaque image, la caméra (`camera.ts`) y glisse: le joueur garde la main, sa
 * vue lui revient dès qu'il marche. Sans Three.js.
 */
export interface FocusPoint {
  readonly x: number;
  readonly y: number;
}

/** Réglages du regard d'une scène. */
export const SCENE_LOOK = {
  /** Demi-rattrapage du glissement vers le point, et du retour (s). */
  halfLife: 0.35,
  /** Au-delà (m), on ne quitte pas le joueur: la vue traverserait le bourg. */
  maxDistance: 45,
  /** Vitesse du joueur (m/s) à partir de laquelle sa vue lui revient. */
  walkingSpeed: 0.3,
} as const;

let suggested: FocusPoint | null = null;

export function suggestFocus(point: FocusPoint | null): void {
  suggested = point;
}

/** Le point à regarder pour ce joueur, `null`: lui-même. */
export function focusFor(target: FocusPoint & { readonly speed: number }): FocusPoint | null {
  if (suggested === null || target.speed > SCENE_LOOK.walkingSpeed) return null;
  const far = Math.hypot(suggested.x - target.x, suggested.y - target.y);
  return far > SCENE_LOOK.maxDistance ? null : suggested;
}
