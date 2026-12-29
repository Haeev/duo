// La ville du voyage en tramway, forme par forme: la tour domine, le pont peut tourner, les Hauteurs ont
// une vue, l'abri est du bon côté; et le coût de la scène, mesuré avec les vrais modèles.
import '../../src/rendu/tramway/emprunts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  BufferAttribute,
  Color,
  Group,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Scenery } from '../../src/donnees/schemas/tramway';
import { inkifyModel } from '../../src/rendu/encre/conversion';
import { KIND } from '../../src/rendu/encre/couches';
import { DecorModels } from '../../src/rendu/lieu/decors';
import { DECOR_MANIFEST, LATE_DECORS } from '../../src/rendu/lieu/decors-manifeste';
import { RideDecor } from '../../src/rendu/tramway/voyage-decor';
import type { Shape } from '../../src/rendu/tramway/voyage-formes';
import { RIDE_SETTINGS } from '../../src/rendu/tramway/voyage-reglages';
import {
  avenueX,
  distantTowerFrom,
  driftOf,
  planRide,
  rideMotion,
  viewWidth,
} from '../../src/rendu/tramway/voyage-sequence';
import { type RideMoment, RideScene, solder } from '../../src/rendu/tramway/voyage-scene';

type Point = readonly [number, number, number];
const S = RIDE_SETTINGS;
const decor = new RideDecor(S);
const PITCH = (S.camera.pitchDeg * Math.PI) / 180;
/** Hauteur à l'image (m) d'un point: la vue est orthographique. */
const onScreen = (y: number, z: number): number => y * Math.cos(PITCH) - z * Math.sin(PITCH);
const WALK = S.street.ground + S.street.kerb;

function points(shape: Shape, tint?: string): Point[] {
  const out: Point[] = [];
  const want = tint === undefined ? null : new Color(tint);
  const { position: p, color: c } = shape;
  for (let i = 0; i < p.length; i += 3) {
    if (want !== null) {
      const off = Math.hypot(
        (c[i] ?? 0) - want.r,
        (c[i + 1] ?? 0) - want.g,
        (c[i + 2] ?? 0) - want.b,
      );
      if (off > 1e-4) continue;
    }
    out.push([p[i] ?? 0, p[i + 1] ?? 0, p[i + 2] ?? 0]);
  }
  return out;
}
const top = (list: readonly Point[]): number => Math.max(...list.map(([, y]) => y));

/** Les vrais tronçons, à la durée où ils roulent. */
interface Sheet {
  readonly dwell: number;
  readonly services: readonly {
    readonly calls: readonly {
      readonly stop: string;
      readonly leg: {
        readonly minutes: number;
        readonly scenery: readonly Scenery[];
        readonly crosses?: true;
      } | null;
    }[];
  }[];
}
const sheet = (name: string): unknown =>
  JSON.parse(
    readFileSync(
      new URL(`../../donnees-src/lieux/hautefonte/tramway/${name}.json`, import.meta.url),
      'utf8',
    ),
  );
const LEGS = ['ceinture', 'rapide'].flatMap((id) => {
  const line = sheet(id) as Sheet;
  const look = (stop: string): { name: string; scenery: Scenery } => {
    const { name, scenery = 'rue' } = sheet(stop) as { name: string; scenery?: Scenery };
    return { name, scenery };
  };
  return line.services.flatMap(({ calls }) =>
    calls.flatMap(({ stop, leg }, rank) => {
      const from = calls[rank - 1]?.stop;
      if (leg === null || from === undefined) return [];
      const minutes = leg.minutes - (rank === calls.length - 1 ? 0 : line.dwell);
      const moment: RideMoment = {
        leg: `${id}/${from}/${stop}`,
        scenery: leg.scenery,
        progress: 0,
        seconds: (minutes * 125) / 60,
        stopped: false,
        doorsOpen: false,
        stopName: stop,
        ends: [look(from), look(stop)],
        crosses: leg.crosses === true,
        seed: 7,
        aboard: [true, true],
      };
      return [{ name: `${id}, ${from} vers ${stop}`, moment }];
    }),
  );
});
const legOf = (name: string): RideMoment => {
  const leg = LEGS.find((one) => one.name === name)?.moment;
  if (leg === undefined) throw new Error(name);
  return leg;
};

