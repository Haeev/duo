/** Passage de l'état aux messages de tranche, et retour. Pur: testé sans réseau. */
import type { Content } from '../donnees/charger';
import type { GestureRun, SceneRun, StoryState } from '../donnees/schemas/scene';
import type { CommonState } from '../etat/commun';
import { slowOf } from '../etat/joueur';
import { slowOfPlace } from '../etat/lieu';
import type { Slice, WorldState } from '../etat/monde';
import { isCalling } from '../simulation/scenes/attente';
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

/** Une scène rangée pour son dernier appel: laquelle, à quel temps, et qui y tient quel rôle. */
function calledForGuest({ id, place, beat, since, roleA, parts }: SceneRun): SceneRun {
  return {
    id,
    place,
    beat,
    since,
    roleA,
    read: [false, false],
    parts,
    camera: null,
    fade: 'clear',
  };
}

/**
 * Ce que l'invité lit de l'histoire: la scène qui se joue, la rame et ses heures, les suites
 * suivies, la fin de chapitre, et où mène un départ demandé (chaque machine en charge les lots
 * d'avance, `foreseenPlaces`), et la scène rangée dont le dernier appel court. Restent chez l'hôte (il les sauvegarde): la file, les autres scènes rangées,
 * la fin et l'heure du départ, qui a appelé la rame et ce qui la retient. Huit scènes rangées
 * feraient à elles seules deux fois le budget de la tranche, renvoyé à chaque changement.
 */
function commonForGuest(state: CommonState): CommonState {
  const common = { ...state };
  delete common.dark;
  if (common.story === undefined) return common;
  const { tracked, scene, train, ending, departure } = common.story;
  const story: StoryState = {
    tracked,
    scene: scene === null ? null : sceneForGuest(scene),
    queue: [],
  };
  // En voyage, plus personne ne peut y répondre.
  const called = common.travel === null ? common.story.paused?.find(isCalling) : undefined;
  if (called !== undefined) story.paused = [calledForGuest(called)];
  if (ending !== undefined) story.ending = ending;
  // Un voyage déjà commencé dit lui-même où l'on va.
  if (departure !== undefined && common.travel === null)
    story.departure = { to: departure.to, since: departure.since, ending: null };
  if (train !== undefined)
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
    const { scene, train, ...kept } = story;
    common.story = { ...kept, scene: scene === null ? null : withoutHere(scene, rest.place) };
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
    const { scene, train, ...kept } = story;
    common.story = { ...kept, scene: scene === null ? null : { place: rest.place, ...scene } };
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
