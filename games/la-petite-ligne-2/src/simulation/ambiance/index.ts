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
import raw from '../../audio/musique/donnees/musique.json';
import { playableMusicTable } from '../../audio/musique/lancement';
import type { MusicTable } from '../../audio/musique/schemas';
import type { Content } from '../../donnees/charger';
import type { ReadonlyWorld, WorldState } from '../../etat/monde';
import { SIM_DT } from '../noyau/constantes';
import { sessionNowOf } from '../noyau/heure-session';
import type { GameSystem } from '../noyau/systemes';

/** Silences annoncés d'avance: au moins quinze minutes de pause, au rythme le plus serré. */
export const CALM_AHEAD = 4;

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

/** La table telle que la joue la régie; ses fautes, c'est elle qui les dit au journal. */
let table: MusicTable | null = null;
const hosts = new WeakMap<WorldState, HostCalm>();

const same = (a: Calm, b: Calm): boolean =>
  a.length === b.length && a.every(([from, to], i) => from === b[i]?.[0] && to === b[i][1]);

export const ambienceSystem: GameSystem = {
  id: 'ambiance',
  step(sim) {
    const { world, content } = sim;
    table ??= playableMusicTable(raw, null, new Set()).table;
    let host = hosts.get(world);
    if (host === undefined) {
      host = new HostCalm(table, content, world.seed);
      hosts.set(world, host);
    }
    const now = sessionNowOf(world);
    const calm = host.look(world, now === null ? world.tick * SIM_DT : now / 1000);
    // Un lieu quitté ne garde pas l'annonce de celui où l'on est.
    for (const [id, other] of Object.entries(world.places))
      if (id !== world.common.place) delete other.calm;
    const place = world.places[world.common.place];
    if (place === undefined || same(place.calm ?? [], calm)) return;
    if (calm.length === 0) delete place.calm;
    else place.calm = calm.map(([from, to]) => [from, to]);
    sim.touch('place');
  },
};
