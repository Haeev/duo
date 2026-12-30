/**
 * Un grand lieu vu par la caméra du jeu, dans Node: les vraies tuiles et les vrais meubles de la carte,
 * le vrai tri des passes (`StageSort`, listes de Three.js) et la vraie carte d'ombre du soleil,
 * avec un moteur de façade qui compte au lieu de dessiner. Sert aux budgets par vue (triangles,
 * appels de dessin) et au compte des points calculés pour rien.
 */
import {
  type Camera,
  Frustum,
  type InstancedMesh,
  LOD,
  type Material,
  Matrix4,
  type Mesh,
  MeshStandardMaterial,
  type Object3D,
  OrthographicCamera,
  Scene,
  Vector3,
  type WebGLRenderer,
} from 'three';
import { PassSorter } from '../../src/rendu/lieu/tri-exemplaires';
import { WebGLRenderLists } from 'three/src/renderers/webgl/WebGLRenderLists.js';
import type { Content } from '../../src/donnees/charger';
import type { InkUniforms } from '../../src/rendu/encre/matiere';
import { StageSort, SUN_LAYER, SunShadow } from '../../src/rendu/encre/ombres';
import { CameraRig, towardCamera, viewRadius } from '../../src/rendu/camera';
import { gameCameraSettings } from '../../src/rendu/moteur';
import { describePlace } from '../../src/rendu/lieu/description';
import { Spaces } from '../../src/rendu/lieu/espaces';
import type { TiledPlace } from '../../src/rendu/lieu/grand-lieu';
import { PlaceScene } from '../../src/rendu/lieu/lieu';
import { fenceVolumes, markerVolumes, placeStates } from '../../src/rendu/lieu/recoltes';
import { RELIEF_SETTINGS } from '../../src/rendu/lieu/reglages-relief';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { fenceRuns, placeGroundField } from '../../src/rendu/lieu/terrain-rendu';
import { keySpan, lightDirection } from '../../src/rendu/lumiere';
import { RENDER_SETTINGS } from '../../src/rendu/reglages';
import { createTable } from '../../src/rendu/table';
import { SEASONS } from '../../src/donnees/schemas/temps';
import type { ReadonlyWorld } from '../../src/etat/monde';
import { createPlaceState } from '../../src/simulation/noyau/monde';
import { gameContent, newSim } from '../aides';
import { buildPlace } from './tuiles-aubrune';

/** Fenêtre du PC de référence. */
const ASPECT = 1536 / 864;

export interface PassCount {
  readonly triangles: number;
  readonly calls: number;
}

export interface ViewCount {
  readonly scene: PassCount;
  readonly shadow: PassCount;
  /** Toutes passes comprises, comme le budget (`INK_SETTINGS.budget`). */
  readonly triangles: number;
  readonly calls: number;
}

interface DrawItem {
  readonly object: Mesh;
  readonly start: number;
  readonly count: number;
  readonly instances: number;
}

type Hook = (
  renderer: unknown,
  scene: unknown,
  camera: Camera,
  geometry: unknown,
  material: unknown,
  group: unknown,
) => void;

const TOP = { x: 0, y: 1, z: 0 };

export class PlaceView {
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera();
  private readonly stage = new StageSort();
  private readonly lists = new (WebGLRenderLists as unknown as new () => WebGLRenderLists)();
  private readonly sun = new SunShadow();
  private readonly toSun = new Vector3();
  private radius = 0;
  private readonly focus = new Vector3();

  constructor(
    readonly tiled: TiledPlace,
    readonly place: PlaceScene,
    readonly table: Mesh,
  ) {
    this.scene.add(table, tiled.root, place.root);
  }

  /** Dernière vue posée: une autre heure au même endroit garde les tuiles. */
  private seen = '';

  /**
   * Même départ pour chaque vue: les tuiles gardées de la précédente sont rendues, et les tris
   * d'exemplaires refaits (un tri reste valable 1,35 m autour de la vue qui l'a fait). Sans cela le
   * compte d'un point dépendait du chemin suivi, de 13 % au pire.
   */
  private forget(key: string): void {
    if (key !== this.seen) {
      const { width, height } = this.tiled.map;
      const corner = this.focus.x > width / 2 ? 0 : width;
      this.tiled.update(0.016, corner, this.focus.z > height / 2 ? 0 : height, 1, 0, [], TOP);
    }
    this.seen = key;
    this.camera.position.set(-5000, 100, -5000);
    this.camera.updateMatrixWorld();
    const sun = new OrthographicCamera();
    sun.layers.enable(SUN_LAYER);
    this.scene.traverse((object) => {
      if (object instanceof PassSorter)
        for (const camera of [this.camera, sun]) object.update(camera);
      const { fused } = object.userData;
      if (fused !== true && !object.name.startsWith('meubles-')) return;
      const mesh = object as Mesh;
      for (const camera of [this.camera, sun])
        (mesh.onBeforeRender as Hook)(null, this.scene, camera, mesh.geometry, mesh.material, null);
    });
  }

