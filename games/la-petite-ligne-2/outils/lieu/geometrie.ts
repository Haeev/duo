/**
 * Géométrie et arrondis de la chaîne du plan. Les calculs reprennent ceux de l'ancien script
 * Python au bit près (arrondi au pair, somme compensée): la migration du 2026-12-04 a prouvé que
 * le plan composé en sort identique. Ne pas « simplifier » sans refaire cette preuve.
 */

export type Point = readonly [number, number];

/** Vrai si (x, y) est dans le polygone (règle pair-impair). */
export function dans(poly: readonly Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (a === undefined || b === undefined) continue;
    const [x1, y1] = a;
    const [x2, y2] = b;
    if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) inside = !inside;
  }
  return inside;
}

/** Somme compensée (Neumaier): celle de `sum()` en Python 3.12 et suivants. */
export function somme(values: Iterable<number>): number {
  let hi = 0;
  let lo = 0;
  for (const x of values) {
    const t = hi + x;
    lo += Math.abs(hi) >= Math.abs(x) ? hi - t + x : x - t + hi;
    hi = t;
  }
  return lo !== 0 && Number.isFinite(lo) ? hi + lo : hi;
}

/** Surface d'un polygone (m²). */
export function aire(poly: readonly Point[]): number {
  const terms = poly.map((a, i) => {
    const b = poly[(i + 1) % poly.length] ?? a;
    return a[0] * b[1] - b[0] * a[1];
  });
  return Math.abs(somme(terms)) / 2;
}

/**
 * Arrondi à `digits` décimales, au plus proche et au pair quand la valeur exacte tombe pile au
 * milieu (comme `round()` en Python; `toFixed` seul arrondit ces milieux vers le haut).
 */
export function arrondi(x: number, digits = 0): number {
  if (!Number.isFinite(x)) return x;
  // Le développement décimal exact d'un double tient en 60 décimales pour les grandeurs d'un plan.
  const [whole = '0', fraction = ''] = Math.abs(x).toFixed(60).split('.');
  const tail = fraction.slice(digits);
  if (!/^50*$/.test(tail)) return Number(x.toFixed(digits));
  const kept = BigInt(whole + fraction.slice(0, digits));
  const even = kept % 2n === 0n ? kept : kept + 1n;
  return (Math.sign(x) * Number(even)) / 10 ** digits;
}

/** Les n premiers caractères (points de code), comme une tranche de chaîne en Python. */
export function debut(text: string, n: number): string {
  return text.length <= n ? text : Array.from(text).slice(0, n).join('');
}
