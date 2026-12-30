/**
 * Atelier: le monde montré. Un état de partie neuf, fabriqué pour un lieu à un moment choisi
 * (acte, faits, jour, heure, saison, météo), avec ses personnages témoins. Rien n'est inventé: le
 * monde naît de `createWorld` et de `createPlaceState`, les logements de `ensureHousings`, les
 * habitants prennent leur poste par le vrai système des plannings, les témoins s'assoient par la
 * fonction de la brique `sit`. Le système des quêtes ne tourne pas: l'histoire ne prend pas la
 * main. Logique pure (sans DOM ni rendu), testée dans Node.
 */
import { createRandom } from '@duo/sdk/sim';
import type { Content, PlaceContent } from '../donnees/charger';
import type { Look } from '../donnees/schemas/personnage';
import { SEASONS } from '../donnees/schemas/prise';
import type { PlaceState } from '../etat/lieu';
import type { WorldState } from '../etat/monde';
import { settle } from '../simulation/briques/postures';
import { villagerSystem } from '../simulation/habitants/index';
import { placesOf } from '../simulation/habitants/planning';
import { ensureHousings } from '../simulation/logement/etat';
import { housingFactKey, RESTORED } from '../simulation/logement/faits';
import { SIM_DT } from '../simulation/noyau/constantes';
import { idleInput } from '../simulation/noyau/entrees';
import { createPlaceState, createWorld } from '../simulation/noyau/monde';
import { findProp } from '../simulation/noyau/obstacles';
import type { VehiclePose } from '../simulation/monde/trains';
import { ensureVehicle } from '../simulation/vehicules/etat';
import { lineOf, poseVehicle, seatPlace } from '../simulation/vehicules/voie';
import type { SimContext } from '../simulation/noyau/systemes';
import { seasonOf } from '../simulation/outils/saison';
import { fishingSystem } from '../simulation/peche/index';
import { markLookRevealed } from '../simulation/regles/apparence';
import { AtelierError } from './donnees';
import {
  type FactValue,
  type MomentOptions,
  type MomentReport,
  SEASON_NAMES,
  type SeasonName,
  WEATHER_NAMES,
  type WeatherName,
} from './types';

type Weather = WorldState['common']['weather'];

const WEATHER_OF: Readonly<Record<WeatherName, Weather>> = {
  clair: 'clear',
  couvert: 'overcast',
  pluie: 'rain',
  brume: 'mist',
  neige: 'snow',
  orage: 'storm',
};

/** Le moment en vigueur dans la page, toutes valeurs données. */
export interface Moment {
  readonly act: number;
  readonly day: number;
  readonly minutes: number;
  readonly weather: WeatherName;
  readonly facts: Readonly<Record<string, FactValue>>;
  readonly rooms: 'depart' | 'toutes' | readonly string[];
  readonly locks: 'depart' | 'tous' | readonly string[];
}

export const DEFAULT_MOMENT: Moment = {
  act: 1,
  day: 1,
  minutes: 720,
  weather: 'clair',
  facts: {},
  rooms: 'depart',
  locks: 'depart',
};

/** `hh:mm` ou minutes depuis minuit, vers des minutes. */
export function parseClock(value: string | number): number {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0 || value > 1440)
      throw new AtelierError(`heure hors du jour: ${String(value)} minutes`);
    return value;
  }
  const match = /^(\d{1,2})(?:[:h](\d{2})?)?$/.exec(value.trim());
  const hours = match === null ? Number.NaN : Number(match[1]);
  const minutes = match?.[2] === undefined ? 0 : Number(match[2]);
  if (!(hours >= 0 && hours <= 24 && minutes >= 0 && minutes < 60))
    throw new AtelierError(`heure illisible: « ${value} » (attendu hh:mm)`);
  return Math.min(1440, hours * 60 + minutes);
}

