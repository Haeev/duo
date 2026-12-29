// Deux règles des habitants: qui part par une rame déjà repartie s'efface sans traverser le quai, et
// un poste au point nommé peut dire où regarder.
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { goalOf } from '../src/simulation/habitants/planning';
import { remember } from '../src/simulation/regles/memoire';
import { farewellText } from '../src/interface/histoire/manquee';
import { startTalk } from '../src/simulation/dialogues/conversation';
import type { GameEvent } from '../src/simulation/noyau/evenements';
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

  it.each([344, 347, 360])(
    'parlé à 5 h 41, l’heure passe à %d min: il prend congé et part (EQ03)',
    (later) => {
      const sim = waiting(315);
      sim.world.minutes = 341;
      const { x, y } = anatole(sim).body;
      sim.world.players[1].body.x = x + 1;
      sim.world.players[1].body.y = y;
      expect(startTalk(contextOf(sim), 1, 'anatole')).toBe(true);
      sim.world.minutes = later;
      if (later === 360) sim.world.common.day += 1;
      const ended: GameEvent[] = [];
      for (let i = 0; i < 150 && anatole(sim).life?.presence !== 'away'; i++) {
        stepHeld(sim, []);
        ended.push(...sim.events.filter((e) => e.type === 'talk_ended'));
        if (later !== 344) expect(anatole(sim).life?.pose).not.toBe('walk');
      }
      expect(ended).toEqual([
        { type: 'talk_ended', player: 1, villager: 'anatole', farewell: 'train' },
      ]);
      expect(sim.world.players[1].talk).toBeNull();
      expect(anatole(sim).life?.presence).toBe('away');
      if (later === 344) expect(sim.world.minutes).toBeLessThan(345);
      expect(farewellText(content, AUBRUNE, 'anatole', 'train')).toMatch(/Contrôleur.*En voiture/);
    },
  );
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
      for (const line of life.schedule) line.at = { point: 'anatole-quai', facing };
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
