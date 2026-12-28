/**
 * Fabrique de géométries fusionnées à couleurs de sommets (sol d'une tuile, murs, toits) et
 * maillage fusionné dont on peut effacer une partie (un bâtiment) sans rien recréer: les parties
 * pleines se dessinent par groupes, la partie effacée par une copie transparente qui partage la
 * géométrie. Un appel de dessin tant que rien ne s'efface.
 */
import { BufferAttribute, BufferGeometry, Color, Mesh, type Material } from 'three';
import { inkCode, KIND, LAYER } from '../encre/couches';
import { packBays } from './codes-de-travee';
import type { BoxItem, FacadeQuad } from './terrain-rendu';
import { boundsSteps, drain, Numbers } from './etapes';
import {
  CITY_SETTINGS,
  EDIFICE_SHIFT,
  HOUSE_SHIFT,
  NEVER_LIT,
  PAINTED_KIND,
  STATION_SHIFT,
} from './reglages-immeubles';

const scratch = new Color();

function fractOf(x: number): number {
  return x - Math.floor(x);
}

export class GeometryBuilder {
  private readonly positions = new Numbers();
  private readonly normals = new Numbers();
  private readonly colors = new Numbers();
  private readonly indices = new Numbers();
  /** Rendu encré (`aInk`): couche, code de pièce, nature, code de morceau, par sommet. */
  private readonly inks = new Numbers();
  private layer = 0;
  private kind = 0;
  private pieceCode = 0;
  private partCode = 0;
  private pieces = 0;
  private parts = 0;
  /** Parties nommées: début et nombre d'index. */
  readonly ranges = new Map<string, { start: number; count: number }>();
  private open: { id: string; start: number; vertex: number } | null = null;
  /**
   * Façades peintes (ADR 0027), si le constructeur les demande: par sommet, variante, hauteur du
   * rez-de-chaussée, d'un étage, largeur de travée (`aFacade`), puis place le long du lot, porte,
   * tirage du lot et codes de ses travées marchandes (`aSpan`). Tout sommet en porte: les
   * attributs restent alignés.
   */
  private readonly facadeData: Numbers | null;
  private readonly spanData: Numbers | null;
  private facadeNow: readonly [number, number, number, number] = [0, 0, 0, 0];
  private spanNow: readonly [number, number, number, number] = [0, -1, 0, 0];

  constructor(withFacades = false) {
    this.facadeData = withFacades ? new Numbers() : null;
    this.spanData = withFacades ? new Numbers() : null;
  }

  /** Attributs de façade des sommets qui suivent (constructeur à façades seulement). */
  private pushFacade(u: number): void {
    if (this.facadeData === null || this.spanData === null) return;
    this.facadeData.push(...this.facadeNow);
    this.spanData.push(u, this.spanNow[1], this.spanNow[2], this.spanNow[3]);
  }

  /**
   * Ce que peint le programme des façades sur les faces qui suivent, hors lot de façade: nature
   * (`PAINTED_KIND`) et ses trois nombres (`aFacade`), puis les deux du milieu de `aSpan`.
   */
  paintAs(
    facade: readonly [number, number, number, number],
    span: readonly [number, number] = [0, 0],
  ): void {
    this.facadeNow = facade;
    this.spanNow = [0, span[0], span[1], 0];
  }

  get indexCount(): number {
    return this.indices.length;
  }

  /** Rendu encré: couche de traits et nature (`KIND`, plus `SWAP`) de ce qui suit. */
  setInk(layer: number, kind = 0): void {
    this.layer = layer;
    this.kind = kind;
  }

  /**
   * Rendu encré: pièce imposée à ce qui suit (0: aucune, le sol). Le même code d'une tuile à
   * l'autre ne laisse aucun trait à leur raccord (un dallage qui continue).
   */
  piece(code: number): void {
    this.pieceCode = code;
  }

  /**
   * Rendu encré, sol en relief seulement (qui n'a ni pièce ni morceau): distance à l'eau (m) de
   * ce qui suit, bornée à 2. Près de l'eau, le nuanceur montre la terre de la berge.
   */
  shore(distance: number): void {
    this.partCode = 1 + Math.min(2, Math.max(0, distance));
  }

