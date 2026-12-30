// Le train du prologue est déjà à quai (`berthed`, RF03): l'image montre une descente, pas dix
// secondes d'autorail qui roule. Un trajet ordinaire ne change pas.
import { describe, expect, it } from 'vitest';
import type { TripArrival } from '../src/donnees/schemas/trajet';
import { promptModel } from '../src/interface/modeles';
import { TEXTS } from '../src/interface/textes';
import { TRIP_SETTINGS } from '../src/rendu/voyage/reglages';
import { createTripFrame, tripFrame, type TripFrame } from '../src/rendu/voyage/sequence';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { tripLength, tripSeconds } from '../src/simulation/voyage/index';
import { gameContent, newSim } from './aides';
import { run, send } from './aides-noyau';

const content = gameContent();
const { travel } = content.settings;
const BERTHED: TripArrival = { kind: 'at', minute: 480, berthed: true };
const HALT = 'essai-halte';

const berthedAt = (seconds: number): TripFrame =>
  tripFrame(seconds, travel.berthedSeconds, createTripFrame(), TRIP_SETTINGS, true);

/** Départ de l'histoire (`travel_to`) vers la halte; les deux machines ont chargé, ou l'hôte seul. */
function leave(arrival: TripArrival, loaded: readonly (0 | 1)[]) {
  const sim = newSim(content);
  send(sim, 0, { type: 'board', to: HALT });
  send(sim, 1, { type: 'board', to: HALT });
  const trip = sim.world.common.travel;
  if (trip === null) throw new Error('pas parti');
  trip.arrival = arrival;
  for (const player of loaded) send(sim, player, { type: 'place_loaded', place: HALT });
  return sim;
}

describe('train déjà à quai', () => {
  it('la scène dure la descente; un trajet ordinaire garde sa durée', () => {
    expect(tripLength(travel, BERTHED)).toBe(travel.berthedSeconds);
    expect(tripLength(travel, { kind: 'at', minute: 480 })).toBe(travel.minSeconds);
    expect(tripLength(travel, undefined)).toBe(travel.minSeconds);
    for (const [arrival, seconds] of [
      [BERTHED, travel.berthedSeconds],
      [{ kind: 'at', minute: 480 }, travel.minSeconds],
    ] as const) {
      const sim = leave(arrival, [0, 1]);
      let ticks = 0;
      while (sim.world.common.phase === 'travel' && ticks < 20 * SIM_HZ) {
        run(sim, 1 / SIM_HZ);
        ticks += 1;
      }
      expect(sim.world.common.phase).toBe('arrival');
      expect(Math.abs(ticks / SIM_HZ - seconds)).toBeLessThan(0.2);
    }
  });

  it('à tout instant le train est immobile, sans fumée, et le décor ne défile pas', () => {
    const first = berthedAt(0);
    for (let t = 0; t <= travel.berthedSeconds + 5; t += 1 / 60) {
      const frame = berthedAt(t);
      expect(frame).toMatchObject({ stage: 'alight', trainX: 0, trainSpeed: 0 });
      expect(frame.worldX).toBe(first.worldX);
      expect(frame.cameraWidth).toBe(first.cameraWidth);
    }
    expect(first.players.map((p) => p.where)).toEqual(['inside', 'inside']);
  });

  it('on descend au pas, puis on est debout sur le quai', () => {
    let walked = 0;
    for (let t = 0; t <= travel.berthedSeconds; t += 1 / 60)
      for (const { speed } of berthedAt(t).players) {
        walked = Math.max(walked, speed);
        expect(speed).toBeLessThan(2);
      }
    expect(walked).toBeGreaterThan(0.5);
    const end = berthedAt(travel.berthedSeconds);
    expect(end.players.map((p) => p.where)).toEqual(['arrived', 'arrived']);
    expect(end.players.map((p) => p.speed)).toEqual([0, 0]);
  });

  it('l’autre charge encore: les deux attendent debout sur le quai, puis la journée commence', () => {
    const sim = leave(BERTHED, [0]);
    run(sim, travel.berthedSeconds + 4);
    expect(sim.world.common.phase).toBe('travel');
    const seconds = tripSeconds(sim);
    expect(seconds).toBeGreaterThan(travel.berthedSeconds + 3);
    expect(berthedAt(seconds)).toEqual(berthedAt(travel.berthedSeconds));
    expect(berthedAt(seconds).players.map((p) => p.where)).toEqual(['arrived', 'arrived']);
    expect(send(sim, 1, { type: 'place_loaded', place: HALT })).toContainEqual({
      type: 'train_arrived',
      place: HALT,
    });
  });

  it('rien à passer: ni bulle « Passer le trajet », ni vote compté sans le dire', () => {
    const keys = { act: 'Espace', board: 'E', confirm: 'Entrée' };
    const bubble = (sim: ReturnType<typeof leave>) =>
      promptModel(content, sim.world, 0, null, keys);
    const berthed = leave(BERTHED, [0, 1]);
    expect(bubble(berthed)).toBeNull();
    for (const player of [0, 1] as const) send(berthed, player, { type: 'act' });
    expect(berthed.world.common.phase).toBe('travel');
    expect(berthed.world.common.travel?.skip).toBeUndefined();
    expect(bubble(leave({ kind: 'at', minute: 480 }, [0, 1]))?.verb).toBe(TEXTS.prompt.skipTrip);
  });

  it('l’autre charge encore: on le dit une seconde après la descente, comme après un trajet', () => {
    const saidAt = (arrival: TripArrival): number => {
      const sim = leave(arrival, [0]);
      for (let tick = 1; tick < 20 * SIM_HZ; tick++)
        if (run(sim, 1 / SIM_HZ).some((event) => event.type === 'train_waiting'))
          return tripSeconds(sim);
      return Infinity;
    };
    expect(saidAt(BERTHED)).toBeCloseTo(travel.berthedSeconds + 1, 1);
    expect(saidAt({ kind: 'at', minute: 480 })).toBeCloseTo(travel.slowLoadSeconds, 1);
  });
});
