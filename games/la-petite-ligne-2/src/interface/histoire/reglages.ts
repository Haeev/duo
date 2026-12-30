/** Réglages de l'histoire à l'écran (durées, seuils), sans toucher à la logique. */
export interface HistoireSettings {
  /** Anti-double-appui à l'arrivée de l'écran de fin de chapitre (ms): l'Espace d'avant ne le ferme pas. */
  readonly endGuardMs: number;
  /** Écho local d'un maintien: l'avancement affiché ne dépasse pas cette part avant l'hôte. */
  readonly echoCap: number;
  /** Un appui reste affiché « appuyé » aussi longtemps (ms) avant de s'en remettre à l'hôte. */
  readonly pressEchoMs: number;
  /** Un appui si tôt (ms, un pas de jeu) après l'ouverture du geste visait la réplique d'avant. */
  readonly earlyTapMs: number;
  /** « Ensemble ! » reste affiché après la réussite (ms). */
  readonly togetherHoldMs: number;
  /** Message d'un geste raté (ms). */
  readonly gestureMessageMs: number;
  /** Sans avancer depuis cela (ms), l'heure est tenue pour arrêtée (l'invité la reçoit par à-coups). */
  readonly clockStoodMs: number;
  /** « L'heure repart »: deux phrases à lire (ms). */
  readonly clockLineMs: number;
  /** Titre de la scène montré à son début (ms). */
  readonly sceneTitleMs: number;
  /** Fondu au noir ou retour quand la durée n'est pas lue dans la scène (ms). */
  readonly fadeFallbackMs: number;
  /** Annonce d'une scène abandonnée, son heure passée (ms): deux phrases à lire. */
  readonly missedMs: number;
  /** Fête manquée: temps laissé (ms) à l'hôte pour dire que son ouverture attend, rangée. */
  readonly feastWaitMs: number;
  /** Minutes de jeu après l'aube où une scène arrêtée est encore celle de la veille. */
  readonly dawnMinutes: number;
  /** Fête pas finie, au coucher (ms): la nuit attend `feastReadSeconds` après le second. */
  readonly bedMs: number;
  /** Congé d'un habitant que son train appelle (ms): une phrase. */
  readonly farewellMs: number;
  /** Une conversation fermée depuis moins que cela (ms) est celle que le congé vient de finir. */
  readonly ownTalkMs: number;
  /** Écrans illisibles: délai avant un nouvel essai (ms), et nombre d'essais. */
  readonly retryMs: number;
  readonly loadTries: number;
  /** Écrans en chemin: la réplique retient la marche et l'action au plus ce temps (ms). */
  readonly loadHoldMs: number;
}

export const HISTOIRE_SETTINGS: HistoireSettings = {
  endGuardMs: 500,
  echoCap: 0.98,
  pressEchoMs: 400,
  earlyTapMs: 34,
  togetherHoldMs: 1400,
  gestureMessageMs: 2200,
  clockStoodMs: 3000,
  clockLineMs: 8000,
  sceneTitleMs: 3500,
  fadeFallbackMs: 600,
  missedMs: 10_000,
  feastWaitMs: 3000,
  dawnMinutes: 60,
  bedMs: 9000,
  farewellMs: 5000,
  ownTalkMs: 1000,
  retryMs: 3000,
  loadTries: 4,
  loadHoldMs: 1500,
};
