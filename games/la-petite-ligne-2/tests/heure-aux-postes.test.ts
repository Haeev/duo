// Question 75 (30 décembre 2026) et EL08: les délais de l'heure arrêtée partent quand chacun est à son
// poste; passé cinq minutes d'essais ratés, chaque nouvel essai l'arrête encore, 90 secondes pas plus.
import { describe, expect, it } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { clockStands, sceneHolds } from '../src/simulation/scenes/tenue';
import { contextOf, wait } from './aides-l3';
import {
  aubruneContent,
  both,
  moveTo,
  obstaclesOnly,
  playThrough,
  quietAubrune,
  sceneNow,
  stationOnly,
  stepHeld,
} from './aides-scenes';

const content = obstaclesOnly(stationOnly(aubruneContent()));
const { untriedSeconds, struggleSeconds } = SCENE_WAITING;
const still = (sim: Sim): boolean[] => [sceneHolds(contextOf(sim)), clockStands(contextOf(sim))];
const STOPPED = [true, true];
const RUNS = [false, false];

/** La scène à son geste ensemble, chacun à son poste, ou le second au portail. */
function waiting(scene: string, beat: number, point: string, away = false): Sim {
  const sim = quietAubrune(content, 700, 3);
  both(sim, point);
  queueScene(contextOf(sim), scene, 0, HOOKS);
  playThrough(sim, scene, { until: beat });
  both(sim, point);
  if (away) moveTo(sim, 1, 'portail');
  wait(sim, 0.5);
  expect(sceneNow(sim)).toMatchObject({ id: scene, beat });
  return sim;
}

/** Un essai d'un seul joueur, relâché aussitôt: il rate. */
function attempt(sim: Sim): void {
  for (let i = 0; i < 6; i++) stepHeld(sim, [0]);
  wait(sim, 0.3);
}

describe('les 90 secondes partent quand chacun est à son poste', () => {
  it('deux minutes pour s’y rendre: l’heure court, puis s’arrête à l’arrivée, 90 secondes', () => {
    const sim = waiting('la-draisine', 4, 'n2', true);
    const { minutes } = sim.world;
    wait(sim, 120);
    expect(still(sim)).toEqual(RUNS);
    expect(sim.world.minutes).toBeGreaterThan(minutes + 50);
    moveTo(sim, 1, 'n2');
    wait(sim, 0.5);
    expect(still(sim)).toEqual(STOPPED);
    wait(sim, untriedSeconds - 2);
    expect(still(sim)).toEqual(STOPPED);
    wait(sim, 3);
    expect(still(sim)).toEqual(RUNS);
  });

  it('une fois par attente: sortir et revenir en boucle ne les relance pas (GB04)', () => {
    const sim = waiting('la-draisine', 4, 'n2');
    for (let i = 0; i < 10; i++) {
      moveTo(sim, 1, 'portail');
      wait(sim, 1);
      moveTo(sim, 1, 'n2');
      wait(sim, 9);
    }
    expect(still(sim)).toEqual(RUNS);
  });

  it('les cinq minutes aussi: arrivés tard, ils les ont entières', () => {
    const sim = waiting('la-draisine', 4, 'n2', true);
    wait(sim, 120);
    moveTo(sim, 1, 'n2');
    for (let s = 0; s < struggleSeconds - 60; s += 60) {
      wait(sim, 59.5);
      attempt(sim);
      expect(still(sim), `${String(s + 60)} s`).toEqual(STOPPED);
    }
  });
});

describe('passé cinq minutes sans réussir', () => {
  /** Essaie toutes les 60 s jusqu'à ce que l'heure reparte. */
  function worn(scene: string, beat: number, point: string): Sim {
    const sim = waiting(scene, beat, point);
    const { minutes } = sim.world;
    for (let s = 0; s < struggleSeconds; s += 60) {
      expect(sim.world.minutes, `${String(s)} s`).toBe(minutes);
      attempt(sim);
      wait(sim, 59.5);
    }
    return sim;
  }

  // Tenir chacun, et appuyer chacun: un appui seul compte un instant pour réussi (EL08).
  it.each([
    ['la-draisine', 4, 'n2'],
    ['la-barriere-se-leve', 3, 'pn-s'],
  ])(
    '%s: l’heure repart; un essai l’arrête, 90 secondes que d’autres ne prolongent pas',
    (...at) => {
      const sim = worn(...at);
      expect(still(sim)).toEqual(RUNS);
      attempt(sim);
      expect(still(sim)).toEqual(STOPPED);
      wait(sim, untriedSeconds - 30);
      attempt(sim);
      expect(still(sim)).toEqual(STOPPED);
      wait(sim, 31);
      expect(still(sim)).toEqual(RUNS);
      attempt(sim);
      expect(still(sim)).toEqual(STOPPED);
    },
  );

  it('la touche gardée sans fin ne vaut pas de nouveaux essais: l’heure court', () => {
    const sim = waiting('la-draisine', 4, 'n2');
    for (let i = 0; i < (struggleSeconds + 5) * 30; i++) stepHeld(sim, [0]);
    expect(still(sim)).toEqual(RUNS);
    const { minutes } = sim.world;
    for (let i = 0; i < 100 * 30; i++) stepHeld(sim, [0]);
    expect(sim.world.minutes).toBeGreaterThan(minutes + 45);
  });
});
