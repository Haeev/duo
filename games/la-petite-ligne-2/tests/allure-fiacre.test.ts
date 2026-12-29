// L'allure du fiacre (`rendu/circulation/allure.ts`): roues et jambes posées sur le modèle livré.
import { describe, expect, it } from 'vitest';
import { CAB_GAIT, gaitParts, gaitRig, poseGait, writeGait } from '../src/rendu/circulation/allure';

/** Un sommet par morceau: caisse, dessus d'une roue, pied avant gauche. */
const REST = {
  positions: new Float32Array([0, 1.7, -1.5, 0.74, 1.12, -1.85, -0.15, 0, 1.45]),
  normals: new Float32Array([0, 1, 0, 0, 1, 0, 0, -1, 0]),
};

function posed(distance: number, trot = 1): Float32Array {
  const out = REST.positions.slice();
  const rig = gaitRig(REST.positions, CAB_GAIT);
  writeGait(REST, rig, distance, trot, out, REST.normals.slice());
  return out;
}

describe('allure du fiacre', () => {
  it('reconnaît la caisse, la roue et la jambe à leur place dans le modèle', () => {
    expect([...gaitParts(REST.positions, CAB_GAIT)]).toEqual([0, 2, 5]);
  });

  it('la roue roule sans glisser: un tour par circonférence, le dessus part en avant', () => {
    const turn = 2 * Math.PI * 0.56;
    expect(posed(turn)[4]).toBeCloseTo(1.12, 4);
    expect(posed(turn / 4)[5]).toBeCloseTo(-1.85 + 0.56, 4);
  });

  it('le pied posé recule d’autant que le fiacre avance: il ne glisse pas', () => {
    // Pied au sol pendant la première moitié de la foulée; sa place sur la route ne bouge pas.
    const rig = gaitRig(REST.positions, CAB_GAIT);
    const ground = [0.1, 0.4, 0.8].map((d) => {
      poseGait(rig, d, 1);
      const [cos = 1, sin = 0] = rig.legs;
      return d + (CAB_GAIT.hip * sin) / cos;
    });
    for (const place of ground) expect(place).toBeCloseTo(ground[0] ?? Number.NaN, 4);
  });

  it('à l’arrêt, les jambes sont droites', () => {
    const still = posed(0.7, 0);
    expect(still[6]).toBeCloseTo(-0.15, 5);
    expect(still[7]).toBeCloseTo(0, 5);
    expect(still[8]).toBeCloseTo(1.45, 5);
  });
});
