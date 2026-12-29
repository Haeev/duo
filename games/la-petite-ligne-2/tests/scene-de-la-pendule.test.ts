// L'ordre du moment où la pendule repart, et ce qu'une vraie scène filme (relecture du lot J).
import { describe, expect, it } from 'vitest';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { sceneView } from '../src/simulation/scenes/lecture';
import { contextOf, wait } from './aides-l3';
import { AUBRUNE, aubruneContent, quietAubrune } from './aides-scenes';

const content = aubruneContent();

describe('la pendule repart', () => {
  it('la vue est sur le cadran, puis elle repart, puis on lit « Tic. Tac. »', () => {
    const beats = content.places[AUBRUNE]?.scenes['la-pendule-repart']?.beats ?? [];
    const looks = beats.findIndex((b) => b.do === 'camera' && b.shows === 'halte');
    const mends = beats.findIndex(
      (b) =>
        b.do === 'effects' &&
        b.effects.some((e) => e.type === 'remember' && e.key === 'aubrune.halte.pendule'),
    );
    const ticks = beats.findIndex((b) => b.do === 'say' && b.text.startsWith('Tic. Tac.'));
    expect(looks).toBeGreaterThan(0);
    expect(mends).toBeGreaterThan(looks);
    expect(ticks).toBeGreaterThan(mends);
  });
});

it('une vraie scène qui filme un habitant donne sa place, là où il est', () => {
  const sim = quietAubrune(content, 600);
  queueScene(contextOf(sim), 'firmin-en-pantoufles', 0, HOOKS);
  wait(sim, 0.1);
  const camera = sceneView(sim.world, content, 0)?.camera;
  const firmin = sim.world.places[AUBRUNE]?.villagers.firmin?.body;
  expect(firmin).toBeDefined();
  expect(camera?.person).toEqual({ x: firmin?.x, y: firmin?.y });
  expect(camera?.shows).toBeNull();
});