  /** Rendu encré: morceau suivant (son trait intérieur), classé d'après `diagonal` (m); `null`: aucun. */
  part(diagonal: number | null): void {
    this.partCode = diagonal === null ? 0 : inkCode(this.parts++, diagonal);
  }

  /**
   * Nappe à sommets partagés et normales lissées (sol en relief): positions et normales à plat
   * (x, y, z par sommet), triangles par index dans la nappe.
   */
  sheet(
    positions: readonly number[],
    normals: readonly number[],
    indices: readonly number[],
    color: Color,
    /** Distance à l'eau de chaque sommet (m, voir `shore`); absente: celle posée par `shore`. */
    shores?: readonly number[],
  ): void {
    const start = this.positions.length / 3;
    for (let i = 0; i < positions.length; i += 3) {
      this.positions.push(positions[i] ?? 0, positions[i + 1] ?? 0, positions[i + 2] ?? 0);
      this.normals.push(normals[i] ?? 0, normals[i + 1] ?? 1, normals[i + 2] ?? 0);
      this.colors.push(color.r, color.g, color.b);
      const shore = shores?.[i / 3];
      this.inks.push(
        this.layer,
        this.pieceCode,
        this.kind,
        shore === undefined ? this.partCode : 1 + Math.min(2, Math.max(0, shore)),
      );
      this.pushFacade(0);
    }
    for (const index of indices) this.indices.push(start + index);
  }

  begin(id: string): void {
    this.open = { id, start: this.indices.length, vertex: this.positions.length / 3 };
  }

