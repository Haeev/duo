// Audit du 28 décembre, C03 et C06: Colette ne se tait plus sur les autres suites pendant qu'elle
// attend le pot-au-feu; « va dormir » veut une nuit, pas une jauge.
import { describe, expect, it } from 'vitest';
import { journal } from '../src/simulation/quetes/lecture';
import { remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import type { Sim } from '../src/simulation/noyau/pas';
import { contextOf, wait } from './aides-l3';
import { ACT_3, aubruneAt, aubruneContent, openStep, passed, talk } from './aides-suites-aubrune';

const content = aubruneContent();
const stepsOf = (quest: string): string[] =>
  content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [];
const upTo = (quest: string, step: string): string[] =>
  stepsOf(quest).slice(0, stepsOf(quest).indexOf(step));

describe('Colette attend le pot-au-feu', () => {
  function waiting(): Sim {
    const sim = aubruneAt(content, {
      [ACT_3]: upTo(ACT_3, 'repas'),
      'la-baronne': upTo('la-baronne', 'appat'),
      'les-lettres-en-retard': upTo('les-lettres-en-retard', 'colette'),
    });
    delete sim.world.progress.memory['aubrune.maison-du-garde.cuisine'];
    openStep(sim, 'aubrune.acte3.repas');
    openStep(sim, 'aubrune.baronne.appat');
    openStep(sim, 'aubrune.lettres.colette');
    return sim;
  }

  it('la recette d’abord, puis les autres suites, sans répéter la marmite', () => {
    const sim = waiting();
    const heard = [0, 1, 2, 3, 4].map(() => talk(sim, 0, 'colette')[0]?.split('#')[0]);
    expect(heard.slice(0, 2)).toEqual(['colette-legumes-du-repas', 'colette-repas']);
    expect(passed(sim, 'la-baronne')).toContain('appat');
    expect(passed(sim, 'les-lettres-en-retard')).toContain('colette');
    // Tout dit, elle rappelle encore ce qu'elle attend pour le repas.
    const reminders: string[] = [];
    for (let i = 0; i < 6; i++) reminders.push(talk(sim, 0, 'colette')[0] ?? '');
    expect(reminders.join(' ')).toMatch(/colette-(repas-attente|oeufs)#/);
  });

  it('la marmite prête et la cuisine faite repassent devant tout', () => {
    const sim = waiting();
    const asked = (): string | undefined =>
      journal(sim.world, content, 0)
        .find((q) => q.quest === ACT_3)
        ?.steps.find((st) => st.id === 'repas')?.objective;
    talk(sim, 0, 'colette');
    talk(sim, 0, 'colette');
    expect(asked()).toMatch(/chez Basile/);
    remember(contextOf(sim), 'aubrune.maison-du-garde.cuisine-payee', true, 'duo');
    expect(asked()).toMatch(/^La cuisine est payée/);
    remember(contextOf(sim), 'aubrune.maison-du-garde.cuisine', 'restored', 'duo');
    // La cuisine payée, l'objectif ne demande plus de la payer (BT05).
    expect(asked()).toMatch(/^La cuisine est prête/);
    expect(asked()).not.toMatch(/Basile/);
    giveItem(contextOf(sim), 0, 'pot-au-feu', 1);
    expect(talk(sim, 0, 'colette')[0]).toBe('colette-repas#a1');
    expect(passed(sim, ACT_3)).toContain('repas');
  });
});

describe('« va dormir »', () => {
  for (const [quest, step, key] of [
    [ACT_3, 'nuit-du-train', 'aubrune.acte3.nuit-du-train'],
    ['la-guerre-de-la-soupe', 'nuit', 'aubrune.soupe.nuit'],
    ['la-fanfare-de-la-halte', 'nuit', 'aubrune.fanfare.nuit'],
  ] as const)
    it(`${quest}/${step}: ni la sieste ni un matin reposé, une nuit`, () => {
      const sim = aubruneAt(content, { [quest]: upTo(quest, step) });
      openStep(sim, key);
      for (const p of [0, 1] as const) sim.world.players[p].needs.sleep = 100;
      wait(sim, 1);
      expect(passed(sim, quest)).not.toContain(step);
      sim.world.minutes = 359.9;
      wait(sim, 1);
      expect(passed(sim, quest)).toContain(step);
    });
});

it('le belvédère: l’objectif mène à l’escalier de la niche, sans verrou à tirer', () => {
  const objective = content.places.aubrune?.quests[ACT_3]?.chapters
    .flatMap((c) => c.steps)
    .find((s) => s.id === 'belvedere')?.objective;
  expect(objective).toMatch(/escalier de la deuxième niche.*belvédère/);
  expect(objective).not.toMatch(/verrou/);
});
