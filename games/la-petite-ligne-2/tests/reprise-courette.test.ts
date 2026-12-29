// Personne ne reste enfermé (KP01, 2026-12-28): une partie enregistrée dans l'ancien tunnel à ciel
// ouvert (0.24.0) se réveille là d'où l'on marche jusqu'au quai, et aucune zone d'Aubrune n'est
// close sur un joueur que le déblocage croirait libre.
import { describe, expect, it, vi } from 'vitest';
import type { Sim } from '../src/simulation/noyau/pas';
import { freeGround, freePlayer } from '../src/simulation/noyau/deblocage';
import { bodyCollides, isBlockedCell } from '../src/simulation/noyau/grille';
import { currentBlockers } from '../src/simulation/noyau/obstacles';
import { createSim } from '../src/simulation/noyau/pas';
import { closedDoorSet } from '../src/simulation/lieux/chemins';
import { interiorAt } from '../src/simulation/lieux/portes';
import { DECOR_MANIFEST } from '../src/rendu/lieu/decors-manifeste';
import { conditionalObjects, isObjectPresent } from '../src/simulation/lieux/presents';
import type * as Grille from '../src/simulation/noyau/grille';
import { newSim } from './aides';
import { contentWith } from './aides-l3';
import { send } from './aides-noyau';

/** Départs de chaque parcours de la grille (`reachableCells`), comptés sans rien y changer. */
const departs = vi.hoisted((): [number, number][] => []);
vi.mock('../src/simulation/noyau/grille', async (original) => {
  const grille = await original<typeof Grille>();
  return {
    ...grille,
    reachableCells: (...args: Parameters<typeof Grille.reachableCells>) => {
      departs.push([args[1], args[2]]);
      return grille.reachableCells(...args);
    },
  };
});

const CONTENT = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});
const PLACE = CONTENT.places.aubrune;
if (PLACE === undefined) throw new Error('Aubrune absente');
const { map } = PLACE;
const W = map.width;
const QUAI = map.points[PLACE.def.station.arrival] ?? { x: 0, y: 0 };
const VERROUS = Object.keys(map.locks ?? {});
const AVANT_LA_SCENE = VERROUS.filter((id) => id !== 'v10');

function partie(ouverts: readonly string[]): Sim {
  const sim = newSim(CONTENT);
  if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
  for (const id of ouverts)
    sim.world.progress.memory[`aubrune.verrou.${id}`] = { v: true, by: 'duo', day: 1 };
  return sim;
}

/**
 * Cases d'où l'on marche jusqu'au quai, par les seules portes qui s'ouvrent: une marche de proche
 * en proche écrite à part du code qu'elle juge.
 */