describe('la tour de l’Horloge vue du Port', () => {
  const { avenue } = S;
  const { scale, z, foot, dial } = avenue.tower;
  const tower = decor.distantTower();

  it('domine ses voisines: 1,7 fois la plus haute, souches comprises, à moins de 10 m', () => {
    const base = -2.35;
    const near = points(decor.midground()).filter(
      ([x, , depth]) =>
        x > avenue.from - 10 &&
        x < avenue.to + 10 &&
        (x < avenue.from || x > avenue.to) &&
        depth < S.street.farBank - 0.8,
    );
    const house = top(near) - base;
    expect(house).toBeGreaterThan(2);
    // Même angle, même facteur à l'image pour les deux: le rapport des hauteurs est celui de l'écran.
    expect((top(points(tower)) * scale) / house).toBeGreaterThan(1.7);
    // Elle tient dans le cadre des quais, sa flèche comprise.
    const frame = onScreen(0, 0) + (0.5 + S.camera.rail) * (S.widths.quai / S.camera.aspect);
    expect(onScreen(base + top(points(tower)) * scale, z)).toBeLessThan(frame);
  });

  it('son pied est caché par les arbres du square, d’un bord à l’autre', () => {
    const leaves = S.colors.leaf.flatMap((tint) => points(tower, tint));
    const plinth = onScreen(1.5, 1.5);
    for (let x = -1.5; x <= 1.5; x += 0.1) {
      const over = leaves.filter(([at]) => Math.abs(at - x) < 0.35);
      const high = Math.max(...over.map(([, y, depth]) => onScreen(y, depth)));
      expect(high, `à ${x.toFixed(1)} m`).toBeGreaterThan(plinth);
    }
    expect(foot).toBeGreaterThan(1.5);
  });

  it('l’heure s’y lit: un émail d’un seul morceau, sans trait, et assez grand', () => {
    for (const shape of [tower, decor.chunk('tour', 0)]) {
      const parts = new Set<number>();
      for (let i = 0; i < shape.ink.length; i += 4)
        if (shape.ink[i + 2] === KIND.flame && (shape.position[(i / 4) * 3 + 2] ?? 0) < 2)
          if (shape === tower || (shape.position[(i / 4) * 3 + 2] ?? 0) < -10)
            parts.add(shape.ink[i + 3] ?? 0);
      expect(parts.size).toBe(1);
    }
    // Sur l'écran de référence (1536 points), 60 points de large au moins.
    const wide = 2 * 0.58 * dial.scale * scale;
    expect((wide * 1536) / S.widths.quai).toBeGreaterThan(60);
  });

  it('ne paraît jamais dans l’image, et l’on n’arrive jamais à une tour déjà dépassée', () => {
    for (const { name, moment } of LEGS) {
      const plan = planRide(moment);
      const drift = driftOf(plan, S.mid);
      const from = distantTowerFrom(plan, drift);
      let seen = 0;
      for (let d = 0; d <= plan.distance; d += 0.5) {
        const x = Math.abs(avenueX(d, drift));
        if (d >= from && x < 14) seen += 1;
        if (d >= from && d - 0.5 < from && d > 0)
          expect(x, `${name}, à ${String(d)} m`).toBeGreaterThan(viewWidth(plan, d) / 2 + 1.5);
        // Jamais les deux à la fois; et vers la Gare, la seule tour est celle où l'on arrive.
        if (plan.tower !== null && d >= from) expect(d - plan.tower).toBeGreaterThan(20);
      }
      if (name.endsWith('vers gare')) expect(seen, name).toBe(0);
      // Douze mètres et non vingt: elle est plus près du centre de l'arrêt (TC02, elle ne passe plus
      // derrière puis devant la rame), donc son avenue entre dans l'image plus tard.
      if (name === 'ceinture, gare vers port') expect(seen).toBeGreaterThan(12);
    }
  });
});

