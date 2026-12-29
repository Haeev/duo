/**
 * L'heure affichée de ce qui bouge avec l'heure du jeu (rames, foule): celle de l'état n'avance qu'à
 * chaque pas de simulation, celle-ci à chaque image. Elle suit l'allure mesurée de l'état, y compris
 * quand l'heure file; elle ne recule jamais et ne saute que si l'état a sauté (nuit, reprise).
 */
export const SHOWN_CLOCK = {
  /** Écart (minutes de jeu) au-delà duquel elle se recale d'un coup. */
  snapMinutes: 2,
  /** Part de l'écart rattrapée en 1/60 s. */
  catchUp: 0.1,
  /** Lissage de l'allure mesurée (s), et écart à l'allure ordinaire en deçà duquel on garde celle-ci. */
  paceSeconds: 0.1,
  steady: 0.3,
} as const;

export class ShownClock {
  private shown = Number.NaN;
  private state = Number.NaN;
  private pace: number;

  /** `rate`: minutes de jeu par seconde à l'allure ordinaire; `period`: où l'heure reboucle. */
  constructor(
    private readonly rate: number,
    private readonly period = Number.POSITIVE_INFINITY,
  ) {
    this.pace = rate;
  }

  private delta(from: number, to: number): number {
    const d = to - from;
    if (!Number.isFinite(this.period)) return d;
    return d > this.period / 2 ? d - this.period : d < -this.period / 2 ? d + this.period : d;
  }

  /** L'heure à montrer `dt` secondes après l'image d'avant, quand l'état dit `minutes`. */
  advance(dt: number, minutes: number): number {
    const s = SHOWN_CLOCK;
    const moved = this.delta(this.state, minutes);
    this.state = minutes;
    if (Number.isNaN(this.shown) || Math.abs(this.delta(this.shown, minutes)) > s.snapMinutes) {
      this.shown = minutes;
      this.pace = this.rate;
      return this.shown;
    }
    if (dt <= 0) return this.shown;
    this.pace += (moved / dt - this.pace) * (1 - Math.exp(-dt / s.paceSeconds));
    const steady = Math.abs(this.pace / this.rate - 1) < s.steady;
    const ahead = this.shown + (steady ? this.rate : this.pace) * dt;
    const pull = this.delta(ahead, minutes) * (1 - (1 - s.catchUp) ** (dt * 60));
    this.shown = Math.max(this.shown, ahead + pull);
    if (Number.isFinite(this.period)) this.shown %= this.period;
    return this.shown;
  }
}
