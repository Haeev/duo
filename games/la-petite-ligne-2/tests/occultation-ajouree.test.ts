import { describe, expect, it } from 'vitest';
import { Occlusion, standingProfile } from '../src/rendu/occultation';

/** Un panneau debout mince, de (x0; z0) à (x1; z1), haut de 2 m: deux grands triangles. */
function panel(x0: number, z0: number, x1: number, z1: number): number[] {
  return [x0, 0, z0, x1, 0, z1, x1, 2, z1, x0, 0, z0, x1, 2, z1, x0, 2, z0];
}

describe('un portail ouvert ne s’efface que derrière ses vantaux', () => {
  // Passage de 4 m vers le sud; deux vantaux rabattus vers le nord, de part et d'autre.
  const points = [...panel(0, 0, 0, -2), ...panel(4, 0, 4, -2)];
  const gate = {
    id: 'portail',
    min: { x: 0, y: 0, z: -2 },
    max: { x: 4, y: 2, z: 0 },
    profile: standingProfile(points, 0.25, 0.25),
  };
  const hidden = (x: number, z: number): boolean => {
    const occlusion = new Occlusion();
    occlusion.add(gate);
    // Caméra au sud-ouest, à 35 degrés environ.
    occlusion.update(1, [{ x, y: 0, z }], { x: -0.58, y: 0.57, z: 0.58 });
    return occlusion.isHidden('portail');
  };

  it('plein quand on passe au milieu, effacé quand un vantail cache', () => {
    expect(hidden(2.5, 0.3)).toBe(false);
    expect(hidden(2.4, -1)).toBe(false);
    expect(hidden(0.6, -1.4)).toBe(true);
    expect(hidden(4.5, -1.2)).toBe(true);
  });

  it('ne laisse aucun trou au milieu d’un panneau fait de deux grands triangles', () => {
    for (let z = -2.4; z <= -0.9; z += 0.1) expect([z, hidden(0.5, z)]).toEqual([z, true]);
  });

  it('un volume vide ne cache rien', () => {
    expect(standingProfile([], 0.25, 0.25).columns).toBe(0);
  });
});
