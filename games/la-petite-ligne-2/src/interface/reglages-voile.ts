/** Ce que dit le noir (`voile.ts`), en secondes de noir. */
export const VEIL_SETTINGS = {
  /** On le dit: une porte (0,33 s au plus) reste muette. */
  sayAfter: 0.4,
  /** À bord d'un tram dont le lot n'a pas pu être lu: ce n'est plus un décor qui se prépare. */
  rideAfter: 8,
  /** Le mot du tram se redemande à ce rythme tant qu'il ne se lit pas. */
  rideRetry: 5,
} as const;
