// Une scène du lieu quitté ne se montre plus, chez l'hôte comme chez l'invité (relecture GK3).
// L'invité ne la reçoit plus (AJ07); l'hôte la voyait encore tant que l'autre était au noir.
import { startLocalDuo } from '@duo/sdk-dev';
import { expect, it } from 'vitest';
import manifest from '../duo-game.json';
import type { GameAction } from '../src/actions';
import type { SceneRun } from '../src/donnees/schemas/scene';
import { sliceMessage } from '../src/reseau/tranches';
import { createSession } from '../src/session';
import { gameContent } from './aides';

it('l’hôte voit la même scène que ce qu’il envoie, et la garde pour la simulation', async () => {
  const content = gameContent();
  const duo = await startLocalDuo<GameAction>({ manifest, seed: 5 });
  try {
    await duo.start();
    const host = createSession({ duo: duo.hostGame, content });
    const { view } = host;
    const sim = host.hostSim();
    if (sim === null) throw new Error('hôte sans simulation');
    const { common } = sim.world;
    const scene: SceneRun = {
      ...{ id: 'une-scene', place: common.place, beat: 0, since: 0, roleA: 0, fade: 'clear' },
      ...{ read: [false, false], parts: [false, false], camera: null },
    };
    common.story = { tracked: [null, null], scene, queue: [] };
    const shown = (): unknown[] => [
      view.world()?.common.story?.scene?.id,
      view.look?.()?.common.story?.scene?.id,
      view.frame(0)?.common.story?.scene?.id,
      sliceMessage(sim.world, 'common').common.story?.scene?.id,
    ];
    const all = (id: string | undefined): unknown[] => [id, id, id, id];
    expect(shown()).toEqual(all('une-scene'));
    expect(view.world(), 'aucune copie en temps normal').toBe(sim.world);
    // Arrivés ailleurs, l'autre encore au noir: l'hôte n'a pas encore rangé la scène.
    scene.place = 'lieu-quitte';
    expect(shown()).toEqual(all(undefined));
    expect(view.world()?.common.day).toBe(common.day);
    expect(view.world(), 'une seule copie par pas').toBe(view.world());
    expect(common.story.scene, 'l’état joué n’est pas touché').toBe(scene);
    host.dispose();
  } finally {
    duo.dispose();
  }
});
