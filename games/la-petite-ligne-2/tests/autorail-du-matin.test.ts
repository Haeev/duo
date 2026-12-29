// L'autorail du matin et l'aube (BA02): le jour de jeu change à 6 h, le départ de l'autorail est à
// 5 h 42. Éveillés deux matins de suite, les joueurs voient Anatole repartir chaque fois.
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { trainPoses, type TrainPose } from '../src/simulation/monde/trains';
import { occurrenceDay } from '../src/simulation/monde/calendrier';
import { alarmPending } from '../src/simulation/scenes/reveil';
import { recall, remember } from '../src/simulation/regles/memoire';
import { contextOf, wait } from './aides-l3';
import { standUp } from '../src/simulation/briques/postures';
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
  // Le temps que les plannings soient relus.
  wait(sim, 3);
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

  it('couchés, levés à 6 h, puis la nuit entière debout: il repart ce matin-là aussi', () => {
    const sim = quietAubrune(content, 21 * 60, 3, ['depart.fait']);
    const { day } = sim.world.common;
    for (const p of PLAYERS) {
      sim.world.players[p].needs.sleep = 40;
      lieDown(sim, p, `lit-pension-${String(p + 1)}`);
      wait(sim, 0.5);
    }
    expect(Math.floor(sim.world.minutes), 'levés à l’aube').toBe(360);
    expect(sim.world.common.day).toBe(day + 1);
    for (const p of PLAYERS) standUp(contextOf(sim), p);
    wait(sim, 0.5);
    for (const p of PLAYERS) expect(isLying(sim, p)).toBe(false);
    both(sim, 'quai');
    live(sim, 1200);
    morning(sim, 'après la veille');
    live(sim, 350);
    expect(recall(sim.world, EN_GARE)?.v).toBe(false);
  });

  // La marque de l'occurrence (`monde/index.ts`), sans l'aide des données: celle du départ peut
  // porter déjà le jour courant (parties d'avant, quand sa plage passait l'aube).
  it('une marque en avance d’un jour n’empêche pas un départ vécu', () => {
    const sim = quietAubrune(content, 300, 3, ['depart.fait']);
    both(sim, 'quai');
    remember(contextOf(sim), `agenda.${AUBRUNE}.depart-de-l-autorail`, 3, 'duo');
    morning(sim, 'marqué d’avance');
  });

  it('un événement qui passe l’aube garde la marque du jour où il a commencé', () => {
    const sim = aubruneAt(content, {});
    openStep(sim, 'aubrune.acte3.depart');
    const mark = (): unknown => recall(sim.world, `agenda.${AUBRUNE}.autorail-du-depart`)?.v;
    sim.world.common.day = 5;
    sim.world.minutes = 330;
    wait(sim, 0.2);
    expect(mark()).toBe(5);
    live(sim, 370, true);
    expect(sim.world.common.day).toBe(6);
    expect(mark(), 'six heures passées').toBe(5);
    const event = content.time.events[AUBRUNE]?.find((e) => e.id === 'autorail-du-depart');
    if (event === undefined) throw new Error('autorail-du-depart');
    expect(occurrenceDay(content, event, 6, 370)).toBe(5);
    expect(occurrenceDay(content, event, 6, 320)).toBe(6);
  });

  // La sonnerie d'office de 5 h, deux matins de suite. État forcé: en jeu, l'étape du départ (qui
  // fait sonner) finit quand l'autorail quotidien entre en service.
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
        if (story !== undefined) story.scene = null;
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
