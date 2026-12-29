/**
 * Moule des décors du voyage: écrit des formes simples dans une seule géométrie indexée, avec leur
 * couleur et leur encre (`aInk`: couche de traits, pièce, nature, morceau). Écrit à la main plutôt
 * que par `inkTag`, qui relit chaque sommet: la scène se construit en quelques millisecondes.
 *
 * La vue est orthographique et son cap ne change pas: les faces tournées à l'opposé (nord, est,
 * dessous) ne se voient jamais, une boîte n'a donc que trois faces sauf si `whole` est levé.
 *
 * Sans Three.js: une forme finie n'est que des tableaux, `RideScene` en fait des géométries. Les
 * morceaux de ville peuvent ainsi tenir dans un lot à part, chargé avec le lieu.
 */
import { inkCode, KIND, LAYER, PAVING_PIECE } from '../encre/couches';

const linear = new Map<string, readonly [number, number, number]>();

/** Une composante d'affichage (sRGB, de 0 à 255) en lumière linéaire, comme `Color` de Three.js. */
function toLinear(byte: number): number {
  const c = byte / 255;
  return c < 0.04045 ? c * 0.0773993808 : (c * 0.9478672986 + 0.0521327014) ** 2.4;
}

function rgb(hex: string): readonly [number, number, number] {
  let value = linear.get(hex);
  if (value === undefined) {
    const n = Number.parseInt(hex.slice(1), 16);
    value = [toLinear((n >> 16) & 255), toLinear((n >> 8) & 255), toLinear(n & 255)];
    linear.set(hex, value);
  }
  return value;
}

/** Une forme finie: ses attributs et son index, prêts pour une géométrie. */
export interface Shape {
  readonly position: Float32Array<ArrayBuffer>;
  readonly normal: Float32Array<ArrayBuffer>;
  readonly color: Float32Array<ArrayBuffer>;
  readonly ink: Float32Array<ArrayBuffer>;
  readonly index: Uint32Array<ArrayBuffer>;
}

export interface Ink {
  readonly layer?: number;
  readonly kind?: number;
  /** Même morceau que la forme d'avant: aucun trait entre les deux. */
  readonly same?: boolean;
}

const PLAIN: Ink = {};

/** Établi commun aux moules, un à la fois: chacun y écrit, puis en emporte une copie à sa taille. */
interface Bench {
  position: Float32Array<ArrayBuffer>;
  normal: Float32Array<ArrayBuffer>;
  color: Float32Array<ArrayBuffer>;
  ink: Float32Array<ArrayBuffer>;
  index: Uint32Array<ArrayBuffer>;
}
let bench: Bench | null = null;

function makeBench(vertices: number, from: Bench | null): Bench {
  const grow = (size: number, old: Float32Array | undefined): Float32Array<ArrayBuffer> => {
    const next = new Float32Array(size);
    if (old !== undefined) next.set(old);
    return next;
  };
  const index = new Uint32Array(vertices * 3);
  if (from !== null) index.set(from.index);
  return {
    position: grow(vertices * 3, from?.position),
    normal: grow(vertices * 3, from?.normal),
    color: grow(vertices * 3, from?.color),
    ink: grow(vertices * 4, from?.ink),
    index,
  };
}

/** Rend la mémoire de l'établi (toutes les formes sont finies). */
export function clearBench(): void {
  bench = null;
}

export class Mold {
  private vertices = 0;
  private corners = 0;
  private pieces = 0;
  private parts = 0;
  private pieceCode = 1;
  private partCode = 1;
  private layer: number = LAYER.plain;
  private kind: number = KIND.none;
  private tint: readonly [number, number, number] = [1, 1, 1];
  private cos = 1;
  private sin = 0;
  private ox = 0;
  private oy = 0;
  private oz = 0;
  /** Toutes les faces des boîtes: pour ce qui tourne (passants) ou se voit de partout. */
  whole = false;
  private work: Bench = (bench ??= makeBench(16384, null));

  /** Nouvel objet: son contour extérieur se trace à l'épaisseur de sa taille (m). */
  piece(size: number): this {
    this.pieces += 1;
    this.pieceCode = inkCode(this.pieces, size);
    return this;
  }

