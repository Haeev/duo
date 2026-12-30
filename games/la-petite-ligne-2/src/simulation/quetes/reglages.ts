/**
 * Réglages de l'histoire (quêtes, scènes, déclencheurs) que `reglages.json` n'a pas encore:
 * typés et réunis ici pour le game designer, à migrer dans `donnees/commun/reglages.json` quand
 * L0 aura ajouté la section, sans changer les systèmes qui les lisent.
 */
export interface StorySettings {
  /** Les étapes en cours sont évaluées tous les N pas (30 pas par seconde). */
  readonly checkEveryTicks: number;
  /** Distance entre les deux joueurs sous laquelle ils sont « réunis » (m). */
  readonly togetherRadius: number;
  /** Rayon par défaut de la condition `reach` (m). */
  readonly reachRadius: number;
  /** Durée du coup d'œil vers l'objectif suivi (s, réponse 68). */
  readonly glanceSeconds: number;
  /** Retard permis d'un déclencheur à heure fixe (minutes de jeu): au-delà, il attend le lendemain. */
  readonly triggerLateMinutes: number;
  /**
   * Coucher à deux quand une scène attend le duo avant l'aube: le réveil sonne ces minutes de jeu
   * avant elle (12 avant 5 h 12: 5 h, 25 s réelles pour rejoindre la barrière ou le quai).
   */
  readonly wakeBeforeMinutes: number;
  /** Une fois couché, délai (s) avant qu'un appui réponde à la question du réveil: le double appui qui couche n'y répond pas. */
  readonly alarmGuardSeconds: number;
  /** Couché après l'heure du réveil: délai (s) pour répondre avant qu'il ne sonne d'office. */
  readonly alarmLateSeconds: number;
  /** Couchés à deux avec une scène de fête encore à jouer: la nuit laisse ce temps (s) pour le lire. */
  readonly feastReadSeconds: number;
  /**
   * Une réplique lue par un seul joueur passe d'elle-même ce délai (s) après sa lecture: filet de
   * sécurité si l'autre s'est absenté, assez long pour qu'il finisse de lire à son rythme.
   */
  readonly soloReadSeconds: number;
  /** Plafond d'une réplique, lue ou non (s): un joueur parti ne bloque jamais l'autre. */
  readonly maxLineSeconds: number;
  /** Longueur du `doneText`: au-delà, l'avis « À lire au carnet » n'a plus la place de le dire. */
  readonly doneTextMaxChars: number;
  /** La même, s'il porte un deux-points: l'avis groupé le met sur la ligne de son étape. */
  readonly doneTextColonMaxChars: number;
  /** Lieux en chantier: un `doneText` absent n'y est qu'une alerte de `pnpm analyser quetes`. */
  readonly doneTextPending: readonly string[];
  /** Vitesse de marche d'un habitant dans une scène (m/s). */
  readonly villagerWalkSpeed: number;
  /** Au-delà, une marche de scène se termine en replaçant l'habitant (s). */
  readonly maxWalkSeconds: number;
  /**
   * Délai entre la fin de la scène qui demande un départ (`travel_to`) et le départ (s): les
   * étapes du lieu ont le temps de voir la scène finie avant qu'on le quitte.
   */
  readonly departureDelaySeconds: number;
  /**
   * Une étape faite dont le don (`give_item` de `onDone`) ne tient pas dans les poches attend
   * qu'on fasse de la place (rien ne tombe au sol): le refus « poches pleines » est redit tous
   * les N pas, pas à chaque évaluation.
   */
  readonly giftReminderTicks: number;
}

export const STORY: StorySettings = {
  checkEveryTicks: 6,
  togetherRadius: 6,
  reachRadius: 2.5,
  glanceSeconds: 3,
  triggerLateMinutes: 60,
  wakeBeforeMinutes: 12,
  alarmGuardSeconds: 0.6,
  alarmLateSeconds: 5,
  feastReadSeconds: 7,
  soloReadSeconds: 8,
  maxLineSeconds: 20,
  doneTextMaxChars: 60,
  doneTextColonMaxChars: 51,
  doneTextPending: [],
  villagerWalkSpeed: 1.4,
  maxWalkSeconds: 20,
  departureDelaySeconds: 1,
  giftReminderTicks: 150,
};
