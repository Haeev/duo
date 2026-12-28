/**
 * Travail long découpé: une fonction génératrice cède la main (`yield`) entre deux morceaux, et
 * l'appelant choisit de tout dérouler d'un coup (`drain`: démarrage, tests, outils) ou par petites
 * tranches entre deux images (`lieux-a-la-demande.ts`).
 */
export type Steps<T> = Generator<undefined, T, undefined>;

/** Déroule tout d'un trait et rend le résultat. */
export function drain<T>(steps: Steps<T>): T {
  for (;;) {
    const next = steps.next();
    if (next.done === true) return next.value;
  }
}