  /**
   * La caméra tourne d'un tour complet, à l'allure du jeu et à la cadence du PC de référence: ce
   * que chaque image dessinerait, tris de la rotation compris. `degrees`: à chaque image (négatif:
   * dans l'autre sens; un glissé à la souris n'a pas d'allure). `walk`: mètres marchés par image,
   * aller et retour vers l'est.
   */
  *spin(
    x: number,
    y: number,
    width: number,
    minutes: number,
    how: { readonly degrees?: number; readonly walk?: number } = {},
  ): Generator<ViewCount> {
    const { defaultYawDeg, yawSpeedDeg } = gameCameraSettings('encre');
    const degrees = how.degrees ?? yawSpeedDeg / 30;
    this.look(x, y, width, minutes);
    this.count();
    const images = Math.ceil(360 / Math.abs(degrees));
    for (let i = 1; i < images; i++) {
      const gone = Math.min(i, images - i) * (how.walk ?? 0);
      this.look(x + gone, y, width, minutes, defaultYawDeg + i * degrees);
      yield this.count();
    }
  }

  /**
   * Pose la caméra du jeu au-dessus de (x, y): tuiles construites, passes triées. `yaw`: suite d'une
   * rotation, les tris de l'image d'avant restent.
   */
  look(x: number, y: number, width: number, minutes = 720, yaw: number | null = null): void {
    const settings = gameCameraSettings('encre');
    const rig = new CameraRig(settings);
    rig.set(yaw ?? settings.defaultYawDeg, width);
    const pose = { ...rig.pose(), x, y };
    const dir = towardCamera(pose);
    this.radius = viewRadius(pose, ASPECT);
    this.focus.set(x, 0, y);
    if (yaw === null) this.forget(`${String(x)},${String(y)},${String(width)}`);
    else this.seen = '';
    const { camera } = this;
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = width / 2 / ASPECT;
    camera.bottom = -camera.top;
    camera.near = settings.near;
    camera.far = settings.far;
    camera.position.set(
      x + dir.x * settings.distance,
      settings.focusHeight + dir.y * settings.distance,
      y + dir.z * settings.distance,
    );
    camera.lookAt(x, settings.focusHeight, y);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.table.position.set(x, -RELIEF_SETTINGS.tableDrop, y);
    const { from, to, t } = keySpan(minutes, RENDER_SETTINGS.lightKeys);
    const other = lightDirection(to.azimuthDeg, to.elevationDeg, new Vector3());
    lightDirection(from.azimuthDeg, from.elevationDeg, this.toSun).lerp(other, t).normalize();
    // Toutes les tuiles de l'anneau: celles d'à côté portent leur ombre dans la vue.
    do this.tiled.update(0.016, x, y, this.radius, 0, [], dir);
    while (this.tiled.stats().pending > 0);
    this.scene.updateMatrixWorld();
    // Mise en route étalée des programmes: une famille de maillages par image.
    do this.stage.sort(this.scene, { camera, toSun: this.toSun, sun: true });
    while (this.stage.pending);
  }

  /**
   * Volumes d'une pièce écartés de la passe d'ombre à cette vue, et ceux dont un sommet porterait
   * pourtant une ombre dans le cadre: chaque sommet est suivi le long du rayon jusqu'au sol.
   */
  droppedShadows(): { readonly dropped: number; readonly wrong: readonly string[] } {
    const point = new Vector3();
    const at = new Vector3();
    const wrong: string[] = [];
    let dropped = 0;
    this.scene.traverseVisible((object) => {
      const mesh = object as Mesh & Partial<InstancedMesh>;
      if (!(mesh as Partial<Mesh>).isMesh || mesh.isInstancedMesh === true) return;
      if (!mesh.castShadow || mesh.layers.isEnabled(SUN_LAYER)) return;
      dropped += 1;
      const vertices = mesh.geometry.getAttribute('position');
      for (let i = 0; i < vertices.count; i += 5) {
        point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
        const length = Math.min(60, Math.max(0, point.y + 0.6) / Math.max(this.toSun.y, 0.05));
        for (let s = 0; s <= length; s += 0.5) {
          at.copy(point).addScaledVector(this.toSun, -s).project(this.camera);
          if (Math.abs(at.x) > 1 || Math.abs(at.y) > 1) continue;
          wrong.push(mesh.name);
          return;
        }
      }
    });
    return { dropped, wrong };
  }

