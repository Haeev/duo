/**
 * Réglages des petites demandes (`simulation/demandes/`). Ce qui s'équilibre (chance, écarts,
 * plafonds de récompense, répliques communes) est dans les données du lieu (`demandes.json`);
 * ici, les clés des faits de la mémoire et les graines du tirage, communes à tous les lieux.
 */
export const REQUESTS = {
  /**
   * Faits (`progress.memory`, quatre segments au plus): toute l'état tient là, donc dans la
   * sauvegarde et chez l'invité sans rien changer au format ni au réseau.
   */
  facts: {
    prefix: 'demandes',
    /** `demandes.<lieu>.jour`: jour du dernier tirage (fait ou non une demande). */
    day: 'jour',
    /** `demandes.<lieu>.du-jour`: identifiant de la demande du jour, ou `none`. */
    today: 'du-jour',
    /** `demandes.<lieu>.etat`: `open`, `paused` (l'habitant est pris par une scène), `done`, `none`. */
    state: 'etat',
    /** `demandes.<lieu>.dernier`: habitant de la dernière demande (son jour est celui du fait). */
    last: 'dernier',
    /** `demandes.<lieu>.faites`: demandes honorées depuis le début (compteur). */
    done: 'faites',
    /** `demandes.<lieu>.vue-<id>`: jour où cette demande est sortie la dernière fois. */
    seenPrefix: 'vue-',
  },
  /**
   * Un jour de fête (un événement à date fixe), rien ne se tire: les commerces ferment, chacun est à la fête. Le concours de la
   * soupe est la fête de l'automne.
   */
  feastKinds: ['festival', 'contest'] as readonly string[],
  states: { open: 'open', paused: 'paused', done: 'done', none: 'none' },
  /** Graines du tirage (mêlées à la graine de la partie, au lieu et au jour). */
  salts: { chance: 61, pick: 67 },
} as const;

/** Clés des faits d'un lieu. */
export function requestKey(place: string, field: string): string {
  return `${REQUESTS.facts.prefix}.${place}.${field}`;
}
export function requestSeenKey(place: string, id: string): string {
  return requestKey(place, `${REQUESTS.facts.seenPrefix}${id}`);
}