describe('la métropole au fond', () => {
  const homes = decor.midground();

  it('l’autre rive est haute: plus de la moitié dépasse quatre niveaux, hors de l’avenue', () => {
    const { period } = S.mid;
    const base = -2.35;
    const tops = Array.from({ length: period }, (_, x) =>
      top(
        points(homes).filter(
          ([at, , z]) => at > x - 2.5 && at < x + 3.5 && z < S.street.farBank - 0.8,
        ),
      ),
    );
    const tall = tops.filter((y) => y - base > 0.25 + 4 * 1.02).length / period;
    expect(tall).toBeGreaterThan(0.65);
  });

  it('chaque arrêt a son fond, et le même des deux côtés de l’arrêt', () => {
    for (const layer of [S.mid, S.far]) {
      const places = [layer.at.tour, layer.at.quai, layer.at.arcades, layer.at.jardins];
      for (const a of places)
        for (const b of places)
          if (a !== b) expect(Math.abs(a - b)).toBeGreaterThanOrEqual(layer.period / 8);
      expect(new Set(places).size).toBe(4);
      for (const { name, moment } of LEGS) {
        const plan = planRide(moment);
        const { from, share } = driftOf(plan, layer);
        const end = (from + plan.distance * share) % layer.period;
        const at = layer.at as Readonly<Partial<Record<Scenery, number>>>;
        expect(end, name).toBeCloseTo(at[plan.after.scenery] ?? layer.at.rue, 6);
        // Un plan lointain reste lointain: jamais plus de la moitié de la vitesse de la rue.
        expect(share, name).toBeLessThanOrEqual(0.51);
        expect(share, name).toBeGreaterThan(0);
      }
    }
  });

  it('la nuit, l’horizon a des fenêtres qui s’allument', () => {
    const { ink, position } = decor.skyline();
    let lit = 0;
    for (let i = 0; i < ink.length; i += 16) if (ink[i + 2] === KIND.window) lit += 1;
    expect(lit).toBeGreaterThan(60);
    expect(position.length).toBeGreaterThan(0);
  });

  it('l’avenue mène quelque part: ses arbres ont un tronc, une maison la ferme', () => {
    const { from, to } = S.avenue;
    const inside = (tint: string): Point[] =>
      points(homes, tint).filter(
        ([x, , z]) => x > from && x < to && z < S.street.farBank - 1.5 && z > -34,
      );
    const trunks = inside(S.colors.trunk);
    expect(trunks.length).toBeGreaterThan(0);
    // Le tronc entre dans la boule: aucun jour entre les deux.
    const leaves = S.colors.leaf.flatMap(inside);
    expect(top(trunks)).toBeGreaterThan(Math.min(...leaves.map(([, y]) => y)));
    const closing = points(homes).filter(
      ([x, y, z]) => x > from && x < to && z < S.street.farBank - 5.5 && y > -1,
    );
    expect(closing.length).toBeGreaterThan(10);
  });
});

describe('le pont tournant', () => {
  it('sa rive et son pivot d’abord, puis la volée: 22 m entre le pivot et son bout', () => {
    const plan = planRide(legOf('ceinture, gare vers port'));
    const span = plan.chunks.filter((c) => c.scenery === 'tournant').map((c) => c.variant);
    expect(span).toEqual([2, 0, 1]);
  });

  it('peut tourner: pile contre la rive, cabine à terre et hors du cercle, une jambe de chaque côté', () => {
    const bank = decor.chunk('tournant', 2);
    // La couronne de la pile: la forme ronde sous le tablier.
    const pivot = { x: 5, z: -1.55 };
    const edge = 1.9;
    const crown = points(bank, S.colors.trim).filter(([, y]) => y < S.street.ground - 1);
    expect(crown.length).toBeGreaterThan(10);
    const west = Math.min(...crown.map(([x]) => x));
    expect(Math.abs(west - edge)).toBeLessThan(0.4);
    for (const [x, , z] of crown) expect(Math.hypot(x - pivot.x, z - pivot.z)).toBeLessThan(3.4);
    const far = (list: readonly Point[]): number =>
      Math.max(...list.map(([x, , z]) => Math.hypot(x - pivot.x, z - pivot.z)));
    // La culasse balaie ce rayon; la volée, elle, part vers l'eau.
    const tail = far(
      points(bank, S.colors.trussDark).filter(([, y]) => y > S.street.ground + 0.05),
    );
    const cabin = points(bank, S.colors.cabin);
    expect(cabin.length).toBeGreaterThan(0);
    for (const [x, , z] of cabin) {
      expect(x).toBeLessThan(edge);
      expect(Math.hypot(x - pivot.x, z - pivot.z)).toBeGreaterThan(tail + 1);
    }
    const legs = points(bank, S.colors.ironLight).filter(
      ([x, y]) => y > S.street.ground + 6 && Math.abs(x - pivot.x) < 0.3,
    );
    expect(Math.min(...legs.map(([, , z]) => z))).toBeLessThan(-4.9);
    expect(Math.max(...legs.map(([, , z]) => z))).toBeGreaterThan(1.75);
  });
});

