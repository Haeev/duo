// L'autorail du matin et l'aube (BA02): le jour de jeu change à 6 h, le départ de l'autorail est à
// 5 h 42. Éveillés deux matins de suite, les joueurs voient Anatole repartir chaque fois.
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { recall } from '../src/simulation/regles/memoire';
import { AUBRUNE, aubruneContent, both, quietAubrune, stepHeld } from './aides-scenes';

const content = aubruneContent();
const EN_GARE = 'aubrune.autorail.en-gare';

/** Le temps passe sans saut (moins de deux minutes par pas), l'aube comprise, jusqu'à cette heure. */
function live(sim: Sim, until: number): void {
  for (let i = 0; i < 4000; i++) {
    const left = (until - sim.world.minutes + 1440) % 1440;
    if (left < 0.05 || left > 1439) return;
    const dawn = (360 - sim.world.minutes + 1440) % 1440;
    // L'horloge passe l'aube elle-même: c'est elle qui change le jour.
    if (dawn > 0.05)
      sim.world.minutes = (sim.world.minutes + Math.min(1.5, left, dawn - 0.02)) % 1440;
    stepHeld(sim, []);
  }
  throw new Error(`jamais ${String(until)}`);
}

function anatole(sim: Sim): string | undefined {
  return sim.world.places[AUBRUNE]?.villagers.anatole?.life?.presence;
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
});
