/**
 * Les silences de la musique, calculés par l'hôte pour les deux machines. Chaque machine qui les
 * compterait depuis l'instant où elle voit une scène finir, ou depuis son propre lancement,
 * finirait par se taire sans l'autre. L'hôte annonce donc le silence en cours ou le prochain, en
 * heure de session: chacune n'a qu'à lire l'heure.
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

/** Un silence: début et fin, en secondes entières d'heure de session. */
export type Calm = readonly [from: number, to: number];

/** La musique se tait-elle à cette heure de session (s) ? */
export function isCalm(calm: Calm | null, time: number): boolean {
  return calm !== null && time >= calm[0] && time < calm[1];
}

/** Suit le monde de l'hôte et tient l'annonce à jour. */
export class HostCalm {
  private readonly shared: SharedQuiet;
  private readonly reader: ContextReader;
  private place: string | null = null;
  private holdUntil = 0;
  private slot = Number.NaN;
  private calm: Calm | null = null;

  constructor(
    private readonly table: MusicTable,
    content: Content,
    seed: number,
  ) {
    this.shared = new SharedQuiet(table, seed, () => content.settings.clock.secondsPerHour);
    this.reader = new ContextReader(table, content);
  }

  /** À chaque pas; `time`: heure de session (s). Ne recalcule qu'à la cadence de la régie. */
  look(world: ReadonlyWorld, time: number): Calm | null {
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
    const next = time < this.holdUntil ? null : this.shared.upcoming(now, time);
    this.calm = next === null ? null : [Math.round(next[0]), Math.round(next[1])];
    return this.calm;
  }
}
