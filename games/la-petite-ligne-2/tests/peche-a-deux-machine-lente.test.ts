// Pêche à deux sur machine lente (question du 2026-12-05): un plongeon d'épuisette fait chez
// l'invité pendant la remontée que montre son écran est-il jugé faux quand les pas de l'hôte
// retardent ou saccadent ? Non: les deux écrans dessinent les phases sur les pas de l'hôte (l'invité
// sur le pas de son dernier état reçu), et l'hôte juge sur ces mêmes pas. Un hôte qui perd du
// temps allonge les phases pour les deux à la fois; seul compte le trajet du plongeon (quelques pas).
// Banc: `aides-machine-lente.ts`; carpe et robots comme `peche-machine-lente.test.ts`.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { WorldState } from '../src/etat/monde';
import type { FishingLine } from '../src/etat/peche';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { pairPhase } from '../src/simulation/peche/a-deux';
import { FISHING } from '../src/simulation/peche/reglages';
import { remember } from '../src/simulation/regles/memoire';
import { newSim } from './aides';
import { contentWith, contextOf } from './aides-l3';
import { createBench, SLOW, type Cadence } from './aides-machine-lente';
import { rodInHand } from './aides-peche-a-deux';

type Json = Record<string, unknown>;
const SOUTH = Math.PI / 2;
/** Bord nord de l'étang de la gare d'essai. */
const BANK = { x: 6.5, y: 28.2 };
/** Le plongeon part quand l'écran montre la remontée depuis N s: il en reste 0,4 s à l'écran. */
const LATE_INTO = FISHING.pair.rise - 0.4;

/**
 * Hôte qui rame bien plus que la machine lente: 4 à 10 images par seconde, une image sur trois
 * plus longue de 600 ms. Ses pas perdent des secondes entières sur l'horloge murale.
 */
const CRAWLING: Cadence = {
  frame: (random) => random.float(100, 250) + (random.chance(1 / 3) ? 600 : 0),
  stepCostMs: 4,
  loading: { frames: 4, ms: 900 },
};

/** Une vieille carpe unique de l'étang, à la pomme, à deux (comme `peche-machine-lente`). */
function withOldCarp(files: Record<string, Json>): void {
  files['commun/prises/vieille-carpe.json'] = {
    schema: 1,
    id: 'vieille-carpe',
    kind: 'fish',
    item: 'carpe',
    places: ['essai-gare'],
    hours: { from: 600, to: 720 },
    weathers: [],
    seasons: [],
    rarity: 'rare',
    difficulty: 4,
    fish: {
      force: 0.8,
      nervousness: 0.4,
      rhythm: { pull: 2, rest: 1.2 },
      stamina: 15,
      feints: 1,
      sizeCm: { min: 60, max: 70 },
      shadow: 'huge',
    },
    unique: {
      spot: 'etang',
      when: [{ type: 'remembered', key: 'essai-gare.carpe.affut' }],
      bait: 'pomme',
      crew: 'pair',
      fact: 'essai-gare.carpe.sortie',
      toBag: true,
    },
  };
}

function lineOf(world: WorldState | null, player: PlayerIndex): FishingLine | null {
  return world?.places[world.common.place]?.fishing?.lines[player] ?? null;
}

interface PairOutcome {
  /** Verdicts de l'hôte, dans l'ordre (`landed` pour la prise). */
  readonly verdicts: string[];
  /** Pas de l'hôte entre le pas montré par l'écran au plongeon et le jugement, par plongeon. */
  readonly delays: number[];
  readonly hostLagMs: number;
}

/**
 * L'hôte à la canne, l'invité à l'épuisette, qui plonge tard dans chaque remontée de son écran,
 * dans le couloir qu'il y voit.
 */
function lateNets(cadence: Cadence, seed: number): PairOutcome {
  const sim = newSim(contentWith(withOldCarp));
  sim.world.common.day = 15;
  sim.world.minutes = 630;
  sim.world.common.weather = 'clear';
  rodInHand(sim, 0, { x: BANK.x, y: BANK.y, facing: SOUTH });
  rodInHand(sim, 1, { x: BANK.x + 2, y: BANK.y, facing: SOUTH });
  remember(contextOf(sim), 'essai-gare.carpe.affut', true, 'duo');
  sim.world.players[0].toolbar[0] = { item: 'pomme', count: 1 };
  const bench = createBench(sim, sim.content, cadence, seed);
  const [rod, net] = bench.sides;
  const verdicts: string[] = [];
  const delays: number[] = [];
  let shownTick = 0;
  let done = false;
  rod.onEvent = (event: GameEvent) => {
    if (event.type === 'fish_net_missed' || event.type === 'fish_caught')
      delays.push(sim.world.tick - shownTick);
    if (event.type === 'fish_net_missed') verdicts.push(event.reason);
    if (event.type === 'fish_caught') verdicts.push('landed');
    if ((event.type === 'fish_caught' || event.type === 'fish_lost') && event.player === 0)
      done = true;
  };
  let down = false;
  rod.onFrame = () => {
    const line = lineOf(sim.world, 0);
    const pair = line?.pair;
    if (line === null || pair === undefined) return;
    const phase = pairPhase(line, pair, sim.world.tick * SIM_DT);
    const want = pair.tired !== null || phase.kind === 'pull';
    if (want !== down) {
      down = want;
      rod.send({ type: 'fish_hold', down });
    }
  };
  let plunged: number | null = -1;
  net.onFrame = () => {
    const world = net.world();
    const line = lineOf(world, 0);
    const pair = line?.pair;
    if (world === null || line === null || pair === undefined) return;
    const phase = pairPhase(line, pair, world.tick * SIM_DT);
    if (phase.kind === 'rise' && phase.into >= LATE_INTO && plunged !== pair.tired) {
      plunged = pair.tired;
      shownTick = world.tick;
      net.send({ type: 'fish_net', lane: phase.side });
    }
  };
  rod.send({ type: 'fish_cast', x: BANK.x + 1, y: BANK.y + 3.5, bait: 'pomme' });
  bench.mark();
  bench.run(FISHING.pair.maxSeconds * 1000 + 30_000, () => done);
  const outcome = { verdicts, delays, hostLagMs: bench.hostLagMs() };
  bench.dispose();
  return outcome;
}

describe('pêche à deux: plongeon de l’invité sur machine lente', () => {
  for (const [name, cadence, seed] of [
    ['machine lente', SLOW, 3],
    ['hôte qui rame', CRAWLING, 5],
  ] as const)
    it(`${name}: un plongeon tardif mais montré dans la remontée est jugé bon`, () => {
      const outcome = lateNets(cadence, seed);
      expect(outcome.verdicts).toEqual(['landed']);
      // Le jugement tombe quelques pas après ce que l'écran montrait, quel que soit le retard.
      expect(Math.max(...outcome.delays) * SIM_DT).toBeLessThan(0.4);
      if (cadence === CRAWLING) expect(outcome.hostLagMs).toBeGreaterThan(3000);
    });
});
