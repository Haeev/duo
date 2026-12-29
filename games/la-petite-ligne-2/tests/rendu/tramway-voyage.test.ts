// Scène de voyage du tramway: tout se déduit du moment du tronçon et de l'heure du jeu, donc
// l'hôte et l'invité voient la même ville; deux tronçons se raccordent sans saut à l'arrêt.
import '../../src/rendu/tramway/emprunts';
import { readFileSync } from 'node:fs';
import { InstancedMesh, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { INK_INNER } from '../../src/rendu/encre/matiere';
import { RENDER_SETTINGS } from '../../src/rendu/reglages';
import { RideDecor, VARIANTS } from '../../src/rendu/tramway/voyage-decor';
import type { Shape } from '../../src/rendu/tramway/voyage-formes';
import { RIDE_SETTINGS } from '../../src/rendu/tramway/voyage-reglages';
import {
  type RideMoment,
  RideScene,
  SCENERY,
  type Scenery,
} from '../../src/rendu/tramway/voyage-scene';
import {
  cameraDepth,
  chunkAt,
  layerShare,
  legDistance,
  planRide,
  rideMotion,
  type StopLook,
  viewWidth,
  walkerShare,
} from '../../src/rendu/tramway/voyage-sequence';

const CONSIST = [
  { model: 'tram-city-motor', front: 3.3, back: 3.3 },
  { model: 'tram-city-trailer', front: 3.3, back: 3.3 },
];
const TO_CAMERA = { x: -0.1, y: 0.28, z: 0.95 };

function moment(change: Partial<RideMoment> = {}): RideMoment {
  return {
    leg: 'A/ceinture/2',
    scenery: ['rue', 'pont', 'quai'],
    progress: 0.4,
    seconds: 21,
    stopped: false,
    doorsOpen: false,
    stopName: 'Port',
    seed: 7,
    aboard: [true, true],
    ...change,
  };
}

function ride(): RideScene {
  return new RideScene(new MeshBasicMaterial(), true, null, CONSIST);
}

/** Tout ce qui se voit: maillage, géométrie (rang dans la scène), place et instances. */
function picture(scene: RideScene, reach = 25): string {
  const shown: string[] = [];
  scene.root.updateMatrixWorld(true);
  const round = (list: ArrayLike<number>): string =>
    Array.from(list, (n) => (Math.round(n * 1000) / 1000 + 0).toFixed(3)).join(',');
  scene.root.traverseVisible((child: Object3D) => {
    if (!(child instanceof Mesh)) return;
    const mesh = child as Mesh;
    const x = mesh.matrixWorld.elements[12];
    // Au-delà, les morceaux tenus d'avance sont hors de la vue (17 m de part et d'autre).
    if (Math.abs(x) > reach) return;
    const count = String(mesh.geometry.getAttribute('position').count);
    shown.push(`${count}@${round(mesh.matrixWorld.elements)}`);
    if (!(mesh instanceof InstancedMesh)) return;
    const places = Array.from(mesh.instanceMatrix.array);
    for (let i = 0; i < places.length; i += 16)
      if (Math.abs(places[i + 12] ?? 0) <= reach) shown.push(round(places.slice(i, i + 16)));
  });
  return shown.sort().join('\n');
}

describe('déroulé du tronçon', () => {
  it('démarre et freine doucement, sans jamais reculer', () => {
    for (const seconds of [15, 21, 25]) {
      const total = legDistance(seconds);
      expect(total % RIDE_SETTINGS.motion.distanceStep).toBe(0);
      const motion = { distance: 0, speed: 0 };
      let before = 0;
      let speed = 0;
      const steps = seconds * 60;
      for (let i = 0; i <= steps; i += 1) {
        rideMotion(i / steps, seconds, motion);
        expect(motion.distance).toBeGreaterThanOrEqual(before - 1e-9);
        // Vitesse et distance disent la même chose, et la vitesse ne saute pas.
        if (i > 0)
          expect((motion.distance - before) * 60).toBeCloseTo((motion.speed + speed) / 2, 1);
        expect(Math.abs(motion.speed - speed)).toBeLessThan(0.15);
        before = motion.distance;
        speed = motion.speed;
      }
      expect(before).toBeCloseTo(total, 6);
      expect(rideMotion(0, seconds, motion).speed).toBe(0);
      expect(rideMotion(1, seconds, motion).speed).toBe(0);
      const cruise = rideMotion(0.5, seconds, motion).speed;
      expect(cruise).toBeGreaterThan(8);
      expect(cruise).toBeLessThan(13.5);
    }
  });

  it('enchaîne tous ses décors dans l’ordre, entre deux arrêts semblables', () => {
    const cases: (readonly Scenery[])[] = [
      ['rue'],
      ['quai', 'pont'],
      ['tunnel', 'jardins', 'tour', 'rue'],
    ];
    for (const scenery of cases)
      for (const seconds of [15, 21, 25]) {
        const plan = planRide(moment({ scenery, seconds }));
        const free = plan.chunks.filter((chunk) => chunk.stop === null).map((c) => c.scenery);
        expect(free.filter((name, i) => name !== free[i - 1])).toEqual(scenery);
        for (const offset of [-1, 0, 1])
          expect(chunkAt(plan, plan.last + offset)).toEqual(chunkAt(plan, offset));
        // Les plans lointains font un nombre entier de périodes: eux aussi se raccordent.
        for (const layer of [RIDE_SETTINGS.mid, RIDE_SETTINGS.far]) {
          const turns =
            (plan.distance * layerShare(plan.distance, layer.period, layer.share)) / layer.period;
          expect(turns).toBeCloseTo(Math.round(turns), 9);
        }
      }
  });

  it('garde la rame à la même hauteur d’écran quand la vue s’élargit', () => {
    expect(RIDE_SETTINGS.camera.focusHeight).toBe(RENDER_SETTINGS.camera.focusHeight);
    const pitch = (RIDE_SETTINGS.camera.pitchDeg * Math.PI) / 180;
    const plan = planRide(moment({ scenery: ['tunnel', 'tour'] }));
    let last = viewWidth(plan, 0);
    for (let along = 0; along <= plan.distance; along += 0.25) {
      const width = viewWidth(plan, along);
      expect(Math.abs(width - last)).toBeLessThan(0.3);
      last = width;
      const height = width / RIDE_SETTINGS.camera.aspect;
      const screen =
        -RIDE_SETTINGS.camera.focusHeight * Math.cos(pitch) + cameraDepth(width) * Math.sin(pitch);
      expect(screen / height).toBeCloseTo(-RIDE_SETTINGS.camera.rail, 6);
    }
  });

  it('ne met aucun passant sur un ouvrage réservé au tramway', () => {
    const plan = planRide(moment({ scenery: ['rue', 'pont'] }));
    for (let along = 0; along <= plan.distance; along += 0.5) {
      const chunk = chunkAt(plan, Math.round(along / RIDE_SETTINGS.chunk.length));
      if (chunk.scenery === 'pont') expect(walkerShare(plan, along)).toBe(0);
    }
    expect(walkerShare(plan, 0)).toBe(1);
  });
});

describe('scène du tramway', () => {
  it('montre la même image à l’hôte et à l’invité, quel que soit le chemin suivi', () => {
    const host = ride();
    const guest = ride();
    for (let i = 0; i <= 40; i += 1)
      host.apply(moment({ progress: i / 100 }), 1 / 60, 700 + i / 10);
    guest.apply(moment(), 1 / 60, 704);
    expect(picture(host)).toBe(picture(guest));
    const cities = new Set(
      [1, 2, 3, 4, 5].map((seed) => {
        guest.apply(moment({ seed, scenery: ['rue'] }), 1 / 60, 704);
        return picture(guest);
      }),
    );
    expect(cities.size).toBeGreaterThan(1);
    host.dispose();
    guest.dispose();
  });

  it('passe d’un tronçon au suivant sans que la ville saute', () => {
    const scene = ride();
    const stop = { stopped: true, doorsOpen: false };
    const camera = { ...scene.apply(moment({ progress: 1, ...stop }), 0, 600).camera };
    const arrived = picture(scene);
    const next = moment({ leg: 'A/ceinture/3', scenery: ['jardins'], progress: 0, ...stop });
    expect(scene.apply(next, 0, 600).camera).toEqual(camera);
    expect(picture(scene)).toBe(arrived);
    scene.dispose();
  });

  it('dit qui est à bord, efface la coque devant eux et ouvre les portes à l’arrêt', () => {
    const scene = ride();
    const frame = scene.apply(moment({ aboard: [true, false] }), 1, 600);
    expect(frame.players.map((p) => p.visible)).toEqual([true, false]);
    for (const player of frame.players) {
      expect(Math.abs(player.y)).toBeLessThan(RIDE_SETTINGS.tram.halfWidth - 0.3);
      expect(player.speed).toBe(0);
    }
    const seen = (): number => {
      let faded = 0;
      scene.root.traverse((child) => {
        if (child instanceof Mesh && ((child as Mesh).material as { opacity: number }).opacity < 1)
          faded += 1;
      });
      return faded;
    };
    scene.fade(1, frame.players, TO_CAMERA);
    expect(seen()).toBeGreaterThan(0);
    // Personne à bord: la rame redevient pleine.
    scene.fade(1, scene.apply(moment({ aboard: [false, false] }), 0, 600).players, TO_CAMERA);
    expect(seen()).toBe(0);
    const shut = picture(scene);
    scene.apply(moment({ aboard: [false, false], stopped: true, doorsOpen: true }), 1, 600);
    expect(picture(scene)).not.toBe(shut);
    scene.dispose();
  });

  it('allume les lampes du tunnel en plein jour, et elles seules', () => {
    const scene = ride();
    const lit = (scenery: readonly Scenery[]): number => {
      scene.apply(moment({ scenery, progress: 0.5 }), 0, 720);
      let count = 0;
      scene.root.traverse((child) => {
        const inner = child.userData[INK_INNER] as { x: number } | undefined;
        if (inner?.x === 2) count += 1;
      });
      return count;
    };
    expect(lit(['rue'])).toBe(0);
    expect(scene.lamps.some((lamp) => lamp.always === true)).toBe(false);
    expect(lit(['tunnel'])).toBeGreaterThan(1);
    // Les deux caisses aussi; dehors, elles s'allument avec la rue.
    expect(scene.lamps.filter((lamp) => lamp.always === true)).toHaveLength(2);
    scene.dispose();
  });

  it('tient son budget, couvre toute la vue et se libère', () => {
    const scene = ride();
    expect(scene.triangles).toBeLessThan(60_000);
    for (const scenery of SCENERY)
      for (let i = 0; i <= 50; i += 1) {
        scene.apply(moment({ scenery: [scenery], progress: i / 50 }), 0, 1300);
        let calls = 0;
        const edges: number[] = [];
        scene.root.traverseVisible((child) => {
          if (!(child instanceof Mesh)) return;
          calls += 1;
          const mesh = child as Mesh;
          if (mesh.parent === scene.root && mesh.position.x !== 0 && mesh.geometry.index !== null) {
            const sphere = mesh.geometry.boundingSphere;
            if (sphere !== null && sphere.radius < 34 && sphere.radius > 14)
              edges.push(mesh.position.x);
          }
        });
        // Rame provisoire comprise; les morceaux hors champ sont ensuite écartés par la caméra.
        expect(calls).toBeLessThanOrEqual(29);
        // Les morceaux tenus vont toujours au-delà des deux bords de la vue la plus large.
        const half = RIDE_SETTINGS.chunk.length / 2;
        expect(Math.min(...edges) - half).toBeLessThan(-19.9);
        expect(Math.max(...edges) + half).toBeGreaterThan(19.9);
      }
    let freed = 0;
    const geometries = new Set<object>();
    scene.root.traverse((child) => {
      if (!(child instanceof Mesh) || geometries.has((child as Mesh).geometry)) return;
      geometries.add((child as Mesh).geometry);
      (child as Mesh).geometry.addEventListener('dispose', () => {
        freed += 1;
      });
    });
    scene.dispose();
    expect(freed).toBe(geometries.size);
    expect(scene.lamps).toHaveLength(0);
    expect(scene.root.parent).toBeNull();
  });
});

// ---- Les vraies fiches ---------------------------------------------------------------------

interface Leg {
  readonly minutes: number;
  readonly scenery: readonly Scenery[];
  readonly crosses?: true;
}
const sheet = (name: string): unknown =>
  JSON.parse(
    readFileSync(
      new URL(`../../donnees-src/lieux/hautefonte/tramway/${name}.json`, import.meta.url),
      'utf8',
    ),
  );
const stopLook = (id: string): StopLook => {
  const { name, scenery = 'rue' } = sheet(id) as { name: string; scenery?: Scenery };
  return { name, scenery };
};
/** Chaque tronçon des deux lignes, à la durée où il roule (arrêts en route déduits). */
function legs(): { name: string; moment: RideMoment }[] {
  return ['ceinture', 'rapide'].flatMap((id) => {
    const line = sheet(id) as {
      dwell: number;
      services: { calls: { stop: string; leg: Leg | null }[] }[];
    };
    return line.services.flatMap(({ calls }) =>
      calls.flatMap(({ stop, leg }, rank) => {
        const from = calls[rank - 1]?.stop;
        if (leg === null || from === undefined) return [];
        const minutes = leg.minutes - (rank === calls.length - 1 ? 0 : line.dwell);
        const known = (one: string): StopLook => stopLook(one);
        return [
          {
            name: `${id}, ${from} vers ${stop}`,
            moment: moment({
              leg: `${id}/${from}/${stop}`,
              scenery: leg.scenery,
              seconds: (minutes * 125) / 60,
              ends: [known(from), known(stop)],
              crosses: leg.crosses === true,
            }),
          },
        ];
      }),
    );
  });
}

/** Les triangles d'une forme, leurs coins en mètres (repère du morceau). */
function* triangles({ position, index }: Shape): Generator<[number, number, number][]> {
  for (let i = 0; i < index.length; i += 3)
    yield [0, 1, 2].map((k): [number, number, number] => {
      const at = (index[i + k] ?? 0) * 3;
      return [position[at] ?? 0, position[at + 1] ?? 0, position[at + 2] ?? 0];
    });
}
const span = (corners: readonly (readonly number[])[], axis: number): [number, number] => [
  Math.min(...corners.map((c) => c[axis] ?? 0)),
  Math.max(...corners.map((c) => c[axis] ?? 0)),
];
const STOPS = ['gare', 'port', 'arcades', 'hauteurs'] as const;

describe('la ville des vraies lignes', () => {
  it('chaque décor remplit l’écran au moins une fois, à chaque tronçon', () => {
    const all = legs();
    expect(all.length).toBeGreaterThanOrEqual(6);
    for (const { name, moment: leg } of all) {
      const plan = planRide(leg);
      const filled = new Set<Scenery>();
      for (let along = 0; along <= plan.distance; along += 0.25) {
        const half = viewWidth(plan, along) / 2;
        const seen = new Set<Scenery>();
        for (let x = along - half; x <= along + half; x += 0.5)
          seen.add(chunkAt(plan, Math.round(x / RIDE_SETTINGS.chunk.length)).scenery);
        if (seen.size === 1) for (const one of seen) filled.add(one);
      }
      for (const wanted of [...leg.scenery, ...(leg.ends ?? []).map((end) => end.scenery)])
        expect([...filled], `${name}: ${wanted}`).toContain(wanted);
    }
  });

  it('chaque arrêt a son quartier, et son nom sur ses plaques', () => {
    const looks = STOPS.map(stopLook);
    expect(new Set(looks.map((look) => look.scenery)).size).toBe(4);
    const decor = new RideDecor(RIDE_SETTINGS);
    const size = (look: StopLook, name: string): number =>
      decor.stop(0, look.scenery, name).index.length;
    for (const look of looks) {
      // Une lettre de plus au nom: des traits de plus sur la plaque.
      expect(size(look, `${look.name}E`)).toBeGreaterThan(size(look, look.name));
      expect(size(look, look.name)).toBeGreaterThan(size(look, ''));
    }
  });

  it('les passants ont leur couloir: aucun meuble, aucun flâneur dedans', () => {
    const decor = new RideDecor(RIDE_SETTINGS);
    const floor = RIDE_SETTINGS.street.ground + RIDE_SETTINGS.street.kerb;
    const streets = SCENERY.filter(
      (name) => name !== 'pont' && name !== 'viaduc' && name !== 'tunnel',
    );
    const shapes: [string, Shape][] = [];
    for (const name of streets)
      for (let i = 0; i < VARIANTS[name]; i += 1)
        shapes.push([`${name} ${String(i)}`, decor.chunk(name, i)]);
    for (const name of streets)
      for (const side of [-1, 0, 1] as const)
        shapes.push([`arrêt ${name} ${String(side)}`, decor.stop(side, name, 'Essai')]);
    for (const [name, shape] of shapes)
      for (const corners of triangles(shape)) {
        const [low, high] = span(corners, 1);
        if (high < floor + 0.15 || low > floor + 1.85) continue;
        const [north, south] = span(corners, 2);
        for (const [from, to] of RIDE_SETTINGS.walkers.clear)
          if (south > from + 1e-3 && north < to - 1e-3)
            throw new Error(
              `${name}: ${JSON.stringify(corners.map((c) => c.map((n) => Math.round(n * 100) / 100)))}`,
            );
      }
    // Les files y tiennent, épaules comprises, et ne se touchent pas.
    const { lanes, clear } = RIDE_SETTINGS.walkers;
    for (const lane of lanes)
      expect(clear.some(([a, b]) => lane.z - 0.33 >= a && lane.z + 0.33 <= b)).toBe(true);
    for (const a of lanes)
      for (const b of lanes) if (a !== b) expect(Math.abs(a.z - b.z)).toBeGreaterThan(0.66);
  });

  it('à l’arrivée, ni l’abri ni un attelage ne passe devant les deux joueurs', () => {
    const decor = new RideDecor(RIDE_SETTINGS);
    const pitch = (RIDE_SETTINGS.camera.pitchDeg * Math.PI) / 180;
    const height = (y: number, z: number): number => y * Math.cos(pitch) - z * Math.sin(pitch);
    const [feet, head] = [height(0, 0.5), height(1.75, 0.5)];
    const shapes = STOPS.map(stopLook).flatMap(({ scenery, name }) =>
      ([-1, 0, 1] as const).map((side) => decor.stop(side, scenery, name)),
    );
    for (const shape of shapes) {
      // Largeur cachée des joueurs, par tranche de 25 cm le long de la voie.
      const hidden = new Set<number>();
      for (const corners of triangles(shape)) {
        if (span(corners, 2)[0] < RIDE_SETTINGS.tram.halfWidth) continue;
        const tops = corners.map(([, y, z]) => height(y, z));
        // On garde au moins les jambes: seul ce qui monte à la taille compte.
        if (Math.max(...tops) < feet + 0.75 || Math.min(...tops) > head) continue;
        const [west, east] = span(corners, 0);
        for (let x = Math.floor(west * 4); x <= Math.floor(east * 4); x += 1) hidden.add(x);
      }
      // Le poteau de l'arrêt (deux tranches au plus): un trait qui passe, pas un écran.
      expect(hidden.size).toBeLessThanOrEqual(2);
    }
  });

  it('la rue vit: on croise toujours quelqu’un, jamais sur un ouvrage', () => {
    for (const { name, moment: leg } of legs()) {
      const plan = planRide(leg);
      expect(plan.traffic.length, name).toBeGreaterThan(0);
      const { cruise } = RIDE_SETTINGS.motion;
      for (const mover of plan.traffic)
        for (let along = 0; along <= plan.distance; along += 0.5) {
          const x = (mover.at - along) * (1 - mover.pace / cruise);
          if (Math.abs(x) > viewWidth(plan, along) / 2 + 3) continue;
          const under = chunkAt(plan, Math.round((along + x) / RIDE_SETTINGS.chunk.length));
          const works = under.scenery === 'pont' || under.scenery === 'viaduc';
          if (mover.kind !== 'rame')
            expect(works || under.scenery === 'tunnel', `${name}: ${mover.kind}`).toBe(false);
        }
    }
    const met = legs().filter(({ moment: leg }) =>
      planRide(leg).traffic.some((mover) => mover.kind === 'rame'),
    );
    // La Ceinture tourne à sens unique: on ne croise une rame que là où passe aussi la Rapide.
    expect(met.map((leg) => leg.name)).toContain('ceinture, hauteurs vers gare');
    expect(met.some((leg) => leg.name.startsWith('rapide'))).toBe(true);
    expect(met.map((leg) => leg.name)).not.toContain('ceinture, gare vers port');
  });

  it('d’un tronçon au suivant, l’image de l’arrêt ne change pas, tour comprise', () => {
    const scene = ride();
    const stopped = { stopped: true, doorsOpen: false };
    const ring = legs().filter(({ name }) => name.startsWith('ceinture'));
    ring.forEach(({ moment: leg, name }, i) => {
      const next = ring[(i + 1) % ring.length]?.moment;
      if (next === undefined) return;
      scene.apply({ ...leg, progress: 1, ...stopped }, 0, 600);
      const arrived = picture(scene, 21);
      scene.apply({ ...next, progress: 0, ...stopped }, 0, 600);
      expect(picture(scene, 21) === arrived, name).toBe(true);
    });
    scene.dispose();
  });

  it('tient son budget sur chaque vrai tronçon, et rend la ville du précédent', () => {
    const scene = ride();
    for (let turn = 0; turn < 2; turn += 1)
      for (const { moment: leg, name } of legs())
        for (let i = 0; i <= 40; i += 1) {
          scene.apply({ ...leg, progress: i / 40 }, 0, 1300);
          expect(scene.triangles, name).toBeLessThan(60_000);
          let calls = 0;
          scene.root.traverseVisible((child) => {
            if (child instanceof Mesh) calls += 1;
          });
          expect(calls, name).toBeLessThanOrEqual(29);
        }
    scene.dispose();
  });

  it('à l’abri pendant le voyage: chaque caisse a son toit; sous la roche, rien ne tombe', () => {
    const scene = ride();
    const roofs = (): number[] => {
      const over: number[] = [];
      scene.shelter.traverseVisible((child) => {
        if (child instanceof Mesh) over.push((child as Mesh).position.y);
      });
      return over;
    };
    const open = scene.apply(moment({ scenery: ['rue'], progress: 0.5 }), 0, 600);
    const cars = scene.shelter.children.filter((roof) => roof.position.y < 5) as Mesh[];
    expect(cars).toHaveLength(2);
    for (const player of open.players)
      expect(
        cars.some((roof) => {
          roof.geometry.computeBoundingBox();
          const box = roof.geometry.boundingBox;
          return (
            box !== null &&
            Math.abs(player.x - roof.position.x) < box.max.x &&
            Math.abs(player.y) < box.max.z &&
            roof.position.y > 1.9
          );
        }),
      ).toBe(true);
    expect(roofs().filter((y) => y > 5)).toEqual([]);
    const before = scene.shelterRevision;
    scene.apply(moment({ scenery: ['tunnel'], progress: 0.5 }), 0, 600);
    expect(roofs().filter((y) => y > 5)).toHaveLength(1);
    expect(scene.shelterRevision).toBeGreaterThan(before);
    // La roche couvre le tunnel au mètre près, et la carte ne se redessine que si elle a bougé: rien
    // en plein tunnel, au plus une fois par mètre aux deux têtes.
    const leg = moment({ scenery: ['rue', 'tunnel', 'rue'], seconds: 21 });
    const plan = planRide(leg);
    let still = 0;
    let redrawn = 0;
    const frames = 21 * 60;
    for (let i = 0; i <= frames; i += 1) {
      const was = scene.shelterRevision;
      scene.apply({ ...leg, progress: i / frames }, 1 / 60, 600);
      if (scene.shelterRevision === was) still += 1;
      else redrawn += 1;
      const { distance } = rideMotion(i / frames, 21, { distance: 0, speed: 0 });
      const rock = scene.shelter.children.find((roof) => roof.position.y > 5);
      for (let x = -17; x <= 17; x += 0.5) {
        const under = (at: number): boolean =>
          chunkAt(plan, Math.round((distance + at) / 16)).scenery === 'tunnel';
        if (under(x - 0.6) !== under(x + 0.6)) continue;
        const covered = rock?.visible === true && Math.abs(x - rock.position.x) <= rock.scale.x / 2;
        expect(covered).toBe(under(x));
      }
    }
    expect(redrawn).toBeLessThan(140);
    expect(still).toBeGreaterThan(1000);
    scene.dispose();
  });
});
