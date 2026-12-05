// Pêche à deux sur machine lente (question du 2026-12-05): un plongeon d'épuisette fait chez
// l'invité pendant la remontée que montre son écran est-il jugé faux quand les pas de l'hôte
// retardent ou saccadent ? Non: les deux écrans dessinent les phases sur les pas de l'hôte (l'invité
// sur le pas de son dernier état reçu), et l'hôte juge sur ces mêmes pas. Un hôte qui perd du
// temps allonge les phases pour les deux à la fois; seul compte le trajet du plongeon (quelques pas).
// Banc: `aides-machine-lente.ts`; carpe et robots comme `peche-machine-lente.test.ts`.
//
// L'inverse était faux: quand l'écran de l'invité retarde sur l'hôte (0,5 à 1,1 s mesurés sous
// charge dans le parcours e2e), un plongeon fait pendant la remontée qu'il voit arrivait après
// elle, et l'hôte répondait « Trop tôt ». Corrigé par les gestes datés (`gestureTick`): l'hôte juge
// sur le pas que l'écran montrait. Seconde partie de ce fichier, pas à pas (sans banc).
import { createRandom } from '@duo/sdk/sim';
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { DeepReadonly, WorldState } from '../src/etat/monde';
import type { FishingLine } from '../src/etat/peche';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import { idleInput, type Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { step, type AuthoredIntent, type Sim } from '../src/simulation/noyau/pas';
import { gestureTick, pairPhase } from '../src/simulation/peche/a-deux';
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

function lineOf(
  world: DeepReadonly<WorldState> | null,
  player: PlayerIndex,
): DeepReadonly<FishingLine> | null {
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

// Invité en retard, pas à pas: l'hôte simule; l'invité voit la ligne telle qu'elle était N pas plus
// tôt (N tiré entre 0,5 et 1,1 s, retiré chaque seconde), et ses gestes arrivent 3 pas plus tard.

/** Trajet d'un geste de l'invité jusqu'à l'hôte (pas). */
const TRANSIT = 3;
const LAG = { min: Math.round(0.5 / SIM_DT), max: Math.round(1.1 / SIM_DT) };
type Lane = -1 | 0 | 1;

function play(sim: Sim, intents: AuthoredIntent[]): Sim['events'] {
  step(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], intents);
  return sim.events;
}

/** La carpe à l'eau: `angler` à la canne (la pomme au sac), l'autre à côté, l'affût ouvert. */
function pairSim(angler: PlayerIndex): Sim {
  const sim = newSim(contentWith(withOldCarp));
  sim.world.common.day = 15;
  sim.world.minutes = 630;
  sim.world.common.weather = 'clear';
  rodInHand(sim, angler, { x: BANK.x, y: BANK.y, facing: SOUTH });
  rodInHand(sim, angler === 0 ? 1 : 0, { x: BANK.x + 2, y: BANK.y, facing: SOUTH });
  remember(contextOf(sim), 'essai-gare.carpe.affut', true, 'duo');
  sim.world.players[angler].toolbar[0] = { item: 'pomme', count: 1 };
  const cast: Intent = { type: 'fish_cast', x: BANK.x + 1, y: BANK.y + 3.5, bait: 'pomme' };
  play(sim, [{ player: angler, intent: cast }]);
  return sim;
}

interface LaggedRun {
  readonly verdicts: string[];
  /** Secondes de combat avant la fatigue (première fois), `null`: jamais. */
  readonly tiredAfter: number | null;
}

/**
 * Un combat où l'invité (joueur 1) voit avec retard. `guest`: son rôle (`net`: l'hôte tient la
 * canne; `rod`: l'hôte tient l'épuisette). `dated`: ses gestes portent le pas affiché.
 */
function laggedGuest(guest: 'net' | 'rod', dated: boolean, seed: number): LaggedRun {
  const angler: PlayerIndex = guest === 'rod' ? 1 : 0;
  const sim = pairSim(angler);
  const random = createRandom(seed);
  const seen: { tick: number; line: DeepReadonly<FishingLine> }[] = [];
  const outbox: { at: number; intent: Intent }[] = [];
  const verdicts: string[] = [];
  let lag = LAG.min;
  let tiredAfter: number | null = null;
  let hostDown = false;
  let guestDown = false;
  let hostNet: number | null = -1;
  let guestNet: number | null = -1;
  const limit = Math.ceil((FISHING.pair.maxSeconds + 10) / SIM_DT);
  for (let i = 0; i < limit && verdicts.at(-1) !== 'landed'; i++) {
    const now = sim.world.tick;
    const line = lineOf(sim.world, angler);
    if (line === null) break;
    seen.push({ tick: now, line: structuredClone(line) });
    if (now % 30 === 0) lag = random.int(LAG.min, LAG.max + 1);
    const view = seen[Math.max(0, seen.length - 1 - lag)];
    const intents: AuthoredIntent[] = [];
    const pair = line.pair;
    if (pair !== undefined && tiredAfter === null && pair.tired !== null)
      tiredAfter = (pair.tired - pair.since) * SIM_DT;
    // L'hôte joue sur l'état courant.
    if (pair !== undefined) {
      const phase = pairPhase(line, pair, now * SIM_DT);
      if (guest === 'net') {
        const want = pair.tired !== null || phase.kind === 'pull';
        if (want !== hostDown) {
          hostDown = want;
          intents.push({ player: 0, intent: { type: 'fish_hold', down: want, tick: now } });
        }
      } else if (phase.kind === 'rise' && pair.down && phase.into > 0.3 && hostNet !== pair.tired) {
        hostNet = pair.tired;
        intents.push({ player: 0, intent: { type: 'fish_net', lane: phase.side, tick: now } });
      }
    }
    // L'invité joue sur ce que son écran montre; ses gestes partent sur le réseau.
    const shown = view?.line.pair;
    if (view !== undefined && shown !== undefined) {
      const phase = pairPhase(view.line, shown, view.tick * SIM_DT);
      const tick = dated ? { tick: view.tick } : {};
      if (guest === 'rod') {
        const want = shown.tired !== null || phase.kind === 'pull';
        if (want !== guestDown) {
          guestDown = want;
          outbox.push({ at: now + TRANSIT, intent: { type: 'fish_hold', down: want, ...tick } });
        }
      } else if (phase.kind === 'rise' && phase.into >= LATE_INTO && guestNet !== shown.tired) {
        // Tard dans la remontée qu'il voit: il en reste 0,4 s à son écran.
        guestNet = shown.tired;
        outbox.push({ at: now + TRANSIT, intent: { type: 'fish_net', lane: phase.side, ...tick } });
      }
    }
    while (outbox[0] !== undefined && outbox[0].at <= now) {
      const sent = outbox.shift();
      if (sent !== undefined) intents.push({ player: 1, intent: sent.intent });
    }
    for (const event of play(sim, intents)) {
      if (event.type === 'fish_net_missed') verdicts.push(event.reason);
      if (event.type === 'fish_caught') verdicts.push('landed');
      if (event.type === 'fish_lost') verdicts.push(`lost-${event.reason}`);
    }
  }
  return { verdicts, tiredAfter };
}

describe('pêche à deux: écran de l’invité en retard sur l’hôte', () => {
  it('le pas de référence: affiché s’il n’est ni futur ni trop vieux, sinon le pas courant', () => {
    const old = Math.round(FISHING.pair.gestureMaxAgeSeconds / SIM_DT);
    expect(gestureTick(100, undefined)).toBe(100);
    expect(gestureTick(100, 100 - old)).toBe(100 - old);
    expect(gestureTick(100, 99 - old)).toBe(100);
    expect(gestureTick(100, 101)).toBe(100);
  });

  for (const seed of [1, 2, 3])
    it(`épuisette en retard (graine ${String(seed)}): le plongeon vu dans la remontée prend`, () => {
      // Sans date, l'hôte en est au plongeon suivant: « Trop tôt » (le défaut reproduit).
      expect(laggedGuest('net', false, seed).verdicts[0]).toBe('deep');
      expect(laggedGuest('net', true, seed).verdicts).toEqual(['landed']);
    });

  it('canne en retard: tenue pendant les élans qu’elle sent, la carpe se fatigue à temps', () => {
    const late = laggedGuest('rod', false, 4);
    const dated = laggedGuest('rod', true, 4);
    expect(dated.verdicts).toEqual(['landed']);
    expect(dated.tiredAfter).not.toBeNull();
    // Sans date, chaque appui tombe en retard sur les élans: bien plus long, ou jamais.
    expect(late.tiredAfter ?? Infinity).toBeGreaterThan(2 * (dated.tiredAfter ?? 0));
  });
});

/** La carpe fatiguée (l'hôte à la canne, tenue), et le pas où commence sa prochaine remontée. */
function tiredCarp(): { sim: Sim; rise: number; riseTicks: number; side: Lane } {
  const sim = pairSim(0);
  let down = false;
  for (let i = 0; i < 3000; i++) {
    const line = lineOf(sim.world, 0);
    const pair = line?.pair;
    if (line === null || (pair !== undefined && pair.tired !== null)) break;
    const want =
      pair !== undefined && pairPhase(line, pair, sim.world.tick * SIM_DT).kind === 'pull';
    const intents: AuthoredIntent[] = [];
    if (want !== down) {
      down = want;
      intents.push({ player: 0, intent: { type: 'fish_hold', down } });
    }
    play(sim, intents);
  }
  const line = lineOf(sim.world, 0);
  if (line?.pair === undefined || line.pair.tired === null) throw new Error('pas fatiguée');
  if (!line.pair.down) play(sim, [{ player: 0, intent: { type: 'fish_hold', down: true } }]);
  const pair = line.pair;
  let rise = sim.world.tick + 1;
  while (pairPhase(line, pair, rise * SIM_DT).kind !== 'rise') rise++;
  const phase = pairPhase(line, pair, rise * SIM_DT);
  return { sim, rise, riseTicks: Math.round(phase.length / SIM_DT), side: phase.side };
}

/** Avance jusqu'à juger au pas `tick` ces plongeons de l'épuisette (joueur 1). */
function netsAt(sim: Sim, tick: number, nets: { lane: Lane; tick?: number }[]): string[] {
  while (sim.world.tick < tick - 1) play(sim, []);
  const events = play(
    sim,
    nets.map((net): AuthoredIntent => ({ player: 1, intent: { type: 'fish_net', ...net } })),
  );
  return events.flatMap((e) =>
    e.type === 'fish_net_missed' ? [e.reason] : e.type === 'fish_caught' ? ['landed'] : [],
  );
}

describe('pêche à deux: gestes datés, cas limites', () => {
  const old = Math.round(FISHING.pair.gestureMaxAgeSeconds / SIM_DT);

  it('sans date, jugé sur le pas courant (comme avant)', () => {
    const late = tiredCarp();
    expect(netsAt(late.sim, late.rise + late.riseTicks + 2, [{ lane: late.side }])).toEqual([
      'deep',
    ]);
    const timely = tiredCarp();
    expect(netsAt(timely.sim, timely.rise + 5, [{ lane: timely.side }])).toEqual(['landed']);
  });

  /** Le pas `tick` tombe-t-il hors de toute remontée ? (garde des cas d'âge.) */
  function outOfRise(sim: Sim, tick: number): boolean {
    const line = lineOf(sim.world, 0);
    return line?.pair !== undefined && pairPhase(line, line.pair, tick * SIM_DT).kind !== 'rise';
  }

  it('daté dans l’âge permis: jugé sur la remontée montrée', () => {
    const { sim, rise, side } = tiredCarp();
    const now = rise + 5 + old;
    expect(outOfRise(sim, now)).toBe(true);
    expect(netsAt(sim, now, [{ lane: side, tick: rise + 5 }])).toEqual(['landed']);
  });

  it('trop vieux: jugé sur le pas courant', () => {
    const { sim, rise, side } = tiredCarp();
    const now = rise + 5 + old + 1;
    expect(outOfRise(sim, now)).toBe(true);
    expect(netsAt(sim, now, [{ lane: side, tick: rise + 5 }])).toEqual(['deep']);
  });

  it('daté dans le futur: jugé sur le pas courant', () => {
    const { sim, rise, side } = tiredCarp();
    expect(netsAt(sim, rise - 10, [{ lane: side, tick: rise + 10 }])).toEqual(['deep']);
  });

  it('double appui sur une même remontée: un seul jugement', () => {
    const { sim, rise, side } = tiredCarp();
    const wrong: Lane = side === 1 ? -1 : 1;
    const nets = [
      { lane: wrong, tick: rise + 8 },
      { lane: side, tick: rise + 9 },
    ];
    expect(netsAt(sim, rise + 10, nets)).toEqual(['side']);
    expect(lineOf(sim.world, 0)?.pair?.misses).toBe(1);
  });

  it('paquets dans le désordre: le geste plus ancien ne rattrape pas la remontée perdue', () => {
    const { sim, rise, side } = tiredCarp();
    const wrong: Lane = side === 1 ? -1 : 1;
    expect(netsAt(sim, rise + 16, [{ lane: wrong, tick: rise + 15 }])).toEqual(['side']);
    expect(netsAt(sim, rise + 17, [{ lane: side, tick: rise + 12 }])).toEqual([]);
    expect(lineOf(sim.world, 0)?.pair?.misses).toBe(1);
    // Daté après le plongeon raté, un geste se juge de nouveau (ici trop tôt: elle est repartie).
    expect(netsAt(sim, rise + 20, [{ lane: side, tick: rise + 19 }])).toEqual(['deep']);
  });
});