describe('la rive du pont tournant', () => {
  it('au premier plan, jamais plus de cinq mètres sans rien à voir, et rien devant les joueurs', () => {
    const bank = decor.chunk('tournant', 2);
    const things = points(bank).filter(
      ([x, y, z]) => z > 3 && z < 15.5 && x < 1.9 && y > S.street.ground + 0.1,
    );
    for (let x = -7.5; x <= 1.5; x += 0.5)
      for (let z = 6; z <= 14.5; z += 0.5) {
        const near = Math.min(...things.map(([a, , b]) => Math.hypot(a - x, b - z)));
        expect(near, `(${String(x)}, ${String(z)})`).toBeLessThan(5);
      }
    for (const [, y, z] of things) expect(onScreen(y, z)).toBeLessThan(onScreen(0.75, 0.5));
  });
});

describe('les Hauteurs', () => {
  it('la ville est en contrebas: tous ses toits sous la terrasse, trois mètres d’image et plus', () => {
    const terrace = WALK + S.valley.terrace;
    const town = decor.valleyTown();
    expect(top(points(town))).toBeLessThan(terrace);
    const rail = onScreen(terrace + 0.84, S.valley.edge);
    const roofs = Math.max(...points(town).map(([, y, z]) => onScreen(y, z)));
    expect(roofs - rail).toBeGreaterThan(3);
    // Des fenêtres au-dessus de la balustrade, à chaque rang: pas des panneaux.
    const panes = [...S.colors.glass, ...S.colors.dark].flatMap((tint) => points(town, tint));
    for (let row = 1; row < S.valley.rows; row += 1) {
      const z = S.valley.z - row * S.valley.step;
      const seen = panes.filter(([, y, at]) => Math.abs(at - z) < 0.1 && onScreen(y, at) > rail);
      expect(seen.length, `rang ${String(row)}`).toBeGreaterThan(80);
    }
  });

  it('on ne la voit que de là', () => {
    const scene = new RideScene(new MeshStandardMaterial(), true, null, CONSIST);
    const count = decor.valleyTown().position.length / 3;
    const shown = (moment: RideMoment, progress: number): boolean => {
      scene.apply({ ...moment, progress }, 0, 600);
      let found = false;
      scene.root.traverseVisible((o) => {
        if (o instanceof Mesh && (o as Mesh).geometry.getAttribute('position').count === count)
          found = true;
      });
      return found;
    };
    expect(shown(legOf('ceinture, arcades vers hauteurs'), 1)).toBe(true);
    expect(shown(legOf('ceinture, hauteurs vers gare'), 0)).toBe(true);
    expect(shown(legOf('ceinture, hauteurs vers gare'), 1)).toBe(false);
    expect(shown(legOf('ceinture, gare vers port'), 1)).toBe(false);
    scene.dispose();
  });
});

