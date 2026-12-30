// Un trajet vu de l'invité (QF02): rien du lieu quitté pendant la route, et le même état que l'hôte
// à l'arrivée. Vrai hôte, vrai invité, vrai voyage entre les deux lieux d'essai.
import { describe, expect, it } from 'vitest';
import type { SceneRun } from '../src/donnees/schemas/scene';
import { gameContent, newSim } from './aides';
import { cutBench } from './aides-coupure';

const content = gameContent();

describe('un trajet vu de l’invité (QF02)', () => {
  it('rien du lieu quitté en route, tout ce qui vaut à l’arrivée', () => {
    const sim = newSim(content);
    const bench = cutBench(sim);
    const { common } = sim.world;
    const scene: SceneRun = {
      id: 'scene-du-quai',
      place: 'essai-gare',
      beat: 0,
      since: sim.world.tick,
      roleA: 0,
      read: [false, false],
      parts: [false, false],
      camera: null,
      fade: 'clear',
    };
    bench.step({ host: [{ type: 'board', to: 'essai-halte' }] });
    // Sur le marchepied, l'histoire du quai est encore là: l'invité la voit.
    common.story = {
      tracked: ['suite-essai', null],
      scene,
      queue: [],
      train: { event: 'train-essai', place: 'essai-gare', from: 612.5, to: null },
    };
    common.outlook = { weather: 'rain', events: ['marche'] };
    sim.revisions.common += 1;
    bench.run(2);
    expect(bench.guest().world()?.common).toMatchObject({
      phase: 'boarding',
      outlook: { events: ['marche'] },
      story: { scene: { id: 'scene-du-quai' }, train: { event: 'train-essai' } },
    });

    bench.step({ guest: [{ type: 'board', to: 'essai-halte' }] });
    bench.run(10);
    expect(common.phase).toBe('travel');
    expect(common.story.scene, 'l’hôte garde la sienne').not.toBeNull();
    const onTheWay = bench.guest().world()?.common;
    expect(onTheWay).toMatchObject({ phase: 'travel', place: 'essai-halte' });
    expect(onTheWay).not.toHaveProperty('outlook');
    expect(onTheWay?.story).toEqual({ tracked: ['suite-essai', null], scene: null, queue: [] });

    const loaded = { type: 'place_loaded', place: 'essai-halte' } as const;
    bench.step({ host: [loaded], guest: [loaded] });
    // Dès la descente, demain est celui du nouveau lieu, chez l'un comme chez l'autre.
    expect(bench.until(() => common.phase === 'arrival')).toBe(true);
    bench.run(1);
    expect(common.outlook).toBeDefined();
    expect(bench.guest().world()?.common.outlook).toEqual(common.outlook);
    expect(bench.until(() => common.phase === 'day')).toBe(true);
    bench.run(10);
    expect(common.story.scene).toBeNull();
    bench.expectSameState();
    expect(bench.errors()).toEqual([]);
  });
});
