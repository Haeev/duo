/**
 * Ombres des poissons dans l'eau d'un coin de pêche (rendu encré): celles que l'hôte fait mordre
 * (`fishingView`), à leur place, leur cap et leur taille. Un seul appel de dessin pour le lieu:
 * une silhouette plate par ombre, qui multiplie la couleur de l'eau comme l'ombre de contact des
 * personnages. La nuit, la pluie et les saisons viennent donc de l'eau elle-même. Aucune lecture
 * de texture, aucun trait de contour.
 */
import {
  BufferGeometry,
  CustomBlending,
  DstAlphaFactor,
  DstColorFactor,
  DynamicDrawUsage,
  Float32BufferAttribute,
  GLSL3,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  Vector3,
  ZeroFactor,
} from 'three';
import type { Content, PlaceContent } from '../../donnees/charger';
import type { ReadonlyWorld } from '../../etat/monde';
import { fishingView, type ShadowView } from '../../simulation/peche/lecture';
import { swimSeconds } from '../../simulation/peche/ombres';
import type { InkUniforms } from '../encre/matiere';
import { FISH_SHADOWS } from './reglages-poissons';

/** Demi-largeur du corps à chaque recul depuis le nez (parts de la longueur): nez, ouïes, queue. */
const OUTLINE: readonly (readonly [along: number, half: number])[] = [
  [0.5, 0],
  [0.43, 0.065],
  [0.27, 0.13],
  [0.05, 0.145],
  [-0.16, 0.095],
  [-0.34, 0.028],
  [-0.42, 0.08],
  [-0.5, 0.15],
];
/** Creux de la nageoire de queue, sur l'axe. */
const NOTCH = -0.43;

/** Silhouette d'un poisson vu du dessus, longue de 1 m, le nez vers +x, à plat. */
export function fishOutline(): BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  for (const [x, half] of OUTLINE) positions.push(x, 0, -half, x, 0, half);
  const last = OUTLINE.length - 2;
  for (let i = 0; i < last; i++) {
    const a = i * 2;
    if (i > 0) index.push(a, a + 2, a + 1);
    index.push(a + 1, a + 2, a + 3);
  }
  // La queue: deux lobes de part et d'autre du creux.
  const notch = positions.length / 3;
  positions.push(NOTCH, 0, 0);
  const root = last * 2;
  index.push(root, root + 2, notch, root, notch, root + 1, root + 1, notch, root + 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  return geometry;
}

const VERTEX = /* glsl */ `
// x part montrée (0: au fond, 1: juste sous la surface), y phase propre.
in vec2 aFish;
uniform float uTime;
uniform vec2 uWag;
out float vShown;
void main() {
  vec3 at = position;
  // La queue bat, le nez tient son cap.
  float back = 0.5 - position.x;
  at.z += sin(uTime * uWag.x - back * 3.0 + aFish.y) * uWag.y * back * back;
  vShown = aFish.x;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(at, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gAux;
in float vShown;
uniform vec3 uFishTint;
void main() {
  gColor = vec4(mix(vec3(1.0), uFishTint, vShown), 1.0);
  // La multiplication laisse intacte l'image du contour: aucun trait autour de l'ombre.
  gAux = vec4(1.0);
}
`;

interface Swimmer {
  view: ShadowView;
  /** Place affichée (m). */
  x: number;
  y: number;
  /** Hauteur de l'eau de son coin (m). */
  readonly level: number;
  /** Phase du battement de queue: deux poissons ne battent pas ensemble. */
  readonly phase: number;
  shown: number;
  present: boolean;
}

/** Ce que la caméra regarde (m, repère du lieu). */
export interface FishStage {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

const UP = new Vector3(0, 1, 0);

export class FishShadows {
  readonly mesh: InstancedMesh;
  private readonly fish: InstancedBufferAttribute;
  /** Hauteur de l'eau de chaque coin du lieu (m); un coin sans eau affichée n'y est pas. */
  private readonly levels = new Map<string, number>();
  private readonly swimmers = new Map<string, Swimmer>();
  private clock = Number.NaN;
  private readonly matrix = new Matrix4();
  private readonly turn = new Quaternion();
  private readonly at = new Vector3();
  private readonly size = new Vector3();

