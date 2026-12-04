/**
 * Rendu encré: la carte d'abri. Vue d'en haut, la hauteur du dessus de ce qui est bâti autour du
 * point visé (toits, auvents, bancs, murs; ni feuillage ni tiges), dans une petite cible à un
 * canal. Le matériau encré y lit, en un point, s'il est sous quelque chose (ni neige ni sol
 * mouillé), et les précipitations y lisent, par sommet, où elles touchent un toit ou le sol (elles
 * s'y arrêtent, la pluie y laisse un petit impact).
 *
 * Elle n'est dessinée que quand elle sert (neige au sol, sol mouillé, quelque chose qui tombe) et
 * seulement quand le point visé s'éloigne de son centre ou que le décor change (tuiles chargées,
 * pièce quittée): presque jamais d'une image à l'autre. Une lecture par point de sol ou de volume
 * quand elle sert, aucune sinon (`uShelter.x` à 0: le nuanceur ne lit rien).
 */
import {
  type Material,
  type Object3D,
  OrthographicCamera,
  HalfFloatType,
  LinearFilter,
  RedFormat,
  type Scene,
  Color,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { InkUniforms } from './matiere';
import { INK_SETTINGS } from './reglages';

/** Calque des maillages qui abritent (le décor fixe du lieu), posé par `ShelterMap.mark`. */
export const SHELTER_LAYER = 3;

type ShelterSettings = typeof INK_SETTINGS.shelter;

/** Correspondance monde vers carte: u = x * a + b, v = z * c + d (caméra d'aplomb, nord en haut). */
export interface ShelterRect {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
}

/**
 * Cadre de la carte pour un centre et un rayon: le centre est calé sur un multiple du texel (la
 * carte ne glisse pas d'un demi-point d'une fois à l'autre). Logique pure (tests).
 */
export function shelterFrame(
  x: number,
  z: number,
  radius: number,
  size: number,
): { readonly x: number; readonly z: number; readonly rect: ShelterRect } {
  const texel = (radius * 2) / size;
  const cx = Math.round(x / texel) * texel;
  const cz = Math.round(z / texel) * texel;
  const k = 1 / (radius * 2);
  return { x: cx, z: cz, rect: { a: k, b: 0.5 - cx * k, c: -k, d: 0.5 + cz * k } };
}

export class ShelterMap {
  readonly target: WebGLRenderTarget;
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly clearColor = new Color();
  private roots: readonly Object3D[] = [];
  private revision = -1;
  private drawn = false;
  private centerX = 0;
  private centerZ = 0;
  private radius = 0;
  /** Nombre de fois où la carte a été dessinée (mesure, tests). */
  draws = 0;

  constructor(
    private readonly material: Material,
    private readonly settings: ShelterSettings = INK_SETTINGS.shelter,
  ) {
    this.target = new WebGLRenderTarget(settings.size, settings.size, {
      type: HalfFloatType,
      format: RedFormat,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: true,
      generateMipmaps: false,
    });
    this.camera.layers.set(SHELTER_LAYER);
  }

  /** Le décor fixe qui abrite (racines du lieu); vide: rien n'abrite, la carte se met hors service. */
  setRoots(roots: readonly Object3D[]): void {
    this.roots = roots;
    this.drawn = false;
  }

  /**
   * Une image: la carte se met en service si `wanted`, et se redessine si le point visé s'est
   * éloigné de son centre ou que `revision` (décor du lieu) a changé. Rend vrai si elle a été
   * dessinée à cette image.
   */
  update(
    renderer: WebGLRenderer,
    scene: Scene,
    uniforms: InkUniforms,
    wanted: boolean,
    focusX: number,
    focusY: number,
    focusZ: number,
    viewRadius: number,
    revision: number,
  ): boolean {
    const s = this.settings;
    const on = wanted && this.roots.length > 0;
    uniforms.uShelter.value.x = on && this.drawn ? 1 : 0;
    if (!on) return false;
    const radius = Math.min(s.maxRadius, viewRadius + s.margin);
    const moved = Math.hypot(focusX - this.centerX, focusZ - this.centerZ);
    if (
      this.drawn &&
      revision === this.revision &&
      radius <= this.radius &&
      moved <= this.radius * s.moveShare
    )
      return false;
    this.revision = revision;
    this.draw(renderer, scene, uniforms, focusX, focusY, focusZ, radius);
    return true;
  }

  private draw(
    renderer: WebGLRenderer,
    scene: Scene,
    uniforms: InkUniforms,
    focusX: number,
    focusY: number,
    focusZ: number,
    radius: number,
  ): void {
    const s = this.settings;
    const frame = shelterFrame(focusX, focusZ, radius, s.size);
    this.centerX = frame.x;
    this.centerZ = frame.z;
    this.radius = radius;
    // Le décor fixe passe sur le calque de l'abri (ce qui vient d'être chargé compris). Le sol en
    // relief et le semis n'abritent rien: ils sont la surface même (fond vide: à découvert), et
    // les écarter divise la passe par deux. Un double d'ombre allégé n'y est pas non plus.
    for (const root of this.roots)
      root.traverse((object) => {
        if ((object as { isMesh?: boolean }).isMesh !== true) return;
        const data = object.userData as { semis?: unknown; ground?: unknown; shadowTwin?: unknown };
        if (data.semis === true || data.ground === true || data.shadowTwin === true)
          object.layers.disable(SHELTER_LAYER);
        else object.layers.enable(SHELTER_LAYER);
      });
    const base = focusY - s.below;
    const camera = this.camera;
    camera.position.set(frame.x, base + s.depth, frame.z);
    camera.up.set(0, 0, -1);
    camera.lookAt(frame.x, base, frame.z);
    camera.left = -radius;
    camera.right = radius;
    camera.top = radius;
    camera.bottom = -radius;
    camera.near = 0;
    camera.far = s.depth;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    uniforms.uShelter.value.set(1, base, s.cover, 1 / Math.max(1e-3, s.coverRamp));
    uniforms.uShelterRect.value.set(frame.rect.a, frame.rect.b, frame.rect.c, frame.rect.d);
    const previous = scene.overrideMaterial;
    const background = scene.background;
    renderer.getClearColor(this.clearColor);
    const alpha = renderer.getClearAlpha();
    scene.overrideMaterial = this.material;
    scene.background = null;
    renderer.setRenderTarget(this.target);
    // Fond à 0: rien au-dessus, le point est sous le ciel (la base est loin sous le sol).
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(this.clearColor, alpha);
    scene.overrideMaterial = previous;
    scene.background = background;
    uniforms.uShelterMap.value = this.target.texture;
    this.drawn = true;
    this.draws += 1;
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
  }
}
