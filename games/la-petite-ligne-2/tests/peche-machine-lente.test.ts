// Pêche sur machine lente (bogue du 2026-12-05, même cause que la musique): le pêcheur joue la
// touche et le combat sur l'horloge murale de sa machine; l'hôte, qui juge le résultat, ne doit
// pas le refuser parce que ses pas ont pris du retard. Banc: `aides-machine-lente.ts` (réseau à
// 50 ms, 15 à 30 images par seconde, images de 450 ms au lancer et à la touche).
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { WorldState } from '../src/etat/monde';
import type { FishingLine } from '../src/etat/peche';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { pairPhase, type Lane } from '../src/simulation/peche/a-deux';
import { createAngler } from '../src/simulation/peche/combat';
import { shadowsNow, spotById } from '../src/simulation/peche/lecture';
import { createLocalFishing, type LocalPhase } from '../src/simulation/peche/local';
import { gameSeconds, shadowPosition } from '../src/simulation/peche/ombres';
import { FISHING } from '../src/simulation/peche/reglages';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import { remember } from '../src/simulation/regles/memoire';
import { contentWith, contextOf } from './aides-l3';
import { gameContent, newSim } from './aides';
import { createBench, FAST, SLOW, type Bench, type Cadence } from './aides-machine-lente';
import { rodInHand } from './aides-peche-a-deux';

type Json = Record<string, unknown>;
const SOUTH = Math.PI / 2;
/** Bord nord de l'étang de la gare d'essai. */
const BANK = { x: 6.5, y: 28.2 };

function atThePond(content: Content, minutes: number): Sim {
  const sim = newSim(content);
  sim.world.common.day = 15;
  sim.world.minutes = minutes;
  sim.world.common.weather = 'clear';
  rodInHand(sim, 0, { x: BANK.x, y: BANK.y, facing: SOUTH });
  rodInHand(sim, 1, { x: BANK.x + 2, y: BANK.y, facing: SOUTH });
  return sim;
}

function lineOf(world: WorldState | null, player: PlayerIndex): FishingLine | null {
  return world?.places[world.common.place]?.fishing?.lines[player] ?? null;
}

/** Images longues sur chaque machine quand la ligne paraît chez elle, puis à la touche. */
function slowOnLine(bench: Bench, angler: PlayerIndex, side: 0 | 1): () => void {
  let seen = false;
  let hooked = false;
  const s = bench.sides[side];
  return () => {
    const line = lineOf(s.world(), angler);
    if (line !== null && !seen) {
      seen = true;
      s.slowDown();
    }
    if (line?.hooked === true && !hooked) {
      hooked = true;
      s.slowDown();
    }
  };
}

interface SoloOutcome {
  readonly screen: LocalPhase['kind'] | 'landed' | 'escaped' | 'missed';
  readonly host: GameEvent | undefined;
  readonly hostLagMs: number;
}

/** Une pêche seule jouée chez `angler` par un robot, comme le ferait l'interface. */
function fishSolo(angler: PlayerIndex, cadence: Cadence, seed: number): SoloOutcome {
  const sim = atThePond(gameContent(), 600);
  const bench = createBench(sim, sim.content, cadence, seed);
  const me = bench.sides[angler];
  const local = createLocalFishing(sim.content, angler);
  const bot = createAngler(1, 99);
  const ends: GameEvent[] = [];
  bench.sides[0].onEvent = (event) => {
    if ((event.type === 'fish_caught' || event.type === 'fish_lost') && event.player === angler)
      ends.push(event);
  };
  const watchers = [slowOnLine(bench, angler, 0), slowOnLine(bench, angler, 1)];
  let cast = false;
  me.onFrame = (dt) => {
    const world = me.world();
    if (world === null) return;
    if (!cast) {
      // Lancer droit sur l'ombre la plus proche (la visée est testée à part).
      const spot = spotById(sim.content, world, 'etang');
      const shadow = spot === null ? undefined : shadowsNow(sim.content, world, spot)[0];
      if (shadow === undefined) throw new Error('aucune ombre');
      const at = shadowPosition(shadow, gameSeconds(sim.content, world.common.day, world.minutes));
      cast = true;
      me.send({ type: 'fish_cast', x: at.x, y: at.y });
      local.update(0, world);
      local.press();
    } else {
      const phase = local.phase();
      if (phase.kind === 'bite' && phase.plunge) local.press();
      if (phase.kind === 'fight') local.hold(bot(phase.fight));
    }
    for (const intent of local.update(dt, world)) me.send(intent);
  };
  for (const side of [0, 1] as const) {
    const s = bench.sides[side];
    const before = s.onFrame;
    const watch = watchers[side];
    s.onFrame = (dt) => {
      before?.(dt);
      watch?.();
    };
  }
  bench.mark();
  bench.run(90_000, () => ends.length > 0);
  // Encore une image chez le pêcheur pour que son écran lise la fin.
  bench.run(500);
  const phase = local.phase();
  const outcome: SoloOutcome = {
    screen: phase.kind === 'end' ? phase.outcome : phase.kind,
    host: ends[0],
    hostLagMs: bench.hostLagMs(),
  };
  bench.dispose();
  return outcome;
}

