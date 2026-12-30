/** Passage de l'état aux messages de tranche, et retour. Pur: testé sans réseau. */
import type { Content } from '../donnees/charger';
import type { GestureRun, SceneRun, StoryState } from '../donnees/schemas/scene';
import type { CommonState } from '../etat/commun';
import { slowOf, withoutFields } from '../etat/joueur';
import { slowOfPlace } from '../etat/lieu';
import type { Slice, WorldState } from '../etat/monde';
import type { CommonWire, FastMessage, SliceMessage } from './canaux';

const encoder = new TextEncoder();

/** Taille d'un message une fois sérialisé, en octets (ce que le SDK mesure). */
export function byteLength(message: unknown): number {
  return encoder.encode(JSON.stringify(message)).length;
}

export function currentPlace(world: WorldState): WorldState['places'][string] {
  const place = world.places[world.common.place];
  if (place === undefined) throw new Error(`lieu courant sans état: ${world.common.place}`);
  return place;
}

/** La scène en cours sans ses deux minuteries d'hôte (lecteur seul, touche relâchée depuis peu). */
function sceneForGuest(run: SceneRun): SceneRun {
  const { gestures, ...shown } = run;
  delete shown.readAt;
  if (gestures === undefined) return shown;
  const seen = (g: GestureRun): GestureRun =>
    g.tried === undefined
      ? { down: g.down, since: g.since }
      : { down: g.down, since: g.since, tried: g.tried };
  return { ...shown, gestures: [seen(gestures[0]), seen(gestures[1])] };
}

/** Une scène rangée: ce que lisent son dernier appel et le carnet, le reste remis à neuf. */
function shelvedForGuest({ id, place, beat, roleA, parts }: SceneRun): SceneRun {
  return {
    ...{ id, place, beat, since: 0, roleA, read: [false, false], parts },
    camera: null,
    fade: 'clear',
  };
}

/** La scène qui se joue ici: celle d'un lieu quitté ne se montre à personne (AJ07, GK3). */
function sceneHere(common: Pick<CommonState, 'place' | 'story'>): SceneRun | null {
  const run = common.story?.scene ?? null;
  return run?.place === common.place ? run : null;
}

/**
 * L'état que l'hôte affiche: le sien, moins la scène du lieu quitté, qu'il ne range qu'au retour de
 * la lumière chez l'autre. Une copie seulement dans ce cas, une fois par pas.
 */
export function createHostView(world: WorldState): () => WorldState {
  let copy: { readonly tick: number; readonly world: WorldState } | null = null;
  return () => {
    const { common, tick } = world;
    const { story } = common;
    if (story === undefined || story.scene === null || sceneHere(common) !== null) return world;
    if (copy?.tick !== tick)
      copy = {
        tick,
        world: { ...world, common: { ...common, story: { ...story, scene: null } } },
      };
    return copy.world;
  };
}

/**
 * Ce que l'invité lit de l'histoire: la scène qui se joue, la rame et ses heures, les suites
 * suivies, la fin de chapitre, et où mène un départ demandé (chaque machine en charge les lots
 * d'avance, `foreseenPlaces`), et les scènes rangées de ce lieu: son carnet dit alors la même chose
 * que celui de l'hôte (QF01). Restent chez l'hôte (il les sauvegarde): la file, les scènes rangées
 * d'un autre lieu, la fin et l'heure du départ, qui a appelé la rame et ce qui la retient.
 *
 * Du lieu quitté, rien ne part (QF02): ses annonces de demain et sa scène n'ont pas de rang au lieu
 * d'arrivée et partiraient en toutes lettres. L'hôte recalcule les annonces au pas même de la
 * descente, et range ou finit la scène au retour du jour: la tranche repart alors, juste.
 */
