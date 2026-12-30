// Le muret d'une rampe en biais (Combe-Veilleuse) se dessine sur un fil, pas sur ses cases: on s'y
// arrête là où on le voit. Un trait de la carte, comme la lisse d'un passage à niveau.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import { loadStoreys } from '../src/rendu/lieu/porte-etages';
import { TILE_SETTINGS } from '../src/rendu/lieu/reglages-tuiles';
import { createRelief, type Relief } from '../src/rendu/lieu/relief';
import { placeGroundField } from '../src/rendu/lieu/terrain-rendu';
import { VILLAGERS } from '../src/simulation/habitants/reglages';
import { idleInput } from '../src/simulation/noyau/entrees';
import type { Bar } from '../src/simulation/noyau/grille';
import { createPlaceState } from '../src/simulation/noyau/monde';
import { currentBlockers } from '../src/simulation/noyau/obstacles';
import { step } from '../src/simulation/noyau/pas';
import { createPredictor } from '../src/simulation/noyau/prediction';
import { newSim } from './aides';
import { buildCombe, COMBE } from './aides-combe';

const WALL = 'mur-aval-de-la-rampe';

describe('muret en biais', () => {
  let content: Content;
  let place: PlaceContent;
  let relief: Relief;
  beforeAll(async () => {
    ({ content, place } = await buildCombe());
    await loadStoreys();
    relief = createRelief(placeGroundField(place.map, TILE_SETTINGS), place.map);
  });

  /** Distance (m, jusqu'à 0,3) du point au muret tel qu'il est dessiné. */
  const toWall = (x: number, y: number): number => {
    const rows = place.map.altitude?.walls?.find((w) => w.id === WALL)?.rows ?? [];
    const road = relief.roads?.field;
    for (let d = 0; d < 0.3; d += 0.02)
      for (let k = 0; k < 24; k++) {
        const [px, py] = [
          x + d * Math.cos((k * Math.PI) / 12),
          y + d * Math.sin((k * Math.PI) / 12),
        ];
        road?.sample(px, py);
        const [cx, cy] = [Math.floor(px + (road?.sx ?? 0)), Math.floor(py + (road?.sy ?? 0))];
        if (rows.some(([x0, y0, n]) => cy === y0 && cx >= x0 && cx < x0 + n)) return d;
      }
    return 0.3;
  };

  const placed = (): ReturnType<typeof newSim> => {
    const sim = newSim(content);
    const { world } = sim;
    world.common.place = COMBE;
    world.places[COMBE] ??= createPlaceState(content, place);
    return sim;
  };

  it.each([
    ['en descendant', 1, [84, 175]],
    ['en montant', -1, [126, 181]],
  ] as const)('%s, on le longe sans y entrer, l’hôte comme l’invité', (_, way, [x0, y0]) => {
    const sim = placed();
    const { world } = sim;
    const predictor = createPredictor(content);
    world.players[0].body = { x: 100, y: 153, facing: 0, speed: 0 };
    world.players[1].body = { x: x0, y: y0, facing: 0, speed: 0 };
    const ghost = { ...world.players[1].body };
    let nearest = 0.3;
    // Le long de la rampe, en appuyant vers le muret.
    const angle = Math.atan2(6, 40) + (way === 1 ? 0.25 : Math.PI - 0.25);
    for (let k = 0; k < 1200; k++) {
      const input = { ...idleInput(k), moveX: Math.cos(angle), moveY: Math.sin(angle) };
      predictor.walk(world, 1, ghost, input);
      step(sim, [idleInput(k), input], []);
      const { body } = world.players[1];
      expect([ghost.x, ghost.y]).toEqual([body.x, body.y]);
      nearest = Math.min(nearest, toWall(body.x, body.y));
      if (Math.abs(body.x - x0) > 38) break;
    }
    expect(nearest).toBeGreaterThan(0.2);
    expect(Math.abs(world.players[1].body.x - x0)).toBeGreaterThan(38);
  });

  it('aucun trajet d’habitant ne passe à portée du trait, qu’ils ne lisent pas', () => {
    const { world } = placed();
    const bars: readonly Bar[] = currentBlockers(content, world)?.bars ?? [];
    expect(bars.length).toBeGreaterThan(0);
    const { nodes, edges } = place.map.graph ?? { nodes: {}, edges: [] };
    let least = Infinity;
    for (const edge of edges) {
      const [a, b] = [nodes[edge.a], nodes[edge.b]];
      if (a === undefined || b === undefined) throw new Error('arête sans bout');
      for (let t = 0; t <= 1; t += 0.01) {
        const [x, y] = [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
        for (const bar of bars) {
          const along = (x - bar.x) * bar.ax + (y - bar.y) * bar.ay;
          const over = Math.max(0, Math.abs(along) - bar.half);
          const across = (x - bar.x) * bar.nx + (y - bar.y) * bar.ny;
          least = Math.min(least, Math.hypot(over, across));
        }
      }
    }
    // L'écart d'un habitant qui se range, et son corps.
    expect(least).toBeGreaterThan(VILLAGERS.sidestep + content.settings.movement.radius);
  });

  it('un lieu sans rampe en biais n’a pas de trait', () => {
    const sim = newSim();
    expect(currentBlockers(sim.content, sim.world)?.bars).toEqual([]);
  });
});