/** Une vieille carpe unique de l'étang, à la pomme, à deux (comme `peche-appats-uniques`). */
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

/**
 * Une pêche à deux: la canne chez `angler` tient pendant les élans qu'elle lit dans son état,
 * l'épuisette chez l'autre plonge dans le couloir de la remontée qu'elle voit dans le sien.
 */
function fishPair(angler: PlayerIndex, cadence: Cadence, seed: number): GameEvent[] {
  const sim = atThePond(contentWith(withOldCarp), 630);
  remember(contextOf(sim), 'essai-gare.carpe.affut', true, 'duo');
  sim.world.players[angler].toolbar[0] = { item: 'pomme', count: 1 };
  const bench = createBench(sim, sim.content, cadence, seed);
  const netter: PlayerIndex = angler === 0 ? 1 : 0;
  const rod = bench.sides[angler];
  const net = bench.sides[netter];
  const ends: GameEvent[] = [];
  bench.sides[0].onEvent = (event) => {
    if (event.type === 'fish_net_missed') ends.push(event);
    if ((event.type === 'fish_caught' || event.type === 'fish_lost') && event.player === angler)
      ends.push(event);
  };
  let down = false;
  rod.onFrame = () => {
    const line = lineOf(rod.world(), angler);
    const pair = line?.pair;
    if (line === null || pair === undefined) return;
    const phase = pairPhase(line, pair, (rod.world()?.tick ?? 0) * SIM_DT);
    const want = pair.tired !== null || phase.kind === 'pull';
    if (want !== down) {
      down = want;
      rod.send({ type: 'fish_hold', down });
    }
  };
  let plunged: number | null = -1;
  net.onFrame = () => {
    const line = lineOf(net.world(), angler);
    const pair = line?.pair;
    if (line === null || pair === undefined) return;
    const phase = pairPhase(line, pair, (net.world()?.tick ?? 0) * SIM_DT);
    if (phase.kind === 'rise' && pair.down && phase.into > 0.3 && plunged !== pair.tired) {
      plunged = pair.tired;
      const lane: Lane = phase.side;
      net.send({ type: 'fish_net', lane });
    }
  };
  for (const side of [0, 1] as const) {
    const s = bench.sides[side];
    const before = s.onFrame;
    const watch = slowOnLine(bench, angler, side);
    s.onFrame = (dt) => {
      before?.(dt);
      watch();
    };
  }
  rod.send({ type: 'fish_cast', x: BANK.x + 1, y: BANK.y + 3.5, bait: 'pomme' });
  bench.run(FISHING.pair.maxSeconds * 1000 + 30_000, () =>
    ends.some((e) => e.type !== 'fish_net_missed'),
  );
  bench.dispose();
  return ends;
}

describe('pêche: machine lente', () => {
  for (const angler of [0, 1] as const)
    it(`ce que l'écran du pêcheur montre pris, l'hôte le compte pris (pêcheur: ${angler === 0 ? 'hôte' : 'invité'})`, () => {
      const outcome = fishSolo(angler, SLOW, 21 + angler);
      // Le scénario reproduit bien la cause: les pas de l'hôte retardent plus que sa marge.
      expect(outcome.hostLagMs).toBeGreaterThan(FISHING.timingSlack * 1000);
      expect(outcome.screen).toBe('landed');
      expect(outcome.host).toMatchObject({ type: 'fish_caught', player: angler });
    });

  it('sur une machine rapide aussi', () => {
    const outcome = fishSolo(1, FAST, 4);
    expect(Math.abs(outcome.hostLagMs)).toBeLessThan(100);
    expect(outcome.screen).toBe('landed');
    expect(outcome.host).toMatchObject({ type: 'fish_caught', player: 1 });
  });

  for (const angler of [0, 1] as const)
    it(`à deux (canne: ${angler === 0 ? 'hôte' : 'invité'}): la carpe est sortie au premier plongeon`, () => {
      const ends = fishPair(angler, SLOW, 31 + angler);
      expect(ends.filter((e) => e.type === 'fish_net_missed')).toEqual([]);
      expect(ends.at(-1)).toMatchObject({
        type: 'fish_caught',
        catch: 'vieille-carpe',
        player: angler,
      });
    });
});
