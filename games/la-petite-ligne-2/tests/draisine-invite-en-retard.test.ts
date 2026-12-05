// Draisine à deux, écran de l'invité en retard sur l'hôte (question du 2026-12-05, même cause que
// la pêche à deux): l'invité donne son coup de balancier un battement après avoir vu celui de
// l'hôte, mais son écran montre ce coup avec une seconde de retard. Jugé sur le pas de l'hôte, son
// coup tombait loin du battement (au fond, `offBeat`). Les coups datés (`tick` de `act`) se jugent
// sur le pas que son écran montrait. Pas à pas, sans banc: l'hôte joue sur l'état courant,
// l'invité sur l'état d'il y a `LAG` pas, et son appui met `TRANSIT` pas à arriver.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { RailVehicleState } from '../src/etat/vehicules';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput, type Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { step, type AuthoredIntent, type Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { RAIL_VEHICLES } from '../src/simulation/vehicules/reglages';
import { newSim } from './aides';
import { contentWith, contextOf } from './aides-l3';

type Json = Record<string, unknown>;
const LAUNCH_X = 214;
/** Retard de l'écran de l'invité (1 s, le haut de ce qu'a relevé le parcours e2e) et trajet. */
const LAG = SIM_HZ;
const TRANSIT = 3;

function vehicle(sim: Sim): RailVehicleState {
  const state = sim.world.places.aubrune?.vehicles?.draisine;
  if (state === undefined) throw new Error('draisine sans état');
  return state;
}

function put(sim: Sim, player: PlayerIndex, x: number, y: number, facing: number): void {
  Object.assign(sim.world.players[player].body, { x, y, facing, speed: 0 });
}

function play(sim: Sim, intents: readonly AuthoredIntent[]): GameEvent[] {
  step(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], intents);
  return [...sim.events];
}

/** Aubrune, la draisine sortie, chacun à bord de son côté (comme `vehicules.test.ts`). */
function aboard(): Sim {
  const sim = newSim(
    contentWith((files) => {
      const settings = files['commun/reglages.json'] as { start: Json };
      settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
    }),
  );
  sim.world.minutes = 600;
  remember(contextOf(sim), 'aubrune.draisine.sortie', true, 'duo');
  put(sim, 0, 219.3, 92.5, 0);
  put(sim, 1, 218.4, 93.4, 0);
  play(sim, [{ player: 0, intent: { type: 'act' } }]);
  put(sim, 0, LAUNCH_X + 0.9, 98.6, -Math.PI / 2);
  put(sim, 1, LAUNCH_X - 0.9, 98.6, -Math.PI / 2);
  play(sim, [
    { player: 0, intent: { type: 'act' } },
    { player: 1, intent: { type: 'act' } },
  ]);
  expect(vehicle(sim).riders).toEqual([0, 1]);
  return sim;
}

/** Ce que montre un écran du balancier: le pas affiché, la dernière place et le pas du coup. */
interface Shown {
  readonly tick: number;
  readonly seat: 0 | 1 | null;
  readonly at: number;
}

/**
 * Douze secondes à pomper au battement, chacun un battement après avoir vu le coup de l'autre sur
 * son écran. Rend la justesse de chaque coup de l'invité et la vitesse atteinte.
 */