  /** Code de pièce de la partie ouverte: sa classe de taille vient de sa boîte, mesurée ici. */
  private closePiece(from: number): void {
    const to = this.positions.length / 3;
    if (to <= from) return;
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = from; i < to; i++)
      for (let a = 0; a < 3; a++) {
        const value = this.positions.at(i * 3 + a);
        lo[a] = Math.min(lo[a] ?? value, value);
        hi[a] = Math.max(hi[a] ?? value, value);
      }
    const diagonal = Math.hypot(
      (hi[0] ?? 0) - (lo[0] ?? 0),
      (hi[1] ?? 0) - (lo[1] ?? 0),
      (hi[2] ?? 0) - (lo[2] ?? 0),
    );
    const code = inkCode(this.pieces++, diagonal);
    for (let i = from; i < to; i++) this.inks.set(i * 4 + 1, code);
  }

  end(): void {
    if (this.open === null) return;
    this.closePiece(this.open.vertex);
    const count = this.indices.length - this.open.start;
    if (count > 0) this.ranges.set(this.open.id, { start: this.open.start, count });
    this.open = null;
  }

  /** Quadrilatère (quatre coins dans l'ordre trigonométrique vu de la face), une couleur par coin. */
  quad(
    corners: readonly (readonly [number, number, number])[],
    normal: readonly [number, number, number],
    colors: readonly Color[],
    /** Façade peinte: place de chaque coin le long du lot (m). */
    us?: readonly number[],
  ): void {
    const start = this.positions.length / 3;
    corners.forEach((corner, k) => {
      this.positions.push(corner[0], corner[1], corner[2]);
      this.normals.push(normal[0], normal[1], normal[2]);
      const color = colors[k] ?? colors[0] ?? scratch.set('#ffffff');
      this.colors.push(color.r, color.g, color.b);
      this.inks.push(this.layer, this.pieceCode, this.kind, this.partCode);
      this.pushFacade(us?.[k] ?? 0);
    });
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  triangle(
    corners: readonly (readonly [number, number, number])[],
    normal: readonly [number, number, number],
    color: Color,
  ): void {
    const start = this.positions.length / 3;
    for (const corner of corners) {
      this.positions.push(corner[0], corner[1], corner[2]);
      this.normals.push(normal[0], normal[1], normal[2]);
      this.colors.push(color.r, color.g, color.b);
      this.inks.push(this.layer, this.pieceCode, this.kind, this.partCode);
      this.pushFacade(0);
    }
    this.indices.push(start, start + 1, start + 2);
  }

  /** Boîte (centre au sol x, z; bas `base`), tournée de `yaw` autour de Y; sans face du dessous. */
  box(item: BoxItem, color?: Color): void {
    const c = color ?? scratch.set(item.color);
    // Encre: chaque boîte est un morceau (son trait intérieur), et une pièce à elle hors de toute
    // partie ouverte (un rail, une traverse); sa couche et sa nature peuvent lui être propres.
    const first = this.positions.length / 3;
    const saved = [this.layer, this.kind, this.partCode] as const;
    if (item.layer !== undefined) this.layer = LAYER[item.layer];
    if (item.glow !== undefined) this.kind = item.glow === 'window' ? KIND.window : KIND.flame;
    this.partCode = inkCode(this.parts++, Math.hypot(item.w, item.h, item.d));
    const cos = Math.cos(item.yaw);
    const sin = Math.sin(item.yaw);
    const hw = item.w / 2;
    const hd = item.d / 2;
    const y0 = item.base;
    const y1 = item.base + item.h;
    // Coin local (u le long de w, v le long de d) vers le monde: rotation de lacet (Y vers le haut).
    const at = (u: number, v: number, y: number): [number, number, number] => [
      item.x + u * cos + v * sin,
      y,
      item.z - u * sin + v * cos,
    ];
    const n = (u: number, v: number): [number, number, number] => [
      u * cos + v * sin,
      0,
      -u * sin + v * cos,
    ];
    const cs = [c];
    this.quad([at(-hw, -hd, y1), at(-hw, hd, y1), at(hw, hd, y1), at(hw, -hd, y1)], [0, 1, 0], cs);
    this.quad([at(-hw, hd, y1), at(-hw, hd, y0), at(hw, hd, y0), at(hw, hd, y1)], n(0, 1), cs);
    this.quad([at(hw, -hd, y1), at(hw, -hd, y0), at(-hw, -hd, y0), at(-hw, -hd, y1)], n(0, -1), cs);
    this.quad([at(hw, hd, y1), at(hw, hd, y0), at(hw, -hd, y0), at(hw, -hd, y1)], n(1, 0), cs);
    this.quad([at(-hw, -hd, y1), at(-hw, -hd, y0), at(-hw, hd, y0), at(-hw, hd, y1)], n(-1, 0), cs);
    [this.layer, this.kind, this.partCode] = saved;
    if (this.open === null) this.closePiece(first);
  }

  /**
   * Lot de façade peint (ADR 0027): un seul quadrilatère du sol à la corniche, un morceau à lui
   * (un trait sépare deux lots voisins). Constructeur à façades seulement.
   */
  facade(quad: FacadeQuad, color: Color): void {
    const savedPart = this.partCode;
    const length = Math.hypot(quad.x1 - quad.x0, quad.z1 - quad.z0);
    const bottom = quad.bottom ?? 0;
    this.partCode = inkCode(this.parts++, Math.hypot(length, quad.top));
    if (quad.fronton !== undefined) {
      this.frontonShape(quad, color, length);
      this.partCode = savedPart;
      return;
    }
    /** Un morceau de la face, de `from` à `to` (m); `u`: place peinte de son bout gauche. */
    const strip = (from: number, to: number, u = 0): void => {
      const at = (d: number, y: number): [number, number, number] => [
        quad.x0 + ((quad.x1 - quad.x0) * d) / length,
        y,
        quad.z0 + ((quad.z1 - quad.z0) * d) / length,
      ];
      this.quad(
        [at(from, quad.top), at(from, bottom), at(to, bottom), at(to, quad.top)],
        [quad.nx, 0, quad.nz],
        [color],
        [u, u, u + to - from, u + to - from],
      );
    };
    // Rang du commerce tenu dans la partie entière (0: boutique anonyme, `NEVER_LIT`: jamais), tirage
    // du lot sur 8 bits dans l'autre: un flottant exact.
    const slot = quad.slot === undefined ? 0 : quad.slot < 0 ? NEVER_LIT : quad.slot + 1;
    if (quad.dial !== undefined) {
      // Face de tour: cadran (hauteur du centre, rayon), largeur de la face, tirage.
      this.facadeNow = [PAINTED_KIND.tower, quad.dial.y, quad.dial.radius, quad.seed];
      this.spanNow = [0, length, 0, 0];
      strip(0, length);
    } else if (quad.plaque !== undefined) {
      // Le nom se lit comme celui d'un fronton, dont on compense les marges.
      const { margin, inset } = CITY_SETTINGS.station.fronton.band;
      const high = quad.top - bottom + inset * 2;
      this.facadeNow = [PAINTED_KIND.plaque, bottom - inset, high, quad.plaque.sign];
      this.spanNow = [0, length + margin * 2, slot, 0];
      strip(0, length, margin);
    } else {
      const shift =
        (quad.station === true ? STATION_SHIFT : quad.edifice === true ? EDIFICE_SHIFT : 0) +
        (quad.slot === undefined ? 0 : HOUSE_SHIFT);
      const codes = quad.bays ?? [];
      let from = 0;
      let first = 0;
      const runs = quad.runs ?? [{ bays: Math.max(1, codes.length), bay: quad.bay, door: true }];
      runs.forEach((run, k) => {
        const to = k === runs.length - 1 ? length : from + run.bay * run.bays;
        const draw = Math.floor(((quad.seed + k * 0.37) % 1) * 256) / 256;
        this.facadeNow = [quad.variant + shift, quad.ground, quad.floor, run.bay];
        this.spanNow = [
          0,
          run.door && quad.door >= 0 ? quad.door - from : -1,
          slot + draw,
          packBays(codes.slice(first, first + run.bays)),
        ];
        strip(from, to);
        from = to;
        first += run.bays;
      });
    }
    this.partCode = savedPart;
  }

  /**
   * Fronton de gare: une face peinte en pentagone (attique au nom, fronton triangulaire à
   * horloge) posée sur la corniche, plus son épaisseur de pierre (deux rampants, deux flancs de
   * l'attique), d'un seul morceau. Le programme des façades peint la face (`PAINTED_KIND.fronton`):
   * pied de l'attique, hauteur de l'attique, colonne du nom dans l'atlas; largeur et hauteur du
   * fronton dans `aSpan`.
   */
  private frontonShape(quad: FacadeQuad, color: Color, length: number): void {
    const f = quad.fronton;
    if (f === undefined) return;
    const y0 = quad.bottom ?? 0;
    const y1 = y0 + f.attic;
    const y2 = y1 + f.peak;
    const mx = (quad.x0 + quad.x1) / 2;
    const mz = (quad.z0 + quad.z1) / 2;
    const bx = -quad.nx * f.depth;
    const bz = -quad.nz * f.depth;
    this.facadeNow = [PAINTED_KIND.fronton, y0, f.attic, f.sign];
    this.spanNow = [0, length, f.peak, 0];
    const n: [number, number, number] = [quad.nx, 0, quad.nz];
    this.quad(
      [
        [quad.x0, y1, quad.z0],
        [quad.x0, y0, quad.z0],
        [quad.x1, y0, quad.z1],
        [quad.x1, y1, quad.z1],
      ],
      n,
      [color],
      [0, 0, length, length],
    );
    const start = this.positions.length / 3;
    for (const [x, y, z, u] of [
      [quad.x0, y1, quad.z0, 0],
      [quad.x1, y1, quad.z1, length],
      [mx, y2, mz, length / 2],
    ] as const) {
      this.positions.push(x, y, z);
      this.normals.push(...n);
      this.colors.push(color.r, color.g, color.b);
      this.inks.push(this.layer, this.pieceCode, this.kind, this.partCode);
      this.pushFacade(u);
    }
    this.indices.push(start, start + 1, start + 2);
    // Épaisseur: aplat de la teinte du fronton (pierre), sans peinture.
    this.facadeNow = [PAINTED_KIND.plain, 0, 0, 0];
    const half = length / 2;
    const slope = Math.hypot(half, f.peak);
    for (const [ax, az, side] of [
      [quad.x0, quad.z0, -1],
      [quad.x1, quad.z1, 1],
    ] as const) {
      // Rampant: du coin de l'attique au sommet, sur toute l'épaisseur.
      const ux = (quad.x1 - quad.x0) / length;
      const uz = (quad.z1 - quad.z0) / length;
      const up: [number, number, number] = [
        (ux * side * f.peak) / slope,
        half / slope,
        (uz * side * f.peak) / slope,
      ];
      // Les coins tournent dans l'autre sens d'un côté à l'autre: chaque face regarde dehors.
      const slopeCorners: [number, number, number][] = [
        [ax, y1, az],
        [mx, y2, mz],
        [mx + bx, y2, mz + bz],
        [ax + bx, y1, az + bz],
      ];
      const flankCorners: [number, number, number][] = [
        [ax + bx, y1, az + bz],
        [ax + bx, y0, az + bz],
        [ax, y0, az],
        [ax, y1, az],
      ];
      if (side > 0) {
        slopeCorners.reverse();
        flankCorners.reverse();
      }
      this.quad(slopeCorners, up, [color]);
      this.quad(flankCorners, [ux * side, 0, uz * side], [color]);
    }
    this.spanNow = [0, -1, 0, 0];
  }

  /**
   * Toit en croupe: quatre pans de même pente, faîtage le long de X (`alongX`) ou de Z, réduit à
   * un point quand l'emprise est carrée (pavillon). Avec `paint` (constructeur à façades), chaque
   * pan porte ses attributs de zinc: hauteur de l'égout et du faîtage, tirage du pan, et la place
   * le long de son égout (les joints debout courent dans le sens de la pente).
   */
  hip(roof: {
    cx: number;
    cz: number;
    w: number;
    d: number;
    base: number;
    ridge: number;
    alongX: boolean;
    color: string;
    paint?: 'zinc' | 'gravel';
    seed?: number;
  }): void {
    const cs = [scratch.set(roof.color)];
    const savedPart = this.partCode;
    this.partCode = inkCode(this.parts++, Math.hypot(roof.w, roof.d, roof.ridge));
    const top = roof.base + roof.ridge;
    // Repère local: a le long du faîtage, b en travers; vers le monde selon `alongX`.
    const half = (roof.alongX ? roof.w : roof.d) / 2;
    const run = (roof.alongX ? roof.d : roof.w) / 2;
    const ridgeHalf = Math.max(0, half - run);
    const world = (a: number, b: number, y: number): [number, number, number] =>
      roof.alongX ? [roof.cx + a, y, roof.cz + b] : [roof.cx + b, y, roof.cz + a];
    const dir = (a: number, b: number): [number, number] => (roof.alongX ? [a, b] : [b, a]);
    const len = Math.hypot(run, roof.ridge);
    // Pans: dehors (a, b local), milieu de l'égout, demi-longueur de l'égout, milieu et
    // demi-longueur du haut du pan (0: une pointe), à droite vu du dehors.
    const faces: readonly {
      out: [number, number];
      eave: [number, number];
      eaveHalf: number;
      crest: [number, number];
      crestHalf: number;
      right: [number, number];
    }[] = [
      {
        out: [0, 1],
        eave: [0, run],
        eaveHalf: half,
        crest: [0, 0],
        crestHalf: ridgeHalf,
        right: [1, 0],
      },
      {
        out: [0, -1],
        eave: [0, -run],
        eaveHalf: half,
        crest: [0, 0],
        crestHalf: ridgeHalf,
        right: [-1, 0],
      },
      {
        out: [1, 0],
        eave: [half, 0],
        eaveHalf: run,
        crest: [ridgeHalf, 0],
        crestHalf: 0,
        right: [0, -1],
      },
      {
        out: [-1, 0],
        eave: [-half, 0],
        eaveHalf: run,
        crest: [-ridgeHalf, 0],
        crestHalf: 0,
        right: [0, 1],
      },
    ];
    faces.forEach((f, k) => {
      // Le sens de rotation se garde quand on échange les axes: on retourne la droite.
      const flip = roof.alongX ? 1 : -1;
      const rx = f.right[0] * flip;
      const rz = f.right[1] * flip;
      const [ox, oz] = f.out;
      const at = (c: [number, number], s: number, y: number): [number, number, number] =>
        world(c[0] + rx * s, c[1] + rz * s, y);
      const [nx, nz] = dir(ox * (roof.ridge / len), oz * (roof.ridge / len));
      if (roof.paint === 'zinc') {
        const seed = roof.seed ?? 0;
        this.paintAs([
          PAINTED_KIND.zinc,
          roof.base,
          top,
          seed < 0 ? -1 : fractOf(seed + k * 0.237),
        ]);
      }
      this.quad(
        [
          at(f.crest, -f.crestHalf, top),
          at(f.eave, -f.eaveHalf, roof.base),
          at(f.eave, f.eaveHalf, roof.base),
          at(f.crest, f.crestHalf, top),
        ],
        [nx, run / len, nz],
        cs,
        [f.eaveHalf - f.crestHalf, 0, f.eaveHalf * 2, f.eaveHalf + f.crestHalf],
      );
    });
    this.partCode = savedPart;
  }

  /** Dalle plate (toit-terrasse), peinte en gravillon par le constructeur à façades. */
  flat(roof: {
    cx: number;
    cz: number;
    w: number;
    d: number;
    base: number;
    color: string;
    paint?: 'zinc' | 'gravel';
    seed?: number;
  }): void {
    const savedPart = this.partCode;
    this.partCode = inkCode(this.parts++, Math.hypot(roof.w, roof.d));
    if (roof.paint === 'gravel') this.paintAs([PAINTED_KIND.gravel, roof.base, 0, roof.seed ?? 0]);
    const hx = roof.w / 2;
    const hz = roof.d / 2;
    const y = roof.base;
    this.quad(
      [
        [roof.cx - hx, y, roof.cz - hz],
        [roof.cx - hx, y, roof.cz + hz],
        [roof.cx + hx, y, roof.cz + hz],
        [roof.cx + hx, y, roof.cz - hz],
      ],
      [0, 1, 0],
      [scratch.set(roof.color)],
    );
    this.partCode = savedPart;
  }

  /** Toit à deux pans: faîtage le long de X (`alongX`) ou de Z, pignons compris. */
  gable(roof: {
    cx: number;
    cz: number;
    w: number;
    d: number;
    base: number;
    ridge: number;
    alongX: boolean;
    color: string;
  }): void {
    const c = scratch.set(roof.color);
    const cs = [c];
    const savedPart = this.partCode;
    this.partCode = inkCode(this.parts++, Math.hypot(roof.w, roof.d, roof.ridge));
    const top = roof.base + roof.ridge;
    const y = roof.base;
    const { cx, cz } = roof;
    if (roof.alongX) {
      const hx = roof.w / 2;
      const hz = roof.d / 2;
      const len = Math.hypot(hz, roof.ridge);
      const ny = hz / len;
      const nz = roof.ridge / len;
      this.quad(
        [
          [cx - hx, top, cz],
          [cx - hx, y, cz + hz],
          [cx + hx, y, cz + hz],
          [cx + hx, top, cz],
        ],
        [0, ny, nz],
        cs,
      );
      this.quad(
        [
          [cx + hx, top, cz],
          [cx + hx, y, cz - hz],
          [cx - hx, y, cz - hz],
          [cx - hx, top, cz],
        ],
        [0, ny, -nz],
        cs,
      );
      const g = hx - 0.3;
      this.triangle(
        [
          [cx + g, y, cz + hz - 0.3],
          [cx + g, y, cz - hz + 0.3],
          [cx + g, top - 0.05, cz],
        ],
        [1, 0, 0],
        c,
      );
      this.triangle(
        [
          [cx - g, y, cz - hz + 0.3],
          [cx - g, y, cz + hz - 0.3],
          [cx - g, top - 0.05, cz],
        ],
        [-1, 0, 0],
        c,
      );
    } else {
      const hx = roof.w / 2;
      const hz = roof.d / 2;
      const len = Math.hypot(hx, roof.ridge);
      const ny = hx / len;
      const nx = roof.ridge / len;
      this.quad(
        [
          [cx, top, cz + hz],
          [cx + hx, y, cz + hz],
          [cx + hx, y, cz - hz],
          [cx, top, cz - hz],
        ],
        [nx, ny, 0],
        cs,
      );
      this.quad(
        [
          [cx, top, cz - hz],
          [cx - hx, y, cz - hz],
          [cx - hx, y, cz + hz],
          [cx, top, cz + hz],
        ],
        [-nx, ny, 0],
        cs,
      );
      const g = hz - 0.3;
      this.triangle(
        [
          [cx - hx + 0.3, y, cz + g],
          [cx + hx - 0.3, y, cz + g],
          [cx, top - 0.05, cz + g],
        ],
        [0, 0, 1],
        c,
      );
      this.triangle(
        [
          [cx + hx - 0.3, y, cz - g],
          [cx - hx + 0.3, y, cz - g],
          [cx, top - 0.05, cz - g],
        ],
        [0, 0, -1],
        c,
      );
    }
    this.partCode = savedPart;
  }

  /** Géométrie finale, `null` si vide. L'appelant la suit et la libère. */
  build(): BufferGeometry | null {
    return drain(this.steps());
  }

  /** La géométrie finie, par étapes (`etapes.ts`): une tuile de ville en a des dizaines de milliers. */
  *steps(): Generator<void, BufferGeometry | null> {
    if (this.indices.length === 0) return null;
    const geometry = new BufferGeometry();
    for (const [name, list, size] of [
      ['position', this.positions, 3],
      ['normal', this.normals, 3],
      ['color', this.colors, 3],
      ['aInk', this.inks, 4],
      ['aFacade', this.facadeData, 4],
      ['aSpan', this.spanData, 4],
    ] as const) {
      if (list === null) continue;
      const array = yield* list.copyTo(new Float32Array(list.length));
      geometry.setAttribute(name, new BufferAttribute(array, size));
    }
    const faces = yield* this.indices.copyTo(new Uint32Array(this.indices.length));
    geometry.setIndex(new BufferAttribute(faces, 1));
    yield* boundsSteps(geometry);
    return geometry;
  }
}

