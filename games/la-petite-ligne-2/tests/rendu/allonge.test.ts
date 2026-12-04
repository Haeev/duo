// Pose couchée d'un dormeur (brique `sleep`): elle vient de la fiche du meuble, pas du moteur.
import { describe, expect, it } from 'vitest';
import { type LyingPose, lyingOn, lyingPose } from '../../src/rendu/personnages/allonge';
import { gameContent, newSim } from '../aides';
import { contentWith, NORTH, put, send } from '../aides-noyau';

const FALLBACK = { height: 0.9, pillowInset: 0.35 };
const HEAD = 1.58;

function poseOf(sim: ReturnType<typeof newSim>, index: 0 | 1): LyingPose | null {
  const place = sim.world.places[sim.world.common.place];
  if (place === undefined) throw new Error('lieu absent');
  const out = { x: 0, y: 0, facing: 0, height: 0 };
  return lyingPose(sim.content, sim.world, place, index, HEAD, FALLBACK, out);
}

describe('pose couchée', () => {
  it('couche les deux dormeurs du lit double de la gare côte à côte, tête sur l’oreiller', () => {
    const content = gameContent();
    const bed = content.props['lit-double'];
    const lie = bed?.bricks.find((b) => b.brick === 'sleep');
    if (lie?.brick !== 'sleep' || lie.lie === undefined)
      throw new Error('pose absente de la fiche');
    expect(bed?.model).toBe('bed-double');
    const sim = newSim(content);
    // Le lit de la gare: 2 x 2 m au milieu de (17,5; 14), façade au sud.
    expect(poseOf(sim, 0)).toBeNull();
    put(sim, 0, 17, 15.6, NORTH);
    put(sim, 1, 18, 15.6, NORTH);
    send(sim, 0, { type: 'use_brick', target: 'lit-double-de-gare', brick: 'sleep' });
    send(sim, 1, { type: 'use_brick', target: 'lit-double-de-gare', brick: 'sleep' });
    const a = poseOf(sim, 0);
    const b = poseOf(sim, 1);
    if (a === null || b === null) throw new Error('les deux devraient être couchés');
    // Pieds vers la façade (sud), donc tête au nord, sur l'oreiller à 0,7 m du milieu.
    expect(a.facing).toBeCloseTo(Math.PI / 2);
    expect(a.y - HEAD).toBeCloseTo(14 - lie.lie.pillow);
    // Pieds dans le lit (bord du pied à 15 m), dos sur le couchage, places à l'écart de la fiche.
    expect(a.y).toBeLessThan(15);
    expect(a.height).toBe(lie.lie.height);
    expect(b.x - a.x).toBeCloseTo(lie.lie.spacing);
    expect((a.x + b.x) / 2).toBeCloseTo(17.5);
  });

  it('suit la fiche d’un meuble factice tourné, sans rien changer au moteur', () => {
    const content = contentWith(
      [
        {
          id: 'hamac-essai',
          size: { w: 1, h: 2 },
          bricks: [
            {
              brick: 'sleep',
              places: 1,
              wakeAt: 80,
              lie: { height: 1.1, pillow: 0.8, spacing: 0 },
            },
          ],
        },
      ],
      [{ id: 'hamac', type: 'hamac-essai', x: 30, y: 20, rotation: 1 }],
    );
    const sim = newSim(content);
    put(sim, 0, 31.6, 20, Math.PI);
    send(sim, 0, { type: 'use_brick', target: 'hamac', brick: 'sleep' });
    const pose = poseOf(sim, 0);
    if (pose === null) throw new Error('couché attendu');
    // Façade à l'est: pieds à l'est, tête à l'ouest sur l'oreiller.
    expect(pose.facing).toBeCloseTo(0);
    expect(pose.x - HEAD).toBeCloseTo(30 - 0.8);
    expect(pose.y).toBeCloseTo(20);
    expect(pose.height).toBe(1.1);
  });
});

describe('pose couchée: lit double factice sous ses quatre rotations', () => {
  // Deux places de 0,72 m d'écart, oreiller à 0,7 m du milieu, comme la fiche `lit-double`.
  const lie = { height: 0.52, pillow: 0.7, spacing: 0.72 };
  const content = contentWith(
    [
      {
        id: 'lit-a-deux-essai',
        size: { w: 2, h: 2 },
        bricks: [{ brick: 'sleep', places: 2, wakeAt: 100, lie }],
      },
    ],
    [0, 1, 2, 3].map((rotation) => ({
      id: `lit-essai-${String(rotation)}`,
      type: 'lit-a-deux-essai',
      x: 16 + rotation * 4,
      y: 26,
      rotation,
    })),
  );

  it.each([0, 1, 2, 3])(
    'rotation %i: chaque dormeur dans sa moitié du matelas, dans l’axe, tête côté tête de lit',
    (rotation) => {
      const sim = newSim(content);
      const place = sim.world.places[sim.world.common.place];
      if (place === undefined) throw new Error('lieu absent');
      const cx = 16 + rotation * 4;
      const cy = 26;
      // Façade (pieds) du meuble: 0 au sud, 1 à l'est, 2 au nord, 3 à l'ouest.
      const fx = rotation === 1 ? 1 : rotation === 3 ? -1 : 0;
      const fy = rotation === 0 ? 1 : rotation === 2 ? -1 : 0;
      const sides: number[] = [];
      for (const seat of [0, 1]) {
        const out = { x: 0, y: 0, facing: 0, height: 0 };
        // Les habitants passent par `lyingOn` sans `places` (celles de la brique), comme en jeu.
        const pose = lyingOn(
          content,
          sim.world,
          place,
          `lit-essai-${String(rotation)}`,
          seat,
          HEAD,
          FALLBACK,
          out,
        );
        if (pose === null) throw new Error('couché attendu');
        // Dans l'axe du lit: les pieds regardent la façade.
        expect(Math.cos(pose.facing)).toBeCloseTo(fx);
        expect(Math.sin(pose.facing)).toBeCloseTo(fy);
        const head = { x: pose.x - fx * HEAD, y: pose.y - fy * HEAD };
        // Tête et pieds dans l'emprise de 2 x 2 m; la tête au milieu de l'oreiller, côté dos.
        for (const p of [head, pose]) {
          expect(Math.abs(p.x - cx)).toBeLessThanOrEqual(1);
          expect(Math.abs(p.y - cy)).toBeLessThanOrEqual(1);
        }
        expect((head.x - cx) * fx + (head.y - cy) * fy).toBeCloseTo(-lie.pillow);
        // Écart en travers de l'axe: une moitié chacun, à une demi-place du milieu.
        const across = (pose.x - cx) * fy - (pose.y - cy) * fx;
        expect(Math.abs(across)).toBeCloseTo(lie.spacing / 2);
        sides.push(Math.sign(across));
      }
      expect(sides[0]).not.toBe(sides[1]);
    },
  );
});
