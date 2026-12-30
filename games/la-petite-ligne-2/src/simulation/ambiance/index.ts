/**
 * Les silences de la musique, calculés par l'hôte pour les deux machines. Chaque machine qui les
 * compterait depuis l'instant où elle voit une scène finir, ou depuis son propre lancement,
 * finirait par se taire sans l'autre. L'hôte annonce donc le silence en cours et les suivants, en
 * heure de session: chacune n'a qu'à lire l'heure. Plusieurs d'avance, car la pause de Duo arrête les
 * pas de l'hôte, pas la musique: l'annonce doit tenir jusqu'à la reprise.
 *
 * L'annonce vit dans l'état du lieu courant (`calm`), jamais dans la sauvegarde: l'heure de session
 * d'une autre séance ne veut plus rien dire. Tourne dans Node: seule la logique pure de `audio/musique/` est importée ici
 * (`tests/ambiance-pure.test.ts`).
 */
import { SharedQuiet, type Calm } from '../../audio/musique/calme';
import { ContextReader } from '../../audio/musique/contexte';
import ambienceRaw from '../../audio/donnees/ambiances.json';
import raw from '../../audio/musique/donnees/musique.json';
import { playableMusicTable } from '../../audio/musique/lancement';
import { isAboard, type MusicContext } from '../../audio/musique/choix';
import type { MusicTable } from '../../audio/musique/schemas';
import type { Content } from '../../donnees/charger';
import type { ReadonlyWorld, WorldState } from '../../etat/monde';
import { SIM_DT } from '../noyau/constantes';
import { readPlaces } from './lieux';
import { HostHush } from './silence';
import { HostTheme } from './theme';
import { sessionNowOf } from '../noyau/heure-session';
import type { GameSystem } from '../noyau/systemes';

/** Silences annoncés d'avance: au moins quinze minutes de pause, au rythme le plus serré. */
export const CALM_AHEAD = 5;

/** Rejouée au retour d'une pause: au-delà d'une heure, ce qui précède ne change plus rien. */
const REPLAY_SECONDS = 3600;

const same = (a: Calm, b: Calm): boolean =>
  a.length === b.length && a.every(([from, to], i) => from === b[i]?.[0] && to === b[i][1]);

/** Suit le monde de l'hôte et tient l'annonce à jour. */
export class HostCalm {
  private readonly shared: SharedQuiet;
  private readonly reader: ContextReader;
  private readonly welcome: HostTheme;
  /** Départ du thème dont la minute garantie est déjà comptée. */
  private counted: number | null = null;
  private place: string | null = null;
  private riding = false;
  private holdUntil = 0;
  private slot = Number.NaN;
  private calm: Calm = [];
  private paused = false;
  private last: { readonly context: MusicContext; readonly time: number } | null = null;

  constructor(
    private readonly table: MusicTable,
    content: Content,
    seed: number,
  ) {
    this.shared = new SharedQuiet(table, seed, () => content.settings.clock.secondsPerHour);
    this.reader = new ContextReader(table, content);
    this.welcome = new HostTheme(table);
  }

  /** Le thème d'arrivée: 0, il attend; sinon l'heure de session (s) où il part; `undefined`: rien. */
  get theme(): number | undefined {
    return this.welcome.told;
  }

  /** Duo met la partie en pause: les pas s'arrêtent sur les deux machines (`GameSystem.interrupt`). */
  pause(): void {
    this.paused = true;
    this.welcome.pause();
  }

