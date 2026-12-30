/**
 * Atelier: les quatre caméras et la projection des calques. Tout passe par la vue imposée du
 * moteur (`ViewOverride`): la caméra du jeu est rejouée par un vrai `CameraRig` aux réglages du
 * jeu (même angle, même zoom, mêmes bornes), les autres sont des poses libres. Le moteur n'a que
 * des caméras orthographiques (le rendu encré en dépend): la vue « à hauteur d'œil » est donc une
 * élévation à 1,55 m, pas une perspective. Logique pure, testée dans Node.
 */
import { CameraRig, type CameraSettings, type MapBounds } from '../rendu/camera';
import { closedViewWidth } from '../rendu/cadrage';
import type { ViewOverride } from '../rendu/moteur';
import type { Point, ViewKind } from './types';

const DEG = Math.PI / 180;

/** Hauteur des yeux d'un adulte debout (m). */
export const EYE_HEIGHT = 1.55;
/**
 * Sol tenu chargé devant une vue rasante (m): une élévation porte loin, et seules les tuiles à
 * moins de ce rayon se construisent tout de suite. Au-delà, l'image s'arrête.
 */
const EYE_REACH = 28;

export interface Box {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Ce qu'il faut cadrer quand aucune largeur n'est donnée: une boîte au sol et sa hauteur. */
export interface Framing {
  readonly box: Box;
  readonly height: number;
}

export interface ViewRequest {
  readonly kind: ViewKind;
  /** Point visé, sur la carte du lieu. */
  readonly target: Point;
  readonly yawDeg: number | null;
  readonly pitchDeg: number | null;
  readonly width: number | null;
  /** Bornes de l'espace (la pièce, ou le dehors): la caméra du jeu y reste. */
  readonly bounds: Required<MapBounds>;
  /** Espace clos à cadrer en entier (une pièce), `null` dehors. */
  readonly framing: Framing | null;
  /** Lieu clos à sol déclaré (le wagon): la caméra du jeu le cadre à l'arrivée. */
  readonly closedExtent: { readonly w: number; readonly h: number } | null;
  readonly closedShare: number;
  readonly aspect: number;
  readonly settings: CameraSettings;
  /** Témoins rangés: le moteur ne les dessine pas. */
  readonly hidePlayers: readonly [boolean, boolean];
}

/** Largeur de vue qui fait tenir une boîte (et sa hauteur) à l'écran, pour un lacet et une plongée. */
export function fitWidth(
  framing: Framing,
  yaw: number,
  pitch: number,
  aspect: number,
  margin = 1.12,
): number {
  const w = framing.box.x1 - framing.box.x0;
  const h = framing.box.y1 - framing.box.y0;
  const across = w * Math.abs(Math.cos(yaw)) + h * Math.abs(Math.sin(yaw));
  const deep = w * Math.abs(Math.sin(yaw)) + h * Math.abs(Math.cos(yaw));
  const tall = deep * Math.sin(pitch) + framing.height * Math.cos(pitch);
  return Math.max(across, tall * aspect) * margin;
}

/** La pose imposée au moteur pour une demande de vue. */
export function viewPose(request: ViewRequest): ViewOverride {
  const { kind, target, settings: s, aspect, hidePlayers } = request;
  if (kind === 'jeu') {
    const rig = new CameraRig(s);
    const yawDeg = request.yawDeg ?? s.defaultYawDeg;
    let width = request.width ?? s.defaultWidth;
    if (request.width === null && request.closedExtent !== null)
      width = closedViewWidth(
        request.closedExtent,
        yawDeg * DEG,
        request.closedShare,
        s.minWidth,
        s.defaultWidth,
      );
    rig.set(yawDeg, width);
    rig.snapTo({ x: target.x, y: target.y, speed: 0, facing: 0 }, request.bounds);
    return { ...rig.pose(), hidePlayers, asInGame: true };
  }
  if (kind === 'dessus') {
    const yaw = (request.yawDeg ?? 0) * DEG;
    const pitch = Math.PI / 2;
    const width =
      request.width ??
      (request.framing === null ? 60 : fitWidth(request.framing, yaw, pitch, aspect, 1.08));
    return { x: target.x, y: target.y, yaw, pitch, width, focusHeight: 0, hidePlayers };
  }
  if (kind === 'oeil') {
    const yaw = (request.yawDeg ?? 0) * DEG;
    const pitch = (request.pitchDeg ?? 0) * DEG;
    const width = request.width ?? 7;
    return {
      x: target.x,
      y: target.y,
      yaw,
      pitch,
      width,
      focusHeight: EYE_HEIGHT,
      clipBefore: 0.15,
      reach: Math.max(EYE_REACH, width * 2),
      hidePlayers,
    };
  }
  const yaw = (request.yawDeg ?? s.defaultYawDeg) * DEG;
  const pitch = Math.min(90, Math.max(5, request.pitchDeg ?? 35)) * DEG;
  // Une pièce se cadre entière, visée à mi-hauteur: ses murs tiennent dans l'image.
  const framed = request.width === null ? request.framing : null;
  const width =
    request.width ??
    (request.framing === null ? s.defaultWidth : fitWidth(request.framing, yaw, pitch, aspect));
  return {
    x: target.x,
    y: target.y,
    yaw,
    pitch,
    width,
    focusHeight: framed === null ? s.focusHeight : framed.height / 2,
    ...(pitch < 20 * DEG ? { reach: Math.max(EYE_REACH, width * 2) } : {}),
    hidePlayers,
  };
}

/** De la carte du lieu aux points de l'image, et retour: la même géométrie que la caméra du moteur. */
export interface Projection {
  readonly width: number;
  readonly height: number;
  readonly pxPerMetre: number;
  readonly yaw: number;
  readonly pitch: number;
  /** Point de la carte (m) à la hauteur `h` au-dessus du sol affiché, vers l'image. */
  toScreen(x: number, y: number, h?: number): { x: number; y: number };
  /** Point de l'image vers le sol plan (hauteur 0, ou celle du sol visé en étages); `null` si la vue rase l'horizon. */
  toGround(px: number, py: number): Point | null;
}

export function projection(
  pose: ViewOverride,
  defaultFocusHeight: number,
  width: number,
  height: number,
  groundAt: (x: number, y: number) => number,
  /** Altitude du sol visé (lieu en étages, ADR 0028): le moteur y monte sa caméra. */
  base = 0,
): Projection {
  const cosY = Math.cos(pose.yaw);
  const sinY = Math.sin(pose.yaw);
  const cosP = Math.cos(pose.pitch);
  const sinP = Math.sin(pose.pitch);
  const focus = (pose.focusHeight ?? defaultFocusHeight) + base;
  const scale = width / pose.width;
  // Repère Three.js (X est, Y haut, Z sud): droite et haut de l'écran, et direction vers la caméra.
  const right = { x: cosY, z: sinY };
  const up = { x: sinY * sinP, y: cosP, z: -cosY * sinP };
  const back = { x: -sinY * cosP, y: sinP, z: cosY * cosP };
  return {
    width,
    height,
    pxPerMetre: scale,
    yaw: pose.yaw,
    pitch: pose.pitch,
    toScreen(x, y, h = 0) {
      const dx = x - pose.x;
      const dy = h + groundAt(x, y) - focus;
      const dz = y - pose.y;
      return {
        x: width / 2 + (dx * right.x + dz * right.z) * scale,
        y: height / 2 - (dx * up.x + dy * up.y + dz * up.z) * scale,
      };
    },
    toGround(px, py) {
      if (sinP < 0.05) return null;
      const a = (px - width / 2) / scale;
      const b = (height / 2 - py) / scale;
      // Le point de l'écran, reculé le long de l'axe de vue jusqu'au sol visé.
      const t = (base - focus - b * up.y) / back.y;
      return {
        x: pose.x + a * right.x + b * up.x + t * back.x,
        y: pose.y + a * right.z + b * up.z + t * back.z,
      };
    },
  };
}

/** Rectangle du sol vu dans l'image (boîte englobante des quatre coins), `null` à l'horizon. */
export function groundFrame(proj: Projection): Box | null {
  const corners = [
    proj.toGround(0, 0),
    proj.toGround(proj.width, 0),
    proj.toGround(0, proj.height),
    proj.toGround(proj.width, proj.height),
  ];
  let box: Box | null = null;
  for (const c of corners) {
    if (c === null) return null;
    box =
      box === null
        ? { x0: c.x, y0: c.y, x1: c.x, y1: c.y }
        : {
            x0: Math.min(box.x0, c.x),
            y0: Math.min(box.y0, c.y),
            x1: Math.max(box.x1, c.x),
            y1: Math.max(box.y1, c.y),
          };
  }
  return box;
}

export function intersect(a: Box, b: Box): Box {
  return {
    x0: Math.max(a.x0, b.x0),
    y0: Math.max(a.y0, b.y0),
    x1: Math.min(a.x1, b.x1),
    y1: Math.min(a.y1, b.y1),
  };
}