/**
 * Maillage fusionné dont chaque partie nommée peut s'effacer en fondu. Le maillage principal
 * dessine par groupes tout ce qui est plein; chaque partie effacée a sa copie transparente.
 */
export class FadingMesh {
  readonly mesh: Mesh;
  private readonly faded = new Map<string, { mesh: Mesh; material: Material }>();
  private readonly total: number;

  constructor(
    readonly geometry: BufferGeometry,
    private readonly material: Material,
    private readonly ranges: ReadonlyMap<string, { start: number; count: number }>,
  ) {
    this.total = geometry.index?.count ?? 0;
    this.mesh = new Mesh(geometry, [material]);
    this.regroup();
  }

  has(id: string): boolean {
    return this.ranges.has(id);
  }

  /** Opacité d'une partie (1: pleine). */
  setOpacity(id: string, opacity: number): void {
    const range = this.ranges.get(id);
    if (range === undefined) return;
    const current = this.faded.get(id);
    if (opacity >= 1) {
      if (current === undefined) return;
      current.mesh.removeFromParent();
      current.material.dispose();
      this.faded.delete(id);
      this.regroup();
      return;
    }
    if (current !== undefined) {
      (current.material as Material & { opacity: number }).opacity = opacity;
      // Effacée tout à fait (souches d'un toit effacé): plus d'appel du tout.
      current.mesh.visible = opacity > 0.002;
      return;
    }
    const material = this.material.clone();
    material.transparent = true;
    material.depthWrite = false;
    material.opacity = opacity;
    const mesh = new Mesh(this.geometry, material);
    // La copie ne dessine que sa partie: une géométrie partagée, une plage d'index à elle, le
    // temps de son appel (passe principale et passe d'ombre).
    const narrow = (): void => {
      this.geometry.setDrawRange(range.start, range.count);
    };
    const widen = (): void => {
      this.geometry.setDrawRange(0, Infinity);
    };
    mesh.onBeforeRender = narrow;
    mesh.onAfterRender = widen;
    mesh.onBeforeShadow = narrow;
    mesh.onAfterShadow = widen;
    mesh.castShadow = this.mesh.castShadow;
    mesh.receiveShadow = true;
    mesh.name = `${this.mesh.name}-fondu`;
    mesh.visible = opacity > 0.002;
    this.mesh.parent?.add(mesh);
    this.faded.set(id, { mesh, material });
    this.regroup();
  }

  /** Groupes du maillage principal: tout l'index sauf les parties effacées. */
  private regroup(): void {
    const geometry = this.geometry;
    geometry.clearGroups();
    const holes = [...this.faded.keys()]
      .map((id) => this.ranges.get(id))
      .filter((r): r is { start: number; count: number } => r !== undefined)
      .sort((a, b) => a.start - b.start);
    let at = 0;
    for (const hole of holes) {
      if (hole.start > at) geometry.addGroup(at, hole.start - at, 0);
      at = Math.max(at, hole.start + hole.count);
    }
    if (at < this.total) geometry.addGroup(at, this.total - at, 0);
  }

  get fadedCount(): number {
    return this.faded.size;
  }

  dispose(): void {
    for (const { mesh, material } of this.faded.values()) {
      mesh.removeFromParent();
      material.dispose();
    }
    this.faded.clear();
    this.mesh.removeFromParent();
  }
}