function versLeQuai(sim: Sim): Set<number> {
  const b = currentBlockers(sim.content, sim.world);
  if (b === null || PLACE === undefined) throw new Error('obstacles absents');
  const closes = closedDoorSet(sim, PLACE, '');
  const portes = Object.entries(map.doors ?? {});
  const seen = new Set<number>();
  const pile = [Math.floor(QUAI.y) * W + Math.floor(QUAI.x)];
  for (let i = pile.pop(); i !== undefined; i = pile.pop()) {
    if (seen.has(i)) continue;
    seen.add(i);
    const [x, y] = [i % W, Math.floor(i / W)];
    const ici = [
      [x, y],
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as const;
    for (const [cx, cy] of ici) {
      if (!isBlockedCell(b, cx, cy)) pile.push(cy * W + cx);
      // Une porte mène ici depuis sa jumelle, si la jumelle s'ouvre.
      for (const [, porte] of portes) {
        const jumelle = map.doors?.[porte.to];
        if (Math.floor(porte.x) !== cx || Math.floor(porte.y) !== cy) continue;
        if (jumelle === undefined || closes.has(porte.to)) continue;
        const [jx, jy] = [Math.floor(jumelle.x), Math.floor(jumelle.y)];
        for (const [dx, dy] of [
          [0, 0],
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const)
          if (!isBlockedCell(b, jx + dx, jy + dy)) pile.push((jy + dy) * W + jx + dx);
      }
    }
  }
  return seen;
}
const caseDe = (sim: Sim): number => {
  const { x, y } = sim.world.players[0].body;
  return Math.floor(y) * W + Math.floor(x);
};
const poser = (sim: Sim, x: number, y: number): void => {
  sim.world.players[0].body = { x, y, facing: 0, speed: 0 };
};

describe('reprise d’une partie enregistrée dans l’ancien tunnel', () => {
  for (const [nom, ouverts] of [
    ['V10 fermé', AVANT_LA_SCENE],
    ['V10 ouvert', VERROUS],
  ] as const)
    it(`${nom}: on se réveille là d’où l’on marche jusqu’au quai`, () => {
      const bons = versLeQuai(partie(ouverts));
      for (let y = 17.5; y < 42; y += 4)
        for (const x of [360.5, 364.5, 367.5]) {
          const avant = partie(ouverts);
          poser(avant, x, y);
          const sim = createSim(CONTENT, avant.world);
          expect(bons.has(caseDe(sim)), `(${String(x)}; ${String(y)})`).toBe(true);
        }
    });

  // Aucun fichier d'essai 0.24.0 n'est enregistré dans le tunnel: les places sont celles de sa carte.
  it('KV01: au fond de l’ancien tunnel, on se réveille dans la galerie, près de sa place', () => {
    for (const ouverts of [AVANT_LA_SCENE, VERROUS])
      for (const [x, y, point] of [
        [363.5, 36, 'tu1'],
        [364, 30.5, 'tu2'],
        [364, 18, 'tu3'],
      ] as const) {
        const avant = partie(ouverts);
        poser(avant, x, y);
        // L'autre joueur longe la paroi est, à la même hauteur (KX01).
        avant.world.players[1].body = { x: 367.6, y, facing: 0, speed: 0 };
        for (const { body } of createSim(CONTENT, avant.world).world.players) {
          expect(interiorAt(PLACE, body.x, body.y), point).toBe('tunnel');
          const but = map.points[point] ?? QUAI;
          expect(Math.hypot(body.x - but.x, body.y - but.y), point).toBeLessThan(5);
        }
      }
  });

  it('KW01: V10 fermé, qui était dans la branche ouest rejoint l’autre dans la galerie', () => {
    const avant = partie(AVANT_LA_SCENE);
    poser(avant, 358.5, 30.5);
    avant.world.players[1].body = { x: 364, y: 30.5, facing: 0, speed: 0 };
    const [a, b] = createSim(CONTENT, avant.world).world.players;
    expect([a, b].map(({ body }) => interiorAt(PLACE, body.x, body.y))).toEqual([
      'tunnel',
      'tunnel',
    ]);
  });

  it('KX06: ce qui était posé au sol suit dans la galerie, le reste ne bouge pas', () => {
    const avant = partie(AVANT_LA_SCENE);
    const place = avant.world.places.aubrune;
    if (place === undefined) throw new Error('état d’Aubrune absent');
    const stack = { item: 'bois', count: 3 };
    place.ground.push({ id: 901, stack, x: 364, y: 18 }, { id: 902, stack, ...QUAI });
    const [pris, libre] = createSim(CONTENT, avant.world).world.places.aubrune?.ground ?? [];
    expect(pris === undefined ? null : interiorAt(PLACE, pris.x, pris.y)).toBe('tunnel');
    expect(libre).toMatchObject({ x: QUAI.x, y: QUAI.y });
  });

  it('KY06: un seul parcours de la carte pour tous les objets au sol, aucun si rien n’est à ramener', () => {
    /** Parcours partis du quai pendant la remise en place de `n` objets posés en x. */
    const parcours = (n: number, x: number): number => {
      const avant = partie(AVANT_LA_SCENE);
      const place = avant.world.places.aubrune;
      if (place === undefined) throw new Error('état d’Aubrune absent');
      for (let i = 0; i < n; i++)
        place.ground.push({ id: 900 + i, stack: { item: 'bois', count: 1 }, x, y: 14 + i / 4 });
      departs.length = 0;
      freeGround(avant.content, avant.world);
      return departs.filter(([dx, dy]) => dx === QUAI.x && dy === QUAI.y).length;
    };
    expect([parcours(0, 364), parcours(80, QUAI.x)]).toEqual([0, 0]);
    expect([parcours(1, 364), parcours(80, 364)]).toEqual([1, 1]);
  });

  it('grille de la Compagnie fermée, on ne reparaît pas dans la galerie close', () => {
    const sim = partie(AVANT_LA_SCENE.filter((id) => id !== 'v8'));
    poser(sim, 364, 30.5);
    freePlayer(sim.content, sim.world, 0);
    expect(versLeQuai(sim).has(caseDe(sim))).toBe(true);
  });

  it('« me débloquer » sort de la courette close, et refuse à qui peut marcher', () => {
    const sim = partie(AVANT_LA_SCENE);
    poser(sim, 358.5, 31.5);
    expect(send(sim, 0, { type: 'unstick' })).toContainEqual({ type: 'unstuck', player: 0 });
    expect(versLeQuai(sim).has(caseDe(sim))).toBe(true);
    const libre = partie(VERROUS);
    poser(libre, 358.5, 31.5);
    expect(send(libre, 0, { type: 'unstick' })).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'not-stuck' }),
    );
  });
});

