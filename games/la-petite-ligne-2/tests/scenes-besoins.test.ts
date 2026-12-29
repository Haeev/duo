// Pendant une scène à deux, les besoins sont figés (cahier 4.3; relecture AR25). Ils ne le sont pas
// tant que la scène attend qu'on vienne quelque part, et l'horloge avance toujours.
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { gameMinutes } from '../src/simulation/monde/trains-appeles';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { contextOf, wait } from './aides-l3';
import { calledTrainMoves, sceneIsPlaying } from '../src/simulation/scenes/tenue';
import { aubruneContent, both, moveTo, quietAubrune, sceneNow, stepHeld } from './aides-scenes';

const content = aubruneContent();
interface AwaitLike {
  readonly parts: readonly { readonly done: readonly { readonly point?: string }[] }[];
}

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

  it.each(['la-repetition', 'la-trappe', 'le-toit'])(
    '%s: figés au rendez-vous, jamais quand on part pêcher',
    (scene) => {
      const sim = quietAubrune(content, 600, 3);
      const points = (content.places.aubrune?.scenes[scene]?.beats[1] as AwaitLike).parts.map(
        (part) => part.done.find((c) => c.point !== undefined)?.point ?? '',
      );
      queueScene(contextOf(sim), scene, 0, HOOKS);
      wait(sim, 0.3);
      for (let i = 0; i < 400 && sceneNow(sim)?.beat !== 1; i++) stepHeld(sim, [], i % 20 === 0);
      expect(sceneNow(sim)).toMatchObject({ id: scene, beat: 1 });
      both(sim, 'v1');
      let hunger = sim.world.players[0].needs.hunger;
      wait(sim, 4);
      expect(sceneIsPlaying(contextOf(sim))).toBe(false);
      expect(sim.world.players[0].needs.hunger).toBeLessThan(hunger);
      // Un seul au rendez-vous: on attend encore quelqu'un.
      moveTo(sim, 0, points[0] ?? '');
      wait(sim, 0.2);
      expect(sceneIsPlaying(contextOf(sim))).toBe(false);
      moveTo(sim, 1, points[1] ?? '');
      wait(sim, 0.2);
      expect(sceneIsPlaying(contextOf(sim))).toBe(true);
      hunger = sim.world.players[0].needs.hunger;
      wait(sim, 2);
      expect(sim.world.players[0].needs.hunger).toBe(hunger);
    },
  );

  it('dit quand la rame appelée roule: jamais à quai, ni sans rame', () => {
    const sim = quietAubrune(content, 540, 3, [], ['acte2.fini', 'acte2.train']);
    const look = contextOf(sim);
    expect(calledTrainMoves(look)).toBe(false);
    both(sim, 'quai-e');
    queueScene(look, 'le-train-des-cinq', 0, HOOKS);
    wait(sim, 0.5);
    expect(sim.world.common.story?.train).toBeDefined();
    expect(calledTrainMoves(look)).toBe(true);
    const from = sim.world.common.story?.train?.from ?? 0;
    for (let i = 0; i < 200 && calledTrainMoves(look); i++) wait(sim, 0.5);
    expect(gameMinutes(look)).toBeGreaterThanOrEqual(from);
    expect(calledTrainMoves(look)).toBe(false);
    const train = sim.world.common.story?.train;
    if (train === undefined) throw new Error('rame oubliée');
    train.to = train.from;
    expect(calledTrainMoves(look)).toBe(true);
  });
});