function commonForGuest(state: CommonState): CommonState {
  const common = { ...state };
  delete common.dark;
  if (common.phase === 'travel') delete common.outlook;
  if (common.story === undefined) return common;
  const { tracked, train, ending, departure } = common.story;
  const scene = sceneHere(common);
  const story: StoryState = {
    tracked,
    scene: scene === null ? null : sceneForGuest(scene),
    queue: [],
  };
  // En voyage, personne ne peut y répondre: elles partent à l'arrivée.
  const shelved = common.travel === null ? (common.story.paused ?? []) : [];
  const here = shelved.filter((run) => run.place === common.place);
  if (here.length > 0) story.paused = here.map(shelvedForGuest);
  if (ending !== undefined) story.ending = ending;
  // Un voyage déjà commencé dit lui-même où l'on va.
  if (departure !== undefined && common.travel === null)
    story.departure = { to: departure.to, since: departure.since, ending: null };
  // Une rame ne se voit que dans son lieu.
  if (train?.place === common.place)
    story.train = { event: train.event, place: train.place, from: train.from, to: train.to };
  return { ...common, story };
}

export function sliceMessage<S extends Slice>(world: WorldState, slice: S): SliceMessage<S>;
export function sliceMessage(world: WorldState, slice: Slice): SliceMessage<Slice> {
  const tick = world.tick;
  switch (slice) {
    case 'common':
      return { tick, seed: world.seed, common: commonForGuest(world.common) };
    case 'players':
      return { tick, players: [slowOf(world.players[0]), slowOf(world.players[1])] };
    case 'progress':
      return { tick, progress: world.progress };
    case 'place':
      return { tick, id: world.common.place, place: slowOfPlace(currentPlace(world)) };
  }
}

type Wired = CommonWire['common'];

/** Le lieu courant ne se redit pas: seul un autre lieu est écrit. */
function withoutHere<T extends { place: string }>(
  item: T,
  here: string,
): Omit<T, 'place'> & { place?: string } {
  const { place, ...rest } = item;
  return place === here ? rest : { ...rest, place };
}

/** Le rang d'une scène dans les fiches de ce lieu, le même des deux côtés; `null`: sans fiche. */
function sceneRank(content: Content, place: string, id: string): number | null {
  const rank = Object.keys(content.places[place]?.scenes ?? {}).indexOf(id);
  return rank === -1 ? null : rank;
}

function sceneAt(content: Content, place: string, rank: number): string | undefined {
  return Object.keys(content.places[place]?.scenes ?? {})[rank];
}

type SceneWire = NonNullable<NonNullable<Wired['story']>['scene']>;

type Pair = SceneRun['parts'];
type PairWire = SceneWire['parts'];

function packPair([a, b]: Pair): PairWire {
  return a ? (b ? 3 : 1) : b ? 2 : 0;
}

function unpackPair(bits: number): Pair {
  return [(bits & 1) !== 0, (bits & 2) !== 0];
}

/** La scène en cours, toujours du lieu courant: son rang; sans fiche, son nom. */
function packScene(run: SceneRun, here: string, content: Content): SceneWire {
  // Son lieu ne voyage pas: c'est toujours le lieu courant.
  return {
    ...withoutFields(run, ['place']),
    id: sceneRank(content, here, run.id) ?? run.id,
    read: packPair(run.read),
    parts: packPair(run.parts),
  };
}

/** `null`: un rang que ces fiches n'ont pas (deux versions du jeu, déjà refusées à l'entrée). */
function unpackScene(wire: SceneWire, here: string, content: Content): SceneRun | null {
  const id = typeof wire.id === 'number' ? sceneAt(content, here, wire.id) : wire.id;
  if (id === undefined) return null;
  return {
    ...wire,
    place: here,
    id,
    read: unpackPair(wire.read),
    parts: unpackPair(wire.parts),
  };
}

/** Temps d'une scène au plus (`SceneSchema.beats`), et valeurs de son rôle `a` et de ses parties. */
const [BEATS, ROLES, PAIRS] = [200, 2, 4];

/**
 * Une scène rangée en un seul nombre: son rang dans les fiches du lieu, son temps, son rôle `a`, ses
 * parties faites. Écrits l'un après l'autre, huit scènes rangées passaient la réserve de la tranche.
 */
function shelvedCode(run: SceneRun, here: string, content: Content): number[] {
  const rank = sceneRank(content, here, run.id);
  if (rank === null) return [];
  return [((rank * BEATS + run.beat) * ROLES + run.roleA) * PAIRS + packPair(run.parts)];
}

