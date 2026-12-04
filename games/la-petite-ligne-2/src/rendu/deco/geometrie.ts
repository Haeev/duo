/**
 * Géométrie du mode déco, pure (testée sans WebGL): grille de pose en disque et contours au sol,
 * en minces bandes de triangles posées à plat. Repère du rendu: x vers l'est, y vers le haut,
 * z vers le sud (la carte, y compris). Chaque bande s'écrit dans un tableau préalloué: rien n'est
 * alloué quand le fantôme bouge.
 */
import { DECO_VIEW, type DecoViewSettings } from './reglages';

/** Une emprise au sol (m, repère de la carte). */
export interface FloorBox {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Ce qu'un contour dit: posable, refusé, tenu par l'autre joueur, meuble qui gêne, désigné. */
export type MarkLook = 'ok' | 'refused' | 'other' | 'blocker' | 'focus';
export const MARK_LOOKS: readonly MarkLook[] = ['ok', 'refused', 'other', 'blocker', 'focus'];

export interface DecoMark {
  readonly box: FloorBox;
  /** Façade au sud en rotation 0, sens horaire; `null`: pas de flèche de façade. */
  readonly rotation: 0 | 1 | 2 | 3 | null;
  readonly look: MarkLook;
}

/** Tampon de triangles à plat: positions (x, y, z par sommet) et nombre de sommets écrits. */
export interface FlatBuffer {
  readonly positions: Float32Array;
  count: number;
}

export function flatBuffer(maxVertices: number): FlatBuffer {
  return { positions: new Float32Array(maxVertices * 3), count: 0 };
}

function vertex(buf: FlatBuffer, x: number, y: number, z: number): void {
  const i = buf.count * 3;
  if (i + 3 > buf.positions.length) return;
  buf.positions[i] = x;
  buf.positions[i + 1] = y;
  buf.positions[i + 2] = z;
  buf.count += 1;
}

/** Un triangle tourné vers le haut (sens direct vu du dessus, repère x est, z sud). */
export function pushTriangle(
  buf: FlatBuffer,
  ax: number,
  az: number,
  bx: number,
  bz: number,
  cx: number,
  cz: number,
  y: number,
): void {
  if (buf.count * 3 + 9 > buf.positions.length) return;
  // Vu du dessus avec z vers le sud, le sens direct de Three.js est horaire sur la carte.
  const cross = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (cross > 0) {
    vertex(buf, ax, y, az);
    vertex(buf, cx, y, cz);
    vertex(buf, bx, y, bz);
  } else {
    vertex(buf, ax, y, az);
    vertex(buf, bx, y, bz);
    vertex(buf, cx, y, cz);
  }
}

/** Une bande de `width` mètres de (x0, z0) à (x1, z1), à la hauteur y. */
export function pushStrip(
  buf: FlatBuffer,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  width: number,
  y: number,
): void {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6) return;
  const nx = (-dz / length) * (width / 2);
  const nz = (dx / length) * (width / 2);
  pushTriangle(buf, x0 + nx, z0 + nz, x1 + nx, z1 + nz, x1 - nx, z1 - nz, y);
  pushTriangle(buf, x0 + nx, z0 + nz, x1 - nx, z1 - nz, x0 - nx, z0 - nz, y);
}

/** Une bande en tirets (`dash` plein, `gap` vide), le motif centré sur le segment. */
export function pushDashed(
  buf: FlatBuffer,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  width: number,
  y: number,
  dash: number,
  gap: number,
): void {
  const length = Math.hypot(x1 - x0, z1 - z0);
  if (length < 1e-6) return;
  const period = dash + gap;
  const count = Math.max(1, Math.floor((length + gap) / period));
  const used = count * period - gap;
  const start = (length - used) / 2;
  for (let i = 0; i < count; i++) {
    const a = (start + i * period) / length;
    const b = (start + i * period + dash) / length;
    pushStrip(
      buf,
      x0 + (x1 - x0) * a,
      z0 + (z1 - z0) * a,
      x0 + (x1 - x0) * b,
      z0 + (z1 - z0) * b,
      width,
      y,
    );
  }
}