  /**
   * Ce qui se poursuit d'un morceau de ville au suivant (chaussée, eau, tablier, rocher): le numéro
   * que le nuanceur ne fait pas tourner, donc aucun trait à la jointure.
   */
  seamless(): this {
    this.pieceCode = PAVING_PIECE;
    return this;
  }

  /** Pose les formes suivantes en (x, y, z), tournées de `yaw` autour de la verticale. */
  at(x: number, y: number, z: number, yaw = 0): this {
    this.ox = x;
    this.oy = y;
    this.oz = z;
    this.cos = Math.cos(yaw);
    this.sin = Math.sin(yaw);
    return this;
  }

  private start(hex: string, ink: Ink, size: number): void {
    if (ink.same !== true) {
      this.parts += 1;
      this.partCode = inkCode(this.parts, size);
    }
    this.layer = ink.layer ?? LAYER.plain;
    this.kind = ink.kind ?? KIND.none;
    this.tint = rgb(hex);
  }

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    const { cos, sin, tint } = this;
    const at = this.vertices;
    let b = this.work;
    if ((at + 1) * 3 > b.position.length) {
      b = makeBench((b.position.length / 3) * 2, b);
      bench = b;
      this.work = b;
    }
    const i = at * 3;
    b.position[i] = this.ox + x * cos + z * sin;
    b.position[i + 1] = this.oy + y;
    b.position[i + 2] = this.oz + z * cos - x * sin;
    b.normal[i] = nx * cos + nz * sin;
    b.normal[i + 1] = ny;
    b.normal[i + 2] = nz * cos - nx * sin;
    b.color[i] = tint[0];
    b.color[i + 1] = tint[1];
    b.color[i + 2] = tint[2];
    const j = at * 4;
    b.ink[j] = this.layer;
    b.ink[j + 1] = this.pieceCode;
    b.ink[j + 2] = this.kind;
    b.ink[j + 3] = this.partCode;
    this.vertices += 1;
    return at;
  }

  private triangle(a: number, b: number, c: number): void {
    // Jamais plus de trois coins par sommet: l'index grandit avec les sommets.
    const { index } = this.work;
    index[this.corners] = a;
    index[this.corners + 1] = b;
    index[this.corners + 2] = c;
    this.corners += 3;
  }

  /** Quatre coins dans le sens direct vu de face; la normale s'en déduit. */
  private face(c: readonly number[]): void {
    const at = (i: number): number => c[i] ?? 0;
    const ux = at(3) - at(0);
    const uy = at(4) - at(1);
    const uz = at(5) - at(2);
    const vx = at(9) - at(0);
    const vy = at(10) - at(1);
    const vz = at(11) - at(2);
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    nx /= length;
    ny /= length;
    nz /= length;
    const a = this.vertex(at(0), at(1), at(2), nx, ny, nz);
    this.vertex(at(3), at(4), at(5), nx, ny, nz);
    this.vertex(at(6), at(7), at(8), nx, ny, nz);
    this.vertex(at(9), at(10), at(11), nx, ny, nz);
    this.triangle(a, a + 1, a + 2);
    this.triangle(a, a + 2, a + 3);
  }

  /** Plan quelconque à quatre coins (x, y, z à la suite), dans le sens direct vu de face. */
  quad(corners: readonly number[], hex: string, ink: Ink = PLAIN, size = 1): void {
    this.start(hex, ink, size);
    this.face(corners);
  }

  /** Panneau debout face au sud. */
  panel(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z: number,
    hex: string,
    ink: Ink = PLAIN,
  ): void {
    this.start(hex, ink, Math.hypot(x1 - x0, y1 - y0));
    this.face([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]);
  }

  /** Dalle à plat, vue de dessus. */
  slab(
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    y: number,
    hex: string,
    ink: Ink = PLAIN,
  ): void {
    this.start(hex, ink, Math.hypot(x1 - x0, z1 - z0));
    this.face([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0]);
  }

  /** Flèche à quatre pans sur une base carrée (demi-côté `r`): ses deux pans visibles. */
  spire(r: number, y0: number, y1: number, x: number, z: number, hex: string, ink?: Ink): void {
    this.start(hex, ink ?? PLAIN, Math.hypot(2 * r, y1 - y0));
    this.face([x - r, y0, z + r, x + r, y0, z + r, x, y1, z, x, y1, z]);
    this.face([x - r, y0, z - r, x - r, y0, z + r, x, y1, z, x, y1, z]);
  }

  /** Boîte: faces sud, ouest et dessus; toutes si `whole`. */
  box(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    hex: string,
    ink: Ink = PLAIN,
  ): void {
    this.start(hex, ink, Math.hypot(x1 - x0, y1 - y0, z1 - z0));
    this.face([x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1]);
    this.face([x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0]);
    this.face([x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0]);
    if (!this.whole) return;
    this.face([x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0]);
    this.face([x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1]);
    this.face([x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1]);
  }

  /** Barre droite d'épaisseur `t` entre deux points d'un plan debout face au sud. */
  bar(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    z: number,
    t: number,
    hex: string,
    ink: Ink = PLAIN,
  ): void {
    const length = Math.hypot(x1 - x0, y1 - y0) || 1;
    const px = (-(y1 - y0) / length) * (t / 2);
    const py = ((x1 - x0) / length) * (t / 2);
    this.start(hex, ink, length);
    this.face([x0 - px, y0 - py, z, x1 - px, y1 - py, z, x1 + px, y1 + py, z, x0 + px, y0 + py, z]);
  }

  /** Tronc de cône debout (rayons bas et haut), avec son dessus. */
  drum(
    r0: number,
    r1: number,
    y0: number,
    y1: number,
    x: number,
    z: number,
    hex: string,
    segments = 8,
    ink: Ink = PLAIN,
  ): void {
    this.start(hex, ink, Math.hypot(y1 - y0, 2 * Math.max(r0, r1)));
    const slope = (r0 - r1) / Math.max(1e-6, y1 - y0);
    const n = Math.hypot(1, slope);
    for (let i = 0; i <= segments; i += 1) {
      const a = (i / segments) * Math.PI * 2;
      const s = Math.sin(a);
      const c = Math.cos(a);
      const low = this.vertex(x + s * r0, y0, z + c * r0, s / n, slope / n, c / n);
      this.vertex(x + s * r1, y1, z + c * r1, s / n, slope / n, c / n);
      if (i === 0) continue;
      this.triangle(low - 2, low, low + 1);
      this.triangle(low - 2, low + 1, low - 1);
    }
    if (r1 < 0.01) return;
    const top = this.vertex(x, y1, z, 0, 1, 0);
    for (let i = 0; i <= segments; i += 1) {
      const a = (i / segments) * Math.PI * 2;
      const edge = this.vertex(x + Math.sin(a) * r1, y1, z + Math.cos(a) * r1, 0, 1, 0);
      if (i > 0) this.triangle(top, edge - 1, edge);
    }
  }

  /** Boule (houppier, tête), écrasable en hauteur. */
  ball(
    rx: number,
    ry: number,
    rz: number,
    x: number,
    y: number,
    z: number,
    hex: string,
    ink: Ink = PLAIN,
    around = 8,
    up = 5,
  ): void {
    this.start(hex, ink, 2 * Math.max(rx, ry, rz));
    for (let j = 0; j <= up; j += 1) {
      const b = (j / up - 0.5) * Math.PI;
      const flat = Math.cos(b);
      const high = Math.sin(b);
      for (let i = 0; i <= around; i += 1) {
        const a = (i / around) * Math.PI * 2;
        const s = Math.sin(a) * flat;
        const c = Math.cos(a) * flat;
        const v = this.vertex(x + s * rx, y + high * ry, z + c * rz, s, high, c);
        if (i === 0 || j === 0) continue;
        const below = v - around - 1;
        if (j > 1) this.triangle(below - 1, below, v);
        if (j < up) this.triangle(below - 1, v, v - 1);
      }
    }
  }

  get triangles(): number {
    return this.corners / 3;
  }

  finish(): Shape {
    const { position, normal, color, ink, index } = this.work;
    const n = this.vertices;
    return {
      position: position.slice(0, n * 3),
      normal: normal.slice(0, n * 3),
      color: color.slice(0, n * 3),
      ink: ink.slice(0, n * 4),
      index: index.slice(0, this.corners),
    };
  }
}
