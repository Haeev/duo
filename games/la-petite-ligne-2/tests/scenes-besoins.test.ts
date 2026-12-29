// Pendant une scène à deux, les besoins sont figés (cahier 4.3; relecture AR25). Ils ne le sont pas
// tant que la scène attend qu'on vienne quelque part, et l'horloge avance toujours.
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { contextOf, wait } from './aides-l3';
import { aubruneContent, both, quietAubrune, sceneNow } from './aides-scenes';

const content = aubruneContent();
const needs = (sim: Sim): object[] => sim.world.players.map((player) => ({ ...player.needs }));

describe('besoins pendant une scène', () => {
  it('ne baissent pas pendant une scène à deux, et l’horloge avance', () => {
    const sim = quietAubrune(content, 300, 3);
    both(sim, 'pn-s');
    queueScene(contextOf(sim), 'l-autorail-creme', 0, HOOKS);
    wait(sim, 0.5);
    const { minutes } = sim.world;
    const before = needs(sim);
    wait(sim, 4);
    expect(sceneNow(sim)?.id).toBe('l-autorail-creme');
    expect(needs(sim)).toEqual(before);
    expect(sim.world.minutes).toBeGreaterThan(minutes);
  });

  it('baissent tant qu’elle attend une venue', () => {
    const sim = quietAubrune(content, 300, 3);
    both(sim, 'pn-s');
    queueScene(contextOf(sim), 'la-draisine', 1, HOOKS);
    wait(sim, 0.5);
    const hunger = sim.world.players[0].needs.hunger;
    wait(sim, 4);
    expect(sceneNow(sim)).toMatchObject({ id: 'la-draisine', beat: 0 });
    expect(sim.world.players[0].needs.hunger).toBeLessThan(hunger);
  });
});
