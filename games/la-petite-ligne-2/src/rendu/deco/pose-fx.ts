/**
 * Petit effet à la pose d'un meuble (mode déco): un rebond bref du meuble et un souffle de
 * poussière sur le sol. L'événement `deco_changed` (action `drop`) l'annonce chez les deux joueurs;
 * la place du meuble se lit dans l'état dès qu'il y paraît. La poussière est une seule série de
 * points (un appel de dessin), sans passe ni texture; le rebond décale la hauteur du meuble dans
 * sa description (`describeDynamic`). Coupé par l'option basse des effets (`setEnabled`).
 * Tampons préalloués, aucune allocation par image.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  GLSL3,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Points,
  PointsMaterial,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector3,
  ZeroFactor,
  type Material,
} from 'three';
import { PLACE_FX, type PlaceFxSettings } from './reglages';

/** Empreinte d'un meuble posé: centre et demi-côtés au sol (m), repère de la carte. */
export interface PoseSpot {
  readonly x: number;
  readonly y: number;
  readonly halfW: number;
  readonly halfH: number;
  /** Faux pour ce qui n'est pas au sol (cadre au mur, objet sur une table): un rebond, pas de poussière. */
  readonly dust: boolean;
}

interface Burst {
  active: boolean;
  /** Meuble posé; `age` < 0: l'état ne l'a pas encore montré (il compte le délai qui reste). */
  prop: string;
  age: number;
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  dust: boolean;
  /** Décalage d'angle propre, tiré de l'identifiant (jamais de hasard: même effet pour les deux). */
  phase: number;
}

const VERTEX = /* glsl */ `
in float aSize;
in float aAlpha;
out float vAlpha;
void main() {
  vAlpha = aAlpha;
  gl_PointSize = aSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gAux;
in float vAlpha;
uniform vec3 uColor;
void main() {
  // Un disque tendre: plein au milieu, transparent au bord.
  float d = length(gl_PointCoord - 0.5) * 2.0;
  if (d > 1.0) discard;
  gColor = vec4(uColor, vAlpha * (1.0 - d * d));
  gAux = vec4(0.0);
}
`;