  /** Ce que Three.js dessinerait par cette caméra, dans son ordre. */
  private items(camera: Camera): DrawItem[] {
    const frustum = new Frustum().setFromProjectionMatrix(
      new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const at = new Vector3();
    const list = this.lists.get(this.scene, 0);
    list.init();
    this.scene.traverseVisible((object: Object3D) => {
      if (object instanceof LOD && object.layers.test(camera.layers)) object.update(camera);
      const mesh = object as Mesh;
      if ((object as Partial<Mesh>).isMesh !== true || !mesh.layers.test(camera.layers)) return;
      if (mesh.frustumCulled && !frustum.intersectsObject(mesh)) return;
      const z = at
        .setFromMatrixPosition(mesh.matrixWorld)
        .applyMatrix4(camera.matrixWorldInverse)
        .applyMatrix4(camera.projectionMatrix).z;
      const push = (material: Material | undefined, group: unknown): void => {
        if (material?.visible !== true) return;
        (list.push as (...args: unknown[]) => void)(
          mesh,
          mesh.geometry,
          material,
          0,
          z,
          group,
          camera,
        );
      };
      if (Array.isArray(mesh.material))
        for (const group of mesh.geometry.groups)
          push(mesh.material[group.materialIndex ?? 0], group);
      else push(mesh.material, null);
    });
    (list.sort as unknown as (a: null, b: null) => void)(null, null);
    return list.opaque.map((item) => {
      const mesh = item.object as Mesh;
      const { geometry } = mesh;
      // Le moment où Three.js laisse un maillage régler ce qu'il dessine pour cette caméra.
      (mesh.onBeforeRender as Hook)(null, this.scene, camera, geometry, item.material, item.group);
      const total = geometry.index?.count ?? geometry.getAttribute('position').count;
      const group = item.group as { start: number; count: number } | null;
      const range = geometry.drawRange;
      const start = Math.max(range.start, group?.start ?? 0);
      const end = Math.min(
        total,
        range.start + range.count,
        group === null ? Infinity : group.start + group.count,
      );
      return {
        object: mesh,
        start,
        count: Math.max(0, end - start),
        instances: (mesh as Partial<InstancedMesh>).isInstancedMesh
          ? (mesh as InstancedMesh).count
          : 1,
      };
    });
  }

  private pass(camera: Camera): PassCount {
    let triangles = 0;
    let calls = 0;
    for (const { count, instances } of this.items(camera)) {
      triangles += (count / 3) * instances;
      calls += 1;
    }
    return { triangles, calls };
  }

  /** Triangles et appels de la vue posée par `look`, ombre du soleil comprise. */
  count(): ViewCount {
    let shadow: PassCount = { triangles: 0, calls: 0 };
    const renderer = {
      setRenderTarget: () => undefined,
      clear: () => undefined,
      render: (_scene: Scene, camera: Camera) => {
        shadow = this.pass(camera);
      },
    } as unknown as WebGLRenderer;
    const uniforms = {
      uSunDir: { value: this.toSun },
      uShadowMap: { value: null },
      uShadowTexel: { value: 0 },
      uShadowMatrix: { value: new Matrix4() },
    } as unknown as InkUniforms;
    this.sun.update(
      renderer,
      this.scene,
      new MeshStandardMaterial(),
      uniforms,
      this.focus,
      this.radius,
    );
    const scene = this.pass(this.camera);
    return {
      scene,
      shadow,
      triangles: scene.triangles + shadow.triangles,
      calls: scene.calls + shadow.calls,
    };
  }

  /**
   * Points opaques calculés pour cette vue, en écrans: un tampon de profondeur logiciel reçoit les
   * maillages dans l'ordre de dessin; chaque point qui passe le test a coûté son nuanceur.
   */
  shaded(width = 240): {
    readonly total: number;
    of(keep: (mesh: Mesh) => boolean): number;
    /** Profondeur de chaque point de l'image finie. */
    readonly depth: Float32Array;
  } {
    const height = Math.round(width / ASPECT);
    const depth = new Float32Array(width * height).fill(Infinity);
    const costs = new Map<Mesh, number>();
    const full = new Matrix4();
    const view = new Matrix4().multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse,
    );
    const instance = new Matrix4();
    for (const { object, start, count, instances } of this.items(this.camera)) {
      const { geometry } = object;
      const points = geometry.getAttribute('position');
      const index = geometry.index;
      const screen = new Float32Array(points.count * 3);
      let cost = 0;
      for (let n = 0; n < instances; n++) {
        full.multiplyMatrices(view, object.matrixWorld);
        if ((object as Partial<InstancedMesh>).isInstancedMesh) {
          (object as InstancedMesh).getMatrixAt(n, instance);
          full.multiply(instance);
        }
        const m = full.elements;
        for (let v = 0; v < points.count; v++) {
          const x = points.getX(v);
          const y = points.getY(v);
          const z = points.getZ(v);
          for (let row = 0; row < 3; row++)
            screen[v * 3 + row] =
              (m[row] ?? 0) * x +
              (m[row + 4] ?? 0) * y +
              (m[row + 8] ?? 0) * z +
              (m[row + 12] ?? 0);
          screen[v * 3] = ((screen[v * 3] ?? 0) * 0.5 + 0.5) * width;
          screen[v * 3 + 1] = ((screen[v * 3 + 1] ?? 0) * 0.5 + 0.5) * height;
        }
        for (let i = start; i + 2 < start + count; i += 3)
          cost += fill(
            screen,
            index === null ? i : index.getX(i),
            index === null ? i + 1 : index.getX(i + 1),
            index === null ? i + 2 : index.getX(i + 2),
            depth,
            width,
            height,
          );
      }
      costs.set(object, (costs.get(object) ?? 0) + cost);
    }
    const sum = (keep: (mesh: Mesh) => boolean): number => {
      let points = 0;
      for (const [mesh, cost] of costs) if (keep(mesh)) points += cost;
      return points / (width * height);
    };
    return { total: sum(() => true), of: sum, depth };
  }
}

