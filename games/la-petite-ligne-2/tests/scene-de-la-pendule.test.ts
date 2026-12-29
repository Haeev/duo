// L'ordre du moment où la pendule repart, et ce qu'une vraie scène filme (relecture du lot J).
import { describe, expect, it } from 'vitest';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { sceneView } from '../src/simulation/scenes/lecture';
import { SWEEP_SECONDS } from '../src/rendu/lieu/aiguilles';
import { SCENE_LOOK } from '../src/rendu/regard';
import { contextOf, wait } from './aides-l3';
import { AUBRUNE, aubruneContent, quietAubrune } from './aides-scenes';

const content = aubruneContent();

it('aucune réplique ne dit une heure que le cadran peut contredire (JX02)', () => {
  for (const id of ['la-pendule-repart', 'le-train-des-cinq'])
    for (const beat of content.places[AUBRUNE]?.scenes[id]?.beats ?? [])
      if (beat.do === 'say')
        // 5 h 12: l'heure où elle s'était arrêtée, vraie quelle que soit l'heure.
        expect(beat.text.replace('5 h 12', '')).not.toMatch(/\d+ h/);
});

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
    // La vue a le temps d'arriver sur 5 h 12 avant que l'aiguille parte, et de la voir finir (JD05).
    const waited = beats
      .slice(looks, mends)
      .reduce((sum, b) => sum + (b.do === 'wait' ? b.seconds : 0), 0);
    expect(0.5 ** (waited / SCENE_LOOK.halfLife)).toBeLessThan(0.07);
    const shot = beats[looks];
    expect(shot?.do === 'camera' ? shot.seconds : 0).toBeGreaterThan(waited + SWEEP_SECONDS);
  });

  it('la poignée de main se lit sur le quai, jamais sur le toit de la halte (JH05)', () => {
    const beats = content.places[AUBRUNE]?.scenes['la-pendule-repart']?.beats ?? [];
    const shake = beats.findIndex(
      (b) => b.do === 'say' && b.text.startsWith('Firmin tend la main'),
    );
    expect(shake).toBeGreaterThan(0);
    const shot = beats.slice(0, shake).findLast((b) => b.do === 'camera');
    if (shot?.do !== 'camera') throw new Error('aucun plan avant la poignée de main');
    expect(shot.shows).toBeUndefined();
    expect(shot.focus).toEqual({ point: 'quai-e' });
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
