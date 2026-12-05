// Banc « machine lente » des mini-jeux joués sur l'écran d'une machine et jugés par l'hôte
// (pêche, quilles; la musique a le sien): duo complet en réseau local à 50 ms (hôte, invité),
// sur une horloge murale simulée. Chaque machine avance par images irrégulières et fait ses pas
// avec la vraie boucle à pas fixe du SDK (`createFixedStepper`, rattrapage borné: une image trop
// longue perd du temps de pas pour de bon). L'hôte juge sur l'heure de session, comme dans
// `session.ts`.
import { createFixedStepper, createRandom, type RandomSource } from '@duo/sdk/sim';
import { expect } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { WorldState } from '../src/etat/monde';
import { createGuest, type Guest } from '../src/reseau/invite';
import { createHost, type Host } from '../src/reseau/hote';
import { SIM_DT, SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput, type Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { bindSessionClock } from '../src/simulation/noyau/heure-session';
import type { Sim } from '../src/simulation/noyau/pas';
import { MEMBERS } from './aides';
import { createVirtualLink, memoryLog } from './aides-reseau';

/**
 * Cadence d'une machine: durée de chaque image (ms), coût d'un pas de simulation, et images
 * longues quand un mini-jeu se met en place (`Side.slowDown`).
 */
export interface Cadence {
  frame(random: RandomSource): number;
  readonly stepCostMs: number;
  readonly loading: { readonly frames: number; readonly ms: number };
}

/** Machine rapide: 60 images par seconde, régulières. */
export const FAST: Cadence = {
  frame: () => 1000 / 60,
  stepCostMs: 0,
  loading: { frames: 0, ms: 0 },
};

/**
 * Machine lente (graphique intégré, rendu chargé), la même que celle de la musique: 15 à 30
 * images par seconde, un à-coup de 200 ms une image sur six en moyenne, 4 ms par pas, et quatre
 * images de 450 ms à chaque mise en place (de quoi faire perdre 0,7 s de pas à l'hôte).
 */
export const SLOW: Cadence = {
  frame: (random) => random.float(1000 / 30, 1000 / 15) + (random.chance(1 / 6) ? 200 : 0),
  stepCostMs: 4,
  loading: { frames: 4, ms: 450 },
};

/** Une machine du banc. */
export interface Side {
  readonly player: PlayerIndex;
  /** L'état connu de cette machine (`null` chez l'invité avant le premier état complet). */
  world(): WorldState | null;
  send(intent: Intent): void;
  /** Un mini-jeu se met en place sur cette machine: quelques images longues. */
  slowDown(): void;
  /** Appelé à chaque image avant les pas, avec sa durée (s): l'écran lit les touches. */
  onFrame: ((dt: number) => void) | null;
  /** Événements reçus par cette machine. */
  onEvent: ((event: GameEvent) => void) | null;
}

export interface Bench {
  readonly clock: { now: number };
  readonly host: Host;
  readonly guest: Guest;
  readonly sides: readonly [Side, Side];
  /** Avance l'horloge murale de `ms` (ou jusqu'à `until`). */
  run(ms: number, until?: () => boolean): void;
  /** Retard des pas de l'hôte sur l'horloge murale depuis l'appel de `mark` (ms). */
  mark(): void;
  hostLagMs(): number;
  dispose(): void;
}

export function createBench(sim: Sim, content: Content, cadence: Cadence, seed: number): Bench {
  const clock = { now: 0 };
  const now = (): number => clock.now;
  bindSessionClock(sim.world, now);
  const link = createVirtualLink({ latencyMs: 50, jitterMs: 0, lossPercent: 0 }, 11, now);
  const log = memoryLog();
  const host = createHost(sim, link.host, log, 0);
  const guest = createGuest(content, link.guest, MEMBERS[1].id, { now });
  host.sendAll();

  interface Machine {
    readonly side: Side;
    readonly random: RandomSource;
    readonly stepper: ReturnType<typeof createFixedStepper>;
    nextFrame: number;
    lastFrame: number;
    loading: number;
  }
  function machine(player: PlayerIndex, send: (intent: Intent) => void, s: number): Machine {
    const m: Machine = {
      side: {
        player,
        world: () => (player === 0 ? sim.world : guest.world()),
        send,
        slowDown: () => {
          m.loading = cadence.loading.frames;
        },
        onFrame: null,
        onEvent: null,
      },
      random: createRandom(s),
      stepper: createFixedStepper(SIM_HZ),
      nextFrame: 0,
      lastFrame: 0,
      loading: 0,
    };
    return m;
  }
  const hostSide = machine(
    0,
    (intent) => {
      host.queueLocal(intent);
    },
    seed,
  );
  const guestSide = machine(
    1,
    (intent) => {
      guest.queueIntent(intent);
    },
    seed + 1,
  );
  guest.onEvent((event) => guestSide.side.onEvent?.(event));
  let hostSeq = 0;
  let guestSeq = 0;

  function frame(m: Machine): void {
    const elapsed = clock.now - m.lastFrame;
    m.lastFrame = clock.now;
    m.side.onFrame?.(elapsed / 1000);
    const steps = m.stepper.advance(elapsed);
    for (let i = 0; i < steps; i++) {
      if (m.side.player === 0)
        for (const event of host.step(idleInput(hostSeq++))) m.side.onEvent?.(event);
      else guest.step(idleInput((guestSeq += 1)));
    }
    const long = m.loading > 0;
    if (long) m.loading -= 1;
    const length = long ? cadence.loading.ms : cadence.frame(m.random);
    m.nextFrame = clock.now + length + steps * cadence.stepCostMs;
  }

  const machines = [hostSide, guestSide];
  let markWall = 0;
  let markTick = 0;
  const bench: Bench = {
    clock,
    host,
    guest,
    sides: [hostSide.side, guestSide.side],
    run(ms, until) {
      const end = clock.now + ms;
      while (clock.now < end && until?.() !== true) {
        clock.now += 1;
        link.deliver(clock.now);
        for (const m of machines) if (clock.now >= m.nextFrame) frame(m);
      }
    },
    mark() {
      markWall = clock.now;
      markTick = sim.world.tick;
    },
    hostLagMs() {
      return clock.now - markWall - (sim.world.tick - markTick) * SIM_DT * 1000;
    },
    dispose() {
      expect(log.entries.filter((entry) => entry.level === 'error')).toEqual([]);
      host.dispose();
      guest.dispose();
    },
  };
  bench.run(1500);
  expect(guest.ready()).toBe(true);
  return bench;
}
