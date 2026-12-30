/**
 * Ce que l'état du jeu dit à l'oreille: lieu, heure, météo, fêtes, scène et ses temps. Lu par la
 * régie de chaque machine, par ses ambiances (`Whereabouts`, `../moteur.ts`) et, chez l'hôte, par le
 * calcul des silences (`simulation/ambiance/`). Logique pure: aucun son, rien du navigateur.
 */
import * as v from 'valibot';
import listening from '../donnees/ecoute.json';
import type { Content } from '../../donnees/charger';
import type { ReadonlyWorld } from '../../etat/monde';
import { calendarOf, occursOn } from '../../simulation/monde/calendrier';
import { sceneSeenOn } from '../../simulation/quetes/faits';
import { evaluate } from '../../simulation/regles/conditions';
import { readRepaired } from '../reparation';
import { stillTolling, type MusicContext } from './choix';
import type { MusicTable } from './schemas';

/**
 * Événements du calendrier en cours et leur heure de début. Lus dans l'état, jamais retenus des
 * annonces: une reprise ou un invité qui rejoint n'en a pas. Commencé, un événement dure jusqu'à
 * son heure de fin, même si la scène vécue a retiré une de ses conditions (la première veillée).
 */
function eventsNow(
  world: ReadonlyWorld,
  content: Content,
  place: string,
): Pick<MusicContext, 'events' | 'eventStarts'> {
  const list = (content.time.events[place] ?? []).filter(
    (event) =>
      occursOn(content, event, world.common.day) &&
      evaluate(
        { world, content, actor: null },
        { type: 'event_is', events: [event.id], when: 'on' },
      ),
  );
  return {
    events: list.map((event) => event.id),
    eventStarts: Object.fromEntries(list.map((event) => [event.id, event.hours.from])),
  };
}

const seconds = (min: number, max: number) => v.pipe(v.number(), v.minValue(min), v.maxValue(max));
const ListeningSchema = v.strictObject({
  /** Le souvenir d'une scène finie peut arriver après sa fin (deux tranches): tenu pour acquis (s). */
  memoryLagSeconds: seconds(0, 10),
  /** Partie reprise en ville: ce qu'on attend au plus de ses sons avant la première image (s). */
  townWaitSeconds: seconds(0, 10),
  /** Image restée noire: le thème d'arrivée l'attend au plus ce temps, puis sonne quand même (s). */
  darkWaitSeconds: seconds(0, 60),
  /**
   * Ce que la première image trop longue de ce noir compte au plus (s): la même règle que le noir du
   * rendu (`rendu/voyage/coupure.ts`), sinon le thème partirait avant l'image d'une machine lente.
   */
  longestFrameSeconds: seconds(0.1, 10),
  /** Fichier illisible: attente (s) avant chaque nouvel essai (`../lecture.ts`). */
  retrySeconds: v.pipe(v.array(seconds(0.1, 60)), v.maxLength(5)),
  /** Une lecture sans réponse compte comme ratée après ce temps (s). */
  answerSeconds: seconds(1, 60),
});

/** Ce qui remplace un réglage abîmé: seul endroit où ces valeurs sont redites hors des données. */
export const SAFE_LISTENING: v.InferOutput<typeof ListeningSchema> = {
  memoryLagSeconds: 2,
  townWaitSeconds: 2,
  darkWaitSeconds: 10,
  longestFrameSeconds: 3,
  // Réglage abîmé: aucune redemande. Les attentes ne s'écrivent que dans les données.
  retrySeconds: [],
  answerSeconds: 10,
};

/** Lit `donnees/ecoute.json`; une faute coûte le réglage qu'elle touche, jamais le lancement. */
export function readListening(raw: unknown): {
  readonly table: v.InferOutput<typeof ListeningSchema>;
  readonly problems: readonly string[];
} {
  return readRepaired(ListeningSchema, 'ecoute.json', raw, {
    entries: {},
    safe: { ...SAFE_LISTENING },
  });
}

/** Ce que la musique et les ambiances lisent de la même façon; `../index.ts` en dit les fautes. */
export const LISTENING = readListening(listening);
const { memoryLagSeconds } = LISTENING.table;

/** Où est le duo pour l'oreille. */
export interface Around {
  /** Lieu entendu; vide: un wagon à quai dont on ne sait pas le nom (partie rejointe là). */
  readonly place: string;
  readonly phase: string;
  readonly scene: string | null;
  /** Dernier jour où cette scène de ce lieu a été vécue, `null`: jamais. */
  readonly seenOn: (scene: string) => number | null;
}

/**
 * Suit le lieu entendu et la dernière scène finie. Un trajet « déjà à quai » (`berthed`) ne roule
 * pas: jusqu'à la descente, le duo est encore dans le wagon arrêté, bien que `place` soit déjà le
 * lieu d'arrivée.
 */
