/**
 * Ce que l'état du jeu dit à la musique: lieu, heure, météo, fêtes, scène et ses temps. Lu par la
 * régie de chaque machine et, chez l'hôte, par le calcul des silences (`simulation/ambiance/`).
 * Logique pure: aucun son, rien du navigateur.
 */
import type { Content } from '../../donnees/charger';
import type { ReadonlyWorld } from '../../etat/monde';
import { calendarOf, occursOn } from '../../simulation/monde/calendrier';
import { sceneSeenOn } from '../../simulation/quetes/faits';
import { evaluate } from '../../simulation/regles/conditions';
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
): Pick<MusicContext, 'events' | 'eventStarts'> {
  const list = (content.time.events[world.common.place] ?? []).filter(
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

/** Le souvenir d'une scène finie peut arriver après sa fin (deux tranches): il est tenu pour acquis (s). */
const MEMORY_LAG_SECONDS = 2;

/** Lit le contexte; retient seulement depuis quand la scène en cours a atteint chacun de ses temps. */
export class ContextReader {
  private scene: string | null = null;
  private ended: { readonly id: string; readonly at: number } | null = null;
  private readonly beatStarts: number[] = [];
  /** Première lecture: une scène déjà en cours vient d'une sauvegarde, ses coups sont passés. */
  private opening = true;
  private readonly seenNames: readonly string[];

  constructor(
    private readonly table: MusicTable,
    private readonly content: Content,
  ) {
    this.seenNames = [...new Set(table.rules.flatMap(({ when }) => when.seen ?? []))];
  }

  /** `now`: une horloge en secondes, toujours la même d'un appel à l'autre. */
  read(world: ReadonlyWorld, zone: string | null, now: number): MusicContext {
    const { content } = this;
    const { place, weather, phase, day, story } = world.common;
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
      seen: this.seenToday(world, now),
      ...eventsNow(world, content),
      own: content.places[place]?.def.music ?? null,
    };
  }

  private sceneNow(
    world: ReadonlyWorld,
    now: number,
  ): Pick<MusicContext, 'scene' | 'beat' | 'beatAges'> {
    const run = world.common.story?.scene ?? null;
    const { beatStarts } = this;
    const ages = (): number[] => beatStarts.map((start) => now - start);
    const heard = { scene: this.scene, beat: beatStarts.length - 1, beatAges: ages() };
    // Lue d'une traite, la scène finit avant ses coups de cloche: on les laisse sonner.
    if (run === null && stillTolling(this.table, heard)) return heard;
    if (run?.id !== this.scene) beatStarts.length = 0;
    if (this.scene !== null && run === null) this.ended = { id: this.scene, at: now };
    this.scene = run?.id ?? null;
    if (run === null) return { scene: null };
    // Une scène trouvée en route (sauvegarde, ou reprise après avoir cédé la place) a joué les temps
    // d'avant: leurs coups de cloche sont passés, il n'y a rien à attendre.
    if (beatStarts.length === 0)
      while (beatStarts.length < run.beat) beatStarts.push(Number.NEGATIVE_INFINITY);
    while (beatStarts.length <= run.beat)
      beatStarts.push(this.opening ? Number.NEGATIVE_INFINITY : now);
    return { scene: run.id, beat: run.beat, beatAges: ages() };
  }

  /** Scènes nommées par la table que ce lieu a vécues aujourd'hui, lues dans l'état. */
  private seenToday(world: ReadonlyWorld, now: number): readonly string[] {
    const { place, day } = world.common;
    const scenes = this.content.places[place]?.scenes ?? {};
    const { ended } = this;
    const justEnded = ended !== null && now - ended.at < MEMORY_LAG_SECONDS ? ended.id : null;
    return this.seenNames.filter(
      (id) => id in scenes && (justEnded === id || sceneSeenOn(world, place, id) === day),
    );
  }
}
