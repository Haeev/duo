/** Réglages communs à toutes les lignes; ce qui est propre à une ligne est dans sa fiche. */
export const TRAMWAY = {
  /**
   * Portes: ouvertes tant de minutes de jeu après l'arrêt, fermées tant avant le départ. `leastDwell`:
   * arrêt en route le plus court où l'on a le temps de passer.
   */
  doors: { openAfter: 0.4, closeBefore: 0.5, moveMinutes: 0.4, leastDwell: 3 },
  /**
   * Un appui ne compte qu'une fois: après une montée, un départ, un arrêt ou une descente, la touche
   * d'action se tait tant de secondes, et un appui fait avant (l'autre machine a du retard) se perd.
   */
  pressGuard: 0.5,
  /** Bruits d'une rame: au-delà de tant de minutes entre deux pas, on a sauté (reprise, nuit). */
  quietJump: 1,
  /** Le corps d'un voyageur reste à tant du bord du dehors (m). */
  edge: 1,
  /** Le frein crisse jusqu'à l'arrêt: il commence tant de minutes de jeu avant (2,5 s de son). */
  brakeBefore: 1.2,
  /** Coup de sonnette avant le départ (minutes de jeu). */
  bellBefore: 1,
  /** Au terminus, chacun descend de lui-même après ces minutes. */
  terminusMinutes: 1.5,
  /** L'heure file à cette allure quand les deux joueurs le veulent (fois l'allure ordinaire). */
  hurry: 8,
  /** Elle s'arrête de filer ces minutes avant l'arrêt: on voit la rame arriver. */
  hurryStop: 0.6,
  /** Place d'un voyageur: devant sa porte, à tant de l'axe (m), plancher au-dessus de la rue. */
  seat: { side: 0.35, spread: 0.55, floor: 0.55 },
  /** Descente: distance de l'axe de la voie au joueur posé (m). */
  exitSide: 2.45,
  /**
   * Foule: où l'on franchit la portière (m de l'axe), et minutes avant le départ où plus personne ne
   * part vers elle (les derniers passants attendent la suivante plutôt que de courir).
   */
  crowd: { doorSide: 1.45, lastCall: 2.4 },
  /** Portée ajoutée à celle de la touche d'action: la porte est au-delà du bord du quai (m). */
  doorSide: 1.55,
  /** À bord, la vue passe dans la rame ces minutes de jeu après le départ. */
  followMinutes: 1.9,
  /** Sous l'abri, on n'attend jamais plus que ces minutes: au-delà, le service dort. */
  longestWait: 60,
  /** Son de courbe du dépôt: mètres après le départ. */
  curveAt: 10,
  /** Faits écrits par un rendez-vous: `<head>.<id>` vaut `done`. */
  memory: { head: 'rendez-vous', done: 'fait' },
} as const;