function laggedPump(dated: boolean): { guest: number[]; speed: number } {
  const sim = aboard();
  const beat = Math.round(0.45 * SIM_HZ);
  const history: Shown[] = [];
  const outbox: { at: number; intent: Intent }[] = [];
  const guest: number[] = [];
  let hostAnswered = -1;
  let guestAnswered = -1;
  // L'hôte lance le premier coup.
  let intents: AuthoredIntent[] = [{ player: 0, intent: { type: 'act' } }];
  for (let i = 0; i < 12 * SIM_HZ; i++) {
    for (const event of play(sim, intents))
      if (event.type === 'vehicle_stroke' && event.player === 1) guest.push(event.quality);
    intents = [];
    const now = sim.world.tick;
    const lever = vehicle(sim).lever;
    history.push({ tick: now, seat: lever.seat, at: lever.tick });
    // L'hôte répond au coup de l'invité un battement après l'avoir vu (état courant).
    if (lever.seat === 1 && lever.tick !== hostAnswered && now >= lever.tick + beat) {
      hostAnswered = lever.tick;
      intents.push({ player: 0, intent: { type: 'act', tick: now } });
    }
    // L'invité répond au coup de l'hôte que montre son écran, un battement après.
    const view = history[history.length - 1 - LAG];
    if (view?.seat === 0 && view.at !== guestAnswered && view.tick >= view.at + beat) {
      guestAnswered = view.at;
      const intent: Intent = dated ? { type: 'act', tick: view.tick } : { type: 'act' };
      outbox.push({ at: now + TRANSIT, intent });
    }
    while (outbox[0] !== undefined && outbox[0].at <= now + 1) {
      const sent = outbox.shift();
      if (sent !== undefined) intents.push({ player: 1, intent: sent.intent });
    }
  }
  return { guest, speed: vehicle(sim).speed };
}

describe('draisine: écran de l’invité en retard sur l’hôte', () => {
  it('le coup vu au battement pousse pleinement', () => {
    const late = laggedPump(false);
    const dated = laggedPump(true);
    expect(dated.guest.length).toBeGreaterThan(4);
    // Le premier coup de l'invité suit un coup de départ (fond); les suivants tombent au battement.
    expect(dated.guest.slice(1).every((q) => q === 1)).toBe(true);
    // Sans date (le défaut): chaque coup de l'invité tombe au fond, la draisine traîne.
    expect(late.guest.slice(1).every((q) => q < 1)).toBe(true);
    expect(dated.speed).toBeGreaterThan(late.speed + 1);
  });
});

/** Un coup de chaque place aux pas donnés (sans date: `undefined`), jugés au pas `at`. */
function strokesAt(sim: Sim, at: number, player: PlayerIndex, tick?: number): GameEvent[] {
  while (sim.world.tick < at - 1) play(sim, []);
  const intent: Intent = tick === undefined ? { type: 'act' } : { type: 'act', tick };
  return play(sim, [{ player, intent }]).filter((e) => e.type === 'vehicle_stroke');
}

describe('draisine: coups datés, cas limites', () => {
  const old = Math.round(RAIL_VEHICLES.gestureMaxAgeSeconds * SIM_HZ);
  const beat = Math.round(0.45 * SIM_HZ);

  it('trop vieux ou dans le futur: jugé sur le pas courant', () => {
    const sim = aboard();
    const start = sim.world.tick + 1;
    strokesAt(sim, start, 0);
    const now = start + beat + old + 1;
    expect(strokesAt(sim, now, 1, start + beat)[0]).toMatchObject({ kind: 'push', quality: 0.5 });
    const other = aboard();
    const first = other.world.tick + 1;
    strokesAt(other, first, 0);
    expect(strokesAt(other, first + beat, 1, first + 2 * beat)[0]).toMatchObject({ quality: 1 });
  });

  it('daté d’avant le coup de l’autre: il ne l’avait pas vu, le balancier était de son côté', () => {
    const sim = aboard();
    const start = sim.world.tick + 1;
    strokesAt(sim, start, 1);
    strokesAt(sim, start + beat, 0);
    // Coup de l'invité montré avant celui de l'hôte (double appui en retard, désordre): rien.
    expect(strokesAt(sim, start + beat + 10, 1, start + beat - 2)[0]).toMatchObject({
      kind: 'same',
      quality: 0,
    });
    expect(vehicle(sim).lever.seat).toBe(0);
    // Daté après l'avoir vu, au battement: il pousse pleinement.
    expect(strokesAt(sim, start + beat + 20, 1, start + 2 * beat)[0]).toMatchObject({
      kind: 'push',
      quality: 1,
    });
  });
});
