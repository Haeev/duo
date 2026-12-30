// Délais de la plateforme autour d'une partie: chargement, durée jouée, fermeture de Duo.

import { CLOSING_MAX_SECONDS } from '../../shared/closing';

/** Durée jouée: un battement régulier prouve que la machine était éveillée. */
export const PLAY_CLOCK = {
  /** Période du battement et du marqueur de partie en cours: ce qu'un arrêt brutal fait perdre. */
  beatMs: 30_000,
  /** Au-delà, entre deux battements, la machine dormait: ce temps n'est pas du jeu. */
  maxGapMs: 90_000,
  /**
   * Écart admis entre la durée dite par l'hôte et celle mesurée ici. Plus longue, elle compte une
   * veille ou une coupure: la mesure d'ici vaut mieux.
   */
  hostMarginMs: 5000,
} as const;

export interface Timings {
  /** Silence de l'autre Duo au bout duquel la comparaison des sauvegardes n'aboutit pas. */
  readonly compareMs: number;
  /**
   * Attente au plus de la sauvegarde de l'autre machine, avant de charger la partie. Large: une
   * sauvegarde qui n'avance plus abandonne d'elle-même bien avant (`SaveSync`).
   */
  readonly syncWaitMs: number;
  /** Réception d'une partie qui n'avance plus: dite au salon, qui propose « Réessayer ». */
  readonly stallMs: number;
  /** Lecture ou écriture sans réponse: dite aux joueurs, sans attendre qu'elle revienne. */
  readonly writeGuardMs: number;
  /** Fermeture en pleine partie: fin décidée par l'hôte, puis résumé du jeu. */
  readonly closingEndMs: number;
  readonly closingSummaryMs: number;
  /** Écritures encore en cours: le jeu ne les attend que 2 s, un antivirus les tient parfois plus. */
  readonly closingWritesMs: number;
  /** Dernière sauvegarde reçue par l'autre machine. */
  readonly deliveryMs: number;
  /** Invité: sauvegarde de sortie de l'hôte, à compter de la fin (2 s pour son jeu, puis l'envoi). */
  readonly exitSaveMs: number;
  /** Tout compris: passé ce délai, Duo se ferme quoi qu'il arrive. Annoncé à l'écran. */
  readonly closingTotalMs: number;
  /**
   * Même plafond quand c'est le système qui s'arrête: Windows propose de tuer une application qui
   * le retient plus de 5 s.
   */
  readonly systemClosingMs: number;
  /** Bandeau par-dessus le jeu (échec de sauvegarde, réglages non lus). */
  readonly saveBandMs: number;
  readonly beatMs: number;
}

export const TIMINGS: Timings = {
  compareMs: 20_000,
  syncWaitMs: 60_000,
  stallMs: 30_000,
  writeGuardMs: 10_000,
  closingEndMs: 2500,
  closingSummaryMs: 2500,
  closingWritesMs: 10_000,
  deliveryMs: 3000,
  exitSaveMs: 5000,
  closingTotalMs: CLOSING_MAX_SECONDS * 1000,
  systemClosingMs: 4500,
  saveBandMs: 10_000,
  beatMs: PLAY_CLOCK.beatMs,
};