export class Whereabouts {
  private left = '';
  private still = false;
  private scene: { readonly place: string; readonly id: string } | null = null;
  private ended: { readonly place: string; readonly id: string; readonly at: number } | null = null;

  /** Le dernier trajet vu était-il déjà à quai ? */
  get berthed(): boolean {
    return this.still;
  }

  /** `now`: une horloge en secondes, toujours la même d'un appel à l'autre. */
  read(world: ReadonlyWorld, now: number): Around {
    const { common } = world;
    if (common.phase === 'travel') this.still = common.travel?.arrival?.berthed === true;
    else this.left = common.place;
    const waiting = common.phase === 'travel' && this.still;
    const place = waiting ? this.left : common.place;
    const scene = common.story?.scene?.id ?? null;
    if (this.scene !== null && scene === null) this.ended = { ...this.scene, at: now };
    this.scene = scene === null ? null : { place, id: scene };
    const { ended } = this;
    return {
      place,
      phase: waiting ? 'day' : common.phase,
      scene,
      seenOn: (id) =>
        ended?.id === id && ended.place === place && now - ended.at < memoryLagSeconds
          ? common.day
          : sceneSeenOn(world, place, id),
    };
  }
}

/** Des coups de cloche dont la scène a cédé la place avant leur fin. */
interface Tail {
  readonly scene: string;
  readonly beatStarts: readonly number[];
}

/** Lit le contexte; retient seulement depuis quand la scène en cours a atteint chacun de ses temps. */
export class ContextReader {
  private readonly whereabouts = new Whereabouts();
  private scene: string | null = null;
  private beatStarts: number[] = [];
  private tail: Tail | null = null;
  /** Première lecture: une scène déjà en cours vient d'une sauvegarde, ses coups sont passés. */
  private opening = true;
  private readonly seenNames: readonly string[];

  constructor(
    private readonly table: MusicTable,
    private readonly content: Content,
  ) {
    this.seenNames = [
      ...new Set(table.rules.flatMap(({ when }) => [...(when.seen ?? []), ...(when.past ?? [])])),
    ];
  }

  /** `now`: une horloge en secondes, toujours la même d'un appel à l'autre. */
  read(world: ReadonlyWorld, zone: string | null, now: number): MusicContext {
    const { content } = this;
    const { weather, day, story } = world.common;
    const around = this.whereabouts.read(world, now);
    const { place, phase } = around;
    const scene = this.sceneNow(world, now);
    this.opening = false;
    return {
      place,
      zone,
      hour: (world.minutes / 60) % 24,
      weather,
      season: calendarOf(content, day).season,
      phase,
      ...scene,
      ending: story?.departure !== undefined || story?.ending !== undefined,
      ...this.lived(around, day),
      ...eventsNow(world, content, place),
      own: content.places[place]?.def.music ?? null,
    };
  }

  private sceneNow(
    world: ReadonlyWorld,
    now: number,
  ): Pick<MusicContext, 'scene' | 'beat' | 'beatAges'> {
    const run = world.common.story?.scene ?? null;
    const heard = ({ scene, beatStarts }: Tail): ReturnType<ContextReader['sceneNow']> => ({
      scene,
      beat: beatStarts.length - 1,
      beatAges: beatStarts.map((start) => now - start),
    });
    if ((run?.id ?? null) !== this.scene) {
      // Finie, ou chassée par une autre, avant la fin de ses coups de cloche: on les laisse sonner.
      if (this.scene !== null) {
        const past = { scene: this.scene, beatStarts: this.beatStarts };
        if (stillTolling(this.table, heard(past))) this.tail = past;
      }
      this.scene = run?.id ?? null;
      this.beatStarts = [];
    }
    const { beatStarts, tail } = this;
    if (run !== null) {
      // Une scène trouvée en route (sauvegarde, ou reprise après avoir cédé la place) a joué les temps
      // d'avant: leurs coups de cloche sont passés, il n'y a rien à attendre.
      if (beatStarts.length === 0)
        while (beatStarts.length < run.beat) beatStarts.push(Number.NEGATIVE_INFINITY);
      while (beatStarts.length <= run.beat)
        beatStarts.push(this.opening ? Number.NEGATIVE_INFINITY : now);
    }
    if (tail !== null) {
      const past = heard(tail);
      if (stillTolling(this.table, past)) return past;
      this.tail = null;
    }
    return run === null ? { scene: null } : heard({ scene: run.id, beatStarts });
  }

  /** Scènes nommées par la table que ce lieu a vécues, un jour (`past`) et aujourd'hui (`seen`). */
  private lived({ place, seenOn }: Around, day: number): Pick<MusicContext, 'seen' | 'past'> {
    const scenes = this.content.places[place]?.scenes ?? {};
    const past = this.seenNames.filter((id) => id in scenes && seenOn(id) !== null);
    return { past, seen: past.filter((id) => seenOn(id) === day) };
  }
}