describe('les arrêts', () => {
  const STOPS = ['tour', 'quai', 'arcades', 'jardins'] as const;

  it('l’abri est du côté où l’on monte, au sud de la rame', () => {
    for (const scenery of STOPS) {
      const roof = points(decor.stop(-1, scenery, 'Ici'), S.colors.ironLight).filter(
        ([x, y]) => Math.abs(y - (WALK + 3.41)) < 0.1 && Math.abs(x - 4.6) < 2.1,
      );
      expect(roof.length, scenery).toBeGreaterThan(0);
      for (const [, , z] of roof) expect(z, scenery).toBeGreaterThan(S.tram.halfWidth);
    }
  });

  it('à chacun ses voyageurs et son premier plan, et aucune bicyclette sur la chaussée', () => {
    const south = (scenery: Scenery, side: -1 | 0 | 1, from: number, to: number): string =>
      points(decor.stop(side, scenery, 'Ici'))
        .filter(([, y, z]) => y > S.street.ground + 0.25 && z > from && z < to)
        .map((p) => p.map((n) => n.toFixed(2)).join())
        .join(' ');
    for (const [side, from, to] of [
      [0, 2.5, 3.62],
      [1, 5.05, 9.5],
      [-1, 5.7, 9.5],
    ] as const) {
      const all = STOPS.map((scenery) => south(scenery, side, from, to));
      expect(new Set(all).size, `morceau ${String(side)}`).toBe(STOPS.length);
    }
    // Le cadre rouge de la bicyclette: sur le trottoir, à un seul arrêt.
    const withBike = STOPS.filter((scenery) => {
      const red = points(decor.stop(1, scenery, 'Ici'), S.colors.awning[0]).filter(
        ([, y, z]) => z > 5 && y < WALK + 1.2,
      );
      for (const [, , z] of red) expect(z).toBeLessThan(S.street.southWalk);
      return red.length > 0;
    });
    expect(withBike).toEqual(['arcades']);
  });

  it('la Gare a son hall, accolé à l’ouest de la tour, et sa borne de fonte', () => {
    const { tower, chunk } = S;
    const panes = points(decor.stop(-1, 'tour', 'Gare'), S.colors.glass[1]).filter(
      ([, y]) => y > WALK + 6,
    );
    expect(panes.length).toBeGreaterThan(0);
    const wall = points(decor.stop(-1, 'tour', 'Gare'), S.colors.stone[0]);
    const east = Math.max(...wall.map(([x]) => x)) - chunk.length;
    expect(east).toBeCloseTo(tower.x - tower.half, 6);
    // La borne: sa tête de laiton à hauteur d'épaule, sa cuvette pleine, à l'est de la tour.
    const stop = decor.stop(0, 'tour', 'Gare');
    const brass = points(stop, S.colors.brass).filter(([x, y]) => x > 4 && x < 5.2 && y < WALK + 2);
    expect(top(brass)).toBeGreaterThan(WALK + 1.5);
    // La cuvette, et toujours pas de grand bassin.
    const bowl = points(stop, S.colors.waterLight);
    expect(bowl.length).toBeGreaterThan(5);
    expect(bowl.length).toBeLessThan(60);
  });

  it('la place de la Gare est fermée à l’échelle des gens: la ville miniature ne s’y voit pas', () => {
    const top0 = onScreen(0, 0) + (0.5 + S.camera.rail) * (S.widths.tour / S.camera.aspect);
    for (const side of [0, 1] as const) {
      const shape = decor.stop(side, 'tour', 'Gare');
      const walls = points(shape).filter(([, , z]) => Math.abs(z - S.square.z) < 0.01);
      const east = side === 0 ? S.tower.x + S.tower.half : -8;
      for (let x = east + 0.5; x < 8; x += 0.5) {
        // Une façade d'un seul tenant, du pavé au-delà du haut de l'image.
        const over = walls.filter(([at]) => Math.abs(at - x) < 4);
        expect(Math.min(...over.map(([, y]) => y))).toBeLessThan(WALK + 0.01);
        expect(onScreen(top(over), S.square.z), `morceau ${String(side)}`).toBeGreaterThan(top0);
      }
      const doors = points(shape, S.colors.trim).filter(
        ([, , z]) => Math.abs(z - S.square.z - 0.16) < 1e-3,
      );
      // Une porte de boutique y est plus haute qu'un passant (1,79 m).
      expect(top(doors) - WALK).toBeGreaterThan(2);
    }
  });

  it('on voit la lanterne des réverbères: à côté du mât, pas derrière', () => {
    const lamps = points(decor.chunk('rue', 0), S.colors.lamp).filter(([, y]) => y > 2 && y < 4);
    expect(lamps.length).toBeGreaterThan(0);
    // À gauche du mât: la potence du fil part à droite à l'image.
    for (const [x] of lamps) expect(x).toBeLessThan(-0.2);
  });

  it('la bicyclette est contre une borne', () => {
    const red = points(decor.stop(1, 'arcades', 'Ici'), S.colors.awning[0]).filter(
      ([, y, z]) => z > 5 && y < WALK + 1.2,
    );
    const hub = Math.min(...red.map(([x]) => x));
    expect(Math.abs(hub - 0.36 - -6)).toBeLessThan(0.15);
  });
});

