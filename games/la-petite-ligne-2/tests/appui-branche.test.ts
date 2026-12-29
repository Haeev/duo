// L'appui nommé, là où rien d'autre ne le garde: son branchement dans le jeu, et ce que l'invité
// prédit (KC01, KC07).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { createPredictor } from '../src/simulation/noyau/prediction';
import { newSim } from './aides';
import { contentWith, put, run } from './aides-noyau';

const CONTENT = contentWith([], []);
const predictor = createPredictor(CONTENT);

describe('dans le jeu', () => {
  it('KC01: les commandes reçoivent la cible que montre l’écran', () => {
    // Le champ est facultatif: sans cette ligne, ni les types ni une partie d'essai ne diraient rien.
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    const appel = /createControls\(\{([\s\S]*?)\n\}\);/.exec(main)?.[1] ?? '';
    expect(appel).toMatch(/^\s*shownTarget: createShownTarget\(session\.view\),$/m);
  });
});

describe('chez l’invité, au pas de l’appui', () => {
  it('KC07: un appui parti pour une pile disparue ne lance pas le geste de ce qu’il y a derrière', () => {
    const sim = newSim(CONTENT);
    put(sim, 1, 30, 30, 0);
    sim.world.places['essai-gare']?.ground.push({
      id: 4,
      stack: { item: 'pomme', count: 1 },
      x: 30.8,
      y: 30,
    });
    run(sim, 1 / SIM_HZ);
    const geste = (target?: string): string | null | undefined =>
      predictor.gesture(
        sim.world,
        1,
        target === undefined ? { type: 'act' } : { type: 'act', target },
      )?.target;
    expect(geste()).toBe('sol-4');
    expect(geste('sol-4')).toBe('sol-4');
    expect(geste('sol-901')).toBeUndefined();
  });
});
