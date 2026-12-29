// Deux règles des habitants: qui part par une rame déjà repartie s'efface sans traverser le quai, et
// un poste au point nommé peut dire où regarder.
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { goalOf } from '../src/simulation/habitants/planning';
import { remember } from '../src/simulation/regles/memoire';
import { contextOf, contentWith, newSim, wait } from './aides-l3';
import { AUBRUNE, aubruneContent, both, quietAubrune, stepHeld } from './aides-scenes';

const content = aubruneContent();

/** Anatole sur le quai, sa rame partie à la scène: ne reste que son départ du calendrier. */
function waiting(minutes: number): Sim {
  const sim = quietAubrune(content, minutes, 3, ['autorail.en-gare', 'depart.fait']);
  both(sim, 'hd');
  // Le temps de rejoindre son poste.
  wait(sim, 20);
  sim.world.minutes = minutes;
  return sim;
}

const anatole = (sim: Sim) => {
  const villager = sim.world.places[AUBRUNE]?.villagers.anatole;
  if (villager?.life === undefined) throw new Error('anatole');
  return villager;
};

describe('départ par une rame déjà repartie', () => {
  it('l’heure saute de 5 h 15 à 5 h 47: Anatole s’efface sur place, sans marcher', () => {
    const sim = waiting(315);
    expect(anatole(sim).life?.presence).toBe('here');
    const { x, y } = anatole(sim).body;
    sim.world.minutes = 347;
    for (let i = 0; i < 150; i++) {
      stepHeld(sim, []);
      const { life, body } = anatole(sim);
      if (life?.presence === 'away') break;
      expect(life?.pose).not.toBe('walk');
      expect(Math.hypot(body.x - x, body.y - y)).toBeLessThan(0.1);
    }
    expect(anatole(sim).life?.presence).toBe('away');
    expect(sim.world.progress.memory['habitants.anatole.parti']?.v).toBe(true);
  });

  it('une nuit sautée aussi, d’où qu’il soit', () => {
    const sim = waiting(315);
    anatole(sim).body.x += 8;
    sim.world.minutes = 420;
    remember(contextOf(sim), 'aubrune.autorail.en-gare', false, 'duo');
    wait(sim, 0.5);
    expect(anatole(sim).life?.presence).toBe('away');
  });
});

describe('orientation d’un poste au point nommé', () => {
  it.each([
    ['north', -Math.PI / 2],
    ['east', 0],
    ['south', Math.PI / 2],
    ['west', Math.PI],
  ] as const)('%s: l’habitant arrivé regarde par là', (facing, angle) => {
    const own = contentWith((files) => {
      const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
      settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
      const { life } = files['lieux/aubrune/habitants/anatole.json'] as {
        life: { schedule: { at: unknown }[]; arrives: unknown; leaves: unknown };
      };
      Object.assign(life, { arrives: null, leaves: null });
      for (const line of life.schedule) line.at = { point: 'quai', facing };
    });
    const sim = newSim(own);
    both(sim, 'hd');
    wait(sim, 0.5);
    const seen = (): number => {
      const { facing: at = Number.NaN } = sim.world.places[AUBRUNE]?.villagers.anatole?.body ?? {};
      return Math.cos(at - angle);
    };
    expect(seen()).toBeCloseTo(1);
    // Un joueur passe: il le suit du regard, puis reprend son poste.
    both(sim, 'quai');
    sim.world.players[0].body.x += 1.5;
    wait(sim, 2);
    both(sim, 'hd');
    wait(sim, 4);
    expect(seen()).toBeCloseTo(1);
  });

  it('sans orientation, rien ne change', () => {
    const place = content.places[AUBRUNE];
    if (place === undefined) throw new Error(AUBRUNE);
    expect(goalOf(content, place, { point: 'quai' }, () => false)?.facing).toBeNull();
  });
});
