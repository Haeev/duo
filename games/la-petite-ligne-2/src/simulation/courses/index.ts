/**
 * Système « courses de véhicule de voie » (règle: `docs/jeux/jeu-1/refonte/draisine-et-rayon.md`).
 * À bord tous les deux, à l'arrêt de départ d'une course, l'un la prépare (`race_toggle`); le
 * chrono part quand le véhicule s'ébranle, chaque point de passage se franchit à la portée des
 * arrêts du véhicule, l'arrivée retient le record dans la mémoire de la partie. L'état de la
 * course vit dans celui du véhicule (tranche du lieu): l'invité le reçoit avec lui, la pause
 * l'arrête, la reprise d'une sauvegarde l'oublie (`restVehicles`). Ce système ne fait jamais
 * avancer le véhicule: il lit ce que `vehicules/` a fait au même pas.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { RailRaceDef } from '../../donnees/schemas/course';
import type { RailVehicleDef } from '../../donnees/schemas/vehicule';
import type { RailVehicleState } from '../../etat/vehicules';
import { SIM_HZ } from '../noyau/constantes';
import type { GameSystem, SimContext } from '../noyau/systemes';
import { applyEffects } from '../regles/effets';
import { bump, recall, remember } from '../regles/memoire';
import { riddenBy, ridersAboard } from '../vehicules/places';
import { RAIL_VEHICLES } from '../vehicules/reglages';
import { hundredthsBetween, legsOf, raceKey, raceOffered, raceRecord } from './lecture';
import { RACES } from './reglages';

type Reason = 'cancel' | 'left' | 'train' | 'limit';

function abandon(sim: SimContext, state: RailVehicleState, race: string, reason: Reason): void {
  delete state.race;
  sim.touch('place');
  sim.emit({ type: 'race_abandoned', race, reason });
}

/** Arrivée: record, compteur, temps à battre (ses effets une fois), puis la course s'efface. */
function finish(sim: SimContext, state: RailVehicleState, race: RailRaceDef, start: number): void {
  const time = hundredthsBetween(start, sim.world.tick);
  const { memory } = RACES;
  const best = raceRecord(sim.world, race.id);
  const record = best === null || time < best;
  if (record) remember(sim, raceKey(race.id, memory.record), time, 'duo');
  bump(sim, raceKey(race.id, memory.runs), 'duo');
  const beatenKey = raceKey(race.id, memory.beaten);
  const beaten = time <= race.target.seconds * 100 && recall(sim.world, beatenKey) === null;
  if (beaten) {
    remember(sim, beatenKey, true, 'duo');
    const actor = state.riders[0] ?? state.riders[1] ?? 0;
    applyEffects(sim, actor, race.beaten);
  }
  delete state.race;
  sim.touch('place');
  sim.emit({ type: 'race_finished', race: race.id, time, best, record, beaten });
}

/** Un pas d'une course préparée ou en cours sur ce véhicule. */
function advance(
  sim: SimContext,
  place: PlaceContent,
  def: RailVehicleDef,
  state: RailVehicleState,
): void {
  const now = state.race;
  if (now === undefined) return;
  const race = place.races[now.id];
  const legs = race === undefined ? null : legsOf(place, race);
  if (race === undefined || legs === null) {
    abandon(sim, state, now.id, 'cancel');
    return;
  }
  if (!state.out) {
    abandon(sim, state, race.id, 'train');
    return;
  }
  if (ridersAboard(state) < 2) {
    abandon(sim, state, race.id, 'left');
    return;
  }
  if (now.phase === 'ready') {
    if (state.speed <= RAIL_VEHICLES.rest) return;
    now.phase = 'running';
    now.start = sim.world.tick;
    sim.touch('place');
    sim.emit({ type: 'race_started', race: race.id });
    return;
  }
  if (sim.world.tick - now.start > race.limit * SIM_HZ) {
    abandon(sim, state, race.id, 'limit');
    return;
  }
  const at = legs[now.leg];
  if (at === undefined || Math.abs(state.s - at) > def.stopReach) return;
  if (now.leg >= legs.length - 1) {
    finish(sim, state, race, now.start);
    return;
  }
  sim.emit({
    type: 'race_checkpoint',
    race: race.id,
    leg: now.leg,
    time: hundredthsBetween(now.start, sim.world.tick),
  });
  now.leg += 1;
  sim.touch('place');
}

export const raceSystem: GameSystem = {
  id: 'courses',
  intent(sim, player, intent) {
    if (intent.type !== 'race_toggle') return;
    const placeState = sim.world.places[sim.world.common.place];
    const place = sim.content.places[sim.world.common.place];
    const id = placeState === undefined ? null : riddenBy(placeState, player);
    const state = id === null ? undefined : placeState?.vehicles?.[id];
    if (place === undefined || state === undefined) return;
    if (state.race !== undefined) {
      if (state.race.phase === 'ready') abandon(sim, state, state.race.id, 'cancel');
      return;
    }
    const race = raceOffered(sim.content, sim.world, player);
    const first = race === null ? undefined : legsOf(place, race)?.[0];
    if (race === null || first === undefined) return;
    state.race = { id: race.id, phase: 'ready', start: 0, leg: 0 };
    // Tourné d'office vers le premier point de passage: on ne perd pas la course au départ.
    const dir = first >= state.s ? 1 : -1;
    if (dir !== state.dir) {
      state.dir = dir;
      sim.emit({ type: 'vehicle_turned', vehicle: race.vehicle, dir });
    }
    sim.touch('place');
    sim.emit({ type: 'race_ready', race: race.id, player });
  },
  step(sim) {
    const placeState = sim.world.places[sim.world.common.place];
    const place = sim.content.places[sim.world.common.place];
    if (placeState?.vehicles === undefined || place === undefined) return;
    for (const id in placeState.vehicles) {
      const state = placeState.vehicles[id];
      const def = place.vehicles[id];
      if (state?.race === undefined || def === undefined) continue;
      advance(sim, place, def, state);
    }
  },
};