const FRONT = [
  { x: 0, z: 1 },
  { x: 1, z: 0 },
  { x: 0, z: -1 },
  { x: -1, z: 0 },
] as const;

/**
 * Le contour d'un meuble au sol: trait plein (posable, tenu par l'autre) ou pointillé (refusé,
 * meuble qui gêne), une croix dans un refus, une flèche hors du bord de façade. Retrait d'une
 * demi-épaisseur: le trait reste dans l'emprise.
 */
export function pushMark(
  buf: FlatBuffer,
  mark: DecoMark,
  settings: DecoViewSettings['marks'] = DECO_VIEW.marks,
): void {
  const w = settings.width;
  const y = settings.lift;
  const x0 = mark.box.x0 + w / 2;
  const z0 = mark.box.y0 + w / 2;
  const x1 = mark.box.x1 - w / 2;
  const z1 = mark.box.y1 - w / 2;
  const dashed = mark.look === 'refused' || mark.look === 'blocker';
  const edges: readonly (readonly [number, number, number, number])[] = [
    [x0 - w / 2, z0, x1 + w / 2, z0],
    [x1, z0, x1, z1],
    [x1 + w / 2, z1, x0 - w / 2, z1],
    [x0, z1, x0, z0],
  ];
  for (const [ax, az, bx, bz] of edges) {
    if (dashed) pushDashed(buf, ax, az, bx, bz, w, y, settings.dash, settings.gap);
    else pushStrip(buf, ax, az, bx, bz, w, y);
  }
  if (mark.look === 'refused') {
    pushStrip(buf, x0, z0, x1, z1, w, y);
    pushStrip(buf, x1, z0, x0, z1, w, y);
  }
  if (mark.rotation === null) return;
  const f = FRONT[mark.rotation];
  const cx = (mark.box.x0 + mark.box.x1) / 2;
  const cz = (mark.box.y0 + mark.box.y1) / 2;
  const hx = (mark.box.x1 - mark.box.x0) / 2;
  const hz = (mark.box.y1 - mark.box.y0) / 2;
  // Base de la flèche sur le bord de façade, pointe vers le dehors.
  const bx = cx + f.x * hx;
  const bz = cz + f.z * hz;
  const { length, half } = settings.arrow;
  pushTriangle(
    buf,
    bx + f.z * half,
    bz - f.x * half,
    bx - f.z * half,
    bz + f.x * half,
    bx + f.x * length,
    bz + f.z * length,
    y,
  );
}

/**
 * Grille de pose dans un disque de rayon `radius` autour de l'origine (le meuble tenu, à un mètre
 * entier près: les traits forts tombent sur les mètres de la carte). Un tampon par anneau de
 * fondu: le premier est le plus net. Rend les tampons remplis.
 */
export function buildGrid(settings: DecoViewSettings['grid'] = DECO_VIEW.grid): FlatBuffer[] {
  const { step, radius, fade, strongEvery, fineWidth, strongWidth, lift } = settings;
  const lines = Math.floor(radius / step);
  // Par ligne et par anneau: au plus deux morceaux, deux triangles chacun.
  const perBand = (2 * lines + 1) * 2 * 2 * 6 * 2;
  const bands = fade.map(() => flatBuffer(perBand));
  for (let k = -lines; k <= lines; k++) {
    const c = k * step;
    const width = k % strongEvery === 0 ? strongWidth : fineWidth;
    let inner = 0;
    fade.forEach((share, band) => {
      const outer = share * radius;
      const buf = bands[band];
      if (buf === undefined || Math.abs(c) >= outer) {
        inner = outer;
        return;
      }
      const a = Math.sqrt(Math.max(0, inner * inner - c * c));
      const b = Math.sqrt(outer * outer - c * c);
      inner = outer;
      if (b - a < 1e-3) return;
      for (const sign of a === 0 ? [0] : [-1, 1]) {
        const z0 = sign === 0 ? -b : sign * a;
        const z1 = sign === 0 ? b : sign * b;
        // Ligne nord-sud en x = c, et sa jumelle est-ouest en z = c.
        pushStrip(buf, c, z0, c, z1, width, lift);
        pushStrip(buf, z0, c, z1, c, width, lift);
      }
    });
  }
  return bands;
}
