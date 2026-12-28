// La caméra suggérée par une scène (temps `camera`): la vue y glisse, y reste, et revient au
// joueur à la fin ou dès qu'il marche. Avant l'audit du 28 décembre 2026, rien ne la lisait: qui
// tient la barrière ne voyait pas l'autorail entrer en gare (C04).
import { afterEach, describe, expect, it } from 'vitest';
import { CameraRig, type CameraTarget } from '../src/rendu/camera';
import { suggestFocus } from '../src/rendu/regard';

const BOUNDS = { width: 384, height: 224 };
const PLAYER: CameraTarget = { x: 182, y: 102, speed: 0, facing: 0 };
const PLATFORM = { x: 204, y: 102 };

function run(rig: CameraRig, seconds: number, target: CameraTarget = PLAYER): number {
  let step = 0;
  let before = rig.pose().x;
  for (let t = 0; t < seconds; t += 1 / 60) {
    rig.update(1 / 60, {}, target, BOUNDS);
    step = Math.max(step, Math.abs(rig.pose().x - before));
    before = rig.pose().x;
  }
  return step;
}

afterEach(() => {
  suggestFocus(null);
});

describe('regard d’une scène', () => {
  it('la vue glisse jusqu’au point, sans saut, puis revient au joueur', () => {
    const rig = new CameraRig();
    run(rig, 0.5);
    suggestFocus(PLATFORM);
    expect(run(rig, 3), 'pas de saut (m par image)').toBeLessThan(1);
    expect(rig.pose().x).toBeCloseTo(PLATFORM.x, 0);
    suggestFocus(null);
    run(rig, 3);
    expect(rig.pose().x).toBeCloseTo(PLAYER.x, 0);
  });

  it('qui marche garde sa vue, et un point trop loin ne l’emporte pas', () => {
    const rig = new CameraRig();
    suggestFocus(PLATFORM);
    run(rig, 3, { ...PLAYER, speed: 2, facing: Math.PI });
    expect(rig.pose().x).toBeLessThan(PLAYER.x + 1);
    suggestFocus({ x: 340, y: 60 });
    run(rig, 3);
    expect(rig.pose().x).toBeCloseTo(PLAYER.x, 0);
  });
});
