/**
 * La cible de la touche d'action réagit avant l'appui (références de ressenti, section 3;
 * interface.md, bulle d'action): elle rebondit une fois, garde un liseré clair, et une brillance
 * passe toutes les deux secondes. Une seule cible à la fois: celle que la simulation expose dans
 * `PlayerState.aim` pour le joueur local.
 */
import {
  AlwaysStencilFunc,
  BackSide,
  Box3,
  type BufferGeometry,
  DoubleSide,
  type Material,
  Mesh,
  MeshBasicMaterial,
  NotEqualStencilFunc,
  type Object3D,
  ReplaceStencilOp,
  Vector3,
} from 'three';
import type { InkKit } from './encre/index';
import { isMesh } from './fondu';
import { disposeParts, partsAboveGround } from './parties-visibles';
import { RENDER_SETTINGS } from './reglages';

export type TargetSettings = typeof RENDER_SETTINGS.target;

export interface TargetPulse {
  /** Échelle de l'objet visé (1 au repos). */
  readonly scale: number;
  /** Lueur ajoutée à son émissif, de 0 à 1. */
  readonly glow: number;
}

/**
 * Réaction d'une cible visée depuis `seconds`. Logique pure. `reduced` (animations réduites):
 * ni rebond ni brillance qui passe, seulement la lueur fixe et le liseré.
 */
export function targetPulse(
  seconds: number,
  reduced: boolean,
  settings: TargetSettings = RENDER_SETTINGS.target,
): TargetPulse {
  if (reduced) return { scale: 1, glow: settings.glow };
  const t = seconds / Math.max(1e-6, settings.bounceSeconds);
  const scale = t >= 1 ? 1 : 1 + (settings.bounceScale - 1) * Math.sin(Math.PI * t);
  const phase = seconds % settings.sheenPeriod;
  const sheen =
    seconds >= settings.sheenPeriod && phase < settings.sheenSeconds
      ? Math.sin((Math.PI * phase) / settings.sheenSeconds) * settings.sheenStrength
      : 0;
  return { scale, glow: settings.glow + sheen };
}

/** Ce que le moteur donne pour faire réagir un objet: sa racine, et de quoi poser sa lueur. */
export interface Aimable {
  readonly object: Object3D;
  setGlow(glow: number): void;
}

/**
 * Rendu encré: le liseré avance vers l'œil d'autant d'épaisseurs de trait, pour paraître aussi au
 * ras du sol; un pochoir de l'objet l'empêche de passer dessus (une coque agrandie soulève le
 * dessous d'un toit ou d'un plateau mince au-dessus de son dessus: il devenait tout blanc).
 */
const RIM_AHEAD = 0.6;
/** Avance du pochoir (m): il doit l'emporter sur l'objet qu'il recopie, au même endroit. */
const MASK_AHEAD = 0.004;
/** Après tout le reste de la scène, le pochoir puis le liseré. */
const MASK_ORDER = 1;
const RIM_ORDER = 2;
const STENCIL_REF = 1;

const size = new Vector3();
const center = new Vector3();
const bounds = new Box3();

export class TargetHighlight {
  private readonly rim: Material;
  /** Pochoir de l'objet visé, `null` hors du rendu encré. */
  private readonly mask: Material | null;
  private current: {
    id: string;
    aimable: Aimable;
    shells: Mesh[];
    /** Géométries faites pour ce liseré (parties enfouies retirées), à libérer avec lui. */
    own: BufferGeometry[];
    baseScale: Vector3;
  } | null = null;
  private seconds = 0;
  /** Le sol sous l'objet visé, `null` hors du rendu encré. */
  private readonly groundAt: ((x: number, y: number) => number) | null;

  constructor(
    private readonly reduced: boolean,
    private readonly settings: TargetSettings = RENDER_SETTINGS.target,
    /** Rendu encré (ADR 0023): le liseré devient un aplat qui écrit aussi l'image du contour. */
    inked: {
      readonly kit: InkKit;
      /** Le sol sous l'objet visé: ses morceaux enfouis n'ont pas de liseré. */
      readonly groundAt: (x: number, y: number) => number;
    } | null = null,
  ) {
    this.groundAt = inked?.groundAt ?? null;
    if (inked === null) {
      this.rim = new MeshBasicMaterial({ color: settings.rimColor, side: BackSide });
      this.mask = null;
      return;
    }
    const ink = inked.kit;
    this.rim = ink.flatMaterial(settings.rimColor, 0, BackSide, -settings.rimWidth * RIM_AHEAD);
    this.rim.stencilWrite = true;
    this.rim.stencilRef = STENCIL_REF;
    this.rim.stencilFunc = NotEqualStencilFunc;
    this.mask = ink.flatMaterial(settings.rimColor, 0, DoubleSide, -MASK_AHEAD);
    this.mask.colorWrite = false;
    this.mask.depthWrite = false;
    this.mask.stencilWrite = true;
    this.mask.stencilRef = STENCIL_REF;
    this.mask.stencilFunc = AlwaysStencilFunc;
    this.mask.stencilZPass = ReplaceStencilOp;
  }

