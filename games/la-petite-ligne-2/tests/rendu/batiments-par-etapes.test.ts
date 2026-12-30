// La découpe d'un bâtiment livré s'étale comme le reste de sa tuile (JI04): une église entière ne se
// coupe pas d'une traite pendant que le jeu tourne. Mêmes règles que `etapes-tuiles.test.ts`: durées
// ramenées à la vitesse de la machine, meilleur temps de plusieurs passages.
import type { BufferGeometry } from 'three';
import { expect, it } from 'vitest';
import { spanSteps } from '../../src/rendu/lieu/etapes';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { trianglesOf } from '../../src/rendu/lieu/tri-exemplaires';
import { buildTile, type TileKit } from '../../src/rendu/lieu/tuile';
import { buildAubruneView } from './vue-aubrune';

it('aucune étape d’une tuile de bâtiments ne coupe un bâtiment d’une traite', async () => {
  const { tiled } = await buildAubruneView();
  const { kit } = tiled as unknown as { kit: TileKit };
  const heavy = [...(kit.models ?? [])]
    .flatMap(([tile, models]) => models.map((model) => ({ tile, model })))
    .sort((a, b) => trianglesOf(b.model.geometry) - trianglesOf(a.model.geometry))
    .slice(0, 3);
  expect(heavy).toHaveLength(3);
  for (const { tile, model } of heavy) {
    // Une géométrie neuve à chaque passage: elle n'est coupée que la première fois.
    const fresh = (geometry: BufferGeometry): BufferGeometry => {
      const copy = geometry.clone();
      const { index } = copy;
      if (index !== null) copy.setIndex([...index.array].slice(0, trianglesOf(geometry) * 3));
      copy.setDrawRange(0, Infinity);
      return copy;
    };
    const whole = [...spanSteps(fresh(model.geometry))].length;
    const steps = (geometry: BufferGeometry): number => {
      const only = { ...kit, models: new Map([[tile, [{ ...model, geometry }]]]) };
      let count = 0;
      for (const work = buildTile(only, tile); work.next().done !== true;) count += 1;
      return count;
    };
    const cut = fresh(model.geometry);
    // La première fois, toutes les pauses de la découpe; ensuite, elle est gardée.
    expect(steps(cut) - steps(cut), model.id).toBe(whole);
    expect(whole, model.id).toBeGreaterThan(1);
  }
  expect(TILE_SETTINGS.ring.buildMsPerFrame).toBeGreaterThan(0);
});
