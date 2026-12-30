/** Réglages du placement des acteurs d'une scène (m). */
export interface SceneStaging {
  /** Distance de conversation: un habitant qui rejoint les joueurs s'arrête à cette distance d'eux. */
  readonly talkDistance: number;
  /** Écart minimal entre un acteur et chaque joueur (deux corps ne se recouvrent jamais). */
  readonly playerClearance: number;
  /** Rayon du corps d'un acteur, pour ne pas le poser dans un mur ou un meuble. */
  readonly bodyRadius: number;
  /** Directions essayées autour des joueurs quand la place en face est prise. */
  readonly steps: number;
  /**
   * Durée visée d'une marche de scène (s): au-delà, l'habitant presse le pas (règle de ressenti:
   * pas de longue attente sans rien à lire; la caméra de la scène le suit pendant ce temps).
   */
  readonly walkBudgetSeconds: number;
  /** Écart entre deux acteurs posés par la scène (m): jamais deux corps au même point. */
  readonly actorClearance: number;
  /**
   * Laisse d'un acteur qui n'a pas encore joué (m): au-delà, il ne s'éloigne plus des joueurs
   * (cinq voyageurs descendus du train ne partent pas avant leur réplique).
   */
  readonly leash: number;
  /** Sans être tenu par sa scène depuis cela (s), un acteur a été rendu à sa journée. */
  readonly releasedSeconds: number;
  /** Rappelé par sa scène à plus de cela (m) de sa place, il y retourne. */
  readonly rejoinDistance: number;
  /** Au-delà (m), un acteur est hors du cadre: rien ne se voit s'il suit encore son planning. */
  readonly sight: number;
  /** Durée d'un regard sans durée écrite (s): il tient jusqu'au suivant ou la fin de la scène. */
  readonly heldLookSeconds: number;
  /** Pas pressé le plus vif (m/s), sous la course franche du rendu (`runTo`). */
  readonly hurrySpeed: number;
}

export const SCENE_STAGING: SceneStaging = {
  talkDistance: 1.7,
  playerClearance: 1.2,
  bodyRadius: 0.3,
  steps: 12,
  actorClearance: 0.8,
  leash: 6,
  releasedSeconds: 2,
  rejoinDistance: 2,
  sight: 12,
  heldLookSeconds: 36_000,
  walkBudgetSeconds: 4,
  hurrySpeed: 4.5,
};

/** Réglages des scènes qui attendent les joueurs (`attente.ts`). */
export interface SceneWaitingSettings {
  /**
   * Une attente où personne n'est présent depuis ce délai (s) est tenue pour délaissée: elle peut
   * céder la place à une autre scène, rend leur liberté aux habitants qu'elle retenait, et
   * s'abandonne si son heure est passée. Il ne juge que l'absence: présents, voir `untriedSeconds`.
   */
  readonly idleSeconds: number;
  /**
   * Sans que personne essaie le geste demandé depuis ce délai (s), l'heure et les besoins repartent,
   * même si les joueurs sont là (décision du client, question 70, 29 décembre 2026). Compté du moment où
   * chacun est à son poste, une fois par attente (question 75, 30 décembre 2026). Une scène très en
   * retard ne s'abandonne pas avant, devant des joueurs présents: l'heure serait encore arrêtée.
   */
  readonly untriedSeconds: number;
  /**
   * L'arrêt le plus long que des essais ratés entretiennent (s): l'heure et les besoins repartent, puis
   * chaque nouvel essai les arrête `untriedSeconds`, sans que d'autres prolongent (question 75). Rater
   * exprès ne les fige pas sans fin. Deux joueurs à leur poste devant un choix gardent leur temps.
   */
  readonly struggleSeconds: number;
  /**
   * L'heure d'une scène passée, un joueur resté dans le secteur de son déclencheur (sans être sur
   * place) la garde encore ce temps, en minutes de jeu: il lisait la consigne, il n'est pas parti.
   */
  readonly nearbyMinutes: number;
  /** Le secteur d'une scène va au moins jusque-là (m): le devant de la maison pour la barrière. */
  readonly nearbyRadius: number;
  /**
   * De même pour un joueur sur place, sans geste depuis `untriedSeconds`: au-delà, il ferait nuit en
   * plein jour. Tant qu'ils essaient, la scène reste. Borne aussi une scène rangée qui n'attend que
   * la fin d'une autre.
   */
  readonly onStageMinutes: number;
  /**
   * Une scène rangée qui attendait la fin d'une autre laisse, en plus d'`idleSeconds`, le temps d'y
   * revenir au pas de course: le trajet à vol d'oiseau du joueur le plus loin, multiplié par cette
   * marge (les rues tournent), au plus `walkBackMaxSeconds`.
   */
  readonly walkBackMargin: number;
  readonly walkBackMaxSeconds: number;
  /** La carte prévient les joueurs ce temps avant `onStageMinutes` (min de jeu). */
  readonly warningMinutes: number;
  /** Un joueur à moins de cela (m) d'un point où la scène se joue y est présent. */
  readonly stageRadius: number;
  /**
   * Touche lue relâchée moins longtemps que cela (s): le geste tenu continue (un doigt qui glisse).
   */
  readonly releaseGraceSeconds: number;
  /** Sans message de l'invité depuis moins que cela (s), la touche qu'il tenait compte tenue. */
  readonly unheardSeconds: number;
  /** Scènes rangées en attente au plus (borne aussi le schéma de l'état). */
  readonly max: number;
}

export const SCENE_WAITING: SceneWaitingSettings = {
  idleSeconds: 60,
  untriedSeconds: 90,
  struggleSeconds: 300,
  nearbyMinutes: 60,
  nearbyRadius: 25,
  onStageMinutes: 120,
  walkBackMargin: 1.5,
  walkBackMaxSeconds: 180,
  warningMinutes: 30,
  stageRadius: 10,
  releaseGraceSeconds: 0.4,
  unheardSeconds: 2,
  max: 8,
};
