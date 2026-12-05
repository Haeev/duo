/**
 * Réglages du moteur du retour des gestes (`couche.ts`). Ce que fait chaque geste est dans les
 * données (`donnees/commun/gestes/retours/<clip>.json`); ici, seulement les plafonds et le dessin
 * communs. Budget de la machine de référence (Intel UHD): un seul lot de quads, plafonné.
 */
export interface GestureFxSettings {
  /** Quads au plus pour toutes les gerbes ensemble (un seul appel de dessin instancié). */
  readonly maxParticles: number;
  /** Gerbes vivantes au plus; une de plus remplace la plus vieille. */
  readonly maxBursts: number;
  /** Objets qui réagissent en même temps, au plus. */
  readonly maxReactions: number;
  /** Couleur du liseré d'encre des particules. */
  readonly inkColor: string;
  /** Épaisseur du liseré, en part du rayon de la particule. */
  readonly rim: number;
  /** Freinage de l'air des particules (1/s). */
  readonly drag: number;
  /** Apparition (s) et part de la vie à partir de laquelle la particule s'efface. */
  readonly fadeInSeconds: number;
  readonly fadeFrom: number;
  /** Distance devant le joueur (m) quand l'objet touché n'est pas affiché. */
  readonly fallbackAhead: number;
  /** Ordre de dessin, après la poussière de pose (8). */
  readonly renderOrder: number;
}

export const GESTURE_FX: GestureFxSettings = {
  maxParticles: 48,
  maxBursts: 8,
  maxReactions: 4,
  inkColor: '#3e342c',
  rim: 0.3,
  drag: 2.5,
  fadeInSeconds: 0.04,
  fadeFrom: 0.65,
  fallbackAhead: 0.6,
  renderOrder: 9,
};
