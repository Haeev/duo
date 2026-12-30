/**
 * L'heure du thème d'arrivée, décidée par l'hôte pour les deux machines. Dans la même pièce, chacune
 * qui le jouerait dès sa propre image revenue le ferait entendre deux fois, décalé, sous la musique du
 * lieu de l'autre. Le thème part donc une fois le train arrêté et les deux images revenues, à une
 * heure de session annoncée un peu d'avance. Une image qui reste noire ne le retient pas plus que
 * `darkWaitSeconds`; un joueur qui n'est pas là ne dit rien, donc ne retient personne.
 */
import { Whereabouts, LISTENING } from '../../audio/musique/contexte';
import { isAboard } from '../../audio/musique/choix';
import type { MusicTable } from '../../audio/musique/schemas';
import type { ReadonlyWorld } from '../../etat/monde';
import { someoneInTheDark } from '../voyage/noir';

export class HostTheme {
  private readonly whereabouts = new Whereabouts();
  private place: string | null = null;
  private riding = false;
  /** En trajet vers un lieu à thème: dit d'avance, l'invité l'a donc avant de descendre. */
  private coming = false;
  /** Le train freine-t-il à cette arrivée ? */
  private stop = 0;
  /** Pas avant cette heure (s); `null`: rien n'attend. */
  private from: number | null = null;
  private litSince: number | null = null;
  /** Dernier pas avant la pause de Duo en cours (s); `null`: les pas n'ont pas été arrêtés. */
  private pausedAt: number | null = null;
  private last: number | null = null;
  /** Heure annoncée, `null`: pas encore. */
  at: number | null = null;

  constructor(private readonly table: MusicTable) {}

  /** L'annonce à écrire dans l'état du lieu; `undefined`: aucune. */
  get told(): number | undefined {
    if (this.at !== null) return this.at;
    return this.from !== null || this.coming ? 0 : undefined;
  }

  /**
   * Duo arrête les pas des deux machines. Un saut de l'heure ne le dit pas: une longue image chez
   * l'hôte en fait un aussi, et l'autre machine, elle, joue le thème à l'heure annoncée.
   */
  pause(): void {
    this.pausedAt ??= this.last;
  }

  /** À chaque pas; `time`: heure de session (s). */
  step(world: ReadonlyWorld, time: number): void {
    const { timing, arrivals } = this.table;
    const { themeNoticeSeconds: notice } = timing;
    const before = this.pausedAt;
    this.pausedAt = null;
    this.last = time;
    const { place, phase } = this.whereabouts.read(world, time);
    const rode = this.riding;
    this.riding = phase === 'travel';
    this.coming = world.common.phase === 'travel' && world.common.place in arrivals;
    if (place !== this.place && !isAboard(phase)) {
      this.place = place;
      this.stop = rode ? timing.trainStopSeconds : 0;
      this.at = null;
      this.litSince = null;
      this.from = place in arrivals ? time + this.stop : null;
    } else if (before !== null && this.waited(before)) {
      // Il attendait quand la pause est tombée: l'invité descend peut-être seulement maintenant.
      this.at = null;
      this.litSince = null;
      this.from = time + this.stop;
    }
    if (this.at !== null && time >= this.at + timing.arrivalHoldSeconds) this.at = null;
    if (this.from === null) return;
    if (someoneInTheDark(world)) this.litSince = null;
    else this.litSince ??= time;
    const seen = this.litSince !== null && time - this.litSince >= notice;
    const late = time >= this.from + LISTENING.table.darkWaitSeconds;
    if (!seen && !late) return;
    if (time + notice < this.from) return;
    this.at = Math.ceil(Math.max(this.from, time + notice));
    this.from = null;
  }

  private waited(time: number): boolean {
    return this.from !== null || (this.at !== null && this.at > time);
  }
}
