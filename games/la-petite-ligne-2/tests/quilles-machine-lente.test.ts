// Quilles sur machine lente (bogue du 2026-12-05, même cause que la musique): l'écran du lanceur
// permet la boule suivante quand la précédente a fini de rouler sur son horloge murale; l'hôte ne
// doit pas l'ignorer parce que ses pas ont pris du retard pendant le roulé. Banc:
// `aides-machine-lente.ts` (réseau à 50 ms, 15 à 30 images par seconde, images de 450 ms à
// chaque boule qui roule, quand quilles et relevoir s'animent).
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { SKITTLES } from '../src/simulation/quilles/reglages';
import { createSkittlesTable } from '../src/simulation/quilles/table';
import { plan } from '../outils/nouveau';
import { fileURLToPath } from 'node:url';
import { contentWith, newSim } from './aides-l3';
import { createBench, FAST, SLOW, type Cadence } from './aides-machine-lente';

type Json = Record<string, unknown>;
const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));
const GOOD = { aimTenths: 0, spin: 0, forceMilli: 700 } as const;

/** Le jeu factice de `quilles.test.ts`: le gabarit tel quel et un tonneau dans la gare d'essai. */
function fakeContent(): Content {
  return contentWith((files) => {
    for (const file of plan(TEMPLATE_DIR, 'jeu-de-cafe', 'quilles-essai', 'essai-gare'))
      files[file.path] = file.value;
    files['commun/meubles/tonneau-essai.json'] = {
      schema: 1,
      id: 'tonneau-essai',
      name: 'Tonneau',
      model: 'barrel',
      size: { w: 1, h: 1 },
      solid: true,
      placeable: false,
      series: null,
      bricks: [{ brick: 'skittles', game: 'quilles-essai' }],
    };
    const objects = files['lieux/essai-gare/carte.json']?.objects as Json[];
    objects.push({ id: 'tonneau-essai', type: 'tonneau-essai', x: 20, y: 21.5, rotation: 0 });
  });
}

function fakeSim(): Sim {
  const sim = newSim(fakeContent());
  const spots: [number, number][] = [
    [19.4, 20.6],
    [20.6, 20.6],
  ];
  for (const p of [0, 1] as const) {
    const state = sim.world.players[p];
    state.body.x = spots[p]?.[0] ?? 0;
    state.body.y = spots[p]?.[1] ?? 0;
    state.body.facing = Math.PI / 2;
    state.money = 500;
  }
  return sim;
}

interface Outcome {
  readonly sent: number;
  readonly rolled: number;
  readonly ended: Extract<GameEvent, { type: 'skittles_ended' }> | undefined;
  readonly balls: number;
  readonly hostLagMs: number;
}

/**
 * Une partie à deux: `leader` paie au tonneau, l'autre le rejoint. Chaque machine a son écran
 * (`createSkittlesTable`); son lanceur lâche la boule dès que l'écran le permet.
 */
function playMatch(leader: PlayerIndex, cadence: Cadence, seed: number): Outcome {
  const sim = fakeSim();
  const bench = createBench(sim, sim.content, cadence, seed);
  const game = sim.content.places['essai-gare']?.games['quilles-essai'];
  if (game === undefined) throw new Error('jeu factice absent');
  let sent = 0;
  let rolled = 0;
  let ended: Outcome['ended'];
  for (const side of bench.sides) {
    const me = side.player;
    const table = createSkittlesTable(sim.content, () => me);
    side.onEvent = (event) => {
      table.onEvent(event);
      if (event.type === 'skittles_rolled') side.slowDown();
      if (me === 0 && event.type === 'skittles_rolled') rolled += 1;
      if (me === 0 && event.type === 'skittles_ended') ended = event;
    };
    let thrown = -1;
    side.onFrame = (dt) => {
      table.frame(dt);
      // Comme l'interface: après la dernière boule, on attend la fin de partie de l'hôte.
      if (!table.active() || table.ball() >= game.balls) return;
      if (!table.ready() || table.thrower() !== me) return;
      if (thrown === table.ball()) return;
      thrown = table.ball();
      sent += 1;
      side.send({ type: 'skittles_throw', ...GOOD });
      table.localThrow(GOOD);
    };
  }
  const mate: PlayerIndex = leader === 0 ? 1 : 0;
  bench.sides[leader].send({ type: 'skittles_start', game: 'quilles-essai', pair: true });
  bench.run(800);
  bench.sides[mate].send({ type: 'skittles_join' });
  bench.mark();
  // Une boule ignorée laisse le lanceur sans suite: la partie n'avance plus.
  bench.run(game.balls * 15_000, () => ended !== undefined);
  const outcome: Outcome = { sent, rolled, ended, balls: game.balls, hostLagMs: bench.hostLagMs() };
  bench.dispose();
  return outcome;
}

describe('quilles: machine lente', () => {
  for (const leader of [0, 1] as const)
    it(`chaque boule que l'écran permet compte chez l'hôte (premier lanceur: ${leader === 0 ? 'hôte' : 'invité'})`, () => {
      const outcome = playMatch(leader, SLOW, 41 + leader);
      // Le scénario reproduit bien la cause: les pas de l'hôte retardent plus que sa tolérance.
      expect(outcome.hostLagMs).toBeGreaterThan(SKITTLES.earlyThrowSeconds * 1000);
      expect(outcome.rolled).toBe(outcome.sent);
      expect(outcome.rolled).toBe(outcome.balls);
      expect(outcome.ended).toMatchObject({ balls: outcome.balls, refund: false });
    });

  it('sur une machine rapide aussi', () => {
    const outcome = playMatch(1, FAST, 5);
    expect(Math.abs(outcome.hostLagMs)).toBeLessThan(100);
    expect(outcome.rolled).toBe(outcome.balls);
    expect(outcome.ended).toMatchObject({ balls: outcome.balls, refund: false });
  });
});
