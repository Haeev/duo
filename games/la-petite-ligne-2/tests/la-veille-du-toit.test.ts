// « La veille du toit », le deuxième après-midi: la corde de Basile se tient à deux, chacun livre son
// pain, et la nuit à la pension range ce qui reste (`until`), sans avis ni récompense.
import { describe, expect, it } from 'vitest';

import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { startTalk, talkView } from '../src/simulation/dialogues/conversation';
import type { Sim } from '../src/simulation/noyau/pas';
import { glanceTarget, journal } from '../src/simulation/quetes/lecture';
import { activeSteps } from '../src/simulation/quetes/moteur';
import { countItem } from '../src/simulation/sac/inventaire';
import { act, contextOf, wait } from './aides-l3';
import { aubruneAt, aubruneContent, moveTo } from './aides-suites-aubrune';

const Q = 'la-veille-du-toit';
const ACT_1 = 'le-train-de-5h12';
const content = aubruneContent();
const quests = content.places.aubrune?.quests ?? {};
const ids = (quest: string): string[] =>
  quests[quest]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [];
const upTo = (quest: string, step: string): string[] =>
  ids(quest).slice(0, ids(quest).indexOf(step));

/** Le deuxième après-midi, cette suite franchie jusqu'à `step`. */
function afternoon(step: string): Sim {
  const sim = aubruneAt(content, { [Q]: upTo(Q, step), [ACT_1]: upTo(ACT_1, 'nuit-pension') });
  // Rien des actes suivants: Achille n'a pas encore sa leçon de pêche à donner.
  for (const key of Object.keys(sim.world.progress.memory))
    if (/^aubrune\.acte[23]\./.test(key)) Reflect.deleteProperty(sim.world.progress.memory, key);
  for (const id of activeOf(sim)) {
    const def = quests[Q]?.chapters.flatMap((c) => c.steps).find((s) => s.id === id);
    for (const e of def?.onStart ?? [])
      if (e.type === 'remember')
        sim.world.progress.memory[e.key] = { v: e.value, by: 'duo', day: sim.world.common.day };
  }
  return sim;
}
function activeOf(sim: Sim): string[] {
  const line = quests[Q];
  const state = sim.world.progress.quests[Q];
  if (line === undefined || state === undefined || state.done) return [];
  return activeSteps(line, state.passed ?? []).map((s) => s.id);
}

/** Parle à cet habitant en prenant ce choix; rend les nœuds lus. */
function talk(sim: Sim, player: PlayerIndex, villager: string, option?: string): string[] {
  expect(startTalk(contextOf(sim), player, villager)).toBe(true);
  const seen: string[] = [];
  for (let i = 0; i < 12; i++) {
    const at = sim.world.players[player].talk;
    if (at === null) break;
    seen.push(`${at.dialogue}#${at.node}`);
    wait(sim, 0.3);
    const options = talkView(content, sim.world, player)?.options ?? [];
    const pick = options.find((o) => o.id === option) ?? options.at(-1);
    act(
      sim,
      player,
      pick === undefined ? { type: 'talk_next' } : { type: 'talk_choose', option: pick.id },
    );
  }
  wait(sim, 0.3);
  return seen;
}

describe('la corde de Basile', () => {
  it('il dit pourquoi il lui faut les mesures', () => {
    const sim = afternoon('corde');
    expect(talk(sim, 0, 'basile')).toEqual(['n1', 'n2', 'fin'].map((n) => `basile-corde#${n}`));
    expect(activeOf(sim)).toEqual(['longueur']);
  });

  it('chacun son bout: le carnet et le repère envoient les deux joueurs à deux coins', () => {
    const sim = afternoon('corde');
    talk(sim, 1, 'basile');
    for (const [step, far] of [
      ['longueur', 'maison-coin-so'],
      ['pignon', 'maison-coin-ne'],
    ] as const) {
      expect(activeOf(sim)).toEqual([step]);
      for (const p of [0, 1] as const) {
        const story = sim.world.common.story;
        if (story !== undefined) story.tracked[p] = Q;
        moveTo(sim, p, 'pl');
        const point = content.places.aubrune?.map.points[p === 1 ? 'jd' : far];
        const def = quests[Q]?.chapters.flatMap((c) => c.steps).find((s) => s.id === step);
        const text = p === 1 ? def?.objectives?.[0]?.text : def?.objective;
        const glance = glanceTarget(sim.world, content, p);
        expect(glance?.target).toMatchObject({ x: point?.x, y: point?.y });
        // La même ligne au coup d'œil et au carnet, celle de son bout à lui.
        expect(glance?.objective).toBe(text);
        const page = journal(sim.world, content, p).find((e) => e.quest === Q);
        expect(page?.steps.map((s) => s.objective)).toEqual([text]);
      }
      moveTo(sim, 0, far);
      moveTo(sim, 1, 'jd');
      wait(sim, 0.5);
    }
    expect(activeOf(sim)).toEqual(['mesures']);
  });

  it('un seul joueur ne tend pas la corde: il en faut un à chaque coin', () => {
    const sim = afternoon('longueur');
    moveTo(sim, 1, 'pl');
    for (const corner of ['jd', 'maison-coin-so']) {
      moveTo(sim, 0, corner);
      wait(sim, 0.5);
      expect(activeOf(sim)).toEqual(['longueur']);
    }
    moveTo(sim, 1, 'jd');
    wait(sim, 0.5);
    expect(activeOf(sim)).toEqual(['pignon']);
    moveTo(sim, 0, 'maison-coin-ne');
    wait(sim, 0.5);
    expect(activeOf(sim)).toEqual(['mesures']);
  });

  it('les coins sont à 0,4 m des murs de la maison, et la corde fait ses nœuds', () => {
    const at = (name: string): { x: number; y: number } => {
      const point = content.places.aubrune?.map.points[name];
      if (point === undefined) throw new Error(name);
      return point;
    };
    const [se, so, ne] = [at('jd'), at('maison-coin-so'), at('maison-coin-ne')];
    // Onze mètres de mur côté jardin, huit de pignon, un nœud par mètre.
    expect(Math.round(se.x - so.x - 0.8)).toBe(11);
    expect(Math.round(so.y - ne.y - 0.8)).toBe(8);
  });

  it('dans le mauvais ordre, Basile fait redire; dans le bon, deux planches, une seule fois', () => {
    const sim = afternoon('mesures');
    const planks = (): number =>
      countItem(sim.world.players[0], 'planche') + countItem(sim.world.players[1], 'planche');
    expect(talk(sim, 0, 'basile', 'inverse')).toContain('basile-mesures#non');
    expect(planks()).toBe(0);
    expect(talk(sim, 1, 'basile', 'juste')).toContain('basile-mesures#fin');
    expect(planks()).toBe(2);
    expect(talk(sim, 0, 'basile', 'juste')).not.toContain('basile-mesures#n1');
    expect(planks()).toBe(2);
    expect(activeOf(sim)).toEqual(['paniers']);
  });
});

