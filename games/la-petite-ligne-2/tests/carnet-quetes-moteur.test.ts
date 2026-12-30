// Onglet Quêtes du carnet branché sur le moteur de quêtes: journal, texte de l'étape, repère suivi.
import { describe, expect, it } from 'vitest';
import { worldSources } from '../src/interface/carnet/lectures';
import { endsWithExchange } from '../src/simulation/dialogues/proprete';
import { gameContent, newSim } from './aides';
import { aubruneContent } from './aides-fetes';

const content = gameContent();

describe('carnet: quêtes lues dans le moteur', () => {
  it('montre l’étape ouverte et, suivie, le repère du coup d’œil', () => {
    const sim = newSim(content);
    sim.world.progress.quests['sonnerie-essai'] = {
      chapter: 'un-drole-de-bruit',
      step: 'parler',
      done: false,
    };
    const sources = worldSources(content);
    const line = sources.quests(sim.world, 0).find((q) => q.id === 'sonnerie-essai');
    expect(line?.step.length).toBeGreaterThan(0);
    expect(line?.chapters[0]?.state).toBe('current');
    sim.world.common.story = { tracked: ['sonnerie-essai', null], scene: null, queue: [] };
    const tracked = sources.quests(sim.world, 0).find((q) => q.id === 'sonnerie-essai');
    expect(tracked?.target).not.toBeNull();
  });

  it('hygiène trop basse: une étape où l’on ne fait qu’écouter n’envoie pas se laver (AB02)', () => {
    const sim = newSim(content);
    sim.world.progress.quests['sonnerie-essai'] = {
      chapter: 'un-drole-de-bruit',
      step: 'parler',
      done: false,
    };
    const sources = worldSources(content);
    const clean = sources.quests(sim.world, 0).find((q) => q.id === 'sonnerie-essai')?.step ?? '';
    expect(clean).not.toContain('toilette');
    sim.world.players[0].tiers.hygiene = 'blocked';
    const dirty = sources.quests(sim.world, 0).find((q) => q.id === 'sonnerie-essai')?.step ?? '';
    expect(dirty).toBe(clean);
  });

  it('hygiène trop basse: une étape qui finit par un échange dit « Un brin de toilette d’abord » (cahier 4.4)', () => {
    const aubrune = aubruneContent();
    const place = aubrune.places.aubrune;
    if (place === undefined) throw new Error('aubrune');
    const steps = Object.values(place.quests).flatMap((line) =>
      line.chapters.flatMap((c) => c.steps.map((step) => ({ line, c, step }))),
    );
    // Une remise, et une conversation qui ne donne rien: dans le même jeu livré.
    const cases = [
      steps.find(({ step }) => step.done.some((d) => d.type === 'deliver')),
      steps.find(
        ({ step }) =>
          step.done.some((d) => d.type === 'talked') &&
          step.target !== null &&
          'villager' in step.target &&
          !endsWithExchange(place, step),
      ),
    ];
    const says = cases.map((found) => {
      if (found === undefined) throw new Error('étape');
      const { line, c, step } = found;
      const all = line.chapters.flatMap((x) => x.steps.map((s) => s.id));
      const sim = newSim(aubrune);
      sim.world.common.place = 'aubrune';
      sim.world.progress.quests = {
        [line.id]: {
          chapter: c.id,
          step: step.id,
          done: false,
          passed: all.slice(0, all.indexOf(step.id)),
        },
      };
      const sources = worldSources(aubrune);
      const read = (player: 0 | 1): string =>
        sources.quests(sim.world, player).find((q) => q.id === line.id)?.step ?? '';
      const clean = read(0);
      expect(clean).not.toBe('');
      sim.world.players[0].tiers.hygiene = 'blocked';
      // Le carnet de l'autre joueur, propre, ne change pas.
      expect(read(1)).toBe(clean);
      expect(read(0)).toContain(clean);
      return read(0).startsWith('Un brin de toilette d’abord.');
    });
    expect(says).toEqual([true, false]);
  });
});