it('KU02: V10 levé, un corps passe par la baie de l’édicule, jamais à travers un jambage', () => {
  const b = currentBlockers(CONTENT, partie(VERROUS).world);
  if (b === null) throw new Error('obstacles absents');
  const { radius } = CONTENT.settings.movement;
  const pris = (y: number): boolean =>
    [356.1, 356.5, 356.9].some((x) => bodyCollides(b, x, y, radius));
  expect([29.4, 30.5, 31.6].map(pris)).toEqual([true, false, true]);
  // Contre l'édicule, devant comme derrière: on se tient là, et la pierre ne sort pas de sa case.
  for (const x of [355.7, 357.3])
    for (const y of [29.4, 30.5, 31.6]) expect(bodyCollides(b, x, y, radius)).toBe(false);
  for (const model of ['stair-door-chained', 'stair-door-chained-open'])
    expect(DECOR_MANIFEST.models[model]?.size.d, model).toBeLessThanOrEqual(1.1);
});

it('KW02: la niche montre la barre en travers avant V10, la barre tirée après, jamais les deux', () => {
  const niches = (ouverts: readonly string[]): string[] => {
    const { world } = partie(ouverts);
    return [...conditionalObjects(PLACE)]
      .filter(
        (o) => o.id.startsWith('tunnel-niche') && isObjectPresent({ world, content: CONTENT }, o),
      )
      .map((o) => o.id);
  };
  expect(niches(AVANT_LA_SCENE)).toEqual(['tunnel-niche-2']);
  expect(niches(VERROUS)).toEqual(['tunnel-niche-2-ouverte']);
});

describe('balayage: aucune zone close que le déblocage croirait libre', () => {
  // Verrous levés à l'entrée de chaque acte, puis avant et après la scène de la cachette.
  const ACTE_2 = ['v1', 'v2', 'v2b', 'v11'];
  for (const [nom, ouverts] of [
    ['actes 1 et 2 à leur entrée', []],
    ['acte 3 à son entrée', ACTE_2],
    ['cachette, V10 fermé', AVANT_LA_SCENE],
    ['tout ouvert', VERROUS],
  ] as const)
    it(nom, () => {
      const sim = partie(ouverts);
      const bons = versLeQuai(sim);
      const b = currentBlockers(sim.content, sim.world);
      if (b === null) throw new Error('obstacles absents');
      // Une case par zone close suffit: toutes ses cases ont le même sort.
      const vues = new Set<number>();
      const fautes: string[] = [];
      for (let i = 0; i < W * map.height; i++) {
        const [x, y] = [i % W, Math.floor(i / W)];
        if (bons.has(i) || vues.has(i) || isBlockedCell(b, x, y)) continue;
        const pile = [i];
        for (let j = pile.pop(); j !== undefined; j = pile.pop()) {
          if (vues.has(j)) continue;
          vues.add(j);
          for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const) {
            const [cx, cy] = [(j % W) + dx, Math.floor(j / W) + dy];
            if (!isBlockedCell(b, cx, cy)) pile.push(cy * W + cx);
          }
        }
        poser(sim, x + 0.5, y + 0.5);
        if (!freePlayer(sim.content, sim.world, 0) || !bons.has(caseDe(sim)))
          fautes.push(`(${String(x)}; ${String(y)})`);
      }
      expect(fautes).toEqual([]);
    });
});