describe('les deux pains d’Achille', () => {
  it('chacun sa course, chacun sa réponse, un pain chacun', () => {
    const sim = afternoon('paniers');
    expect(talk(sim, 0, 'achille')).toEqual(['achille-paniers#n1', 'achille-paniers#fin']);
    expect(activeOf(sim)).toEqual(['pain-firmin', 'pain-ambroise']);
    expect(talk(sim, 0, 'firmin')).toContain('firmin-pain#fin');
    // Le même joueur ne livre pas les deux.
    expect(talk(sim, 0, 'ambroise')).not.toContain('ambroise-pain#n1');
    expect(talk(sim, 1, 'ambroise')).toContain('ambroise-pain#fin');
    expect(activeOf(sim)).toEqual(['reponses']);
    // Chacun ne répète que ce qu'il a entendu.
    expect(talk(sim, 1, 'achille')).toContain('achille-reponse-ambroise#fin');
    expect(talk(sim, 1, 'achille')).not.toContain('achille-reponse-firmin#n1');
    expect(talk(sim, 0, 'achille')).toContain('achille-reponse-firmin#fin');
    for (const p of [0, 1] as const) expect(countItem(sim.world.players[p], 'pain')).toBe(1);
    expect(sim.world.progress.quests[Q]?.done).toBe(true);
  });
});

describe('une suite d’un moment (`until`)', () => {
  it('la nuit passée, elle se range sans avis ni récompense, et personne ne la suit plus', () => {
    const sim = afternoon('longueur');
    if (sim.world.common.story !== undefined) sim.world.common.story.tracked = [Q, Q];
    const night = sim.world.progress.quests[ACT_1];
    if (night === undefined) throw new Error(ACT_1);
    night.passed = [...upTo(ACT_1, 'nuit-pension'), 'nuit-pension'];
    const events = act(sim, 0);
    wait(sim, 1);
    expect(sim.world.progress.quests[Q]?.done).toBe(true);
    expect(sim.world.progress.quests[Q]?.passed).toEqual(['corde']);
    expect(events.filter((e) => e.type === 'quest_done' || e.type === 'quest_step_done')).toEqual(
      [],
    );
    expect(sim.world.common.story?.tracked).toEqual([null, null]);
  });

  it('le lendemain, ni Basile ni Achille ne proposent plus la corde et les pains', () => {
    for (const [step, villager] of [
      ['corde', 'basile'],
      ['mesures', 'basile'],
      ['paniers', 'achille'],
      ['pain-firmin', 'firmin'],
      ['pain-ambroise', 'ambroise'],
      ['reponses', 'achille'],
    ] as const) {
      const sim = afternoon(step);
      const night = sim.world.progress.quests[ACT_1];
      if (night === undefined) throw new Error(ACT_1);
      night.passed = [...upTo(ACT_1, 'nuit-pension'), 'nuit-pension'];
      wait(sim, 1);
      const own = /^(basile-(corde|mesures)|achille-(paniers|reponse-.*)|(firmin|ambroise)-pain)#/;
      expect(talk(sim, 0, villager).filter((n) => own.test(n))).toEqual([]);
    }
  });

  it('une partie déjà plus loin ne la voit jamais s’ouvrir', () => {
    const sim = aubruneAt(content, {});
    Reflect.deleteProperty(sim.world.progress.quests, Q);
    wait(sim, 1);
    expect(sim.world.progress.quests[Q]).toBeUndefined();
  });

  it('elle s’ouvre l’histoire d’Honorine recollée et les ronces arrachées, pas avant', () => {
    for (const [passed, opens] of [
      [upTo(ACT_1, 'nuit-pension'), true],
      [upTo(ACT_1, 'nuit-pension').filter((id) => id !== 'debroussailler'), false],
    ] as const) {
      const sim = aubruneAt(content, { [ACT_1]: passed });
      Reflect.deleteProperty(sim.world.progress.quests, Q);
      wait(sim, 1);
      expect(Q in sim.world.progress.quests).toBe(opens);
    }
  });
});
