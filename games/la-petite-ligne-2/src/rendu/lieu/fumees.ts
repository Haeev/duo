/**
 * Fumée des cheminées (rendu encré): les conduits `fumee` des fiches de bâtiments (sommet au
 * manifeste) fument quand la carte le dit (`smoke` d'un bâtiment: condition de l'histoire, plage
 * d'heures), lu dans la progression comme les meubles conditionnés. Un seul appel de dessin pour
 * tout le lieu: une colonne en trapèze face à la caméra par cheminée, une texture de bruit de
 * 64 x 128 commune qui défile vers le haut (une lecture par point), mélange alpha, aucune passe,
 * rien à mettre à jour par image que la place des colonnes. Seules les cheminées en vue fument,
 * les plus proches du milieu d'abord, au plus `maxChimneys` et dans le budget de points du zoom
 * courant. Coupée par l'option basse des effets (`setEnabled`).
 */
import {
  type Camera,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  GLSL3,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  NormalBlending,
  RedFormat,
  RepeatWrapping,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import type { PlaceContent } from '../../donnees/charger';
import type { BuildingDef } from '../../donnees/schemas/lieu';
import { inRange } from '../../simulation/habitants/planning';
import { isObjectPresent } from '../../simulation/lieux/presents';
import type { PlaceLook } from '../../simulation/lieux/verrous';
import type { InkUniforms } from '../encre/matiere';
import { SMOKE_SETTINGS, type SmokeSettings } from './reglages-fumees';

/** Une cheminée qui peut fumer, dans le repère du lieu, et ce qui la fait fumer. */
export interface SmokeSource {
  readonly building: string;
  readonly x: number;
  /** Hauteur du sommet du conduit (m). */
  readonly y: number;
  readonly z: number;
  readonly smoke: NonNullable<BuildingDef['smoke']>;
  /** Décalage de phase propre (0 à 1): deux cheminées ne soufflent pas ensemble. */
  readonly seed: number;
}

/** Les cheminées du lieu qui ont une fumée déclarée (`smoke`), d'après les conduits livrés. */
export function smokeSources(
  place: PlaceContent,
  chimneys: readonly {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly z: number;
  }[],
): SmokeSource[] {
  const out: SmokeSource[] = [];
  for (const c of chimneys) {
    const smoke = place.map.buildings?.[c.id]?.smoke;
    if (smoke === undefined) continue;
    const s = Math.sin(c.x * 12.9898 + c.z * 78.233) * 43758.5453;
    out.push({ building: c.id, x: c.x, y: c.y, z: c.z, smoke, seed: s - Math.floor(s) });
  }
  return out;
}

/** Cette cheminée fume-t-elle à cette minute du jour (condition et plage d'heures) ? */
export function isSmoking(look: PlaceLook, source: SmokeSource, minute: number): boolean {
  const hours = source.smoke.hours;
  if (hours !== undefined && !inRange(minute, hours[0], hours[1])) return false;
  return isObjectPresent(look, source.smoke);
}

/** Aire couverte à l'écran par une colonne (m² vus de face, trapèze entier), pour une caméra dont
 * la visée fait `horizontal` (cosinus de la plongée) avec le sol: une hauteur se voit raccourcie. */
export function columnArea(horizontal = 1, settings: SmokeSettings = SMOKE_SETTINGS): number {
  const [w0, w1] = settings.width;
  return ((w0 + w1) / 2) * settings.rise * horizontal;
}

/** Colonnes dessinées et part de leur taille, pour `wanted` colonnes en vue à ce zoom. */
export interface SmokeBudget {
  readonly count: number;
  readonly scale: number;
  /** Points couverts par toutes les colonnes dessinées (trapèzes entiers). */
  readonly pixels: number;
}

/**
 * Tient le budget de points: les colonnes rapetissent d'abord (largeur et hauteur multipliées par
 * `scale`, jusqu'à `minScale`), puis les plus lointaines du milieu ne fument plus.
 */
export function smokeBudget(
  wanted: number,
  pixelsPerMetre: number,
  horizontal = 1,
  settings: SmokeSettings = SMOKE_SETTINGS,
): SmokeBudget {
  const n = Math.min(wanted, settings.maxChimneys);
  const perColumn = columnArea(horizontal, settings) * pixelsPerMetre * pixelsPerMetre;
  if (n <= 0 || perColumn <= 0) return { count: Math.max(0, n), scale: 1, pixels: 0 };
  const scale = Math.max(
    settings.minScale,
    Math.min(1, Math.sqrt(settings.pixelBudget / (n * perColumn))),
  );
  const each = perColumn * scale * scale;
  const count = Math.min(n, Math.floor(settings.pixelBudget / each));
  return { count, scale, pixels: count * each };
}

const VERTEX = /* glsl */ `
in float aSlot;
uniform vec2 uWind;
// xyz pied de la colonne (au-dessus du conduit), w phase propre (négative: colonne éteinte).
uniform vec4 uSmoke[${String(SMOKE_SETTINGS.maxChimneys)}];
// Opacité de chaque colonne: celle de son bâtiment, qui s'efface devant le joueur.
uniform float uSmokeFade[${String(SMOKE_SETTINGS.maxChimneys)}];
out float vFade;
// x hauteur (m), y largeur au pied, z largeur en haut, w part du vent qui couche la colonne.
uniform vec4 uSmokeShape;
out vec2 vUv;
out float vSeed;
void main() {
  vec4 src = uSmoke[int(aSlot + 0.5)];
  if (src.w < 0.0) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  // Une colonne: un trapèze face à la caméra, du pied au sommet (couché par le vent).
  float along = position.y;
  vec3 top = src.xyz + vec3(uWind.x * uSmokeShape.w, 1.0, uWind.y * uSmokeShape.w) * uSmokeShape.x;
  vec4 foot = viewMatrix * vec4(src.xyz, 1.0);
  vec4 head = viewMatrix * vec4(top, 1.0);
  vec4 at = mix(foot, head, along);
  vec2 axis = head.xy - foot.xy;
  axis = length(axis) > 1e-4 ? normalize(axis) : vec2(0.0, 1.0);
  at.xy += vec2(-axis.y, axis.x) * position.x * 0.5 * mix(uSmokeShape.y, uSmokeShape.z, along);
  gl_Position = projectionMatrix * at;
  vUv = vec2(position.x, along);
  vSeed = src.w;
  vFade = uSmokeFade[int(aSlot + 0.5)];
}
`;

const FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gAux;
in vec2 vUv;
in float vSeed;
in float vFade;
uniform float uTime;
uniform sampler2D uSmokeMap;
// x défilement (hauteurs de texture par seconde), y balancement (part de la demi-largeur).
uniform vec2 uSmokeFlow;
uniform vec3 uLit;
uniform vec3 uShade;
uniform vec4 uSmokeColor;
uniform vec3 uSmokeNight;
void main() {
  float y = vUv.y;
  // La colonne ondule, de plus en plus en montant.
  float x = vUv.x + sin(y * 4.5 - uTime * 1.2 + vSeed * 6.2832) * uSmokeFlow.y * y;
  // Une seule lecture: le bruit qui monte (défilement de la texture, qui se répète en hauteur).
  float n = texture(uSmokeMap, vec2(x * 0.32 + vSeed, y * 0.85 - uTime * uSmokeFlow.x + vSeed * 3.0)).r;
  // Plus mince au pied, elle sort de sous le chapeau, puis se défait en haut.
  // Les points payés servent: la colonne remplit presque tout son trapèze.
  float across = 1.0 - smoothstep(0.5, 1.0, abs(x));
  float rise = smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.6, 1.0, y));
  // Un corps plein, creusé par le bruit: les volutes se détachent et se défont en haut.
  float density = (0.35 + 0.65 * n) * across * rise;
  // Bord net à la manière du trait encré: elle se lit sur un mur clair comme sur un toit.
  float amount = smoothstep(0.1, 0.26, density) * uSmokeColor.a * vFade;
  if (amount <= 0.01) discard;
  // Cœur clair, bord plus sombre; éclairée entre l'ombre et le plein jour de l'heure, jamais plus
  // sombre que le plancher de nuit.
  float tone = mix(${SMOKE_SETTINGS.rim.toFixed(3)}, 1.0, smoothstep(0.24, 0.5, density));
  vec3 lit = max(uSmokeColor.rgb * tone * mix(uShade, uLit, 0.7), uSmokeNight * tone);
  gColor = vec4(clamp(lit, 0.0, 1.0), amount);
  // Alpha nul: l'image du contour garde ce qui est dessous (aucun trait autour de la fumée).
  gAux = vec4(0.0);
}
`;

/**
 * Bruit de fumée (64 x 128): un bruit de valeur à trois octaves qui se répète sur les deux axes
 * (la texture défile vers le haut sans couture), poussé vers des volutes à bord franc.
 */
export function smokeTexture(width: number, height: number): DataTexture {
  const data = new Uint8Array(width * height);
  const hash = (x: number, y: number, px: number, py: number): number => {
    const ix = ((x % px) + px) % px;
    const iy = ((y % py) + py) % py;
    const s = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  // Bruit de valeur périodique: `px` x `py` mailles sur toute la texture.
  const noise = (u: number, v: number, px: number, py: number): number => {
    const x = u * px;
    const y = v * py;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, px, py);
    const b = hash(ix + 1, iy, px, py);
    const c = hash(ix, iy + 1, px, py);
    const d = hash(ix + 1, iy + 1, px, py);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const u = (i + 0.5) / width;
      const v = (j + 0.5) / height;
      const n = 0.55 * noise(u, v, 3, 6) + 0.3 * noise(u, v, 6, 12) + 0.15 * noise(u, v, 12, 24);
      const t = Math.min(1, Math.max(0, (n - 0.25) / 0.55));
      data[j * width + i] = Math.round(255 * t * t * (3 - 2 * t));
    }
  const texture = new DataTexture(data, width, height, RedFormat, UnsignedByteType);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

const probe = new Vector3();
const forward = new Vector3();

export class ChimneySmoke {
  readonly mesh: Mesh;
  private readonly geometry: InstancedBufferGeometry;
  private readonly material: ShaderMaterial;
  private readonly texture: DataTexture;
  private readonly slots: Vector4[];
  private readonly fades: number[];
  /** Fumantes à la dernière lecture de la progression (même ordre que `sources`). */
  private readonly smoking: Uint8Array;
  /** Cheminées retenues à cette image (indices dans `sources`), et leur distance au milieu. */
  private readonly chosen: Int32Array;
  private readonly chosenDistance: Float64Array;
  private shownCount = 0;
  private pixels = 0;
  /** Forme des colonnes (hauteur, largeurs, vent): la taille suit le budget de points. */
  private readonly shape: Vector4;
  private enabled = true;
  private minute = Number.NaN;

  constructor(
    private readonly sources: readonly SmokeSource[],
    uniforms: InkUniforms,
    private readonly settings: SmokeSettings = SMOKE_SETTINGS,
  ) {
    const n = settings.maxChimneys;
    const quad = new InstancedBufferGeometry();
    // x de -1 à 1 en travers, y de 0 (pied) à 1 (sommet).
    quad.setAttribute(
      'position',
      new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3),
    );
    quad.setIndex([0, 1, 2, 0, 2, 3]);
    quad.setAttribute(
      'aSlot',
      new InstancedBufferAttribute(
        Float32Array.from({ length: n }, (_, i) => i),
        1,
      ),
    );
    quad.instanceCount = n;
    this.geometry = quad;
    this.texture = smokeTexture(...settings.textureSize);
    this.slots = Array.from({ length: n }, () => new Vector4(0, 0, 0, -1));
    this.fades = Array.from({ length: n }, () => 1);
    const [w0, w1] = settings.width;
    this.shape = new Vector4(settings.rise, w0, w1, settings.lean);
    this.material = new ShaderMaterial({
      uniforms: {
        uTime: uniforms.uTime,
        uWind: uniforms.uWind,
        uLit: uniforms.uLit,
        uShade: uniforms.uShade,
        uSmoke: { value: this.slots },
        uSmokeFade: { value: this.fades },
        uSmokeShape: { value: this.shape },
        uSmokeFlow: { value: new Vector2(settings.scroll, settings.sway) },
        uSmokeMap: { value: this.texture },
        uSmokeColor: { value: new Vector4(...settings.color, settings.opacity) },
        uSmokeNight: { value: new Vector3(...settings.night) },
      },
      glslVersion: GLSL3,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: NormalBlending,
    });
    this.mesh = new Mesh(quad, this.material);
    this.mesh.name = 'fumees';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.visible = false;
    this.smoking = new Uint8Array(sources.length);
    this.chosen = new Int32Array(n);
    this.chosenDistance = new Float64Array(n);
  }

  /** Option graphique des effets: basse, plus aucune fumée (ni dessin ni calcul). */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /** Relit la progression à la prochaine image (un fait d'histoire vient d'être retenu). */
  refresh(): void {
    this.minute = Number.NaN;
  }

  /**
   * Place les colonnes de cette image: celles des cheminées qui fument, en vue de `camera`, les
   * plus proches du point visé, au plus ce que permet le budget à `pixelsPerMetre`. `shown`:
   * faux dans une pièce (le dehors n'est pas dessiné). Aucune allocation.
   */
  update(
    look: PlaceLook,
    camera: Camera,
    target: { readonly x: number; readonly y: number },
    pixelsPerMetre: number,
    shown: boolean,
    /** Opacité du bâtiment (effacé devant le joueur): sa colonne s'efface avec lui. */
    opacityOf: (building: string) => number = () => 1,
  ): void {
    if (!this.enabled || !shown || this.sources.length === 0) {
      this.mesh.visible = false;
      this.shownCount = 0;
      return;
    }
    const minute = Math.floor(look.world.minutes);
    if (minute !== this.minute) {
      this.minute = minute;
      for (let i = 0; i < this.sources.length; i++) {
        const source = this.sources[i];
        this.smoking[i] = source !== undefined && isSmoking(look, source, minute) ? 1 : 0;
      }
    }
    // Les plus proches du milieu d'abord, au plus `maxChimneys`; le budget de points tranche ensuite.
    const cap: number = this.settings.maxChimneys;
    let count = 0;
    for (let i = 0; i < this.sources.length; i++) {
      const s = this.sources[i];
      if (s === undefined || this.smoking[i] !== 1) continue;
      // En vue: le milieu de la colonne tombe dans l'image, à une marge près.
      probe.set(s.x, s.y + this.settings.start + this.settings.rise / 2, s.z).project(camera);
      const limit = 1 + this.settings.margin;
      if (Math.abs(probe.x) > limit || Math.abs(probe.y) > limit) continue;
      const d = Math.hypot(s.x - target.x, s.z - target.y);
      // Insertion dans la liste des plus proches (au plus `cap`; la plus lointaine sort).
      if (cap === 0 || (count === cap && d >= (this.chosenDistance[cap - 1] ?? 0))) continue;
      let k = count < cap ? count : cap - 1;
      while (k > 0 && (this.chosenDistance[k - 1] ?? 0) > d) {
        this.chosen[k] = this.chosen[k - 1] ?? 0;
        this.chosenDistance[k] = this.chosenDistance[k - 1] ?? 0;
        k -= 1;
      }
      this.chosen[k] = i;
      this.chosenDistance[k] = d;
      if (count < cap) count += 1;
    }
    // Une hauteur se voit raccourcie par la plongée de la caméra: cosinus de l'angle avec le sol.
    camera.getWorldDirection(forward);
    const budget = smokeBudget(
      count,
      pixelsPerMetre,
      Math.hypot(forward.x, forward.z),
      this.settings,
    );
    count = budget.count;
    this.pixels = budget.pixels;
    const [w0, w1] = this.settings.width;
    this.shape.set(
      this.settings.rise * budget.scale,
      w0 * budget.scale,
      w1 * budget.scale,
      this.settings.lean,
    );
    for (let k = 0; k < this.slots.length; k++) {
      const slot = this.slots[k];
      if (slot === undefined) continue;
      const s = k < count ? this.sources[this.chosen[k] ?? 0] : undefined;
      if (s === undefined) slot.set(0, 0, 0, -1);
      else slot.set(s.x, s.y + this.settings.start, s.z, s.seed);
      this.fades[k] = s === undefined ? 0 : opacityOf(s.building);
    }
    this.shownCount = count;
    this.mesh.visible = count > 0;
  }

  /** Colonnes dessinées à la dernière image (mesure, tests). */
  count(): number {
    return this.shownCount;
  }

  /** Points couverts estimés à la dernière image (quadrilatères entiers, en moyenne sur la vie). */
  coveredPixels(): number {
    return this.mesh.visible ? this.pixels : 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}