  constructor(
    private readonly content: Content,
    private readonly place: PlaceContent,
    uniforms: Pick<InkUniforms, 'uTime'>,
    waterAt: (x: number, y: number) => number | null,
  ) {
    const geometry = fishOutline();
    this.fish = new InstancedBufferAttribute(new Float32Array(FISH_SHADOWS.max * 2), 2);
    this.fish.setUsage(DynamicDrawUsage);
    geometry.setAttribute('aFish', this.fish);
    const material = new ShaderMaterial({
      uniforms: {
        uTime: uniforms.uTime,
        uWag: {
          value: { x: FISH_SHADOWS.wagHertz * Math.PI * 2, y: FISH_SHADOWS.wag },
        },
        uFishTint: { value: new Vector3(...FISH_SHADOWS.tint) },
      },
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: DstColorFactor,
      blendDst: ZeroFactor,
      blendSrcAlpha: DstAlphaFactor,
      blendDstAlpha: ZeroFactor,
    });
    this.mesh = new InstancedMesh(geometry, material, FISH_SHADOWS.max);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.name = 'ombres-de-poissons';
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    for (const spot of place.def.fishing ?? []) {
      const { x, y, w, h } = spot.area;
      for (let i = 0; i < w * h && !this.levels.has(spot.id); i++) {
        const level = waterAt(x + (i % w) + 0.5, y + Math.floor(i / w) + 0.5);
        if (level !== null) this.levels.set(spot.id, level);
      }
    }
  }

  static wanted(place: PlaceContent): boolean {
    return (place.def.fishing ?? []).length > 0;
  }

  /** Place les ombres de cette image. `stage`: `null` dans une pièce (le dehors n'est pas dessiné). */
  update(dt: number, world: ReadonlyWorld, stage: FishStage | null): void {
    if (stage === null || !this.near(stage)) {
      this.swimmers.clear();
      this.clock = Number.NaN;
      this.mesh.count = 0;
      this.mesh.visible = false;
      return;
    }
    const host = swimSeconds(world);
    // Les pas de l'hôte arrivent par à-coups: l'horloge affichée avance avec l'image et les suit.
    const next = this.clock + dt;
    const fresh = !(Math.abs(host - next) < FISH_SHADOWS.snap);
    this.clock = fresh ? host : next + (host - next) * Math.min(1, dt * FISH_SHADOWS.catchUp);
    const opening = this.swimmers.size === 0 && fresh;
    for (const swimmer of this.swimmers.values()) swimmer.present = false;
    for (const view of fishingView(this.content, world, this.clock).shadows) {
      const known = this.swimmers.get(view.id);
      if (known !== undefined) {
        known.view = view;
        known.present = true;
        continue;
      }
      const level = this.levels.get(view.spot);
      if (level === undefined) continue;
      // Celles qui étaient déjà là quand on arrive ne remontent pas du fond toutes ensemble.
      this.swimmers.set(view.id, {
        view,
        x: view.x,
        y: view.y,
        level,
        phase: (view.x * 7.3 + view.y * 3.1) % (Math.PI * 2),
        shown: opening ? 1 : 0,
        present: true,
      });
    }
    let count = 0;
    for (const [id, swimmer] of this.swimmers) {
      const step = dt / FISH_SHADOWS.fadeSeconds;
      swimmer.shown = Math.max(0, Math.min(1, swimmer.shown + (swimmer.present ? step : -step)));
      if (swimmer.shown === 0 && !swimmer.present) this.swimmers.delete(id);
      else if (count < FISH_SHADOWS.max) {
        const dx = swimmer.view.x - swimmer.x;
        const dy = swimmer.view.y - swimmer.y;
        const part = Math.min(1, (FISH_SHADOWS.dash * dt) / Math.max(1e-6, Math.hypot(dx, dy)));
        swimmer.x += dx * part;
        swimmer.y += dy * part;
        this.put(count++, swimmer);
      }
    }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.fish.needsUpdate = true;
  }

  private near(stage: FishStage): boolean {
    const reach = stage.radius + FISH_SHADOWS.margin;
    return (this.place.def.fishing ?? []).some(({ area }) => {
      const dx = Math.max(area.x - stage.x, 0, stage.x - (area.x + area.w));
      const dy = Math.max(area.y - stage.y, 0, stage.y - (area.y + area.h));
      return dx * dx + dy * dy <= reach * reach;
    });
  }

  private put(slot: number, { view, x, y, level, phase, shown }: Swimmer): void {
    this.at.set(x, level + FISH_SHADOWS.lift, y);
    this.turn.setFromAxisAngle(UP, -view.heading);
    this.size.setScalar(FISH_SHADOWS.length[view.size]);
    this.mesh.setMatrixAt(slot, this.matrix.compose(this.at, this.turn, this.size));
    this.fish.setXY(slot, shown, phase);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as ShaderMaterial).dispose();
    this.mesh.dispose();
  }
}