function shelvedOf(code: number, here: string, content: Content): SceneRun[] {
  const scene = Math.floor(code / (ROLES * PAIRS));
  const id = sceneAt(content, here, Math.floor(scene / BEATS));
  if (id === undefined) return [];
  const roleA = Math.floor(code / PAIRS) % ROLES === 1 ? 1 : 0;
  return [
    shelvedForGuest({
      ...{ id, place: here, beat: scene % BEATS, since: 0, roleA, read: [false, false] },
      parts: unpackPair(code % PAIRS),
      camera: null,
      fade: 'clear',
    }),
  ];
}

/** « commun » prêt à partir, sans redite (`CommonWireSchema`). */
export function packCommon(message: SliceMessage<'common'>, content: Content): CommonWire {
  const { outlook, story, ...rest } = message.common;
  const common: Wired = { ...rest };
  if (outlook !== undefined) {
    const calendar = content.time.events[rest.place] ?? [];
    const events = outlook.events.map((id) => {
      const rank = calendar.findIndex((event) => event.id === id);
      return rank === -1 ? id : rank;
    });
    common.outlook = { ...outlook, events };
  }
  if (story !== undefined) {
    const { tracked, scene, train, paused, ending, departure } = story;
    common.story = {
      tracked,
      ...(ending === undefined ? {} : { ending }),
      ...(departure === undefined
        ? {}
        : { departure: { to: departure.to, since: departure.since } }),
      scene: scene === null ? null : packScene(scene, rest.place, content),
    };
    const shelved = (paused ?? []).flatMap((run) => shelvedCode(run, rest.place, content));
    if (shelved.length > 0) common.story.paused = shelved;
    if (train !== undefined) common.story.train = withoutHere(train, rest.place);
  }
  return { ...message, common };
}

/** L'inverse, chez l'invité, une fois les fiches du lieu chargées. */
export function unpackCommon(wire: Wired, content: Content): CommonState {
  const { outlook, story, ...rest } = wire;
  const common: CommonState = { ...rest };
  if (outlook !== undefined) {
    const calendar = content.time.events[rest.place] ?? [];
    const events = outlook.events.flatMap((at) => {
      const id = typeof at === 'number' ? calendar[at]?.id : at;
      return id === undefined ? [] : [id];
    });
    common.outlook = { ...outlook, events };
  }
  if (story !== undefined) {
    const { scene, train, paused, departure, ...kept } = story;
    common.story = {
      ...kept,
      queue: [],
      scene: scene === null ? null : unpackScene(scene, rest.place, content),
    };
    const shelved = (paused ?? []).flatMap((code) => shelvedOf(code, rest.place, content));
    if (shelved.length > 0) common.story.paused = shelved;
    if (departure !== undefined) common.story.departure = { ...departure, ending: null };
    if (train !== undefined) common.story.train = { place: rest.place, ...train };
  }
  return common;
}

/**
 * Arrondi au centième (cm, crad, cm/s) des habitants: sous le pixel (2 cm par pixel sur un écran
 * de 1366 px pour la vue de 28 m), et le canal rapide d'un grand lieu passe de 1,9 à 1,1 Ko au
 * pire, 30 fois par seconde. Les joueurs gardent leur précision entière: la réconciliation de la
 * prédiction la compare à la sienne.
 */
function centi(value: number): number {
  return Math.round(value * 100) / 100;
}

export function fastMessage(world: WorldState, content: Content, ack: number): FastMessage {
  const [a, b] = world.players;
  const place = currentPlace(world);
  const order = content.places[world.common.place]?.villagers ?? [];
  const villagers: FastMessage['villagers'] = [];
  for (const def of order) {
    const body = place.villagers[def.id]?.body;
    if (body !== undefined)
      villagers.push([centi(body.x), centi(body.y), centi(body.facing), centi(body.speed)]);
  }
  return {
    tick: world.tick,
    ack,
    minutes: world.minutes,
    day: world.common.day,
    place: world.common.place,
    players: [
      [a.body.x, a.body.y, a.body.facing, a.body.speed],
      [b.body.x, b.body.y, b.body.facing, b.body.speed],
    ],
    needs: [
      [a.needs.hunger, a.needs.sleep, a.needs.hygiene],
      [b.needs.hunger, b.needs.sleep, b.needs.hygiene],
    ],
    stamina: [a.stamina, b.stamina],
    villagers,
  };
}
