// Budget par vue d'Aubrune (cahier des charges, `INK_SETTINGS.budget`; audit du 2026-12-28, C70 et
// C71): triangles et appels de dessin de la scène et de l'ombre du soleil, sans personnages, aux
// endroits les plus chargés de la carte. S'ajoute au budget par tuile (`budget-tuiles.test.ts`).
// Points calculés pour rien dehors (C27 et C67): la table et le sol des tuiles se dessinent après ce
// qui les cache. Un seul montage d'Aubrune pour tous (relecture JR11); le balayage de tous les points:
// `tests/longues/budget-points-de-vue.longue.ts`.
import {
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  Vector3,
} from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { SUN_LAYER } from '../../src/rendu/encre/ombres';
import {
  type Eye,
  type FusedPiece,
  trianglesOf,
  trimFused,
  trimSown,
  type PassSorter,
} from '../../src/rendu/lieu/tri-exemplaires';
import { gameContent } from '../aides';
import { DECOR_CALLS, DECOR_TARGET } from './plafonds';
import { HOT } from './points-charges';
import { type PlaceView, buildAubruneView } from './vue-aubrune';

/** Points de vue: x, y, largeur (m). Place, quai, bois serré, rivière, centre du bourg, voie. */
const VIEWS = [
  [204, 116, 14],
  [204, 102.5, 14],
  [60, 60, 14],
  [204, 129, 28],
  [259.5, 108, 28],
  [44, 97.5, 28],
] as const;

let aubrune: PlaceView;

beforeAll(async () => {
  aubrune = await buildAubruneView();
}, 20_000);

describe('budget par vue d’Aubrune', () => {
  for (const width of [14, 28])
    it(`tient la cible de triangles du décor, ombres comprises, en vue de ${String(width)} m`, () => {
      const over: string[] = [];
      for (const [name, x, y] of HOT)
        for (const minutes of [450, 720, 1080]) {
          aubrune.look(x, y, width, minutes);
          const { triangles } = aubrune.count();
          if (triangles > DECOR_TARGET)
            over.push(`${name} à ${String(minutes)}: ${String(triangles)}`);
        }
      expect(over).toEqual([]);
    });

  // Le joueur tourne la vue comme il veut, et s'arrête où il veut (JH03).
  it('tient la cible à tous les angles, et pendant que la caméra tourne', () => {
    const over: string[] = [];
    for (const [name, x, y, minutes] of [
      ['porte-ecole', 247.5, 106.5, 1080],
      ['tw5', 44, 97.5, 450],
    ] as const) {
      const turn = [...aubrune.spin(x, y, 28, minutes)].map((view) => view.triangles);
      expect(turn.length).toBeGreaterThan(90);
      const worst = Math.max(...turn);
      if (worst > DECOR_TARGET) over.push(`${name}: ${String(worst)}`);
    }
    expect(over).toEqual([]);
  });

  it('n’envoie d’un bâtiment que les morceaux vus: une église hors du cadre ne coûte rien', () => {
    aubrune.look(247.5, 106.5, 28, 450);
    const church = aubrune.tiled.root.getObjectByName('eglise') as Mesh | undefined;
    if (church === undefined) throw new Error('église absente');
    const { geometry } = church;
    const drawn = (): number => {
      (church.parent as PassSorter).update(aubrune.camera);
      return geometry.drawRange.count / 3;
    };
    expect(drawn()).toBe(0);
    aubrune.look(church.position.x, church.position.z, 28, 450);
    const whole = trianglesOf(geometry);
    expect(whole).toBeGreaterThan(10_000);
    expect(drawn()).toBeGreaterThan(whole * 0.5);
  });

  it('compte la même chose quel que soit le chemin suivi', () => {
    const measure = (x: number, y: number, minutes: number): number => {
      aubrune.look(x, y, 28, minutes);
      return aubrune.count().triangles;
    };
    const first = measure(208.5, 92, 450);
    measure(210, 93, 1080);
    measure(259.5, 108, 720);
    expect(measure(208.5, 92, 450)).toBe(first);
    measure(208.5, 92, 1080);
    expect(measure(208.5, 92, 450)).toBe(first);
  });

  it('n’écarte de la passe d’ombre que des volumes dont l’ombre tombe hors du cadre', () => {
    let dropped = 0;
    for (const [name, x, y] of HOT)
      for (const minutes of [420, 720, 1080, 1170]) {
        aubrune.look(x, y, 28, minutes);
        const found = aubrune.droppedShadows();
        expect(found.wrong, `${name} à ${String(minutes)}`).toEqual([]);
        dropped += found.dropped;
      }
    expect(dropped).toBeGreaterThan(100);
  });

  it('ne perd aucun point de l’image en écartant les exemplaires hors du champ', () => {
    for (const [, x, y] of HOT.slice(0, 8)) {
      aubrune.look(x, y, 28);
      const trimmed = aubrune.shaded().depth;
      aubrune.tiled.eye.camera = null;
      const whole = aubrune.shaded().depth;
      aubrune.tiled.eye.camera = aubrune.camera;
      expect(trimmed).toEqual(whole);
    }
  });
});

