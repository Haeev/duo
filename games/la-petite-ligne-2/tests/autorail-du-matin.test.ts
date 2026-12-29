// L'autorail du matin et l'aube (BA02): le jour de jeu change à 6 h, le départ de l'autorail est à
// 5 h 42. Éveillés deux matins de suite, les joueurs voient Anatole repartir chaque fois.
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { trainPoses, type TrainPose } from '../src/simulation/monde/trains';
import { alarmPending } from '../src/simulation/scenes/reveil';
import { recall, remember } from '../src/simulation/regles/memoire';
import { contextOf, wait } from './aides-l3';
import { isLying, lieDown } from './aides-prologue';
import { AUBRUNE, aubruneContent, both, PLAYERS, quietAubrune, stepHeld } from './aides-scenes';
import { ACT_3, aubruneAt, openStep } from './aides-suites-aubrune';

const content = aubruneContent();
const EN_GARE = 'aubrune.autorail.en-gare';

/** Le temps passe sans saut (moins de deux minutes par pas), l'aube comprise, jusqu'à cette heure; `quiet`: aucune scène ne s'ouvre. */
function live(sim: Sim, until: number, quiet = false): void {
  for (let i = 0; i < 4000; i++) {
    const left = (until - sim.world.minutes + 1440) % 1440;
    if (left < 0.05 || left > 1439) return;
    const dawn = (360 - sim.world.minutes + 1440) % 1440;
    // L'horloge passe l'aube elle-même: c'est elle qui change le jour.
    if (dawn > 0.05)
      sim.world.minutes = (sim.world.minutes + Math.min(1.5, left, dawn - 0.02)) % 1440;
    if (quiet && sim.world.common.story !== undefined) sim.world.common.story.scene = null;
    stepHeld(sim, []);
  }
  throw new Error(`jamais ${String(until)}`);
}

function anatole(sim: Sim): string | undefined {
  return sim.world.places[AUBRUNE]?.villagers.anatole?.life?.presence;
}

/** L'autorail de chaque matin (celui que l'étape « départ » retient à quai ne compte pas). */
function phase(sim: Sim): string | null {
  const pool: TrainPose[] = [];
  const poses = pool.slice(0, trainPoses(sim, AUBRUNE, sim.world.minutes, pool));
  return poses.find((pose) => pose.event === 'autorail-de-5h12')?.phase ?? null;
}

/** Un matin: il descend, puis repart avant que sa rame s'en aille. */
function morning(sim: Sim, which: string): void {
  live(sim, 335);
  expect(recall(sim.world, EN_GARE)?.v, `${which}: en gare`).toBe(true);
  expect(anatole(sim), `${which}: descendu`).not.toBe('away');
  live(sim, 341.5);
  for (let i = 0; i < 9 * 30; i++) stepHeld(sim, []);
  expect(recall(sim.world, EN_GARE)?.v, `${which}: reparti`).toBe(false);
  expect(anatole(sim), `${which}: monté`).toBe('away');
}

describe('l’autorail, matin après matin (BA02)', () => {
  it('veillée jusqu’au matin deux jours de suite: il repart chaque fois', () => {
    const sim = quietAubrune(content, 300, 3, ['depart.fait']);
    both(sim, 'quai');
    morning(sim, 'premier matin');
    const { day } = sim.world.common;
    live(sim, 370);
    expect(sim.world.common.day).toBe(day + 1);
    // La journée et la nuit entières, sans dormir.
    live(sim, 1200);
    morning(sim, 'second matin');
  });

  it('réveil à 5 h deux matins de suite: il repart chaque fois', () => {
    const sim = quietAubrune(content, 300, 3, ['depart.fait']);
    both(sim, 'quai');
    morning(sim, 'premier matin');
    live(sim, 370);
    // Couchés le soir, levés à 5 h: même jour de jeu.
    sim.world.minutes = 1290;
    stepHeld(sim, []);
    sim.world.minutes = 300;
    morning(sim, 'second matin');
  });

  // Le cas ordinaire de l'histoire: une étape attend le train, personne ne règle le réveil au lit,
  // il sonne d'office à 5 h. Le lendemain, pareil.
  it('couchés sans répondre, sonnerie d’office, deux matins de suite: l’autorail part avec Anatole', () => {
    const steps =
      content.places[AUBRUNE]?.quests[ACT_3]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ??
      [];
    const sim = aubruneAt(content, { [ACT_3]: steps.slice(0, steps.indexOf('depart')) });
    openStep(sim, 'aubrune.acte3.depart');
    // L'autorail de chaque matin circule déjà.
    remember(contextOf(sim), 'aubrune.depart.fait', true, 'duo');
    for (const which of ['premier matin', 'second matin']) {
      const { day } = sim.world.common;
      sim.world.minutes = 21 * 60;
      for (const p of PLAYERS) {
        sim.world.players[p].needs.sleep = 40;
        lieDown(sim, p, `lit-pension-${String(p + 1)}`);
        wait(sim, 0.5);
      }
      expect(alarmPending(sim), `${which}: la question reste sans réponse`).toBe(true);
      // La nuit passe au lit, à son pas, jusqu'à la sonnerie.
      sim.world.minutes = 296;
      const rung = wait(sim, 9).filter((e) => e.type === 'alarm_set');
      // Les deux au lit: un seul avis pour eux deux (BF04).
      expect(rung, which).toMatchObject([{ answer: 'both' }]);
      for (const p of PLAYERS) expect(isLying(sim, p), `${which}: levés`).toBe(false);
      expect(sim.world.common.day, which).toBe(day);
      expect(sim.world.minutes).toBeGreaterThanOrEqual(300);
      expect(sim.world.minutes).toBeLessThan(303);
      // Sur le quai, à côté de lui, sans monter: la scène du départ n'est pas jouée.
      both(sim, 'quai');
      const story = sim.world.common.story;
      if (story !== undefined) story.queue = [];
      let leftWith: string | null = null;
      live(sim, 335, true);
      // Le temps que les plannings soient relus.
      wait(sim, 3);
      expect(recall(sim.world, EN_GARE)?.v, `${which}: en gare`).toBe(true);
      expect(anatole(sim), `${which}: descendu`).not.toBe('away');
      live(sim, 341.5, true);
      for (let i = 0; i < 9 * 30 && leftWith === null; i++) {
        stepHeld(sim, []);
        const gone = sim.events.some((e) => e.type === 'villager_left' && e.villager === 'anatole');
        if (gone) leftWith = phase(sim);
      }
      expect(leftWith, `${which}: il monte, sa rame à quai`).toBe('stopped');
      live(sim, 370, true);
      expect(phase(sim), `${which}: la rame est repartie`).toBeNull();
      expect(anatole(sim), which).toBe('away');
      expect(sim.world.common.day).toBe(day + 1);
    }
  });
});
