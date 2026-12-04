/**
 * Lecture pure des courses de véhicule de voie: l'hôte, l'interface de l'hôte et celle de
 * l'invité en tirent les mêmes réponses (course proposée ici, chrono, prochain point de passage,
 * record). Aucun contenu nommé: tout vient des fiches et de l'état transmis.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { RailRaceDef } from '../../donnees/schemas/course';
import type { RailVehicleDef } from '../../donnees/schemas/vehicule';
import type { DeepReadonly, ReadonlyWorld } from '../../etat/monde';
import type { RailVehicleState } from '../../etat/vehicules';
import { SIM_HZ } from '../noyau/constantes';
import { evaluateAll } from '../regles/conditions';
import { riddenBy, ridersAboard } from '../vehicules/places';
import { RAIL_VEHICLES } from '../vehicules/reglages';
import { lineOf } from '../vehicules/voie';
import { RACES } from './reglages';

type ReadVehicle = DeepReadonly<RailVehicleState>;

/** Clé d'un fait de la mémoire de la partie pour cette course (`courses.<course>.<clé>`). */
export function raceKey(race: string, key: string): string {
  return `${RACES.memory.prefix}.${race}.${key}`;
}

/** Meilleur temps du duo sur cette course, en centièmes de seconde, `null` s'il n'y en a pas. */
export function raceRecord(world: ReadonlyWorld, race: string): number | null {
  const value = world.progress.memory[raceKey(race, RACES.memory.record)]?.v;
  return typeof value === 'number' ? value : null;
}

/** Centièmes de seconde écoulés depuis le pas `start`, au pas `tick`. */
export function hundredthsBetween(start: number, tick: number): number {
  return Math.max(0, Math.round(((tick - start) * 100) / SIM_HZ));
}

/** La position (m sur la voie) de chaque point de passage de la course, `null` si l'un manque. */
export function legsOf(place: PlaceContent, race: RailRaceDef): number[] | null {
  const def = place.vehicles[race.vehicle];
  const line = def === undefined ? null : lineOf(place, def);
  if (line === null) return null;
  const out: number[] = [];
  for (const id of race.via) {
    const stop = line.stops.find((s) => s.id === id);
    if (stop === undefined) return null;
    out.push(stop.s);
  }
  return out;
}

/** Le véhicule où ce joueur a pris place, sa fiche et son état; `null` s'il est à pied. */
export function ridden(
  content: Content,
  world: ReadonlyWorld,
  player: PlayerIndex,
): { place: PlaceContent; def: RailVehicleDef; state: ReadVehicle } | null {
  const placeState = world.places[world.common.place];
  const place = content.places[world.common.place];
  const id = placeState === undefined ? null : riddenBy(placeState, player);
  const state = id === null ? undefined : placeState?.vehicles?.[id];
  const def = id === null ? undefined : place?.vehicles[id];
  if (place === undefined || def === undefined || state === undefined) return null;
  return { place, def, state };
}

/**
 * La course que ces deux joueurs peuvent préparer maintenant, depuis la place de `player`: les
 * deux à bord, le véhicule arrêté à l'arrêt de départ, aucun train annoncé, ses conditions
 * d'histoire vraies, le jour. La première de la fiche du lieu, dans l'ordre des fichiers.
 */
export function raceOffered(
  content: Content,
  world: ReadonlyWorld,
  player: PlayerIndex,
): RailRaceDef | null {
  if (world.common.phase !== 'day') return null;
  const aboard = ridden(content, world, player);
  if (aboard === null) return null;
  const { place, def, state } = aboard;
  if (state.race !== undefined || !state.out || state.warned) return null;
  if (ridersAboard(state) < 2 || state.speed > RAIL_VEHICLES.rest || state.stop === null)
    return null;
  for (const race of Object.values(place.races)) {
    if (race.vehicle !== def.id || race.start !== state.stop) continue;
    if (legsOf(place, race) === null) continue;
    if (!evaluateAll({ world, content, actor: null }, race.when)) continue;
    return race;
  }
  return null;
}

/** Ce que montre l'indicateur d'une course en cours ou préparée. */
export interface RaceView {
  readonly race: RailRaceDef;
  readonly phase: 'ready' | 'running';
  /** Chrono, en centièmes de seconde (0 avant le départ). */
  readonly time: number;
  /** Nom du prochain point de passage, et s'il est l'arrivée. */
  readonly next: string;
  readonly finish: boolean;
  readonly best: number | null;
}

/** La course où ce joueur est engagé, vue de sa machine; `null` s'il n'y en a pas. */
export function raceView(
  content: Content,
  world: ReadonlyWorld,
  player: PlayerIndex,
): RaceView | null {
  const aboard = ridden(content, world, player);
  const now = aboard?.state.race;
  if (aboard === null || now === undefined) return null;
  const race = aboard.place.races[now.id];
  if (race === undefined) return null;
  const stop = race.via[now.leg] ?? race.via[race.via.length - 1] ?? '';
  return {
    race,
    phase: now.phase,
    time: now.phase === 'running' ? hundredthsBetween(now.start, world.tick) : 0,
    next: aboard.def.stops.find((s) => s.id === stop)?.name ?? stop,
    finish: now.leg >= race.via.length - 1,
    best: raceRecord(world, race.id),
  };
}

/** Un temps lisible: « 1:05,2 » (minutes, secondes, dixième), d'après des centièmes. */
export function formatRaceTime(hundredths: number): string {
  const tenths = Math.floor(hundredths / 10);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor((tenths % 600) / 10);
  return `${String(minutes)}:${String(seconds).padStart(2, '0')},${String(tenths % 10)}`;
}
