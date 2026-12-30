/**
 * Les silences de l'ambiance écrits pour une scène (`places` d'`ambiances.json`), décidés par l'hôte:
 * dans la même pièce, une machine qui se tairait seule serait couverte par l'autre. Il annonce le début
 * et la fin en secondes d'heure de session, un peu d'avance: les deux n'ont qu'à lire l'heure.
 */
import type { Calm } from '../../audio/musique/calme';
import { Whereabouts } from '../../audio/musique/contexte';
import type { ReadonlyWorld } from '../../etat/monde';
import type { AmbiencePlaces } from './lieux';

/** Silences annoncés à la fois (`hush` de `etat/lieu.ts`). */
const MOST = 5;

export class HostHush {
  private readonly whereabouts = new Whereabouts();
  private place: string | null = null;
  private scene: string | null = null;
  /** Silences de la scène en cours déjà annoncés, par leur rang dans la table. */
  private said = new Set<number>();
  private hush: Calm = [];
  /** Première lecture: une scène déjà en cours vient d'une sauvegarde, ses silences sont passés. */
  private opening = true;
  private last = 0;
  private paused = false;

  constructor(
    private readonly places: AmbiencePlaces,
    /** Laissé à l'annonce pour parvenir à l'autre machine (s). */
    private readonly notice: number,
  ) {}

  /** Duo arrête les pas des deux machines (`GameSystem.interrupt`). */
  pause(): void {
    this.paused = true;
  }

  /** À chaque pas; `time`: heure de session (s). La même référence tant que rien ne change. */
  look(world: ReadonlyWorld, time: number): Calm {
    const { place } = this.whereabouts.read(world, time);
    if (place !== this.place) {
      this.place = place;
      this.keep([]);
    }
    if (this.paused) this.resume(time);
    this.last = time;
    const run = world.common.story?.scene ?? null;
    if ((run?.id ?? null) !== this.scene) {
      this.scene = run?.id ?? null;
      this.said.clear();
    }
    const next = this.hush.filter(([, to]) => to > time);
    if (run !== null)
      for (const [index, silence] of (this.places[place]?.silences ?? []).entries()) {
        if (silence.scene !== run.id || run.beat < silence.fromBeat || this.said.has(index))
          continue;
        this.said.add(index);
        if (this.opening || next.length >= MOST) continue;
        const from = Math.ceil(time + this.notice + silence.afterSeconds);
        next.push([from, from + silence.seconds]);
      }
    this.opening = false;
    this.keep(next);
    return this.hush;
  }

  /** Ce qui n'avait pas commencé attend la fin de la pause, comme la scène. */
  private resume(time: number): void {
    this.paused = false;
    const gap = Math.ceil(time - this.last);
    this.keep(
      this.hush.map(([from, to]) => (from > this.last ? [from + gap, to + gap] : [from, to])),
    );
  }

  private keep(next: Calm): void {
    const same =
      next.length === this.hush.length &&
      next.every(([from, to], i) => from === this.hush[i]?.[0] && to === this.hush[i][1]);
    if (!same) this.hush = next;
  }
}