function hash01(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

export class PoseEffects {
  readonly points: Points;
  private readonly bursts: Burst[] = [];
  private readonly position: BufferAttribute;
  private readonly size: BufferAttribute;
  private readonly alpha: BufferAttribute;
  private readonly material: Material;
  private readonly fallback: PointsMaterial | null;
  private enabled = true;
  /** Hauteur du rebond de chaque meuble, relue par la description (`bounceOf`). */
  private readonly lifts = new Map<string, number>();
  private sum = 0;

  constructor(
    ink: boolean,
    private readonly settings: PlaceFxSettings = PLACE_FX,
  ) {
    const { dust } = settings;
    const total = dust.puffs * dust.maxBursts;
    for (let i = 0; i < dust.maxBursts; i += 1)
      this.bursts.push({
        active: false,
        prop: '',
        age: 0,
        x: 0,
        y: 0,
        halfW: 0,
        halfH: 0,
        dust: false,
        phase: 0,
      });
    const geometry = new BufferGeometry();
    this.position = new BufferAttribute(new Float32Array(total * 3), 3);
    this.size = new BufferAttribute(new Float32Array(total), 1);
    this.alpha = new BufferAttribute(new Float32Array(total), 1);
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('aSize', this.size);
    geometry.setAttribute('aAlpha', this.alpha);
    geometry.setDrawRange(0, 0);
    const value = Number.parseInt(dust.color.slice(1), 16);
    if (ink) {
      this.fallback = null;
      this.material = new ShaderMaterial({
        uniforms: {
          uColor: {
            value: new Vector3(
              ((value >> 16) & 255) / 255,
              ((value >> 8) & 255) / 255,
              (value & 255) / 255,
            ),
          },
        },
        glslVersion: GLSL3,
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        transparent: false,
        depthWrite: false,
        // Mêlé à l'image sans trait d'encre (sortie auxiliaire à opacité nulle), comme la grille.
        blending: CustomBlending,
        blendSrc: SrcAlphaFactor,
        blendDst: OneMinusSrcAlphaFactor,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneFactor,
      });
    } else {
      // Sans rendu encré: points simples, taille et opacité communes (celles de la dernière pose).
      this.fallback = new PointsMaterial({
        color: dust.color,
        transparent: true,
        depthWrite: false,
        sizeAttenuation: false,
        opacity: dust.opacity,
      });
      this.material = this.fallback;
    }
    this.points = new Points(geometry, this.material);
    this.points.name = 'poussiere-de-pose';
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    this.points.visible = false;
  }

  /** Option graphique des effets: basse, ni rebond ni poussière. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (enabled) return;
    for (const b of this.bursts) b.active = false;
    this.lifts.clear();
    this.sum = 0;
    this.points.visible = false;
  }

  /** Un meuble vient d'être posé (événement de la simulation). */
  begin(prop: string): void {
    if (!this.enabled) return;
    const slot =
      this.bursts.find((b) => !b.active) ??
      this.bursts.reduce((oldest, b) => (b.age > oldest.age ? b : oldest));
    slot.active = true;
    slot.prop = prop;
    slot.age = -this.settings.waitSeconds;
    slot.phase = hash01(prop) * Math.PI * 2;
  }

  /** Hauteur de rebond (m) d'un meuble à cet instant, 0 hors effet. */
  bounceOf(prop: string): number {
    return this.lifts.get(prop) ?? 0;
  }

  /** Change tant qu'un rebond est en cours: relance la description des volumes à chaque image. */
  signature(): number {
    return this.sum;
  }

  /**
   * Avance les effets. `spotOf`: où est ce meuble posé (`null` tant que l'état ne le montre pas);
   * `pixelsPerMetre`: pour la taille des points; `floor`: hauteur du sol sous le meuble.
   */
  update(
    dt: number,
    spotOf: (prop: string) => PoseSpot | null,
    pixelsPerMetre: number,
    floor: (x: number, y: number) => number,
  ): void {
    this.lifts.clear();
    this.sum = 0;
    if (!this.enabled) return;
    const { bounce, dust } = this.settings;
    let n = 0;
    let lastAlpha = 0;
    let lastSize = 0;
    for (const b of this.bursts) {
      if (!b.active) continue;
      if (b.age < 0) {
        const spot = spotOf(b.prop);
        if (spot === null) {
          b.age += dt;
          if (b.age >= 0) b.active = false;
          continue;
        }
        b.x = spot.x;
        b.y = spot.y;
        b.halfW = spot.halfW;
        b.halfH = spot.halfH;
        b.dust = spot.dust;
        b.age = 0;
      } else b.age += dt;
      if (b.age >= Math.max(dust.seconds, bounce.seconds)) {
        b.active = false;
        continue;
      }
      if (b.age < bounce.seconds) {
        const lift = bounce.height * Math.sin((Math.PI * b.age) / bounce.seconds);
        this.lifts.set(b.prop, lift);
        this.sum += lift * 1000 + 1;
      }
      if (!b.dust || b.age >= dust.seconds) continue;
      const t = b.age / dust.seconds;
      const ground = floor(b.x, b.y);
      // Monte vite puis s'efface: un souffle, pas un nuage.
      const alpha = dust.opacity * (1 - t) * Math.min(1, t * 8);
      const diameter = (dust.size[0] + (dust.size[1] - dust.size[0]) * t) * pixelsPerMetre;
      const out = 1 + (dust.spread * t) / Math.max(0.2, Math.min(b.halfW, b.halfH));
      for (let i = 0; i < dust.puffs; i += 1) {
        const angle = b.phase + (i / dust.puffs) * Math.PI * 2;
        const k = n * 3;
        this.position.array[k] = b.x + Math.cos(angle) * b.halfW * out;
        this.position.array[k + 1] = ground + dust.lift + dust.rise * t;
        this.position.array[k + 2] = b.y + Math.sin(angle) * b.halfH * out;
        this.size.array[n] = diameter;
        this.alpha.array[n] = alpha;
        n += 1;
      }
      lastAlpha = alpha;
      lastSize = diameter;
    }
    this.points.visible = n > 0;
    this.points.geometry.setDrawRange(0, n);
    // Sans poussière les points sont cachés: rien à renvoyer au GPU.
    if (n > 0) {
      this.position.needsUpdate = true;
      this.size.needsUpdate = true;
      this.alpha.needsUpdate = true;
    }
    if (this.fallback !== null && n > 0) {
      this.fallback.opacity = lastAlpha;
      this.fallback.size = lastSize;
    }
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
    this.points.removeFromParent();
  }
}
