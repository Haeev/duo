/** Réglages du conseil à deux postes: distances en mètres, durées en secondes. */

/** Ce que l'essai compare (fiche du prototype, section 5). */
export const VARIANTS = ['une', 'deux', 'apartes', 'paire'] as const;
/**
 * `une`: une question à la fois; `deux`: la 1 et la 2 ensemble; `apartes`: la 4 et la 6 croisées;
 * `paire`: une à la fois, mais le siège juge la paire sans dire quelle moitié cloche.
 */
export type Variant = (typeof VARIANTS)[number];

export const HELP = {
  /** Sans geste de sa part, le conseiller redit sa moitié autrement. */
  again: 40,
  /** Puis il écarte un des deux faux. */
  strike: 80,
} as const;

/** Une réplique reste affichée le temps de la lire (s), et la question suivante attend. */
export const speechSeconds = (text: string): number => Math.max(5, text.length / 12);
/** Une réponse au plus se rattrape par question; la 6 à part, deux autres au plus. */
export const FREE_MAX = 2;
/** Tours de cornet de l'ouverture; le dernier est imposé par la fiche. */
export const BLOWS = 3;

const seatAt = (i: number): { readonly x: number; readonly y: number } => {
  const angle = Math.PI * (1.08 - (1.16 * i) / 6);
  return { x: 5 + 3.9 * Math.cos(angle), y: 4.3 - 3.4 * Math.sin(angle) };
};
export const ROOM = {
  width: 10,
  height: 8,
  /** Sept sièges en fer à cheval, dans l'ordre de la fiche. */
  seats: Array.from({ length: 7 }, (_, i) => seatAt(i)),
  desk: { x: 5, y: 6.9 },
  table: { x: 1.8, y: 7 },
  bench: { x: 8.2, y: 7 },
  reach: 0.8,
  speed: 3.2,
} as const;
