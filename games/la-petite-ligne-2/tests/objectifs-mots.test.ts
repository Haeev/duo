// Mots d'objectif: le lieu de la quête (et non le lieu courant) sert au calcul, et un nom hérité
// du prototype d'objet (`constructor`) est un mot inconnu, pas une fonction appelée.
import { describe, expect, it } from 'vitest';
import { ContentError } from '../src/donnees/charger';
import { journal, objectiveText } from '../src/simulation/quetes/lecture';
import { contentWith } from './aides-l3';
import { newSim } from './aides';

type Json = Record<string, unknown>;

describe('mots des objectifs', () => {
  it('le devis se lit depuis un autre lieu que celui de la quête', () => {
    const sim = newSim(contentWith(() => undefined));
    const line = sim.content.places.aubrune?.quests['la-cuisine-d-emile'];
    const step = line?.chapters[0]?.steps[0];
    if (step === undefined) throw new Error('la cuisine d’Émile');
    sim.world.common.place = 'essai-gare';
    sim.world.progress.quests['la-cuisine-d-emile'] = {
      chapter: line?.chapters[0]?.id ?? '',
      step: step.id,
      done: false,
      passed: [],
    };
    const entry = journal(sim.world, sim.content, 0).find((e) => e.quest === 'la-cuisine-d-emile');
    expect(entry?.place).toBe('aubrune');
    const text = entry?.steps[0]?.objective ?? '';
    expect(text).toContain(`150,00${String.fromCharCode(0xa0)}€`);
    expect(text).not.toContain('{devis');
    expect(objectiveText(sim.world, sim.content, 0, step.objective)).toContain('{devis');
  });

  it('un mot comme {constructor} est signalé inconnu, sans exception', () => {
    let problems: string[] = [];
    try {
      contentWith((files) => {
        files['lieux/essai-gare/quetes/mot-proto.json'] = {
          schema: 1,
          id: 'mot-proto',
          kind: 'side',
          title: 'Mot',
          giver: null,
          requires: [],
          chapters: [
            {
              id: 'acte',
              title: 'Acte',
              steps: [
                {
                  id: 'a',
                  objective: 'Cherche {constructor} puis {toString}.',
                  target: null,
                  done: [{ type: 'together' }],
                  together: false,
                  onStart: [],
                  onDone: [],
                } as Json,
              ],
            },
          ],
        };
      });
    } catch (error) {
      if (!(error instanceof ContentError)) throw error;
      problems = [...error.problems];
    }
    expect(problems.filter((p) => p.includes('mot à remplacer inconnu'))).toHaveLength(2);
  });
});
