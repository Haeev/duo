/**
 * Moteur des rendez-vous: deux endroits, une heure, une moitié d'énoncé par joueur. L'hôte vérifie
 * à l'heure dite (à `tolerance` minutes près) qu'un joueur est à chaque endroit, dans un ordre
 * quelconque; manqué, il se rejoue le lendemain à la même heure. Rien n'est jamais perdu.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { RendezvousDef, RendezvousSpot } from '../../donnees/schemas/tramway';
import { freshTramState, type TramState } from '../../etat/tramway';
import { assistFactor } from '../aide/index';
import { playerInterior } from '../lieux/portes';
import type { SimContext } from '../noyau/systemes';
import { evaluateAll } from '../regles/conditions';
import { applyWithGifts } from '../quetes/dons';
import { applyEffects } from '../regles/effets';
import { recall, remember } from '../regles/memoire';
import { absoluteMinutes, meetingKey, networkOf, rideView } from './lecture';
import { rideOf } from './places';
import { TRAMWAY } from './reglages';

/** Ce joueur est-il à cet endroit ? */
export function atSpot(sim: SimContext, player: PlayerIndex, spot: RendezvousSpot): boolean {
  const placeId = sim.world.common.place;
  const ride = rideOf(sim.world.places[placeId], player);
  if (spot.type === 'aboard') {
    if (ride?.line !== spot.line) return false;
    if (spot.departure === undefined) return true;
    // Celle qui part à cette minute: à quai, on peut encore redescendre.
    return ride.departure === spot.departure && rideView(sim, ride)?.phase !== 'waiting';
  }
  const point = sim.content.places[placeId]?.map.points[spot.point];
  if (point === undefined || ride !== null || playerInterior(sim, player) !== null) return false;
  const { x, y } = sim.world.players[player].body;
  return Math.hypot(point.x - x, point.y - y) <= spot.radius;
}

/** Tolérance (minutes de jeu), élargie par l'aide la plus haute des deux joueurs. */
export function toleranceOf(sim: SimContext, def: RendezvousDef): number {
  return def.tolerance * Math.max(assistFactor(sim.world, 0), assistFactor(sim.world, 1));
}

/** Le premier jour, à partir d'aujourd'hui, où l'heure dite n'est pas encore passée. */
function nextDay(sim: SimContext, def: RendezvousDef, tolerance: number): number {
  const { day } = sim.world.common;
  const now = absoluteMinutes(sim.content, day, sim.world.minutes);
  return now <= absoluteMinutes(sim.content, day, def.at) - tolerance ? day : day + 1;
}

export function stepMeetings(sim: SimContext): void {
  const network = networkOf(sim);
  const place = sim.world.places[sim.world.common.place];
  if (network === null || place === undefined) return;
  for (const def of Object.values(network.meetings)) {
    const key = meetingKey(def.id);
    const state = place.tramway?.meetings[def.id];
    const tolerance = toleranceOf(sim, def);
    if (state === undefined) {
      if (recall(sim.world, key) !== null) continue;
      if (!evaluateAll({ world: sim.world, content: sim.content, actor: null }, def.when)) continue;
      const tram: TramState = (place.tramway ??= freshTramState());
      tram.meetings[def.id] = { day: nextDay(sim, def, tolerance), late: false };
      sim.touch('place');
      sim.emit({ type: 'rendezvous_opened', id: def.id });
      continue;
    }
    const now = absoluteMinutes(sim.content, sim.world.common.day, sim.world.minutes);
    const at = absoluteMinutes(sim.content, state.day, def.at);
    if (now < at - tolerance) continue;
    if (now > at + tolerance) {
      state.day = nextDay(sim, def, tolerance);
      state.late = true;
      sim.touch('place');
      sim.emit({ type: 'rendezvous_missed', id: def.id });
      continue;
    }
    const [a, b] = def.spots;
    const met =
      (atSpot(sim, 0, a) && atSpot(sim, 1, b)) || (atSpot(sim, 0, b) && atSpot(sim, 1, a));
    if (!met) continue;
    remember(sim, key, TRAMWAY.memory.done, 'duo');
    if (place.tramway !== undefined) Reflect.deleteProperty(place.tramway.meetings, def.id);
    sim.touch('place');
    applyWithGifts(
      sim,
      0,
      def.effects,
      { place: sim.world.common.place, source: def.id, beat: 'rendez-vous' },
      (rest) => {
        applyEffects(sim, 0, rest);
      },
    );
    sim.emit({ type: 'rendezvous_met', id: def.id });
  }
}