  /** Identifiant de la cible en cours de réaction. */
  targetId(): string | null {
    return this.current?.id ?? null;
  }

  /**
   * Une image. `id`: la cible exposée par la simulation, `resolve`: l'objet de la scène qui porte
   * cet identifiant (`null` s'il n'est pas affiché: la cible attend sans erreur).
   */
  update(dt: number, id: string | null, resolve: (id: string) => Aimable | null): void {
    if (id !== (this.current?.id ?? null)) {
      this.release();
      const aimable = id === null ? null : resolve(id);
      if (id !== null && aimable !== null) {
        this.current = {
          id,
          aimable,
          ...this.addShells(aimable.object),
          baseScale: aimable.object.scale.clone(),
        };
        this.seconds = 0;
      }
    }
    const current = this.current;
    if (current === null) return;
    this.seconds += dt;
    const pulse = targetPulse(this.seconds, this.reduced, this.settings);
    current.aimable.object.scale.copy(current.baseScale).multiplyScalar(pulse.scale);
    current.aimable.setGlow(pulse.glow);
  }

  /**
   * Liseré: une coque de l'objet, un peu plus grande, dont on ne voit que l'intérieur. Elle
   * dépasse de `rimWidth` autour de la silhouette, sans post-traitement ni programme coûteux.
   */
  private addShells(root: Object3D): { shells: Mesh[]; own: BufferGeometry[] } {
    const sources: Mesh[] = [];
    root.traverse((object) => {
      if (isMesh(object) && !('isSkinnedMesh' in object)) sources.push(object);
    });
    const shells: Mesh[] = [];
    const own: BufferGeometry[] = [];
    for (const source of sources) {
      const geometry = source.geometry;
      if (geometry.boundingBox === null) geometry.computeBoundingBox();
      bounds.copy(geometry.boundingBox ?? bounds.makeEmpty());
      if (bounds.isEmpty()) continue;
      bounds.getSize(size);
      bounds.getCenter(center);
      if (this.mask !== null) {
        const mask = new Mesh(geometry, this.mask);
        mask.renderOrder = MASK_ORDER;
        mask.castShadow = false;
        mask.receiveShadow = false;
        source.add(mask);
        shells.push(mask);
      }
      const shown = this.groundAt === null ? geometry : partsAboveGround(source, this.groundAt);
      if (shown !== geometry) own.push(shown);
      const shell = new Mesh(shown, this.rim);
      shell.renderOrder = RIM_ORDER;
      const grow = this.settings.rimWidth * 2;
      shell.scale.set(
        1 + grow / Math.max(size.x, grow),
        1 + grow / Math.max(size.y, grow),
        1 + grow / Math.max(size.z, grow),
      );
      shell.position.set(
        center.x * (1 - shell.scale.x),
        center.y * (1 - shell.scale.y),
        center.z * (1 - shell.scale.z),
      );
      shell.castShadow = false;
      shell.receiveShadow = false;
      source.add(shell);
      shells.push(shell);
    }
    return { shells, own };
  }

  /** Rend l'objet visé à son état de repos (changement de cible, départ du lieu). */
  release(): void {
    const current = this.current;
    if (current === null) return;
    for (const shell of current.shells) shell.removeFromParent();
    for (const geometry of current.own) disposeParts(geometry);
    current.aimable.object.scale.copy(current.baseScale);
    current.aimable.setGlow(0);
    this.current = null;
  }

  /**
   * Après une reconstruction des volumes du lieu: lâche la cible seulement si son objet a été
   * retiré de la scène (refait par son nouvel état). Les autres gardent leur liseré.
   */
  releaseIfDetached(): void {
    if (this.current !== null && this.current.aimable.object.parent === null) this.release();
  }

  dispose(): void {
    this.release();
    this.rim.dispose();
    this.mask?.dispose();
  }
}
