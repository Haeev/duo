/**
 * Quand la musique se tait, pour les deux joueurs à la fois. Ils sont dans la même pièce: chacun a
 * l'air de sa zone, mais les silences suivent ce qui joue hors de toute zone, la même chose sur les
 * deux machines. Qui part à la rivière et en revient retrouve donc le silence de l'autre.
 * Logique pure (testée dans Node).
 */
import { choose, type MusicChoice, type MusicContext } from './choix';
import { Silences } from './rythme';
import type { MusicTable, Pacing } from './schemas';

/** Silences dans l'ordre: début et fin de chacun, en secondes entières d'heure de session. */
export type Calm = readonly (readonly [from: number, to: number])[];

/** La musique se tait-elle à cette heure de session (s) ? */
export function isCalm(calm: Calm, time: number): boolean {
  return calm.some(([from, to]) => time >= from && time < to);
}

/** Où en est ce morceau à cette heure de session (s dans la boucle). */
export function loopPosition(table: MusicTable, track: string, time: number): number {
  const seconds = table.tracks[track]?.seconds;
  if (seconds === undefined) return 0;
  const position = time % seconds;
  return position < 0 ? position + seconds : position;
}

/**
 * L'heure du jeu a sauté de plus que ceci (s réelles) sans que le temps passe: le duo a dormi ou
 * voyagé. La musique reprend sur une plage entière, pas dans le silence d'avant.
 */
const LEAP_SECONDS = 30;

export class SharedQuiet {
  private seen: { readonly hour: number; readonly time: number } | null = null;
  private readonly silences: Silences;

  constructor(
    private readonly table: MusicTable,
    seed: number,
    /** Durée réelle d'une heure de jeu (s). */
    private readonly secondsPerHour: () => number,
  ) {
    this.silences = new Silences(seed, table.timing.arrivalPlaySeconds);
  }

  /** On arrive dans un lieu. */
  arrive(): void {
    this.silences.arrive();
  }

  /**
   * Le silence en cours et les suivants (heure de session, s), si rien ne change d'ici là; vide: ce
   * qui joue ici n'en a pas. Pour l'hôte, qui les annonce aux deux machines.
   */
  upcoming(now: MusicContext, time: number, count: number): readonly (readonly [number, number])[] {
    const choice = choose(this.table, { ...now, zone: null });
    this.quiet({ ...now, zone: null }, choice, time);
    if (choice.track === null || this.rhythm(choice) === null) return [];
    return this.silences.upcoming(time, this.table.tracks[choice.track]?.seconds ?? 0, count);
  }

  /** `choice`: ce que cette machine joue dans `now`; `time`: heure de session (s). */
  quiet(now: MusicContext, choice: MusicChoice, time: number): boolean {
    if (this.leapt(now.hour, time)) this.silences.renew();
    const common = now.zone === null ? choice : choose(this.table, { ...now, zone: null });
    // Rien ne joue hors de la zone: elle a son propre rythme.
    const lead = common.track === null ? choice : common;
    const name = lead.entrance ? (lead.rule ?? lead.pacing) : lead.pacing;
    const quiet = this.silences.quiet(
      name,
      lead.track === null ? null : this.rhythm(lead),
      time,
      loopPosition(this.table, lead.track ?? '', time),
      lead.openSince === null ? null : (lead.openSince * this.secondsPerHour()) / 60,
    );
    return quiet && choice.track !== null && this.rhythm(choice) !== null;
  }

  private leapt(hour: number, time: number): boolean {
    const before = this.seen;
    this.seen = { hour, time };
    if (before === null) return false;
    const played = ((hour - before.hour + 24) % 24) * this.secondsPerHour();
    // Un pas en arrière d'une fraction de minute (l'heure reçue de l'hôte) n'est pas un tour de cadran.
    return played < 23 * this.secondsPerHour() && played - (time - before.time) > LEAP_SECONDS;
  }

  private rhythm({ pacing }: MusicChoice): Pacing {
    return this.table.pacings[pacing] ?? null;
  }
}