describe('ce qui passe devant les joueurs entre deux arrêts', () => {
  it('le portail du tunnel et la jambe du portique: un battement de cils', () => {
    const [feet, head] = [onScreen(0, 0.5), onScreen(1.75, 0.5)];
    for (const [name, shape] of [
      ['portail', decor.portal()],
      ['rive du pont', decor.chunk('tournant', 2)],
    ] as const) {
      const { position: p, index } = shape;
      // Par colonne de 5 cm: combien des dix hauteurs de la silhouette sont couvertes.
      const covered = new Map<number, Set<number>>();
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => {
          const at = (index[i + k] ?? 0) * 3;
          return [p[at] ?? 0, onScreen(p[at + 1] ?? 0, p[at + 2] ?? 0), p[at + 2] ?? 0] as const;
        });
        if (a === undefined || b === undefined || c === undefined) continue;
        if (Math.min(a[2], b[2], c[2]) < S.tram.halfWidth) continue;
        const side = (u: Point, w: Point, x: number, y: number): number =>
          (w[0] - u[0]) * (y - u[1]) - (w[1] - u[1]) * (x - u[0]);
        for (
          let column = Math.floor(Math.min(a[0], b[0], c[0]) * 20);
          column <= Math.ceil(Math.max(a[0], b[0], c[0]) * 20);
          column += 1
        )
          for (let k = 0; k < 10; k += 1) {
            const [x, y] = [column / 20, feet + ((k + 0.5) / 10) * (head - feet)];
            const signs = [side(a, b, x, y), side(b, c, x, y), side(c, a, x, y)];
            if (!signs.every((n) => n >= 0) && !signs.every((n) => n <= 0)) continue;
            const heights = covered.get(column) ?? new Set();
            covered.set(column, heights.add(k));
          }
      }
      // Un hauban ne cache personne: ce qui couvre la moitié d'une silhouette compte.
      const hidden = new Set([...covered].filter(([, k]) => k.size >= 5).map(([column]) => column));
      expect(hidden.size, name).toBeGreaterThan(0);
      let run = 0;
      let longest = 0;
      for (let x = -400; x <= 400; x += 1) {
        run = hidden.has(x) ? run + 1 : 0;
        longest = Math.max(longest, run / 20);
      }
      // À l'allure de croisière, moins de deux dixièmes de seconde.
      expect(longest / S.motion.cruise, name).toBeLessThan(0.2);
    }
  });
});

// ---- Avec les modèles livrés ----------------------------------------------------------------

const CONSIST = [
  { model: 'tram-city-motor', front: 3.3, back: 3.3 },
  { model: 'tram-city-trailer', front: 3.3, back: 3.3 },
];

