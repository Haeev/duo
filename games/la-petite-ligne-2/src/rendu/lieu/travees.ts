/**
 * Travées d'un lot de façade: de largeur égale, sauf quand le lot porte la porte du bâtiment. La
 * travée de porte est alors au droit de cette porte (là où l'on entre vraiment), et des travées
 * entières remplissent chaque côté.
 */

/** Travées de même largeur qui se suivent. */
export interface BayRun {
  readonly bays: number;
  /** Largeur d'une travée (m). */
  readonly bay: number;
  /** La travée de porte (seule de sa suite). */
  readonly door: boolean;
}

/** Travées autour d'une porte à `left` m du bout gauche et `right` m du bout droit. */
export function fitBays(left: number, right: number, bay: number): BayRun[] {
  let best: BayRun[] = [];
  let least = Infinity;
  const widths = [left * 2, right * 2];
  for (let k = 12; k <= 28; k++) widths.push((bay * k) / 20);
  for (const width of widths) {
    const runs: BayRun[] = [{ bays: 1, bay: width, door: true }];
    // L'écart à la largeur voulue de la pire travée; à égalité, la première largeur essayée.
    let gap = Math.abs(Math.log(width / bay));
    for (const [rest, first] of [
      [left - width / 2, true],
      [right - width / 2, false],
    ] as const) {
      if (rest < -1e-6) gap = Infinity;
      if (rest < 1e-6) continue;
      const bays = Math.max(1, Math.round(rest / bay));
      gap = Math.max(gap, Math.abs(Math.log(rest / bays / bay)));
      const run = { bays, bay: rest / bays, door: false };
      if (first) runs.unshift(run);
      else runs.push(run);
    }
    if (gap < least - 1e-9) {
      least = gap;
      best = runs;
    }
  }
  return best;
}
