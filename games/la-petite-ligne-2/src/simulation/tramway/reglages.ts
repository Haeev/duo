/** Réglages communs à toutes les lignes; ce qui est propre à une ligne est dans sa fiche. */
export const TRAMWAY = {
  /**
   * Portes: ouvertes tant de minutes de jeu après l'arrêt, fermées tant avant le départ. `leastDwell`:
   * arrêt en route le plus court où l'on a le temps de passer.
   */
  doors: { openAfter: 0.4, closeBefore: 0.5, moveMinutes: 0.4, leastDwell: 3 },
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
  /** Portée ajoutée à celle de la touche d'action: la porte est au-delà du bord du quai (m). */
  doorSide: 1.55,
  /** À bord, la vue passe dans la rame ces minutes de jeu après le départ. */
  followMinutes: 1.9,
  /** Son de courbe du dépôt: mètres après le départ. */
  curveAt: 10,
  /** Faits écrits par un rendez-vous: `<head>.<id>` vaut `done`. */
  memory: { head: 'rendez-vous', done: 'fait' },
} as const;