describe('la scène avec les vrais modèles', () => {
  let models: DecorModels;
  beforeAll(async () => {
    const files = fileURLToPath(new URL('../../assets/commun/decors/', import.meta.url));
    const loader = new GLTFLoader();
    models = new DecorModels(DECOR_MANIFEST, (file) => {
      const buffer = readFileSync(files + file);
      return loader.parseAsync(
        buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
        '',
      );
    });
    await models.ready;
    await models.need(LATE_DECORS);
  }, 60_000);
  const real = (): RideScene =>
    new RideScene(new MeshStandardMaterial({ vertexColors: true }), true, models, CONSIST);
  const drawn = (root: Object3D): Mesh[] => {
    const out: Mesh[] = [];
    root.traverseVisible((o) => {
      if (o instanceof Mesh) out.push(o as Mesh);
    });
    return out;
  };

  it('tient le même plafond d’appels, voile compris, en route comme à l’arrêt', () => {
    const scene = real();
    let worst = { calls: 0, at: '' };
    let heavy = 0;
    for (const { name, moment } of LEGS)
      for (let i = 0; i <= 60; i += 1) {
        const stopped = i === 60 || i === 0;
        const frame = scene.apply(
          { ...moment, progress: i / 60, stopped, doorsOpen: stopped },
          1,
          1300,
        );
        scene.fade(1, frame.players, { x: -0.1, y: 0.28, z: 0.95 });
        const calls = drawn(scene.root).length;
        if (calls > worst.calls) worst = { calls, at: `${name} à ${String(i)}/60` };
        expect(scene.triangles).toBeLessThan(60_000);
        heavy = Math.max(heavy, scene.triangles);
      }
    process.stdout.write(
      `voyage, vrais modèles: ${String(worst.calls)} appels (${worst.at}), ${String(heavy)} triangles\n`,
    );
    expect(worst.calls, worst.at).toBeLessThanOrEqual(29);
    scene.dispose();
  });

  it('la rame croisée est celle de la Compagnie, d’un seul maillage, portes fermées', () => {
    const scene = real();
    const moment = legOf('ceinture, hauteurs vers gare');
    let met = 0;
    for (let i = 0; i <= 400; i += 1) {
      scene.apply({ ...moment, progress: i / 400 }, 0, 600);
      const { distance } = rideMotion(i / 400, moment.seconds, { distance: 0, speed: 0 });
      const other = scene.root.children.find(
        (o) => o.type === 'Group' && o.visible && o.position.z === S.street.secondTrack,
      );
      if (other === undefined) continue;
      met += 1;
      expect(distance).toBeGreaterThan(0);
      const [whole, ...rest] = drawn(other);
      expect(rest).toEqual([]);
      // Les deux caisses livrées, pas la rame provisoire (bien plus simple).
      expect((whole?.geometry.index?.count ?? 0) / 3).toBeGreaterThan(2300);
      if (whole === undefined) continue;
      // Des voyageurs derrière les vitres, du côté que l'on voit.
      whole.updateWorldMatrix(true, false);
      const { position, color } = whole.geometry.attributes;
      const skins = S.colors.skin.map((hex) => new Color(hex));
      const heads = new Set<number>();
      const at = new Vector3();
      for (let k = 0; k < (color?.count ?? 0); k += 1) {
        const [r, g, b] = [0, 1, 2].map((n) => color?.getComponent(k, n) ?? 0);
        if (
          !skins.some(
            (one) => Math.hypot(one.r - (r ?? 0), one.g - (g ?? 0), one.b - (b ?? 0)) < 1e-3,
          )
        )
          continue;
        at.set(position?.getX(k) ?? 0, position?.getY(k) ?? 0, position?.getZ(k) ?? 0);
        whole.localToWorld(at);
        expect(at.z - S.street.secondTrack).toBeCloseTo(S.tram.pane, 1);
        heads.add(Math.round(at.x - whole.getWorldPosition(new Vector3()).x));
      }
      expect(heads.size).toBeGreaterThanOrEqual(6);
    }
    expect(met).toBeGreaterThan(10);
    scene.dispose();
  });

  it('soudée, la caisse garde chaque coin du modèle livré, sa teinte et son encre', () => {
    const body = models.instantiate('tram-city-motor', 'essai-soudure');
    if (body === null) throw new Error('modèle absent');
    const holder = new Group();
    holder.add(inkifyModel(body, new MeshStandardMaterial(), { glass: true }));
    const whole = solder(holder, new MeshStandardMaterial())?.geometry;
    holder.updateMatrixWorld(true);
    let at = 0;
    const [corner, got] = [new Vector3(), new Vector3()];
    for (const part of drawn(holder)) {
      const { count } = part.geometry.getAttribute('position');
      for (let i = 0; i < count; i += 1) {
        corner.fromBufferAttribute(part.geometry.getAttribute('position'), i);
        got.fromBufferAttribute(
          whole?.getAttribute('position') ?? new BufferAttribute(new Float32Array(3), 3),
          at + i,
        );
        expect(got.distanceTo(corner.applyMatrix4(part.matrixWorld))).toBeLessThan(1e-4);
        // L'encre dit aussi ce qui est du métal et ce qui est du feuillage: refaite, la caisse ondule.
        for (const name of ['color', 'aInk'])
          for (let k = 0; k < 3; k += 1)
            expect(whole?.getAttribute(name).getComponent(at + i, k), `${part.name}, ${name}`).toBe(
              part.geometry.getAttribute(name).getComponent(i, k),
            );
      }
      at += count;
    }
    expect(whole?.getAttribute('position').count).toBe(at);
  });

  it('à l’arrêt, les portes du modèle s’ouvrent; en route, la caisse est d’une pièce', () => {
    const scene = real();
    const moment = legOf('ceinture, gare vers port');
    const names = (stopped: boolean): string[] => {
      scene.apply({ ...moment, progress: stopped ? 1 : 0.5, stopped, doorsOpen: stopped }, 2, 600);
      return drawn(scene.root).map((o) => o.name);
    };
    expect(names(false).filter((name) => name === 'caisse-soudee')).toHaveLength(2);
    expect(names(false)).not.toContain('portes-droite');
    const open = names(true);
    expect(open.filter((name) => name === 'portes-droite')).toHaveLength(2);
    expect(open).not.toContain('caisse-soudee');
    // La girouette se lit dans les deux cas.
    expect(open).toContain('girouette-a');
    expect(names(false)).toContain('girouette-a');
    scene.dispose();
  });
});
