// Le brasero du quai d'Aubrune, un soir de fête: la brique « se réchauffer », partagée avec les feux
// de nuit d'Hautefonte (fiche `brasero`), y sert aussi.
import { describe, expect, it } from 'vitest';
import { afterStory, aubruneContent, dayAt } from './aides-fetes';
import { act, wait } from './aides-l3';
import { visitObject } from './aides-visite';

const FIRE = 'fete-quai-brasero';
/** Le 6 de l'été de la première année (veillée du quai d'été), à 20 h. */
const [EVE, EVENING] = [20, 1200];

describe('le brasero du quai', () => {
  it('réchauffe à la veillée, jusqu’au plafond de sa fiche, et n’est pas là la veille', () => {
    const content = aubruneContent();
    const sim = afterStory(content, []);
    const warm = (): ReturnType<typeof act> => {
      visitObject(sim, 0, FIRE);
      sim.world.players[0].needs.sleep = 30;
      return act(sim, 0, { type: 'act' });
    };
    const started = expect.objectContaining({
      type: 'gesture_started',
      player: 0,
      target: FIRE,
    }) as unknown;

    dayAt(sim, EVE - 1, EVENING);
    // Absent, rien ne le vise: l'aide le dit en refusant d'y mener.
    expect(warm).toThrow(/vise fete-quai-brasero/);

    dayAt(sim, EVE, EVENING);
    expect(warm()).toContainEqual(started);
    wait(sim, 4.5);
    const once = sim.world.players[0].needs.sleep;
    expect(once).toBeGreaterThan(34);
    expect(once).toBeLessThan(37);

    for (let i = 0; i < 4; i += 1) {
      act(sim, 0, { type: 'act' });
      wait(sim, 4.5);
    }
    expect(sim.world.players[0].needs.sleep).toBeLessThanOrEqual(45);
    expect(sim.world.players[0].needs.sleep).toBeGreaterThan(43);
  });
});
