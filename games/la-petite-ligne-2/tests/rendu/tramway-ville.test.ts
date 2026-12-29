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
  distantTowerSpan,
  layerShare,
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
    const near = points(decor.midground(1)).filter(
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

  it('sur aucun tronçon elle ne s’allume ni ne s’éteint dans l’image', () => {
    for (const { name, moment } of LEGS) {
      const plan = planRide(moment);
      const share = layerShare(plan.distance, S.mid.period, S.mid.share);
      const { until, again } = distantTowerSpan(plan, share);
      const shown = (d: number): boolean => d <= until || d >= again;
      let seen = 0;
      for (let d = 0.5; d <= plan.distance; d += 0.5) {
        const x = Math.abs(avenueX(d, share));
        if (shown(d) && x < 14) seen += 1;
        if (shown(d) !== shown(d - 0.5))
          expect(x, `${name}, à ${String(d)} m`).toBeGreaterThan(viewWidth(plan, d) / 2 + 1.5);
        // Jamais les deux à la fois.
        if (plan.tower !== null && shown(d)) expect(Math.abs(plan.tower - d)).toBeGreaterThan(20);
      }
      if (name === 'ceinture, gare vers port') expect(seen).toBeGreaterThan(20);
    }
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

describe('les Hauteurs', () => {
  it('la ville est en contrebas: tous ses toits sous la terrasse, trois mètres d’image et plus', () => {
    const terrace = WALK + S.valley.terrace;
    const town = decor.valleyTown(1);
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
    const count = decor.valleyTown(2).position.length / 3;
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
    expect(points(decor.stop(0, 'tour', 'Gare'), S.colors.waterLight).length).toBeLessThan(60);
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
      }
    process.stdout.write(`voyage, vrais modèles: ${String(worst.calls)} appels (${worst.at})\n`);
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
