// Marches d'un escalier du dehors (ADR 0028, règle 6): plus lentes, sans course, lues de la nature
// de la case. Le terrain est celui de la zone Terminus et Grand-Rue, en plan.
import { describe, expect, it } from 'vitest';
import { encodeRuns } from '../src/donnees/carte';
import type { MapDef } from '../src/donnees/schemas/lieu';
import { createRunHint, RUN_HINT } from '../src/interface/astuce-course';
import { type Blockers, bodyCollides } from '../src/simulation/noyau/grille';
import { walkStep } from '../src/simulation/noyau/deplacement';
import { onStairs, stairFactor } from '../src/simulation/noyau/marches';
import { STAIRS } from '../src/simulation/noyau/reglages-marches';
import { gameContent, newSim } from './aides';

const W = 80;
const H = 40;
/** Un étage au nord, un au sud, un talus plein entre eux, un escalier de 17 m en travers. */
const [TOP, FOOT] = [10, 27];
const legend = ['herbe', 'talus', 'escalier'];
const cells = new Uint8Array(W * H);
for (let y = TOP; y < FOOT; y++)
  for (let x = 0; x < W; x++) cells[y * W + x] = x === 41 || x === 42 ? 2 : 1;
const map: Pick<MapDef, 'terrain' | 'width' | 'height'> = {
  width: W,
  height: H,
  terrain: { legend, runs: encodeRuns(cells) },
};
const blockers: Blockers = {
  width: W,
  height: H,
  fixed: cells.map((cell) => (cell === 1 ? 1 : 0)),
  props: new Uint8Array(W * H),
};
const { movement } = gameContent().settings;
const DT = 1 / 20;

describe('marches', () => {
  it('monte l’escalier au pas du réglage, sans accroc ni glissement', () => {
    const body = { x: 42, y: FOOT + 0.5, facing: 0, speed: 0 };
    let entered = -1;
    let left = -1;
    for (let k = 0; k < 600 && left < 0; k++) {
      walkStep(blockers, body, 0, -1, false, movement, DT, stairFactor(map, body.x, body.y));
      expect(body.x).toBe(42);
      if (entered < 0 && body.y < FOOT) entered = k;
      if (body.y < TOP) left = k;
    }
    // 19 m de marches au pas du réglage (critère 3), à 0,2 s près.
    const seconds = (left - entered) * DT;
    expect(Math.abs(seconds - 19 / (movement.walkSpeed * STAIRS.pace))).toBeLessThan(0.2);
  });

  it('le talus ne se franchit nulle part', () => {
    for (let x = 1; x < W; x += 1.5) {
      if (x > 40 && x < 44) continue;
      const body = { x, y: FOOT + 0.5, facing: 0, speed: 0 };
      for (let k = 0; k < 40; k++) walkStep(blockers, body, 0, -1, true, movement, DT);
      expect(body.y, `x ${String(x)}`).toBeGreaterThan(FOOT);
      expect(bodyCollides(blockers, body.x, body.y, movement.radius)).toBe(false);
    }
  });

  it('hors des marches, et dans un lieu sans escalier, le pas ne change pas', () => {
    expect(stairFactor(map, 42, FOOT + 1)).toBe(1);
    expect(onStairs(map, 42, 20)).toBe(true);
    expect(onStairs(map, -1, 20)).toBe(false);
    const aubrune = gameContent().places.aubrune;
    if (aubrune === undefined) throw new Error('Aubrune absente');
    for (let k = 0; k < 500; k++)
      expect(stairFactor(aubrune.map, (k * 37) % 320, (k * 53) % 200)).toBe(1);
  });

  it('le rappel de la course ne compte pas les secondes passées dans des marches', () => {
    const content = gameContent();
    const sim = newSim(content);
    const id = sim.world.common.place;
    const place = content.places[id];
    if (place === undefined) throw new Error('lieu absent');
    const stepped = { ...place, map: { ...place.map, ...map } };
    const hint = createRunHint({ ...content, places: { ...content.places, [id]: stepped } }, null);
    const { body } = sim.world.players[0];
    /** Marche `seconds` à la ligne `y`; vrai si le rappel est venu. */
    const walk = (y: number, seconds: number): boolean => {
      Object.assign(body, { x: 42, y, speed: movement.walkSpeed });
      let shown = false;
      for (let k = 0; k < seconds * 60; k++)
        shown = hint.frame(1 / 60, sim.world, 0, false) || shown;
      return shown;
    };
    expect(walk(FOOT + 2, RUN_HINT.walkSeconds - 2)).toBe(false);
    // Un long escalier: rien ne s'ajoute, rien ne s'efface.
    expect(walk((TOP + FOOT) / 2, RUN_HINT.walkSeconds * 2)).toBe(false);
    expect(walk(TOP - 2, 1)).toBe(false);
    expect(walk(TOP - 2, 1.1)).toBe(true);
  });
});
