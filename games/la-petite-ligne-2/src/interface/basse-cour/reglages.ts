/** Réglages de l'écran de la basse-cour (touche et délais), réglables sans toucher à la logique. */
export const COOP_TUNING = {
  /** « Renommer »: R, libre dans le manifeste du jeu et dans cet écran (même place en AZERTY). */
  renameKey: 'KeyR',
  /**
   * Attente de la réponse de l'hôte après un achat (ms): d'ici là, un second appui ne rachète pas.
   * Passé ce délai (liaison coupée), l'achat se redemande.
   */
  buyWaitMs: 4000,
  /** Après la saisie, un appui de trop (Entrée, Retour) n'agit pas sur l'écran dessous (ms). */
  afterRenameMs: 500,
  /** Durée d'un effet du dernier geste: cœur, picorage, œufs, refus (ms). */
  flashMs: 1200,
} as const;
