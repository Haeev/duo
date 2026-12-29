/**
 * Quand la musique se tait, pour les deux joueurs à la fois. Ils sont dans la même pièce: chacun a
 * l'air de sa zone, mais les silences suivent ce qui joue hors de toute zone, la même chose sur les
 * deux machines. Qui part à la rivière et en revient retrouve donc le silence de l'autre.
 * Logique pure (testée dans Node).
 */
import { choose, type MusicChoice, type MusicContext } from './choix';
import { Silences } from './rythme';
import type { MusicTable, Pacing } from './schemas';

/** Où en est ce morceau à cette heure de session (s dans la boucle). */
export function loopPosition(table: MusicTable, track: string, time: number): number {
  const seconds = table.tracks[track]?.seconds;
  if (seconds === undefined) return 0;
  const position = time % seconds;
  return position < 0 ? position + seconds : position;
}

export class SharedQuiet {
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

  /** `choice`: ce que cette machine joue dans `now`; `time`: heure de session (s). */
  quiet(now: MusicContext, choice: MusicChoice, time: number): boolean {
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

  private rhythm({ pacing }: MusicChoice): Pacing {
    return this.table.pacings[pacing] ?? null;
  }
}