describe('appels de dessin par vue d’Aubrune', () => {
  it('laisse la place des habitants dans le budget, en vue de 28 m', () => {
    const nodes = gameContent().places.aubrune?.map.graph?.nodes ?? {};
    const over: string[] = [];
    for (const id of ['gr6', 'gr5', 'porte-cafe', 'bj', 'quai', 'quai-o', 'porte-eglise', 'pl']) {
      const node = nodes[id];
      if (node === undefined) throw new Error(`point absent: ${id}`);
      for (const minutes of [450, 720, 1080]) {
        aubrune.look(node.x, node.y, 28, minutes);
        const { calls } = aubrune.count();
        if (calls > DECOR_CALLS) over.push(`${id} à ${String(minutes)}: ${String(calls)}`);
      }
    }
    expect(over).toEqual([]);
  });
});

describe('ordre de dessin des sols', () => {
  it('ne calcule la table que là où aucune tuile ne la couvre', () => {
    for (const [x, y, width] of VIEWS) {
      aubrune.look(x, y, width);
      const table = aubrune.shaded().of((mesh) => mesh === aubrune.table);
      expect(table, `table en (${String(x)}, ${String(y)})`).toBeLessThan(0.01);
    }
  });

  it('ne calcule pas le sol sous les arbres d’un bois serré', () => {
    aubrune.look(60, 60, 14);
    const ground = aubrune.shaded().of((mesh) => mesh.name === 'sol');
    expect(ground).toBeLessThan(0.3);
  });

  it('tient le nombre d’écrans calculés, en moyenne des vues', () => {
    let sum = 0;
    for (const [x, y, width] of VIEWS) {
      aubrune.look(x, y, width);
      sum += aubrune.shaded().total;
    }
    expect(sum / VIEWS.length).toBeLessThan(1.7);
  });
});

