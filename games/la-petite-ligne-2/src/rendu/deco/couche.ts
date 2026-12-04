/**
 * Couche du mode déco dans la scène: la grille de pose autour du meuble tenu (seulement pendant
 * une saisie) et les contours au sol (fantôme posable, refusé, tenu par l'autre, meuble qui gêne).
 * Aplats sans lumière mêlés à l'image, sans passe de plus: un programme, compilé à la première
 * ouverture du mode. Tampons préalloués: un geste réécrit les sommets, il n'alloue rien.
 */
import {
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DoubleSide,
  GLSL3,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  SrcAlphaFactor,
  Vector3,
  Vector4,
  ZeroFactor,
} from 'three';
import type { InkKit } from '../encre/index';
import {
  buildGrid,
  flatBuffer,
  MARK_LOOKS,
  pushMark,
  type DecoMark,
  type FlatBuffer,
  type FloorBox,
  type MarkLook,
} from './geometrie';
import { DECO_VIEW, type DecoViewSettings } from './reglages';

/**
 * Rendu encré: l'aplat se mêle à la couleur et laisse l'image du contour telle quelle (sa sortie
 * auxiliaire a une opacité nulle): ni trait d'encre autour des traits de la grille, ni coupure
 * dans les contours des meubles. Un seul programme, partagé par toute la couche.
 */
const OVERLAY_VERTEX = /* glsl */ `
out vec2 vGround;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vGround = world.xz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;
const OVERLAY_FRAGMENT = /* glsl */ `
layout(location = 0) out highp vec4 gColor;
layout(location = 1) out highp vec4 gAux;
in vec2 vGround;
uniform vec3 uColor;
uniform float uAlpha;
uniform vec4 uClip;
void main() {
  // Rien hors du morceau du logement montré (le vide autour d'une pièce n'a pas de sol).
  if (vGround.x < uClip.x || vGround.y < uClip.y || vGround.x > uClip.z || vGround.y > uClip.w) discard;
  gColor = vec4(uColor, uAlpha);
  gAux = vec4(0.0);
}
`;

/** Bornes du sol montré (x0, y0, x1, y1 de la carte), partagées par les matériaux de la couche. */
const NO_CLIP = new Vector4(-1e6, -1e6, 1e6, 1e6);

function overlayMaterial(
  ink: boolean,
  color: string,
  alpha: number,
  clip: { value: Vector4 },
): Material {
  if (!ink)
    return new MeshBasicMaterial({
      color,
      transparent: true,
      opacity: alpha,
      depthWrite: false,
      side: DoubleSide,
    });
  // Même lecture de la couleur que l'aplat du liseré (`createFlatMaterial`): valeurs telles quelles.
  const value = Number.parseInt(color.slice(1), 16);
  return new ShaderMaterial({
    uniforms: {
      uColor: {
        value: new Vector3(
          ((value >> 16) & 255) / 255,
          ((value >> 8) & 255) / 255,
          (value & 255) / 255,
        ),
      },
      uAlpha: { value: alpha },
      uClip: clip,
    },
    glslVersion: GLSL3,
    vertexShader: OVERLAY_VERTEX,
    fragmentShader: OVERLAY_FRAGMENT,
    // Dessiné avec les opaques (après eux, `renderOrder`), contre leur profondeur: les meubles le
    // cachent. Le mélange s'applique quand même (mélange sur mesure).
    transparent: false,
    depthWrite: false,
    side: DoubleSide,
    blending: CustomBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
  });
}

/** Sommets au plus par sorte de contour: une dizaine de meubles marqués à la fois. */
const MARK_VERTICES = 6 * 400;

function flatMesh(buf: FlatBuffer, material: Material): Mesh {
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(buf.positions, 3);
  const normals = new Float32Array(buf.positions.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setDrawRange(0, buf.count);
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

export class DecoLayer {
  readonly root = new Group();
  private readonly grid = new Group();
  private readonly materials: Material[] = [];
  private readonly geometries: BufferGeometry[] = [];
  private readonly marks: Readonly<Record<MarkLook, { buf: FlatBuffer; mesh: Mesh }>>;
  private shown: readonly DecoMark[] | null = null;
  private readonly clip = { value: NO_CLIP.clone() };

  constructor(
    ink: InkKit | null,
    private readonly settings: DecoViewSettings = DECO_VIEW,
  ) {
    const material = (color: string, alpha: number): Material => {
      const made = overlayMaterial(ink !== null, color, alpha, this.clip);
      this.materials.push(made);
      return made;
    };
    const bands = buildGrid(settings.grid);
    bands.forEach((buf, i) => {
      const alphas = settings.grid.alphas;
      const mesh = flatMesh(
        buf,
        material(settings.grid.color, alphas[Math.min(i, alphas.length - 1)] ?? 1),
      );
      this.geometries.push(mesh.geometry);
      this.grid.add(mesh);
    });
    this.grid.visible = false;
    const made = {} as Record<MarkLook, { buf: FlatBuffer; mesh: Mesh }>;
    for (const look of MARK_LOOKS) {
      const buf = flatBuffer(MARK_VERTICES);
      const mesh = flatMesh(buf, material(settings.marks.colors[look], 1));
      mesh.visible = false;
      this.geometries.push(mesh.geometry);
      made[look] = { buf, mesh };
      this.root.add(mesh);
    }
    this.marks = made;
    this.root.add(this.grid);
    this.root.visible = false;
  }

  /**
   * L'état de l'image: `null` hors du mode déco. La grille suit le meuble tenu à un mètre entier
   * près (ses traits forts restent sur les mètres de la carte); les contours ne se réécrivent que
   * quand ils changent.
   */
  update(
    scene: {
      readonly grid: { readonly x: number; readonly y: number } | null;
      readonly marks: readonly DecoMark[];
      readonly clip: FloorBox | null;
    } | null,
    floor: number,
  ): void {
    this.root.visible = scene !== null;
    if (scene === null) return;
    this.root.position.y = floor;
    const c = scene.clip;
    if (c === null) this.clip.value.copy(NO_CLIP);
    else this.clip.value.set(c.x0, c.y0, c.x1, c.y1);
    const grid = scene.grid;
    this.grid.visible = grid !== null;
    if (grid !== null) this.grid.position.set(Math.round(grid.x), 0, Math.round(grid.y));
    // L'interface ne refait la liste que quand un contour change: la même liste, rien à réécrire.
    if (scene.marks === this.shown) return;
    this.shown = scene.marks;
    for (const look of MARK_LOOKS) this.marks[look].buf.count = 0;
    for (const mark of scene.marks) pushMark(this.marks[mark.look].buf, mark, this.settings.marks);
    for (const look of MARK_LOOKS) {
      const { buf, mesh } = this.marks[look];
      mesh.visible = buf.count > 0;
      const position = mesh.geometry.getAttribute('position');
      if (position instanceof BufferAttribute) {
        position.needsUpdate = true;
        position.clearUpdateRanges();
        position.addUpdateRange(0, buf.count * 3);
      }
      mesh.geometry.setDrawRange(0, buf.count);
    }
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.root.removeFromParent();
  }
}
