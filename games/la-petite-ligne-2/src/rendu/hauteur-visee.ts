/**
 * Hauteur que vise la caméra dans un lieu en étages (ADR 0028, règle 5): l'altitude de base sous le
 * point suivi, rattrapée en douceur. Seule l'altitude de base compte, jamais le relief fin: dans un
 * lieu sans étage, elle vaut 0 à jamais et la caméra ne bouge pas d'un cheveu.
 */
import { approach } from './camera';

export const FOCUS_RISE = {
  /** Demi-rattrapage de la hauteur (s). */
  halfLife: 0.3,
  /**
   * Un saut de plus de cela (m) d'une image à l'autre (une porte, une arrivée) se pose d'un coup:
   * l'image est alors au noir, ou le lieu vient de changer.
   */
  snap: 3,
} as const;

export class FocusRise {
  private height = 0;
  private wanted = 0;
  private placed = false;

  /** Prochaine image: la hauteur se pose d'un coup (arrivée dans un lieu). */
  detach(): void {
    this.placed = false;
  }

  /** Avance de `dt` secondes vers l'altitude `base` (m) du point suivi, et rend la hauteur affichée. */
  update(dt: number, base: number): number {
    if (!this.placed || Math.abs(base - this.wanted) > FOCUS_RISE.snap) this.height = base;
    else this.height += (base - this.height) * approach(dt, FOCUS_RISE.halfLife);
    this.placed = true;
    this.wanted = base;
    return this.height;
  }
}