describe('tri des exemplaires d’un maillage fusionné', () => {
  /** Un exemplaire tous les 2 m sur 60 m de côté: un triangle dressé de 1 à 7 m. */
  function field(eye: Eye, shift = 0): { mesh: Mesh; pieces: FusedPiece[] } {
    const pieces: FusedPiece[] = [];
    const positions: number[] = [];
    for (let i = 0; i < 900; i++) {
      const x = (i % 30) * 2 + shift;
      const z = Math.floor(i / 30) * 2;
      const height = 1 + ((i * 7) % 13) / 2;
      positions.push(x, 0, z, x + 1, 0, z, x, height, z + 0.5);
      const box = new Box3(new Vector3(x, 0, z), new Vector3(x + 1, height, z + 0.5));
      pieces.push({ start: i * 3, count: 3, box });
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setIndex(
      new BufferAttribute(
        Uint32Array.from({ length: 2700 }, (_, i) => i),
        1,
      ),
    );
    const mesh = new Mesh(geometry);
    trimFused(mesh, pieces, eye, { view: true, sun: true, others: true });
    return { mesh, pieces };
  }

  function camera(
    x: number,
    z: number,
    yaw: number,
    pitch: number,
    width: number,
  ): OrthographicCamera {
    const cam = new OrthographicCamera(-width / 2, width / 2, width / 4, -width / 4, 1, 400);
    aim(cam, x, z, yaw, pitch);
    return cam;
  }

  function aim(cam: OrthographicCamera, x: number, z: number, yaw: number, pitch: number): void {
    const flat = Math.cos(pitch);
    cam.position.set(
      x - Math.sin(yaw) * flat * 90,
      Math.sin(pitch) * 90,
      z + Math.cos(yaw) * flat * 90,
    );
    cam.lookAt(x, 0, z);
    cam.updateMatrixWorld();
  }

  function drawn(mesh: Mesh, cam: OrthographicCamera): Set<number> {
    (mesh.onBeforeRender as (...args: unknown[]) => void)(null, null, cam);
    const { start, count } = mesh.geometry.drawRange;
    const out = new Set<number>();
    for (let i = start; i < start + count; i += 3) out.add((mesh.geometry.index?.getX(i) ?? 0) / 3);
    return out;
  }

  const seen = (cam: OrthographicCamera, p: Vector3): boolean => {
    const at = p.clone().project(cam);
    return Math.abs(at.x) <= 1 && Math.abs(at.y) <= 1;
  };

  it('garde tout ce qui se voit et toute ombre visible, à chaque pas d’une vue qui bouge', () => {
    const eye: Eye = { camera: camera(30, 30, 0.8, 0.8, 20) };
    const { mesh, pieces } = field(eye);
    const cam = eye.camera;
    if (cam === null) throw new Error('caméra absente');
    const sun = camera(30, 30, 2, 0.5, 60);
    sun.layers.set(SUN_LAYER);
    let refreshed = 0;
    let last = -1;
    for (let step = 0; step < 240; step++) {
      // La vue avance, tourne et change de plongée; le soleil baisse.
      aim(cam, 20 + step * 0.09, 25 + step * 0.05, 0.8 + step * 0.01, 0.8 - step * 0.001);
      aim(sun, 30, 30, 2 + step * 0.004, 0.6 - step * 0.002);
      const toSun = new Vector3().setFromMatrixColumn(sun.matrixWorld, 2);
      const view = drawn(mesh, cam);
      const version = mesh.geometry.index?.version ?? 0;
      if (version !== last) refreshed += 1;
      const shadow = drawn(mesh, sun);
      last = mesh.geometry.index?.version ?? 0;
      pieces.forEach(({ box }, i) => {
        const tip = new Vector3(box.min.x, box.max.y, box.max.z);
        const foot = new Vector3(box.min.x, 0, box.min.z);
        if (seen(cam, tip) || seen(cam, foot)) expect(view.has(i)).toBe(true);
        for (let y = tip.y; y >= 0; y -= 0.5)
          if (seen(cam, tip.clone().addScaledVector(toSun, -(tip.y - y) / toSun.y)))
            expect(shadow.has(i)).toBe(true);
      });
      expect(view.size).toBeLessThan(pieces.length / 2);
    }
    // Le tri tient plusieurs images: il n'est pas refait à chacune.
    expect(refreshed).toBeLessThan(120);
  });

  it('n’en refait que quelques-uns par image en marchant, jamais tous', () => {
    const eye: Eye = { camera: camera(30, 30, 0.8, 0.8, 20) };
    const cam = eye.camera;
    if (cam === null) throw new Error('caméra absente');
    const meshes = Array.from({ length: 40 }, (_, i) => field(eye, i * 0.01).mesh);
    for (const mesh of meshes) drawn(mesh, cam);
    let worst = 0;
    let total = 0;
    // 20 m à 4 m/s, soixante images par seconde.
    for (let step = 0; step < 300; step++) {
      const before = meshes.map((mesh) => mesh.geometry.index?.version);
      aim(cam, 30 + (step * 4) / 60, 30, 0.8, 0.8);
      for (const mesh of meshes) (mesh.onBeforeRender as (...args: unknown[]) => void)(0, 0, cam);
      const redone = meshes.filter((mesh, i) => mesh.geometry.index?.version !== before[i]).length;
      worst = Math.max(worst, redone);
      total += redone;
    }
    expect(total).toBeGreaterThan(200);
    // Relevé du 2026-12-29: 7 au pire sur 40.
    expect(worst).toBeLessThanOrEqual(8);
  });

  it('en tournant la caméra, les tris s’étalent aussi, puis chaque marge se resserre (JE01)', () => {
    const eye: Eye = { camera: camera(30, 30, 0.8, 0.8, 20) };
    const cam = eye.camera;
    if (cam === null) throw new Error('caméra absente');
    const meshes = Array.from({ length: 40 }, (_, i) => field(eye, i * 0.01).mesh);
    for (const mesh of meshes) drawn(mesh, cam);
    const settled = meshes.map((mesh) => mesh.geometry.drawRange.count);
    const frame = (yaw: number): number => {
      const before = meshes.map((mesh) => mesh.geometry.index?.version);
      aim(cam, 30, 30, yaw, 0.8);
      for (const mesh of meshes) (mesh.onBeforeRender as (...args: unknown[]) => void)(0, 0, cam);
      return meshes.filter((mesh, i) => mesh.geometry.index?.version !== before[i]).length;
    };
    // Un tour complet à 90 degrés par seconde. La première sortie de marge, encore ordinaire, est
    // la plus groupée: elle se compte à part.
    const redone = Array.from({ length: 240 }, (_, i) => frame(0.8 + ((i + 1) * Math.PI) / 120));
    expect(Math.max(...redone.slice(0, 12))).toBeLessThanOrEqual(16);
    expect(Math.max(...redone.slice(12))).toBeLessThanOrEqual(10);
    let after = 0;
    for (let i = 0; i < 40; i++) after = Math.max(after, frame(0.8 + 2 * Math.PI));
    expect(after).toBeLessThanOrEqual(8);
    expect(meshes.map((mesh) => mesh.geometry.drawRange.count)).toEqual(settled);
  });

  it('refait le choix après un zoom avant, sur place', () => {
    const eye: Eye = { camera: camera(30, 30, 0.8, 0.8, 28) };
    const { mesh } = field(eye);
    const wide = eye.camera;
    if (wide === null) throw new Error('caméra absente');
    const large = drawn(mesh, wide).size;
    const close = camera(30, 30, 0.8, 0.7, 8);
    eye.camera = close;
    const kept = drawn(mesh, close).size;
    const fresh = field({ camera: close });
    expect(kept).toBe(drawn(fresh.mesh, close).size);
    expect(kept).toBeLessThan(large / 3);
    // Un zoom léger, lui, ne refait rien.
    const version = mesh.geometry.index?.version;
    eye.camera = camera(30, 30, 0.8, 0.7, 7.6);
    drawn(mesh, eye.camera);
    expect(mesh.geometry.index?.version).toBe(version);
  });

  it('laisse le maillage entier à une passe inconnue, et sans caméra de vue', () => {
    const eye: Eye = { camera: camera(30, 30, 0.8, 0.8, 20) };
    const { mesh, pieces } = field(eye);
    if (eye.camera === null) throw new Error('caméra absente');
    expect(drawn(mesh, eye.camera).size).toBeLessThan(pieces.length);
    expect(drawn(mesh, camera(0, 0, 0, 1.5, 10)).size).toBe(pieces.length);
    const view = eye.camera;
    eye.camera = null;
    expect(drawn(mesh, view).size).toBe(pieces.length);
  });

  it('ne montre des touffes et cailloux semés que ceux du champ, sans en perdre un (JH03)', () => {
    const eye: Eye = { camera: camera(30, 30, 0.8, 0.8, 20) };
    const cam = eye.camera;
    if (cam === null) throw new Error('caméra absente');
    const mesh = new InstancedMesh(new BoxGeometry(0.2, 0.2, 0.2), new MeshBasicMaterial(), 3600);
    const spots = Array.from({ length: 3600 }, (_, i) => ({ x: i % 60, z: Math.floor(i / 60) }));
    spots.forEach(({ x, z }, i) => {
      mesh.setMatrixAt(i, new Matrix4().makeTranslation(x, 0.1, z));
      mesh.setColorAt(i, new Color().setRGB(x / 60, z / 60, 0));
    });
    const sorter = trimSown(mesh, eye);
    const drawn = (by: OrthographicCamera): Set<string> => {
      sorter.update(by);
      // Les matrices sont déjà parties quand Three.js appelle `onBeforeRender`: rien n'y bouge.
      const sent = mesh.instanceMatrix.version;
      (mesh.onBeforeRender as (...args: unknown[]) => void)(0, 0, by);
      expect(mesh.instanceMatrix.version).toBe(sent);
      const out = new Set<string>();
      const at = new Matrix4();
      const tint = new Color();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, at);
        mesh.getColorAt(i, tint);
        const [x, z] = [at.elements[12], at.elements[14]];
        // Sa teinte l'a suivi.
        expect(tint.r).toBeCloseTo(x / 60, 5);
        out.add(`${String(x)};${String(z)}`);
      }
      return out;
    };
    for (let step = 0; step < 60; step++) {
      aim(cam, 25 + step * 0.2, 30, 0.8 + step * 0.05, 0.8);
      const shown = drawn(cam);
      for (const { x, z } of spots)
        if (seen(cam, new Vector3(x, 0.1, z)))
          expect(shown.has(`${String(x)};${String(z)}`)).toBe(true);
      expect(shown.size).toBeLessThan(1800);
    }
    // La passe du soleil ne le dessine pas: elle ne défait rien, et la vue ne refait rien après elle.
    const sun = new OrthographicCamera();
    sun.layers.set(SUN_LAYER);
    const sorts = (images: number, turn: number): number => {
      const from = mesh.instanceMatrix.version;
      for (let i = 0; i < images; i++) {
        aim(cam, 30, 30, 1 + i * turn, 0.8);
        sorter.update(sun);
        sorter.update(cam);
      }
      return mesh.instanceMatrix.version - from;
    };
    sorts(60, 0);
    expect(sorts(60, 0), 'vue arrêtée').toBe(0);
    expect(sorts(60, 0.07), 'vue qui tourne').toBeLessThan(25);
    // Une passe inconnue (la carte d'abri) reçoit tout.
    expect(drawn(new OrthographicCamera()).size).toBe(3600);
  });
});
