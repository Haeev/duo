import { TRIP_SETTINGS } from './reglages';

/**
 * Coupure au noir: départ et arrivée du train, partie qui s'ouvre. Le noir tient tant que les
 * programmes en scène se compilent (chacun fige une image), puis la lumière remonte.
 */
export class Cut {
  private left = 0;
  private hold = 0;

  constructor(
    private readonly settings: {
      readonly fadeSeconds: number;
      readonly holdSeconds: number;
    } = TRIP_SETTINGS,
  ) {}

  start(): void {
    this.left = this.settings.fadeSeconds;
    this.hold = this.settings.holdSeconds;
  }

  /** Exposition de cette image (0: noir); `warm`: plus rien n'attend d'être compilé. */
  step(dt: number, warm: boolean): number {
    if (this.left <= 0) return 1;
    if (this.hold > 0 && !warm) {
      this.hold -= dt;
      return 0;
    }
    this.hold = 0;
    const { fadeSeconds } = this.settings;
    // Une image longue (la dernière compilation) n'avale pas le fondu.
    this.left = Math.max(0, this.left - Math.min(dt, fadeSeconds / 4));
    return 1 - this.left / fadeSeconds;
  }
}
