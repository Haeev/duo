/**
 * L'heure où marchent les passants. Une scène fige l'heure du jeu, pas la rue: ils prennent alors de
 * l'avance, comptée en pas de l'hôte (les mêmes sur les deux machines, arrêtés quand le jeu est en
 * pause), puis l'heure les rattrape pendant qu'ils marchent un peu moins vite. Leur heure ne recule
 * ni ne saute jamais. Elle garde ce que l'horloge du jeu disait à chacune de ses minutes: la densité
 * et les trams se lisent là.
 */
import type { CrowdClock } from '../../simulation/foule';
import { SIM_DT } from '../../simulation/noyau/constantes';

export const CROWD_AHEAD = {
  /** Allure des passants pendant que l'heure les rattrape (part de leur pas). */
  pace: 0.8,
  /** La nuit, une reprise: l'heure saute de plus de tant de minutes, à plus de tant de fois son allure. */
  jump: { minutes: 5, rate: 20 },
  /** Passé ces minutes de jeu, plus personne n'est parti avant: l'histoire s'oublie. */
  memory: 360,
} as const;

/** Deux heures à moins de cela (minutes) sont la même. */
const SAME_MINUTE = 1e-6;

/** À partir de `shown`, l'heure du jeu part de `game` et avance de `rate` par minute montrée. */
interface Knot {
  readonly shown: number;
  readonly game: number;
  readonly rate: number;
}

export class CrowdAhead implements CrowdClock {
  private knots: Knot[] = [];
  private tick = Number.NaN;
  private minutes = Number.NaN;
  private lead = 0;
  slack = 0;

  /** `secondsPerMinute`: secondes réelles par minute de jeu. */
  constructor(private readonly secondsPerMinute: number) {}

  /** Ce que les passants ont d'avance (minutes). */
  get minutesAhead(): number {
    return this.lead;
  }

  /**
   * L'état reçu, à chaque image où le lieu est chargé, que la rue se voie ou non: un joueur qui sort
   * d'une pièce y retrouve les passants que l'autre voit. `minutes`: l'heure du jeu, continue à minuit.
   */
  follow(tick: number, minutes: number): void {
    const { pace, jump } = CROWD_AHEAD;
    const ran = ((tick - this.tick) * SIM_DT) / this.secondsPerMinute;
    const moved = minutes - this.minutes;
    const skips = moved > jump.minutes && moved > ran * jump.rate;
    if (!(ran >= 0 && moved >= 0) || skips) {
      this.knots = [];
      this.lead = 0;
      this.slack = 0;
    } else {
      // Des pas sans que l'heure avance d'autant: elle est restée figée.
      if (ran - moved > SAME_MINUTE) {
        this.turn(0);
        this.lead += ran - moved;
        this.slack = Math.max(this.slack, this.lead);
      }
      if (this.lead > 0 && moved > 0) {
        this.turn(1 / pace);
        // Rattrapés en cours de route: la suite est à l'heure du jeu.
        const met = this.lead / (1 - pace);
        this.lead = Math.max(0, this.lead - (1 - pace) * moved);
        if (moved >= met)
          this.knots.push({ shown: this.minutes + met, game: this.minutes + met, rate: 1 });
      }
    }
    this.tick = tick;
    this.minutes = minutes;
    this.forget(minutes + this.lead);
  }

  private turn(rate: number): void {
    if (this.knots.at(-1)?.rate === rate) return;
    this.knots.push({ shown: this.minutes + this.lead, game: this.minutes, rate });
  }

  private forget(now: number): void {
    const last = this.knots.at(-1);
    if (last?.rate !== 1 || now - last.shown < CROWD_AHEAD.memory) return;
    this.knots = [];
    this.slack = 0;
  }

  gameAt(shown: number): number {
    for (let i = this.knots.length - 1; i >= 0; i--) {
      const knot = this.knots[i];
      if (knot === undefined || shown < knot.shown) continue;
      return knot.game + (shown - knot.shown) * knot.rate;
    }
    return shown;
  }

  shownAt(game: number): number {
    for (let i = this.knots.length - 1; i >= 0; i--) {
      const knot = this.knots[i];
      // Au moment même où l'heure s'est figée, c'était avant la scène.
      if (knot === undefined || game <= knot.game) continue;
      return knot.rate === 0 ? knot.shown : knot.shown + (game - knot.game) / knot.rate;
    }
    return game;
  }
}
