// L'heure arrêtée devant un geste, dans Aubrune entière (EL08, AE02): les quatre cas que la suite rapide
// joue sur un décor allégé (`tests/fetes-perdues.test.ts`, `tests/heure-arretee.test.ts`).
import { describe, expect, it } from 'vitest';
import type { Sim } from '../../src/simulation/noyau/pas';
import { HOOKS } from '../../src/simulation/quetes/crochets';
import { queueScene } from '../../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../../src/simulation/scenes/reglages';
import { clockStands, sceneHolds } from '../../src/simulation/scenes/tenue';
import { contextOf, wait } from '../aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  moveTo,
  playThrough,
  quietAubrune,
  sceneNow,
  stationOnly,
  stepHeld,
} from '../aides-scenes';

const content = aubruneContent();
/** Le décor d'origine du premier cas. */
const station = stationOnly(content);

describe('rater exprès ne fige pas l’heure sans fin (EL08)', () => {
  const still = (sim: Sim): boolean[] => [sceneHolds(contextOf(sim)), clockStands(contextOf(sim))];

  /** Au geste ensemble du final, un seul essaie, toutes les 80 s, sans que l'autre réponde. */
  function trying(): Sim {
    const sim = quietAubrune(station, 700, 3);
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    both(sim, 'n2');
    playThrough(sim, 'la-draisine', { until: 4 });
    both(sim, 'n2');
    return sim;
  }

  it('des essais toutes les 80 s: figé jusqu’à cinq minutes, puis l’heure repart', () => {
    expect(SCENE_WAITING.struggleSeconds).toBe(300);
    const sim = trying();
    const { minutes } = sim.world;
    for (let s = 0; s < 360; s += 80) {
      // Question 75: passé cinq minutes, l'heure est repartie, et cet essai l'arrête de nouveau.
      if (s < 300) expect(sim.world.minutes, `${String(s)} s`).toBe(minutes);
      else expect(sim.world.minutes, `${String(s)} s`).toBeGreaterThan(minutes + 5);
      for (let i = 0; i < 6; i++) stepHeld(sim, [0]);
      expect(still(sim), `${String(s)} s`).toEqual([true, true]);
      wait(sim, 79.8);
    }
  });

  it('à leur poste devant un choix, ils gardent tout leur temps', () => {
    const sim = quietAubrune(content, 700, 3);
    both(sim, 'po');
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    playThrough(sim, 'les-leviers', { until: 4 });
    moveTo(sim, 0, 'poste-cabine-leviers');
    moveTo(sim, 1, 'pg0');
    wait(sim, SCENE_WAITING.struggleSeconds + 30);
    expect(sceneNow(sim)?.id).toBe('les-leviers');
    expect(still(sim)).toEqual([true, true]);
  });
});

describe('les écarts', () => {
  it('très en retard, un choix qu’on cherche à deux arrête l’heure: la scène reste (AE02)', () => {
    const late = aubruneContent((files) => {
      const levers = files['lieux/aubrune/scenes/les-leviers.json'];
      Object.assign(levers ?? {}, {
        trigger: { at: null, when: [{ type: 'time_is', from: 600, to: 660 }], repeat: 'daily' },
      });
    });
    const sim = quietAubrune(late, 700, 3);
    both(sim, 'po');
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    playThrough(sim, 'les-leviers', { until: 4 });
    moveTo(sim, 0, 'poste-cabine-leviers');
    moveTo(sim, 1, 'pg0');
    sim.world.minutes = 660 + SCENE_WAITING.onStageMinutes + 5;
    wait(sim, SCENE_WAITING.untriedSeconds + 30);
    expect(clockStands(contextOf(sim))).toBe(true);
    expect(sceneNow(sim)?.id).toBe('les-leviers');
    // L'un s'en va: plus personne ne cherche, elle s'arrête.
    moveTo(sim, 1, 'portail');
    wait(sim, 5);
    expect(sceneNow(sim)).toBeNull();
  });

  it('un geste que personne n’essaie plus laisse repartir l’heure et les besoins', () => {
    const sim = quietAubrune(content, 600, 3);
    both(sim, 'quai');
    queueScene(contextOf(sim), 'la-repetition', 0, HOOKS);
    for (let i = 0; i < 200 && sceneNow(sim)?.beat !== 1; i++) {
      wait(sim, 0.5);
    }
    const beat = content.places[AUBRUNE]?.scenes['la-repetition']?.beats[1];
    if (beat?.do !== 'await') throw new Error('la répétition n’attend plus de geste');
    beat.parts.forEach((part, i) => {
      for (const c of part.done) if (c.type === 'reach') moveTo(sim, i === 0 ? 0 : 1, c.point);
    });
    wait(sim, 0.5);
    expect(clockStands(contextOf(sim))).toBe(true);
    wait(sim, SCENE_WAITING.untriedSeconds + 1);
    expect([sceneHolds(contextOf(sim)), clockStands(contextOf(sim))]).toEqual([false, false]);
  });
});
