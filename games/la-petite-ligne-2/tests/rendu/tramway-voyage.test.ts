// Scène de voyage du tramway: tout se déduit du moment du tronçon et de l'heure du jeu, donc
// l'hôte et l'invité voient la même ville; deux tronçons se raccordent sans saut à l'arrêt.
import { InstancedMesh, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { INK_INNER } from '../../src/rendu/encre/matiere';
import { RENDER_SETTINGS } from '../../src/rendu/reglages';
import * as Town from '../../src/rendu/tramway/voyage-ville';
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
  return new RideScene(Town, new MeshBasicMaterial(), true, null, CONSIST);
}

/** Tout ce qui se voit: maillage, géométrie (rang dans la scène), place et instances. */
function picture(scene: RideScene): string {
  const shown: string[] = [];
  scene.root.updateMatrixWorld(true);
  const round = (list: ArrayLike<number>): string =>
    Array.from(list, (n) => (Math.round(n * 1000) / 1000 + 0).toFixed(3)).join(',');
  scene.root.traverseVisible((child: Object3D) => {
    if (!(child instanceof Mesh)) return;
    const mesh = child as Mesh;
    const x = mesh.matrixWorld.elements[12];
    // Au-delà, les morceaux tenus d'avance sont hors de la vue (17 m de part et d'autre).
    if (Math.abs(x) > 25) return;
    const count = String(mesh.geometry.getAttribute('position').count);
    shown.push(`${count}@${round(mesh.matrixWorld.elements)}`);
    if (mesh instanceof InstancedMesh) shown.push(round(mesh.instanceMatrix.array));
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
