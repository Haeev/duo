// Les ombres nagent au pas de l'hôte (`world.tick`), pas à l'heure du jeu: une scène fige l'heure,
// jamais la rivière. L'hôte fait mordre l'ombre là où l'écran la montre.
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import { fishingView, type ShadowView } from '../src/simulation/peche/lecture';
import { act, wait } from './aides-l3';
import { newSim } from './aides';
import { rodInHand } from './aides-peche-a-deux';

const SOUTH = Math.PI / 2;
const BANK = { x: 6.5, y: 28.2 };

/** La gare d'essai à 10 h 30, les deux joueurs au bord de l'étang, une canne à la main. */
function atThePond(): Sim {
  const sim = newSim();
  sim.world.minutes = 630;
  sim.world.common.weather = 'clear';
  rodInHand(sim, 0, { ...BANK, facing: SOUTH });
  rodInHand(sim, 1, { x: BANK.x + 2, y: BANK.y, facing: SOUTH });
  wait(sim, SIM_DT);
  return sim;
}

/** Les ombres de l'étang (le seul coin devant les joueurs), telles que l'écran les montre. */
function shown(sim: Sim): ShadowView[] {
  const { shadows } = fishingView(sim.content, sim.world, sim.world.tick * SIM_DT);
  return shadows.filter((s) => s.id.startsWith('etang:'));
}

describe('pêche: la nage des ombres', () => {
  it('continue quand l’heure du jeu est figée', () => {
    const sim = atThePond();
    const before = shown(sim);
    expect(before.length).toBeGreaterThan(1);
    // Ce que fait une scène: les pas passent, l'heure non.
    sim.world.tick += Math.round(2 / SIM_DT);
    const after = shown(sim);
    expect(after.map((s) => s.id)).toEqual(before.map((s) => s.id));
    before.forEach((from, i) => {
      const to = after[i];
      expect(Math.hypot((to?.x ?? 0) - from.x, (to?.y ?? 0) - from.y)).toBeGreaterThan(0.02);
    });
  });

  it('fait mordre l’ombre que l’écran montre sous le bouchon, même après une longue scène', () => {
    const first = atThePond();
    first.world.tick += Math.round(97 / SIM_DT);
    for (const wanted of shown(first)) {
      const sim = atThePond();
      sim.world.tick = first.world.tick;
      const events = act(sim, 0, { type: 'fish_cast', x: wanted.x, y: wanted.y });
      expect(events.filter((e) => e.type === 'refused')).toEqual([]);
      const line = sim.world.places[sim.world.common.place]?.fishing?.lines[0];
      expect(`etang:${line?.shadow ?? ''}`).toBe(wanted.id);
    }
  });
});
