// Le pas (`Gait.ground`, `rendu/circulation/allure.ts`): chaque pied reste au sol les trois quarts
// de la foulée, quand le trot du fiacre l'y laisse la moitié. Cotes de la vache d'étude
// (`assets-src/decors/ferme-aubrune/ferme.py`, `ALLURE`).
import { describe, expect, it } from 'vitest';
import { CAB_GAIT, gaitRig, poseGait, type Gait } from '../src/rendu/circulation/allure';

const WALK: Gait = {
  wheels: [],
  legs: [
    { x: -0.21, z: -0.62, phase: 0 },
    { x: -0.21, z: 0.52, phase: 0.75 },
    { x: 0.21, z: -0.62, phase: 0.5 },
    { x: 0.21, z: 0.52, phase: 0.25 },
  ],
  hip: 0.74,
  knee: 0.4,
  stride: 1.45,
  ground: 0.75,
  fold: 0.8,
};

/** Hanche et genou (cosinus, sinus) de la jambe `leg` après `distance` mètres. */
function legAt(gait: Gait, distance: number, leg: number, trot = 1): number[] {
  const rig = gaitRig(new Float32Array(), gait);
  poseGait(rig, distance, trot);
  return [...rig.legs.slice(leg * 6, leg * 6 + 4)];
}

/** Place du pied sur le chemin, la jambe tendue. */
function footPlace(distance: number, leg: number): number {
  const [cos = 1, sin = 0] = legAt(WALK, distance, leg);
  return distance + (WALK.hip * sin) / cos;
}

describe('allure au pas', () => {
  it('le pied posé ne glisse pas pendant les trois quarts de la foulée', () => {
    const first = footPlace(0, 0);
    for (let u = 0.01; u < 0.75; u += 0.02)
      expect(footPlace(u * WALK.stride, 0)).toBeCloseTo(first, 5);
  });

  it('un seul pied levé à la fois, et chacun à son tour', () => {
    const lifted = new Set<number>();
    for (let u = 0.005; u < 1; u += 0.01) {
      const up = WALK.legs
        .map((_, leg) => leg)
        .filter((leg) => Math.abs(legAt(WALK, u * WALK.stride, leg)[3] ?? 0) > 1e-9);
      expect(up).toHaveLength(1);
      up.forEach((leg) => lifted.add(leg));
    }
    expect(lifted.size).toBe(4);
  });

  it('la jambe ne saute ni au lever ni au poser', () => {
    for (const u of [0.75, 1]) {
      const before = legAt(WALK, (u - 1e-6) * WALK.stride, 0);
      const after = legAt(WALK, (u + 1e-6) * WALK.stride, 0);
      before.forEach((value, i) => {
        expect(after[i]).toBeCloseTo(value, 4);
      });
    }
  });

  it('le trot du fiacre ne change pas d’un bit', () => {
    // La loi d'avant le réglage, telle qu'elle était écrite.
    const half = CAB_GAIT.stride / 4;
    for (let d = 0; d < 6; d += 0.037)
      for (const trot of [0, 0.4, 1])
        CAB_GAIT.legs.forEach((leg, i) => {
          const turns = d / CAB_GAIT.stride + leg.phase;
          const u = turns - Math.floor(turns);
          const t = (u - 0.5) * 2;
          const hip =
            u < 0.5
              ? Math.atan2(half * (1 - 4 * u), CAB_GAIT.hip) * trot
              : Math.atan2(half, CAB_GAIT.hip) * (2 * t * t * (3 - 2 * t) - 1) * trot;
          const knee = u < 0.5 ? 0 : -CAB_GAIT.fold * Math.sin(Math.PI * t) * trot;
          expect(legAt(CAB_GAIT, d, i, trot)).toEqual([
            Math.cos(hip),
            Math.sin(hip),
            Math.cos(knee),
            Math.sin(knee),
          ]);
        });
  });
});
