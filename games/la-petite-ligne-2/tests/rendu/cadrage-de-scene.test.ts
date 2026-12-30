// Entrer dans un plan cadré et en sortir, touches en main (relecture du lot J, JL01 à JL06): l'image
// ne saute jamais, la marche suit ce que l'écran montre, et le joueur ne perd rien de ses réglages.
import { afterEach, describe, expect, it } from 'vitest';
import { type CameraInput, CameraRig, towardCamera } from '../../src/rendu/camera';
import { gameCameraSettings } from '../../src/rendu/moteur';
import { SCENE_LOOK, suggestFocus } from '../../src/rendu/regard';

const DEG = Math.PI / 180;
const DT = 1 / 30;
const BOUNDS = { width: 384, height: 224 };
const SHOT = { x: 212, y: 102, key: 'cadran', shows: 'halte', view: { yaw: 90, width: 8 } };

afterEach(() => {
  suggestFocus(null);
});

function rigAt(yaw: number, width = 14, reduced = false) {
  const rig = new CameraRig(gameCameraSettings('encre'), reduced);
  rig.set(yaw, width);
  const me = { x: 210, y: 102, facing: 0, speed: 0 };
  /** Avance d'une image; rend de combien la vue a tourné (degrés). */
  const frame = (input: CameraInput = {}, speed = 0): number => {
    const before = rig.yawAngle();
    rig.update(DT, input, { ...me, speed }, BOUNDS);
    const by = rig.yawAngle() - before;
    return Math.abs(Math.atan2(Math.sin(by), Math.cos(by))) / DEG;
  };
  const run = (seconds: number, input: CameraInput = {}, speed = 0): number => {
    let worst = 0;
    for (let t = 0; t < seconds - 1e-9; t += DT) worst = Math.max(worst, frame(input, speed));
    return worst;
  };
  return { rig, me, frame, run };
}

const YAWS = Array.from({ length: 24 }, (_, i) => i * 15);

describe('quitter un plan cadré', () => {
  it('tourner la vue en même temps ne fait pas sauter l’image (JL01, JL06)', () => {
    for (const yaw of YAWS)
      for (const input of [{ turn: 1 }, { turn: -1 }, { dragPixels: 20 }, { dragPixels: -20 }]) {
        const { run } = rigAt(yaw);
        run(0.5);
        suggestFocus(SHOT);
        run(1.5);
        suggestFocus(null);
        const label = `lacet ${String(yaw)}, ${JSON.stringify(input)}`;
        // La borne du retour, plus ce que la main tourne elle-même (7 degrés au plus).
        expect(run(1.2, input, 3), label).toBeLessThanOrEqual(31 + 7);
        suggestFocus(null);
      }
  });

  it('revient vite, sans jamais tourner de plus de 31 degrés par image (JL06)', () => {
    for (const yaw of YAWS) {
      const { rig, run } = rigAt(yaw, 28);
      run(0.5);
      suggestFocus(SHOT);
      run(2.5);
      expect(run(0.5, {}, 3), `lacet ${String(yaw)}`).toBeLessThanOrEqual(31);
      expect(Math.cos(rig.yawAngle() - yaw * DEG)).toBeGreaterThan(Math.cos(3 * DEG));
      suggestFocus(null);
    }
  });

  it('en mouvement réduit, le plan se pose et se quitte d’un coup: rien ne tourne (JL06)', () => {
    const { rig, frame } = rigAt(225, 14, true);
    frame();
    suggestFocus(SHOT);
    frame();
    expect(rig.pose()).toMatchObject({ width: 8 });
    expect(rig.yawAngle()).toBeCloseTo(90 * DEG, 6);
    for (let i = 0; i < 20; i++) expect(frame()).toBe(0);
    suggestFocus(null);
    frame();
    expect(rig.yawAngle()).toBeCloseTo(225 * DEG, 6);
    expect(rig.pose().width).toBeCloseTo(14, 6);
  });
});

describe('pendant un plan cadré', () => {
  it('A, E, le glissé et la molette ne changent rien, ni alors ni après (JL02)', () => {
    const { rig, run } = rigAt(45);
    run(0.5);
    suggestFocus(SHOT);
    run(1);
    run(1, { turn: 1, zoom: -1, dragPixels: 30, wheel: 1 });
    expect(rig.yawAngle()).toBeCloseTo(90 * DEG, 1);
    suggestFocus(null);
    run(5);
    expect(rig.yawAngle()).toBeCloseTo(45 * DEG, 2);
    expect(rig.pose().width).toBeCloseTo(14, 1);
  });

  it('un joueur trop loin garde sa vue (JL03)', () => {
    const { rig, me, run } = rigAt(45);
    me.x = SHOT.x - SCENE_LOOK.framedDistance - 1;
    run(0.5);
    suggestFocus(SHOT);
    expect(run(2)).toBe(0);
    expect(rig.pose().width).toBeCloseTo(14, 6);
    me.x = SHOT.x - SCENE_LOOK.framedDistance + 1;
    run(2);
    expect(rig.pose().width).toBeCloseTo(8, 0);
  });
});

describe('marcher', () => {
  /** Part du pas qui monte à l'écran, d'après la vraie caméra (1: tout droit vers le haut). */
  const climbs = (rig: CameraRig, step: { x: number; y: number }): number => {
    const back = towardCamera(rig.pose());
    const flat = Math.hypot(back.x, back.z);
    return -(step.x * back.x + step.y * back.z) / flat;
  };

  it('au premier pas d’un plan, « haut » monte à l’écran, même la vue en train de tourner (JL04)', () => {
    for (const yaw of YAWS)
      for (const into of [0.1, 0.4, 2.5]) {
        const { rig, run } = rigAt(yaw);
        run(0.5);
        suggestFocus(SHOT);
        run(into);
        const label = `lacet ${String(yaw)}, après ${String(into)} s`;
        expect(climbs(rig, rig.steer(0, 1)), label).toBeCloseTo(1, 6);
        // Le pas refuse le plan: la vue revient, et la marche avec elle.
        for (let t = 0; t < 0.6; t += DT) {
          run(DT, {}, 3);
          expect(climbs(rig, rig.steer(0, 1)), label).toBeCloseTo(1, 6);
        }
        expect(Math.cos(rig.yawAngle() - yaw * DEG), label).toBeGreaterThan(Math.cos(3 * DEG));
        suggestFocus(null);
      }
  });

  it('pousser contre un mur quand le plan commence: le pas garde son cap, le plan reste (JL05)', () => {
    const { rig, run } = rigAt(225);
    run(0.5);
    const pushed = rig.steer(0, 1);
    suggestFocus(SHOT);
    for (let t = 0; t < 1.5; t += DT) {
      run(DT);
      const now = rig.steer(0, 1);
      expect(Math.hypot(now.x - pushed.x, now.y - pushed.y)).toBeLessThan(1e-9);
    }
    expect(rig.pose().width).toBeCloseTo(8, 0);
    // Touche relâchée puis reprise: elle suit de nouveau l'image.
    rig.steer(0, 0);
    expect(climbs(rig, rig.steer(0, 1))).toBeCloseTo(1, 6);
  });
});
