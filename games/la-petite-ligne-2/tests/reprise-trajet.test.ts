// Reprise d'une partie sauvegardée en plein trajet (revue de code du 2026-12-05). La sauvegarde
// automatique périodique, celle de la pause (coupure réseau comprise) et celle de la sortie
// passent par le fournisseur du SDK (`saves.provide`), qui écrit le monde tel quel, quelle que
// soit la phase: un trajet peut donc être sauvegardé. Reprendre doit donner l'état du même trajet
// mené à son terme (heure, jour, lieu, lieu desservi, nuit à bord).
import { describe, expect, it } from 'vitest';
import { DATA_SCHEMA, type WorldState } from '../src/etat/monde';
import type { TripArrival } from '../src/donnees/schemas/trajet';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { gameContent, MEMBERS, newSim } from './aides';
import { run, send } from './aides-noyau';

const content = gameContent();
const { clockHours } = content.settings.travel;
const TO = 'essai-halte';

/** Les deux joueurs dans le wagon vers la halte, l'horloge réglée à `minutes` du jour `day`. */
function midTrip(minutes: number, day: number, arrival?: TripArrival): Sim {
  const sim = newSim(content);
  send(sim, 0, { type: 'board', to: TO });
  send(sim, 1, { type: 'board', to: TO });
  run(sim, 1);
  const { travel } = sim.world.common;
  if (sim.world.common.phase !== 'travel' || travel === null) throw new Error('pas de trajet');
  if (arrival !== undefined) travel.arrival = arrival;
  sim.world.minutes = minutes;
  sim.world.common.day = day;
  for (const p of sim.world.players) Object.assign(p.needs, { hunger: 90, sleep: 30, hygiene: 80 });
  return sim;
}

/** La sauvegarde écrite à cet instant, passée par JSON comme sur le disque, puis reprise. */
function resumed(sim: Sim): WorldState {
  const snapshot = snapshotOf(sim.world, content);
  const loaded = {
    dataSchema: snapshot.dataSchema,
    data: JSON.parse(JSON.stringify(snapshot.data)) as unknown,
  };
  const result = restoreWorld(content, loaded, MEMBERS);
  if (!result.ok) throw new Error(result.reason);
  return result.world;
}

/** Le même trajet mené à son terme: les deux machines chargées, scène passée, un pas. */
function finished(sim: Sim): { world: WorldState; events: GameEvent[] } {
  const events = [
    ...send(sim, 0, { type: 'place_loaded', place: TO }),
    ...send(sim, 1, { type: 'place_loaded', place: TO }),
    ...send(sim, 0, { type: 'act' }),
    ...send(sim, 1, { type: 'act' }),
  ];
  for (let i = 0; i < 4 && sim.world.common.phase === 'travel'; i++)
    events.push(...run(sim, 1 / 60));
  expect(events).toContainEqual({ type: 'train_arrived', place: TO });
  return { world: sim.world, events };
}

/** Compare la reprise au trajet terminé (l'horloge a pu tourner d'un pas après l'arrivée). */
function expectSameArrival(sim: Sim): WorldState {
  const world = resumed(sim);
  const { world: end } = finished(sim);
  expect(world.common).toMatchObject({
    phase: 'day',
    travel: null,
    place: TO,
    day: end.common.day,
  });
  expect(world.minutes).toBeCloseTo(end.minutes, 1);
  expect(world.progress.opened).toEqual(end.progress.opened);
  expect(world.progress.opened).toContain(TO);
  for (const i of [0, 1] as const) {
    const [a, b] = [world.players[i].needs, end.players[i].needs];
    expect(a.sleep).toBeCloseTo(b.sleep, 1);
    expect(a.hunger).toBeCloseTo(b.hunger, 1);
    expect(a.hygiene).toBeCloseTo(b.hygiene, 1);
  }
  return world;
}

describe('reprise en plein trajet', () => {
  it('trajet de jour sans règle: les heures du trajet, même jour, destination desservie', () => {
    const sim = midTrip(10 * 60, 1);
    expect(sim.world.progress.opened).not.toContain(TO);
    const world = expectSameArrival(sim);
    expect(world.minutes).toBeCloseTo(10 * 60 + clockHours * 60, 0);
    expect(world.common.day).toBe(1);
  });

  it('trajet qui passe l’aube: l’heure fait le tour du cadran et le jour avance', () => {
    const start = content.settings.clock.dayStart - 30;
    const sim = midTrip(start, 2);
    const world = expectSameArrival(sim);
    expect(world.minutes).toBeCloseTo(start + clockHours * 60, 0);
    expect(world.common.day).toBe(3);
  });

  it('trajet qui passe minuit: modulo, sans remise à zéro', () => {
    const start = 24 * 60 - 30;
    const sim = midTrip(start, 2);
    const world = expectSameArrival(sim);
    expect(world.minutes).toBeCloseTo(start + clockHours * 60 - 24 * 60, 0);
    expect(world.common.day).toBe(2);
  });

  it('arrivée `at` dans la journée et le lendemain', () => {
    const today = expectSameArrival(midTrip(10 * 60, 1, { kind: 'at', minute: 16 * 60 }));
    expect(today.minutes).toBeCloseTo(16 * 60, 0);
    expect(today.common.day).toBe(1);
    const tomorrow = expectSameArrival(midTrip(14 * 60, 1, { kind: 'at', minute: 7 * 60 }));
    expect(tomorrow.minutes).toBeCloseTo(7 * 60, 0);
    expect(tomorrow.common.day).toBe(2);
  });

  it('arrivée `night`: nuit passée à bord, lendemain à l’heure dite, sommeil remonté', () => {
    const world = expectSameArrival(
      midTrip(23 * 60, 1, { kind: 'night', minute: 8 * 60, wakeAt: 85 }),
    );
    expect(world.minutes).toBeCloseTo(8 * 60, 0);
    expect(world.common.day).toBe(2);
    for (const p of world.players) expect(p.needs.sleep).toBeGreaterThanOrEqual(85);
  });

  it('une sauvegarde sur le marchepied annule le départ, sans toucher à l’heure', () => {
    const sim = newSim(content);
    send(sim, 0, { type: 'board', to: TO });
    const minutes = sim.world.minutes;
    const world = resumed(sim);
    expect(world.common).toMatchObject({ phase: 'day', travel: null, place: 'essai-gare', day: 1 });
    expect(world.minutes).toBe(minutes);
    expect(world.progress.opened).not.toContain(TO);
  });

  it('garde le numéro de format courant', () => {
    expect(snapshotOf(midTrip(10 * 60, 1).world, content).dataSchema).toBe(DATA_SCHEMA);
  });
});
