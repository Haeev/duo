import { TRIP_SETTINGS } from './reglages';

/**
 * Ce que la première image trop longue retire au plus du délai du noir (s): une fenêtre réduite une
 * minute ne le vide pas d'un coup. Les suivantes comptent en entier: une machine lente, dont chaque
 * compilation dure cinq secondes, retrouve la lumière à temps elle aussi.
 */
const LONGEST_STEP = 3;

/**
 * Coupure au noir: départ et arrivée du train, partie qui s'ouvre. Le noir tient tant que les
 * programmes en scène se compilent (chacun fige une image), puis la lumière remonte.
 */
export class Cut {
  private left = 0;
  private hold = 0;
  private fresh = false;
  private stalled = false;

  constructor(
    private readonly settings: {
      readonly fadeSeconds: number;
      readonly holdSeconds: number;
    } = TRIP_SETTINGS,
  ) {}

  start(): void {
    this.left = this.settings.fadeSeconds;
    this.hold = this.settings.holdSeconds;
    this.fresh = true;
    this.stalled = false;
  }

  /** Le noir tient encore: ce qui se compile maintenant ne se voit pas. */
  get dark(): boolean {
    return this.left > 0 && this.hold > 0;
  }

  /** La coupure n'est pas finie: au noir, ou en train de remonter. */
  get running(): boolean {
    return this.left > 0;
  }

  /** Exposition de cette image (0: noir); `warm`: plus rien n'attend d'être compilé. */
  step(dt: number, warm: boolean): number {
    if (this.left <= 0) return 1;
    if (this.hold > 0 && !warm) {
      // La première image a chargé le lieu: rien n'a encore été compilé, elle ne compte pas.
      if (!this.fresh) this.hold -= this.stalled ? dt : Math.min(dt, LONGEST_STEP);
      if (!this.fresh && dt > LONGEST_STEP) this.stalled = true;
      this.fresh = false;
      return 0;
    }
    this.hold = 0;
    const { fadeSeconds } = this.settings;
    // Une image longue (la dernière compilation) n'avale pas le fondu.
    this.left = Math.max(0, this.left - Math.min(dt, fadeSeconds / 4));
    return 1 - this.left / fadeSeconds;
  }
}
