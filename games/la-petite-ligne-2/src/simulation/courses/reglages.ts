/**
 * Réglages communs à toutes les courses de véhicule de voie. Ce qui distingue une course
 * (véhicule, parcours, temps à battre, limite, textes) est dans sa fiche
 * (`lieux/<lieu>/courses/<id>.json`); la portée d'un point de passage est celle des arrêts du
 * véhicule (`stopReach` de sa fiche).
 */
export const RACES = {
  /** Faits de la mémoire de la partie: `courses.<course>.<clé>`. */
  memory: {
    prefix: 'courses',
    /** Meilleur temps du duo, en centièmes de seconde. */
    record: 'record',
    /** Courses menées jusqu'à l'arrivée. */
    runs: 'parties',
    /** Le temps à battre a été battu (ses effets ont joué). */
    beaten: 'battu',
  },
} as const;