export function clockText(minutes: number): string {
  const whole = Math.floor(minutes);
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

export function seasonNameOf(content: Content, day: number): SeasonName {
  const index = SEASONS.indexOf(seasonOf(content.settings.clock, day));
  return SEASON_NAMES[index] ?? 'printemps';
}

/** Le moment demandé, posé sur le moment courant. */
export function mergeMoment(content: Content, current: Moment, options: MomentOptions): Moment {
  const seasonDays = content.settings.clock.seasonDays;
  let day = options.jour ?? current.day;
  if (!Number.isInteger(day) || day < 1) throw new AtelierError(`jour invalide: ${String(day)}`);
  if (options.saison !== undefined) {
    const index = SEASON_NAMES.indexOf(options.saison);
    if (index < 0)
      throw new AtelierError(`saison inconnue: « ${options.saison} » (${SEASON_NAMES.join(', ')})`);
    // Avec une saison, le jour se lit dans la saison (le même jour de la semaine à 14 jours près).
    day = index * seasonDays + ((day - 1) % seasonDays) + 1;
  }
  if (options.meteo !== undefined && !WEATHER_NAMES.includes(options.meteo))
    throw new AtelierError(`météo inconnue: « ${options.meteo} » (${WEATHER_NAMES.join(', ')})`);
  const act = options.acte ?? current.act;
  if (!Number.isInteger(act) || act < 1) throw new AtelierError(`acte invalide: ${String(act)}`);
  return {
    act,
    day,
    minutes: options.heure === undefined ? current.minutes : parseClock(options.heure),
    weather: options.meteo ?? current.weather,
    facts: options.faits ?? current.facts,
    rooms: options.pieces ?? current.rooms,
    locks: options.verrous ?? current.locks,
  };
}

export function momentReport(content: Content, moment: Moment): MomentReport {
  return {
    acte: moment.act,
    jour: moment.day,
    heure: clockText(moment.minutes),
    saison: seasonNameOf(content, moment.day),
    meteo: moment.weather,
    pieces: moment.rooms,
    verrous: moment.locks,
    faits: moment.facts,
  };
}

/** Un personnage témoin, en coordonnées de la carte du lieu. */
export type Witness =
  | { readonly pose: 'range' }
  | {
      readonly pose: 'debout';
      readonly x: number;
      readonly y: number;
      /** Cap en radians: 0 vers l'est, PI/2 vers le sud. */
      readonly facing: number;
      /** Geste en cours (clip), joué sans fin. */
      readonly gesture?: string;
      /** Objet de la case choisie de la barre, absent: mains vides. */
      readonly inHand?: string;
      /** Vitesse au sol (m/s), 0 par défaut. */
      readonly speed?: number;
    }
  | {
      readonly pose: 'assis' | 'couche';
      readonly object: string;
      /** Place demandée; `null`: la première libre. */
      readonly seat: number | null;
    }
  | {
      /** À bord d'un véhicule de voie sorti à son point de départ, le dernier coup donné de sa place. */
      readonly pose: 'a-bord';
      readonly vehicle: string;
      readonly seat: 0 | 1;
    };

export type Witnesses = readonly [Witness, Witness];

export interface WorldOptions {
  readonly place: string;
  readonly moment: Moment;
  readonly witnesses: Witnesses;
  /** Looks des deux témoins (ceux d'un joueur sans personnage créé). */
  readonly looks: readonly [Look, Look];
  /** Les habitants prennent leur poste de l'heure; faux: aucun habitant dans le lieu. */
  readonly villagers: boolean;
}

export interface BuiltWorld {
  readonly world: WorldState;
  readonly state: PlaceState;
  /** Ce qui n'a pas pu se faire tel que demandé (témoin sans place, pièce inconnue). */
  readonly alerts: readonly string[];
}

function context(content: Content, world: WorldState): SimContext {
  const idle = idleInput(0);
  return {
    world,
    content,
    dt: SIM_DT,
    random: createRandom(world.rng),
    inputs: [idle, idle],
    emit: () => undefined,
    touch: () => undefined,
  };
}

function setFact(world: WorldState, key: string, value: FactValue): void {
  world.progress.memory[key] = { v: value, by: 'duo', day: world.common.day };
}

/**
 * Actes précédents tenus pour joués: chaque suite principale du lieu dont l'acte est avant
 * `act` est finie, et ses faits (`remember` de ses étapes, dans l'ordre) sont posés.
 */
function playPastActs(world: WorldState, place: PlaceContent, act: number): void {
  const lines = Object.values(place.quests)
    .filter((line) => line.kind === 'main' && line.saga !== undefined && line.saga.act < act)
    .sort((a, b) => (a.saga?.act ?? 0) - (b.saga?.act ?? 0));
  for (const line of lines) {
    for (const chapter of line.chapters)
      for (const step of chapter.steps)
        for (const effect of [...step.onStart, ...step.onDone]) {
          if (effect.type === 'remember' && effect.of === undefined)
            setFact(world, effect.key, effect.value);
          // Les faits qu'écrit une scène lancée par l'étape (la fin d'une attente: Jeanne quitte
          // le tunnel à la scène de la cachette) sont tenus pour écrits eux aussi.
          if (effect.type === 'play_scene')
            for (const beat of place.scenes[effect.scene]?.beats ?? [])
              if (beat.do === 'effects')
                for (const e of beat.effects)
                  if (e.type === 'remember' && e.of === undefined) setFact(world, e.key, e.value);
        }
    const last = line.chapters.at(-1);
    const end = last?.steps.at(-1);
    if (last !== undefined && end !== undefined)
      world.progress.quests[line.id] = {
        chapter: last.id,
        step: end.id,
        done: true,
        passed: last.steps.map((step) => step.id),
      };
  }
}

function liftLocks(
  world: WorldState,
  place: PlaceContent,
  locks: Moment['locks'],
  alerts: string[],
): void {
  if (locks === 'depart') return;
  const all = place.map.locks ?? {};
  const wanted = locks === 'tous' ? Object.keys(all) : locks;
  for (const id of wanted) {
    const lock = all[id];
    if (lock === undefined) {
      alerts.push(`verrou inconnu: ${id} (connus: ${Object.keys(all).join(', ') || 'aucun'})`);
      continue;
    }
    let lifted = false;
    for (const condition of lock.opens)
      if (condition.type === 'remembered') {
        setFact(world, condition.key, condition.equals ?? true);
        lifted = true;
      }
    if (!lifted)
      alerts.push(`verrou ${id}: il ne s'ouvre pas par un fait, pose ses conditions par « faits »`);
  }
}

function restoreRooms(
  world: WorldState,
  place: PlaceContent,
  state: PlaceState,
  rooms: Moment['rooms'],
  alerts: string[],
): void {
  if (rooms === 'depart') return;
  const known: string[] = [];
  for (const housing of Object.values(place.housings)) {
    const hstate = state.housing?.[housing.id];
    if (hstate === undefined) continue;
    for (const room of housing.rooms) {
      known.push(room.id);
      if (rooms !== 'toutes' && !rooms.includes(room.id)) continue;
      const progress = hstate.rooms[room.id];
      if (progress === undefined) continue;
      progress.state = RESTORED;
      progress.stage = room.stages.length;
      setFact(world, housingFactKey(place.def.id, housing.id, room.id), RESTORED);
    }
  }
  if (rooms !== 'toutes')
    for (const id of rooms)
      if (!known.includes(id))
        alerts.push(`pièce inconnue: ${id} (connues: ${known.join(', ') || 'aucune'})`);
}

function poseWitness(
  sim: SimContext,
  place: PlaceContent,
  state: PlaceState,
  index: 0 | 1,
  witness: Witness,
  alerts: string[],
): void {
  const body = sim.world.players[index].body;
  if (witness.pose === 'range') {
    // Rangé: hors de vue, dans un coin du dehors où il ne gêne personne (le rendu le cache).
    const o = place.map.outdoor ?? { x: 0, y: 0 };
    body.x = o.x + 0.5 + index;
    body.y = o.y + 0.5;
    return;
  }
  if (witness.pose === 'debout') {
    body.x = witness.x;
    body.y = witness.y;
    body.facing = witness.facing;
    body.speed = witness.speed ?? 0;
    if (witness.inHand !== undefined) {
      const player = sim.world.players[index];
      player.toolbar[0] = { item: witness.inHand, count: 1 };
      player.selected = 0;
    }
    if (witness.gesture !== undefined)
      sim.world.players[index].gesture = {
        clip: witness.gesture,
        target: null,
        until: Number.MAX_SAFE_INTEGER,
        long: true,
      };
    return;
  }
  if (witness.pose === 'a-bord') {
    const vehicle = place.vehicles[witness.vehicle];
    const line = vehicle === undefined ? null : lineOf(place, vehicle);
    const seatDef = vehicle?.seats[witness.seat];
    if (vehicle === undefined || line === null || seatDef === undefined) {
      alerts.push(`témoin ${String(index)}: véhicule ou place inconnu « ${witness.vehicle} »`);
      return;
    }
    const v = ensureVehicle(state, vehicle.id, line.launch);
    v.out = true;
    v.riders[witness.seat] = index;
    // Le dernier coup de balancier vient de cette place: la poignée est en bas de son côté.
    v.lever.seat = witness.seat;
    v.lever.tick = sim.world.tick;
    // Le corps suit sa place: la caméra et les calques le cherchent là.
    const pose: VehiclePose = { model: '', x: 0, y: 0, yaw: 0, front: 0, back: 0 };
    const spot = { x: 0, y: 0, facing: 0 };
    if (poseVehicle(place, vehicle, v, pose)) {
      seatPlace(pose, seatDef, spot);
      body.x = spot.x;
      body.y = spot.y;
      body.facing = spot.facing;
    }
    return;
  }
  const prop = findProp(place, state, witness.object);
  const def = prop === null ? undefined : sim.content.props[prop.type];
  const kind = witness.pose === 'assis' ? 'sit' : 'sleep';
  const seats = state.objects[witness.object]?.[kind];
  if (prop === null || def === undefined || seats === undefined) {
    const brick = kind === 'sit' ? 's’asseoir' : 'se coucher';
    alerts.push(
      prop === null
        ? `témoin ${String(index)}: objet inconnu « ${witness.object} »`
        : `témoin ${String(index)}: « ${witness.object} » (${prop.type}) n'a pas la brique pour ${brick}`,
    );
    return;
  }
  const count = placesOf(def, witness.pose === 'assis' ? 'sit' : 'lie');
  let seat = witness.seat ?? seats.indexOf(null);
  if (seat < 0 || seat >= count || seats[seat] !== null) {
    alerts.push(
      `témoin ${String(index)}: place ${String(witness.seat ?? 0)} indisponible sur « ${witness.object} » (${String(count)} place(s))`,
    );
    seat = seats.indexOf(null);
    if (seat < 0) return;
  }
  settle(sim, index, prop, def, seats, seat);
}

/** Fabrique le monde d'un lieu au moment choisi. */
export function buildWorld(content: Content, options: WorldOptions): BuiltWorld {
  const place = content.places[options.place];
  if (place === undefined) throw new AtelierError(`lieu inconnu: ${options.place}`);
  const alerts: string[] = [];
  const { moment } = options;
  const world = createWorld(content, 7, [
    { id: 'atelier-a', name: 'Témoin A' },
    { id: 'atelier-b', name: 'Témoin B' },
  ]);
  world.common.place = place.def.id;
  world.common.phase = 'day';
  world.common.day = moment.day;
  world.common.weather = WEATHER_OF[moment.weather];
  world.minutes = Math.min(1439.99, moment.minutes);
  if (!world.progress.opened.includes(place.def.id)) world.progress.opened.push(place.def.id);
  ([0, 1] as const).forEach((index) => {
    const player = world.players[index];
    player.look = options.looks[index];
    markLookRevealed(world, index);
  });

  playPastActs(world, place, moment.act);
  liftLocks(world, place, moment.locks, alerts);
  for (const [key, value] of Object.entries(moment.facts)) setFact(world, key, value);

  const state = createPlaceState(content, place);
  world.places[place.def.id] = state;
  ensureHousings(content, world.players, place, state, moment.day);
  restoreRooms(world, place, state, moment.rooms, alerts);

  const sim = context(content, world);
  ([0, 1] as const).forEach((index) => {
    poseWitness(sim, place, state, index, options.witnesses[index], alerts);
  });
  if (options.villagers) {
    // Premier pas: chacun est posé à son poste de l'heure (assis, couché); le second laisse les
    // plannings se relire une fois, comme au pas suivant d'une vraie partie.
    for (let i = 0; i < 2; i += 1) {
      villagerSystem.step?.(sim);
      world.tick += 1;
    }
  } else state.villagers = {};
  // Un pas de la pêche: il tire la graine des ombres, qu'on voit dans l'eau d'un coin.
  fishingSystem.step?.(sim);
  return { world, state, alerts };
}