/** Remplit un triangle tourné vers la caméra; rend le nombre de points qui passent la profondeur. */
function fill(
  s: Float32Array,
  a: number,
  b: number,
  c: number,
  depth: Float32Array,
  width: number,
  height: number,
): number {
  const ax = s[a * 3] ?? 0;
  const ay = s[a * 3 + 1] ?? 0;
  const bx = s[b * 3] ?? 0;
  const by = s[b * 3 + 1] ?? 0;
  const cx = s[c * 3] ?? 0;
  const cy = s[c * 3 + 1] ?? 0;
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (!(area > 0)) return 0;
  const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
  const x1 = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
  const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
  const y1 = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
  const az = s[a * 3 + 2] ?? 0;
  const bz = s[b * 3 + 2] ?? 0;
  const cz = s[c * 3 + 2] ?? 0;
  let shaded = 0;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      const u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) / area;
      const v = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) / area;
      const w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue;
      const z = u * az + v * bz + w * cz;
      const at = y * width + x;
      if (z > (depth[at] ?? 0)) continue;
      depth[at] = z;
      shaded += 1;
    }
  return shaded;
}

/** Monte Aubrune comme `moteur.ts` (`loadPlace`): meubles de la carte, table, tuiles à la vue. */
export function buildAubruneView(season?: { winter: boolean }): Promise<PlaceView> {
  return buildPlaceView(gameContent(), 'aubrune', season);
}

/** Une partie neuve, au premier jour de l'hiver. */
function winterWorld(content: Content): ReadonlyWorld {
  const { world } = newSim(content);
  world.common.day = SEASONS.indexOf('winter') * content.settings.clock.seasonDays + 1;
  return world;
}

/**
 * Monte un grand lieu de `content` (la ville, assemblée en mémoire, passe par le même code). En
 * hiver, les arbres posés sont à leur état d'hiver; `season` relue à chaque image par les tuiles.
 */
export async function buildPlaceView(
  content: Content,
  id: string,
  season: { winter: boolean } = { winter: false },
): Promise<PlaceView> {
  // Le matériau commun de l'encre naît avant ceux des tuiles: Three.js trie sur ce rang.
  const volume = new MeshStandardMaterial({ vertexColors: true });
  const { place: tiled, models } = await buildPlace(content, id, season);
  const place = content.places[id];
  if (place === undefined) throw new Error(`${id} absent du contenu`);
  const { map } = place;
  const fences = fenceVolumes(fenceRuns(placeGroundField(map, TILE_SETTINGS)));
  const description = describePlace(
    content,
    place,
    [...markerVolumes(content, id), ...fences],
    undefined,
    false,
  );
  const scene = new PlaceScene(
    description,
    { ground: volume, standIn: volume, ink: volume },
    models,
    false,
    (x, y) => tiled.heightAt(x, y),
    (x, y) => tiled.waterSurfaceAt(x, y),
  );
  if (season.winter)
    scene.setStates(
      placeStates(
        { content, world: winterWorld(content) },
        place,
        createPlaceState(content, place),
      ),
    );
  const spaces = new Spaces(map, place.interiors);
  scene.groupFixed(tiled.eye, (v) => spaces.shows(null, v.x, v.y));
  scene.showWhere((v) => spaces.shows(null, v.x, v.y));
  while (scene.regroup());
  const view = new PlaceView(tiled, scene, createTable(volume, true));
  tiled.eye.camera = view.camera;
  return view;
}
