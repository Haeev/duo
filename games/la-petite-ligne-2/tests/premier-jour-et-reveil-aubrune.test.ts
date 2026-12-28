// Audit du 28 décembre, C40 et C41: le premier jour a de quoi faire avant le lit, et le coucher à
// deux ne fait plus manquer une scène de 5 h 12.
import { describe, expect, it } from 'vitest';
import { journal } from '../src/simulation/quetes/lecture';
import { countHeld } from '../src/simulation/regles/conditions';
import { recall, playerFactKey } from '../src/simulation/regles/memoire';
import { RULES } from '../src/simulation/regles/reglages';
import type { Sim } from '../src/simulation/noyau/pas';
import { isLying, lieDown } from './aides-prologue';
import { wait } from './aides-l3';
import {
  ACT_1,
  ACT_3,
  aubruneAt,
  aubruneContent,
  moveTo,
  openStep,
  passed,
  readScenes,
  talk,
} from './aides-suites-aubrune';

const content = aubruneContent();
const stepsOf = (quest: string): string[] =>
  content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [];
const objective = (quest: string, step: string): string =>
  content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps).find((s) => s.id === step)
    ?.objective ?? '';

describe('le premier jour', () => {
  it('la toilette faite, les outils de Basile s’ouvrent avec le souper, sans attendre la nuit', () => {
    const sim = aubruneAt(content, { [ACT_1]: ['quai', 'lettre', 'maison', 'pension'] });
    wait(sim, 0.5);
    const steps = journal(sim.world, sim.content, 0)
      .find((q) => q.quest === ACT_1)
      ?.steps.map((s) => s.id);
    expect(steps).toEqual(['outils', 'souper']);
    talk(sim, 0, 'basile', 'merci');
    expect(countHeld(sim.world.players[0], 'beche')).toBe(1);
    expect(sim.world.common.day).toBe(1);
  });

  it('le lit attend toujours 15 h, et l’objectif dit quoi faire d’ici là', () => {
    expect(content.settings.clock.sleepFrom).toBe(15 * 60);
    for (const step of ['nuit-pension', 'premiere-nuit'])
      expect(objective(ACT_1, step)).toMatch(/\{coucher\}.*D'ici là/);
  });

  it('dormir avant de souper compte: au matin, la soupe prise, la nuit est faite', () => {
    const sim = aubruneAt(content, { [ACT_1]: ['quai', 'lettre', 'maison', 'pension', 'pompe'] });
    wait(sim, 0.3);
    sim.world.minutes = 15 * 60 + 5;
    for (const p of [0, 1] as const) lieDown(sim, p, `lit-pension-${String(p + 1)}`);
    wait(sim, 0.3);
    expect(Math.floor(sim.world.minutes)).toBe(6 * 60);
    sim.world.minutes = 7 * 60 + 30;
    talk(sim, 0, 'odette', 'merci');
    expect(passed(sim, ACT_1)).toEqual(expect.arrayContaining(['souper', 'nuit-pension']));
  });

  it('l’histoire garde sa nuit à la pension: le toit, les poules et la première nuit viennent après', () => {
    const day1 = stepsOf(ACT_1).filter((id) =>
      ['quai', 'lettre', 'maison', 'pension', 'pompe', 'outils', 'debroussailler', 'besaces']
        .concat('graines', 'potager', 'souper')
        .includes(id),
    );
    const sim = aubruneAt(content, { [ACT_1]: day1 });
    for (const p of [0, 1] as const) sim.world.players[p].needs.sleep = 100;
    wait(sim, 0.3);
    const open = journal(sim.world, sim.content, 0).find((q) => q.quest === ACT_1)?.steps;
    expect(open?.map((s) => s.id)).toEqual(['nuit-pension']);
  });
});

describe('le réveil de 5 h', () => {
  const NIGHTS = [
    { step: 'pose-longue', key: 'aubrune.acte3.pose-longue', scene: 'la-pose-longue', at: 'pn-s' },
    { step: 'veillee', key: 'aubrune.acte3.veillee', scene: 'l-autorail-creme', at: 'pn-s' },
    { step: 'depart', key: 'aubrune.acte3.depart', scene: 'en-voiture', at: 'quai' },
  ] as const;

  function evening(step: string, key: string): Sim {
    const sim = aubruneAt(content, {
      [ACT_3]: stepsOf(ACT_3).slice(0, stepsOf(ACT_3).indexOf(step)),
    });
    openStep(sim, key);
    sim.world.minutes = 21 * 60;
    return sim;
  }
  function toBed(sim: Sim): void {
    for (const p of [0, 1] as const) lieDown(sim, p, `lit-pension-${String(p + 1)}`);
    wait(sim, 0.3);
  }

  for (const { step, key, scene, at } of NIGHTS) {
    it(`${step}: couchés à deux, debout à 5 h, et la scène se joue à 5 h 12`, () => {
      const sim = evening(step, key);
      const day = sim.world.common.day;
      toBed(sim);
      expect(Math.floor(sim.world.minutes)).toBe(5 * 60);
      expect(sim.world.common.day).toBe(day);
      for (const p of [0, 1] as const) {
        expect(isLying(sim, p)).toBe(false);
        expect(sim.world.players[p].needs.sleep).toBeGreaterThan(80);
      }
      for (const p of [0, 1] as const) moveTo(sim, p, at);
      wait(sim, 26);
      expect(sim.world.common.story?.scene?.id).toBe(scene);
    });

    it(`${step}: l’objectif dit qu’on peut dormir et à quelle heure sonne le réveil`, () => {
      expect(objective(ACT_3, step)).toMatch(/couche.* à deux.*réveil sonnera à 5 h\./);
    });
  }

  it('qui se recouche après le réveil ne paie pas la nuit deux fois, et se lève à 6 h', () => {
    const sim = evening('depart', 'aubrune.acte3.depart');
    toBed(sim);
    const { hunger, hygiene } = sim.world.players[0].needs;
    const day = sim.world.common.day;
    toBed(sim);
    expect(sim.world.common.day).toBe(day + 1);
    expect(hunger - sim.world.players[0].needs.hunger).toBeLessThan(3);
    expect(hygiene - sim.world.players[0].needs.hygiene).toBeLessThan(3);
  });

  it('l’aube qui suit n’est pas une nuit blanche', () => {
    const sim = evening('veillee', 'aubrune.acte3.veillee');
    toBed(sim);
    sim.world.minutes = 359.9;
    wait(sim, 1);
    for (const p of [0, 1] as const)
      expect(recall(sim.world, playerFactKey(RULES.memories.sleeplessKey, p))).toBeNull();
  });

  it('sans scène attendue, ou une fois vue, la nuit mène à 6 h du lendemain', () => {
    const sim = evening('veillee', 'aubrune.acte3.rien');
    delete sim.world.progress.memory['aubrune.acte3.veillee'];
    const line = sim.world.progress.quests[ACT_3];
    if (line !== undefined) line.done = true;
    const day = sim.world.common.day;
    toBed(sim);
    expect(sim.world.common.day).toBe(day + 1);
    expect(Math.floor(sim.world.minutes)).toBe(6 * 60);
  });

  it('la première nuit à la maison dort jusqu’au bout: la sonnerie réveille d’elle-même', () => {
    const sim = aubruneAt(content, {
      [ACT_1]: stepsOf(ACT_1).slice(0, stepsOf(ACT_1).indexOf('premiere-nuit')),
    });
    openStep(sim, 'aubrune.acte1.premiere-nuit');
    sim.world.minutes = 21 * 60;
    const day = sim.world.common.day;
    toBed(sim);
    expect(sim.world.common.day).toBe(day + 1);
    wait(sim, 0.5);
    readScenes(sim);
    wait(sim, 0.5);
    expect(passed(sim, ACT_1)).toContain('premiere-nuit');
  });
});
