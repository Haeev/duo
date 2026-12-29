/**
 * Les silences de la musique, calculés par l'hôte pour les deux machines. Chaque machine qui les
 * compterait depuis l'instant où elle voit une scène finir, ou depuis son propre lancement,
 * finirait par se taire sans l'autre. L'hôte annonce donc le silence en cours et les suivants, en
 * heure de session: chacune n'a qu'à lire l'heure. Plusieurs d'avance, car la pause de Duo arrête les
 * pas de l'hôte, pas la musique: l'annonce doit tenir jusqu'à la reprise.
 *
 * Pas encore inscrit dans `SYSTEMS`: le champ de l'état qui portera l'annonce attend son lot.
 * Tourne dans Node: seule la logique pure de `audio/musique/` est importée ici
 * (`tests/ambiance-pure.test.ts`).
 */
import { SharedQuiet } from '../../audio/musique/calme';
import { ContextReader } from '../../audio/musique/contexte';
import type { MusicTable } from '../../audio/musique/schemas';
import type { Content } from '../../donnees/charger';
import type { ReadonlyWorld } from '../../etat/monde';

/** Silences dans l'ordre: début et fin de chacun, en secondes entières d'heure de session. */
export type Calm = readonly (readonly [from: number, to: number])[];

/** Silences annoncés d'avance: au moins quinze minutes de pause, au rythme le plus serré. */
export const CALM_AHEAD = 4;

/** La musique se tait-elle à cette heure de session (s) ? */
export function isCalm(calm: Calm, time: number): boolean {
  return calm.some(([from, to]) => time >= from && time < to);
}

/** Suit le monde de l'hôte et tient l'annonce à jour. */
export class HostCalm {
  private readonly shared: SharedQuiet;
  private readonly reader: ContextReader;
  private place: string | null = null;
  private holdUntil = 0;
  private slot = Number.NaN;
  private calm: Calm = [];

  constructor(
    private readonly table: MusicTable,
    content: Content,
    seed: number,
  ) {
    this.shared = new SharedQuiet(table, seed, () => content.settings.clock.secondsPerHour);
    this.reader = new ContextReader(table, content);
  }

  /** À chaque pas; `time`: heure de session (s). Ne recalcule qu'à la cadence de la régie. */
  look(world: ReadonlyWorld, time: number): Calm {
    const { timing, arrivals } = this.table;
    const slot = Math.floor(time / timing.tickSeconds);
    if (slot === this.slot) return this.calm;
    this.slot = slot;
    const now = this.reader.read(world, null, time);
    if (now.place !== this.place) {
      this.place = now.place;
      this.shared.arrive();
      // Le thème d'arrivée joue d'abord: la musique garantie ne compte qu'après lui.
      this.holdUntil = now.place in arrivals ? time + timing.arrivalHoldSeconds : time;
    }
    const next = time < this.holdUntil ? [] : this.shared.upcoming(now, time, CALM_AHEAD);
    this.calm = next.map(([from, to]) => [Math.round(from), Math.round(to)]);
    return this.calm;
  }
}
