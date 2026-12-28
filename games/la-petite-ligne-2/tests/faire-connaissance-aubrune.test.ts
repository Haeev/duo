// « Faire connaissance », la suite facultative des premiers jours (BR13): elle s'ouvre le jour
// d'arrivée, se joue de bout en bout, ne retient jamais l'histoire et ne cache aucune réplique.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { countHeld } from '../src/simulation/regles/conditions';
import { giveItem } from '../src/simulation/sac/actions';
import type { Sim } from '../src/simulation/noyau/pas';
import { faceObject } from './aides-geste';
import { act, contextOf, wait } from './aides-l3';
import { ACT_1, aubruneAt, aubruneContent, passed, talk } from './aides-suites-aubrune';

const content = aubruneContent();
const QUEST = 'faire-connaissance';
const line = content.places.aubrune?.quests[QUEST];

function arrival(night = false): Sim {
  const steps = ['quai', 'lettre', 'maison', 'pension', 'pompe'];
  const sim = aubruneAt(content, {
    [ACT_1]: night ? [...steps, 'souper', 'nuit-pension'] : steps,
    [QUEST]: [],
  });
  // Rien d'autre n'a encore eu lieu: ni les actes suivants, ni les autres suites.
  const { memory, quests } = sim.world.progress;
  for (const key of Object.keys(memory))
    if (/^aubrune\.(?!acte1\.)/.test(key) || key === 'aubrune.acte1.fini')
      Reflect.deleteProperty(memory, key);
  for (const quest of Object.keys(quests))
    if (quest !== ACT_1 && quest !== QUEST) Reflect.deleteProperty(quests, quest);
  wait(sim, 0.4);
  return sim;
}

function bring(sim: Sim, player: PlayerIndex, item: string, count: number, villager: string): void {
  giveItem(contextOf(sim), player, item, count);
  expect(talk(sim, player, villager)[0]).toBe(`${villager}-voisinage#a1`);
}

describe('faire connaissance', () => {
  it('s’ouvre dès la toilette du premier matin, pas dans une partie déjà avancée', () => {
    expect(line?.requires).toEqual([
      { type: 'quest_step', quest: ACT_1, step: 'pompe' },
      { type: 'not', condition: { type: 'remembered', key: 'aubrune.acte1.fini' } },
    ]);
    expect(line?.kind).toBe('side');
    for (const quest of Object.values(content.places.aubrune?.quests ?? {}))
      if (quest.id !== QUEST) expect(JSON.stringify(quest)).not.toContain(QUEST);
  });

  it('se joue de bout en bout: chacun a quelque chose à faire, puis Jeanne paie son pari', () => {
    const sim = arrival();
    bring(sim, 0, 'coquille-de-riviere', 2, 'jeanne');
    bring(sim, 1, 'buche', 2, 'achille');
    wait(sim, 0.4);
    // Le reste du bourg attend la nuit à la pension.
    expect(passed(sim, QUEST)).toEqual(['jeanne', 'achille']);
    sim.world.progress.quests[ACT_1]?.passed?.push('souper', 'nuit-pension');
    wait(sim, 0.4);
    bring(sim, 0, 'pierre', 3, 'mado');
    bring(sim, 1, 'bois-flotte', 2, 'solange');
    bring(sim, 0, 'galet-veine', 1, 'ambroise');
    bring(sim, 1, 'tesson-de-faience', 1, 'marthe');
    expect(talk(sim, 0, 'honorine')).toContain('honorine-voisine#fin');
    // Debout devant le banc, rien; assis, elle écoute.
    faceObject(sim, 0, 'banc-berge');
    wait(sim, 0.4);
    expect(passed(sim, QUEST)).not.toContain('banc');
    act(sim, 0, { type: 'act' });
    wait(sim, 0.6);
    expect(passed(sim, QUEST)).toContain('banc');
    expect(talk(sim, 0, 'honorine', 'rien')).toContain('honorine-riviere#rien');
    expect(talk(sim, 1, 'jeanne')).toContain('jeanne-pari-perdu#fin');
    expect(sim.world.progress.quests[QUEST]?.done).toBe(true);
    for (const p of [0, 1] as const)
      expect(countHeld(sim.world.players[p], 'savon-parfume')).toBe(1);
  });

  it('la demande se dit une fois à chacun: négligée, elle ne cache plus rien', () => {
    const sim = arrival(true);
    for (const villager of ['jeanne', 'achille']) {
      for (const p of [0, 1] as const)
        expect(talk(sim, p, villager)[0]).toBe(`${villager}-voisinage#n1`);
      expect(talk(sim, 0, villager)[0]).not.toContain('voisinage');
    }
  });
});
