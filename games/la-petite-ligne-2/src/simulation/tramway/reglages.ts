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
  /**
   * Une scène fige l'horloge: les rames finissent leur mouvement (`pauses`). Pas de la minute écrite
   * dans l'état (s): l'affichage lisse entre deux; et combien de scènes non rattrapées on garde;
   * l'affichage suit l'heure avec tant de minutes de retard au plus.
   */
  pause: { stepSeconds: 0.1, most: 8, late: 0.1 },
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
  /**
   * La scène du voyage (`parcours.ts`): vitesse de croisière visée (m/s; 40 km/h, un tram pressé
   * entre deux quartiers), démarrage et freinage (s) et la part du tronçon qu'ils ne dépassent pas,
   * pas de la distance (m: multiple de la zone d'arrêt et des périodes des plans lointains, pour que
   * la fin d'un tronçon et le début du suivant montrent la même image), longueur d'un morceau de
   * ville. `halfView`: demi-largeur la plus étroite de la vue (m); un décor est à l'image quand il y
   * tient sur `glimpse` mètres.
   */
  ride: {
    cruise: 11,
    startSeconds: 3,
    brakeSeconds: 3.5,
    maxRampShare: 0.3,
    distanceStep: 48,
    chunk: 16,
    halfView: 13,
    glimpse: 4,
    /** Un détail se montre à moins de tant de mètres: le temps de lire, et de le voir passer. */
    pointAt: 27,
  },
  /**
   * Paroles d'un tronçon (`paroles.ts`): jusqu'où va chacun de ses trois temps (part du tronçon), et
   * combien de secondes au moins une phrase liée à un décor le garde à l'image.
   */
  talk: { until: [0.4, 0.72, 1], least: 2.6 },
  /** Passé, un détail se note dans cette part du tronçon: au-delà, l'heure a filé, on ne l'a pas vu. */
  sightLate: 0.05,
  /** Son de courbe du dépôt: mètres après le départ. */
  curveAt: 10,
  /** Faits écrits par un rendez-vous: `<head>.<id>` vaut `done`; par un détail vu: `<sights>.<arrêt>.j<joueur>`; le cadeau d'une ligne: `<gift>.<ligne>.j<joueur>`. */
  memory: { head: 'rendez-vous', done: 'fait', sights: 'tram.vu', gift: 'tram.cadeau' },
} as const;