  /** À chaque pas; `time`: heure de session (s). Ne recalcule qu'à la cadence de la régie. */
  look(world: ReadonlyWorld, time: number): Calm {
    const { timing, arrivals } = this.table;
    this.welcome.step(world, time);
    const slot = Math.floor(time / timing.tickSeconds);
    if (slot === this.slot) return this.calm;
    this.slot = slot;
    this.replay(time);
    const now = this.reader.read(world, null, time);
    this.last = { context: now, time };
    const rode = this.riding;
    this.riding = isAboard(now.phase);
    if (now.place !== this.place && !this.riding) {
      this.place = now.place;
      this.shared.arrive();
      // Le thème d'arrivée joue d'abord: la musique garantie ne compte qu'après lui. L'annonce part
      // tout de suite: une pause pendant le thème ne doit pas la trouver vide.
      const stop = rode ? timing.trainStopSeconds : 0;
      this.holdUntil = now.place in arrivals ? time + stop + timing.arrivalHoldSeconds : time;
      return this.tell(this.shared.upcoming(now, this.holdUntil, CALM_AHEAD));
    }
    if (this.welcome.at !== null && this.welcome.at !== this.counted) {
      // L'heure du thème est connue: la minute garantie se compte de là, pas de la descente.
      this.counted = this.welcome.at;
      this.holdUntil = this.welcome.at + timing.arrivalHoldSeconds;
      this.shared.arrive();
      return this.tell(this.shared.upcoming(now, this.holdUntil, CALM_AHEAD));
    }
    return time < this.holdUntil
      ? this.calm
      : this.tell(this.shared.upcoming(now, time, CALM_AHEAD));
  }

  /**
   * Une pause a arrêté les pas, pas la musique: les silences entendus depuis comptent, sinon la suite
   * se croirait encore dans la plage de jeu d'avant et se tairait une seconde fois.
   */
  private replay(time: number): void {
    const { tickSeconds } = this.table.timing;
    const { paused } = this;
    this.paused = false;
    if (this.last === null || time - this.last.time <= 2 * tickSeconds) return;
    const { context } = this.last;
    if (paused && this.last.time < this.holdUntil) {
      // Le thème d'arrivée a attendu la fin de la pause (`regie.ts`): la musique garantie aussi.
      this.holdUntil += time - this.last.time;
      this.shared.arrive();
      this.tell(this.shared.upcoming(context, this.holdUntil, CALM_AHEAD));
      return;
    }
    const from = Math.max(this.last.time + tickSeconds, this.holdUntil, time - REPLAY_SECONDS);
    for (let t = from; t < time; t += tickSeconds) this.shared.upcoming(context, t, 0);
  }

  /** La même référence tant que rien ne change: la tranche « lieu » ne part pas pour rien. */
  private tell(next: Calm): Calm {
    const calm = next.map(([from, to]) => [Math.round(from), Math.round(to)] as const);
    if (!same(this.calm, calm)) this.calm = calm;
    return this.calm;
  }
}

/** La table telle que la joue la régie; ses fautes, c'est elle qui les dit au journal. */
let table: MusicTable | null = null;
const hosts = new WeakMap<WorldState, { readonly calm: HostCalm; readonly hush: HostHush }>();

export const ambienceSystem: GameSystem = {
  id: 'ambiance',
  step(sim) {
    const { world, content } = sim;
    table ??= playableMusicTable(raw, null, new Set()).table;
    let host = hosts.get(world);
    if (host === undefined) {
      host = {
        calm: new HostCalm(table, content, world.seed),
        hush: new HostHush(readPlaces(ambienceRaw), table.timing.themeNoticeSeconds),
      };
      hosts.set(world, host);
    }
    const now = sessionNowOf(world);
    const time = now === null ? world.tick * SIM_DT : now / 1000;
    const calm = host.calm.look(world, time);
    const hush = host.hush.look(world, time);
    // Un lieu quitté ne garde pas l'annonce de celui où l'on est.
    for (const [id, other] of Object.entries(world.places))
      if (id !== world.common.place) {
        delete other.calm;
        delete other.theme;
        delete other.hush;
      }
    const place = world.places[world.common.place];
    if (place === undefined) return;
    const { theme } = host.calm;
    if (place.theme !== theme) {
      if (theme === undefined) delete place.theme;
      else place.theme = theme;
      sim.touch('place');
    }
    if (!same(place.hush ?? [], hush)) {
      if (hush.length === 0) delete place.hush;
      else place.hush = hush.map(([from, to]) => [from, to]);
      sim.touch('place');
    }
    if (same(place.calm ?? [], calm)) return;
    if (calm.length === 0) delete place.calm;
    else place.calm = calm.map(([from, to]) => [from, to]);
    sim.touch('place');
  },
  interrupt(sim, _player, why) {
    if (why !== 'pause') return;
    const host = hosts.get(sim.world);
    host?.calm.pause();
    host?.hush.pause();
  },
};
