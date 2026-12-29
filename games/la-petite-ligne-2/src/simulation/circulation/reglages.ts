/** Réglages de la circulation: les mêmes chez l'hôte et l'invité. */
export const TRAFFIC = {
  /** Une décision tous les tant de pas de simulation: les deux machines décident aux mêmes pas. */
  everyTicks: 6,
  /** Pas du tracé (m), et distance pour se ranger ou reprendre la file (en longueurs du véhicule). */
  step: 0.25,
  pullOver: 1.6,
  /** Retard: rattrapé à cette allure, en part de l'allure prévue. */
  catchUp: 1.25,
  /** Un véhicule en retard reste au moins ce temps à son arrêt (s). */
  shortestStop: 5,
  /** Au-delà de ce saut d'heure entre deux décisions (s), c'est une coupure: tous se replacent. */
  jump: 5,
  /** À l'arrivée en cours de partie, on suppose un véhicule retenu depuis tant de secondes au plus. */
  guess: 30,
  /** Place gardée devant une personne, et à côté d'elle (m). */
  person: { ahead: 2, side: 0.6 },
  /** Place gardée derrière le véhicule de devant, autour des autres, et au plus juste (m). */
  car: { ahead: 1.5, side: 0.2, squeeze: 0.02 },
  /** Passage des piétons: marge autour du passant, recul de la voiture qui attend,
   * place laissée à une personne près de sa route, à un joueur (pendant `patience` secondes), passages voisins réunis, et distance où l'on regarde encore une fois engagé (m). */
  crossing: { side: 0.5, standing: 1, player: 6, patience: 30, back: 0.6, join: 3, look: 1 },
  /** Écart d'au moins tant (m) entre deux véhicules à l'heure (contrôle à la fabrication). */
  clear: 0.5,
} as const;
export type TrafficSettings = typeof TRAFFIC;
