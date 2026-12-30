// Les ombres de poissons à l'écran (`FishShadows`): celles que l'hôte fait mordre, là où il les fait
// mordre, en un seul appel de dessin, dans l'eau d'un coin de pêche et nulle part ailleurs.
import { type InstancedMesh, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { FishingSpot } from '../../src/donnees/schemas/peche';
import { fishOutline, FishShadows } from '../../src/rendu/lieu/ombres-de-poissons';
import { FISH_SHADOWS } from '../../src/rendu/lieu/reglages-poissons';
import { SIM_DT } from '../../src/simulation/noyau/constantes';
import { fishingView } from '../../src/simulation/peche/lecture';
import { gameContent, newSim } from '../aides';
import { wait } from '../aides-l3';

const LEVEL = -0.3;
const FRAME = 1 / 60;

function river() {
  const content = gameContent();
  const sim = newSim(content);
  sim.world.minutes = 630;
  sim.world.common.weather = 'clear';
  wait(sim, SIM_DT);
  const place = content.places[sim.world.common.place];
  const spot: FishingSpot | undefined = place?.def.fishing?.[0];
  if (place === undefined || spot === undefined) throw new Error('aucun coin de pêche');
  const layer = new FishShadows(content, place, { uTime: { value: 0 } }, () => LEVEL);
  const { area } = spot;
  const stage = { x: area.x + area.w / 2, y: area.y + area.h / 2, radius: 14 };
  const run = (seconds: number, at: typeof stage | null = stage): void => {
    for (let t = 0; t < seconds - 1e-9; t += FRAME) layer.update(FRAME, sim.world, at);
  };
  return { sim, layer, stage, run };
}

/** Places des ombres dessinées (repère du lieu), et ce que chacune montre d'elle (0 à 1). */
function drawn(mesh: InstancedMesh): { x: number; y: number; z: number; shown: number }[] {
  const matrix = new Matrix4();
  const at = new Vector3();
  return Array.from({ length: mesh.visible ? mesh.count : 0 }, (_, i) => {
    mesh.getMatrixAt(i, matrix);
    at.setFromMatrixPosition(matrix);
    return { x: at.x, y: at.y, z: at.z, shown: mesh.geometry.getAttribute('aFish').getX(i) };
  });
}

describe('ombres de poissons à l’écran', () => {
  it('sont celles de l’hôte, à leur place, juste sur l’eau', () => {
    const { sim, layer, run } = river();
    run(FRAME);
    const { shadows } = fishingView(sim.content, sim.world, sim.world.tick * SIM_DT);
    const seen = drawn(layer.mesh);
    expect(shadows.length).toBeGreaterThan(0);
    expect(seen).toHaveLength(shadows.length);
    shadows.forEach((shadow, i) => {
      expect(seen[i]?.x).toBeCloseTo(shadow.x, 1);
      expect(seen[i]?.z).toBeCloseTo(shadow.y, 1);
      expect(seen[i]?.y).toBeCloseTo(LEVEL + FISH_SHADOWS.lift, 5);
      expect(seen[i]?.shown).toBe(1);
    });
  });

  it('nagent sans à-coup quand les pas de l’hôte arrivent par paquets', () => {
    const { sim, layer, stage } = river();
    layer.update(FRAME, sim.world, stage);
    let last = drawn(layer.mesh);
    let farthest = 0;
    for (let frame = 1; frame <= 240; frame++) {
      if (frame % 6 === 0) sim.world.tick += Math.round((6 * FRAME) / SIM_DT);
      layer.update(FRAME, sim.world, stage);
      const now = drawn(layer.mesh);
      now.forEach((at, i) => {
        farthest = Math.max(
          farthest,
          Math.hypot(at.x - (last[i]?.x ?? 0), at.z - (last[i]?.z ?? 0)),
        );
      });
      last = now;
    }
    // Un mètre et demi par seconde au plus: deux centimètres et demi par image.
    expect(farthest).toBeGreaterThan(0);
    expect(farthest).toBeLessThan(1.5 * FRAME);
  });

  it('s’enfonce quand un poisson s’en va, au lieu de disparaître d’un coup', () => {
    const { sim, layer, run } = river();
    run(FRAME);
    const before = layer.mesh.count;
    const fishing = sim.world.places[sim.world.common.place]?.fishing;
    const gone = fishingView(sim.content, sim.world, 0).shadows[0];
    if (fishing === undefined || gone === undefined) throw new Error('aucune ombre');
    fishing.taken.push(gone.id.slice(gone.spot.length + 1));
    run(FISH_SHADOWS.fadeSeconds / 2);
    expect(layer.mesh.count).toBe(before);
    expect(Math.min(...drawn(layer.mesh).map((s) => s.shown))).toBeLessThan(0.7);
    run(FISH_SHADOWS.fadeSeconds);
    expect(layer.mesh.count).toBe(before - 1);
  });

  it('ne coûte rien loin de l’eau ni dans une pièce', () => {
    const { layer, stage, run } = river();
    run(FRAME);
    expect(layer.mesh.visible).toBe(true);
    run(FRAME, { ...stage, x: stage.x + 60 });
    expect(layer.mesh.visible).toBe(false);
    run(FRAME);
    run(FRAME, null);
    expect(layer.mesh.visible).toBe(false);
  });

  it('se voient d’en haut: chaque triangle de la silhouette regarde le ciel', () => {
    const outline = fishOutline();
    const at = outline.getAttribute('position');
    const index = outline.index;
    if (index === null) throw new Error('silhouette sans index');
    const corner = (i: number): Vector3 => new Vector3().fromBufferAttribute(at, index.getX(i));
    for (let i = 0; i < index.count; i += 3) {
      const a = corner(i);
      const up = corner(i + 1)
        .sub(a)
        .cross(corner(i + 2).sub(a)).y;
      expect(up, `triangle ${String(i / 3)}`).toBeGreaterThan(0);
    }
  });

  it('tiennent à presque rien: un appel, moins de 300 triangles pour les ombres d’un coin plein', () => {
    const { layer } = river();
    const perFish = (layer.mesh.geometry.index?.count ?? 0) / 3;
    expect(perFish * FISH_SHADOWS.max).toBeLessThan(300);
  });
});
