/**
 * Les géométries d'une pièce (rendu encré, ADR 0023), tirées de son plan (`pieces.ts`) et de son
 * style: le relief vient d'abord de la géométrie (lames et carreaux posés un à un, lambris de
 * planches, plinthes, embrasures, huisseries), le nuanceur n'y ajoute que la matière et la
 * lumière. Chaque mur existe en deux formes: entière (mur du fond: enduit, lambris, pan de bois,
 * fenêtres, appliques) et coupée (mur du devant: un soubassement bas à tranche pleine).
 * `grand-lieu.ts` montre l'une ou l'autre selon la caméra. Une coque jamais dessinée (plafond et
 * murs pleins percés des seules fenêtres) porte l'ombre: le soleil n'entre que par les fenêtres.
 * Tout est en boîtes droites, dans le repère du lieu.
 */
import { BufferGeometry, Color, Float32BufferAttribute, Uint32BufferAttribute } from 'three';
import { inkCode, KIND, LAYER, type LayerName, SWAP, TILE_METRES } from '../encre/couches';
import {
  type RoomOpening,
  type RoomPlan,
  type RoomSide,
  type RoomWallPlan,
  wallPoint,
} from './pieces';
import { ROOM_SETTINGS, type RoomSettings } from './reglages-pieces';

type Axis = 'x' | 'y' | 'z';

interface BoxLook {
  readonly layer?: number;
  /** Nature de la face (`KIND`): vitre, flamme. */
  readonly kind?: number;
  /** Teinte des faces du dessus (tranche d'un mur coupé). */
  readonly top?: Color;
  /** Liseré du dessus le long de ses deux grandes arêtes: largeur (m) et teinte. */
  readonly rim?: { readonly width: number; readonly color: Color };
  /** Axe du fil du bois ou des rangs de la couche de traits. */
  readonly grain?: Axis;
  /** Garde le morceau en cours: aucun trait entre cette boîte et la précédente. */
  readonly joined?: boolean;
  /** Classe de taille imposée au morceau (3: trait le plus fin, visible de près seulement). */
  readonly rank?: number;
}

/** Nombre pseudo-aléatoire stable (0 à 1) tiré d'une graine. */
function rand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Fabrique de boîtes droites à couleurs de sommets, avec l'attribut `aInk` du matériau encré. */
class Carver {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly inks: number[] = [];
  private readonly indices: number[] = [];
  private pieceCode = 0;
  private partCode = 0;
  private parts = 0;

  /** `pieceStart`: premier numéro de pièce de contour (deux maillages voisins ne le partagent pas). */
  constructor(private pieces: number) {}

  /** Ouvre une pièce de contour: sa classe de taille vient de `diagonal` (m). */
  piece(diagonal: number): void {
    this.pieceCode = inkCode(this.pieces++, diagonal);
  }

  private quad(
    corners: readonly (readonly [number, number, number])[],
    normal: readonly [number, number, number],
    color: Color,
    layer: number,
    kind: number,
  ): void {
    const start = this.positions.length / 3;
    for (const corner of corners) {
      this.positions.push(corner[0], corner[1], corner[2]);
      this.normals.push(normal[0], normal[1], normal[2]);
      this.colors.push(color.r, color.g, color.b);
      this.inks.push(layer, this.pieceCode, kind, this.partCode);
    }
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  /** Boîte droite entre deux coins, sans face du dessous. */
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    color: Color,
    look: BoxLook = {},
  ): void {
    if (x1 - x0 < 1e-4 || y1 - y0 < 1e-4 || z1 - z0 < 1e-4) return;
    if (look.joined !== true) {
      const code = inkCode(this.parts++, Math.hypot(x1 - x0, y1 - y0, z1 - z0));
      this.partCode = look.rank === undefined ? code : (code % 64) + 64 * look.rank;
    }
    const layer = look.layer ?? LAYER.plain;
    const kind = look.kind ?? KIND.none;
    // Le nuanceur projette la couche de traits selon la face: dessus (x, z), face est ou ouest
    // (z, y), face nord ou sud (x, y), traits le long du premier axe. `SWAP` les tourne.
    const swap = (first: Axis, second: Axis): number =>
      look.grain !== undefined && look.grain === second && look.grain !== first
        ? kind + SWAP
        : kind;
    const top = look.top ?? color;
    const rim = look.rim;
    const alongX = x1 - x0 >= z1 - z0;
    const across = alongX ? z1 - z0 : x1 - x0;
    if (rim !== undefined && rim.width * 3 < across) {
      // Dessus en trois bandes le long du grand côté: liseré, aplat, liseré.
      const w = rim.width;
      const bands: readonly (readonly [number, number, Color])[] = [
        [0, w, rim.color],
        [w, across - w, top],
        [across - w, across, rim.color],
      ];
      for (const [a, b, tint] of bands) {
        const c: [number, number, number, number] = alongX
          ? [x0, z0 + a, x1, z0 + b]
          : [x0 + a, z0, x0 + b, z1];
        this.quad(
          [
            [c[0], y1, c[1]],
            [c[0], y1, c[3]],
            [c[2], y1, c[3]],
            [c[2], y1, c[1]],
          ],
          [0, 1, 0],
          tint,
          layer,
          swap('x', 'z'),
        );
      }
    } else
      this.quad(
        [
          [x0, y1, z0],
          [x0, y1, z1],
          [x1, y1, z1],
          [x1, y1, z0],
        ],
        [0, 1, 0],
        top,
        layer,
        swap('x', 'z'),
      );
    this.quad(
      [
        [x0, y1, z1],
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
      ],
      [0, 0, 1],
      color,
      layer,
      swap('x', 'y'),
    );
    this.quad(
      [
        [x1, y1, z0],
        [x1, y0, z0],
        [x0, y0, z0],
        [x0, y1, z0],
      ],
      [0, 0, -1],
      color,
      layer,
      swap('x', 'y'),
    );
    this.quad(
      [
        [x1, y1, z1],
        [x1, y0, z1],
        [x1, y0, z0],
        [x1, y1, z0],
      ],
      [1, 0, 0],
      color,
      layer,
      swap('z', 'y'),
    );
    this.quad(
      [
        [x0, y1, z0],
        [x0, y0, z0],
        [x0, y0, z1],
        [x0, y1, z1],
      ],
      [-1, 0, 0],
      color,
      layer,
      swap('z', 'y'),
    );
  }

  /**
   * Quadrilatère à plat (y constant), une teinte par coin: la nappe du fond. `glows`: part du
   * reflet des lampes à chaque coin, portée par la place du numéro de pièce (la nappe n'a pas de
   * contour).
   */
  flat(
    corners: readonly (readonly [number, number])[],
    y: number,
    colors: readonly Color[],
    glows: readonly number[] = [],
  ): void {
    const start = this.positions.length / 3;
    corners.forEach((corner, i) => {
      const color = colors[i] ?? colors[0] ?? new Color();
      this.positions.push(corner[0], y, corner[1]);
      this.normals.push(0, 1, 0);
      this.colors.push(color.r, color.g, color.b);
      this.inks.push(LAYER.plain, glows[i] ?? glows[0] ?? 0, KIND.none, 0);
    });
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  get triangles(): number {
    return this.indices.length / 3;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute('aInk', new Float32BufferAttribute(this.inks, 4));
    geometry.setIndex(new Uint32BufferAttribute(this.indices, 1));
    geometry.computeBoundingSphere();
    geometry.computeBoundingBox();
    return geometry;
  }
}

const layerOf = (name: LayerName): number => LAYER[name];

/** Une teinte d'écran (`#rrggbb`) assombrie de `points` de clarté L* (CIELAB, D65), même teinte. */
export function darkenLightness(color: string, points: number): string {
  const value = Number.parseInt(color.slice(1), 16);
  const lin = [16, 8, 0].map((shift) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const [r = 0, g = 0, b = 0] = lin;
  const f = (t: number): number =>
    t > 216 / 24389 ? Math.cbrt(t) : (t * 24389) / 27 / 116 + 16 / 116;
  const fx = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const fy = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const fz = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  const lightness = Math.max(0, 116 * fy - 16 - points);
  const a = 500 * (fx - fy);
  const bb = 200 * (fy - fz);
  const ny = (lightness + 16) / 116;
  const inv = (t: number): number =>
    t ** 3 > 216 / 24389 ? t ** 3 : ((116 * t - 16) * 27) / 24389;
  const x = inv(ny + a / 500) * 0.95047;
  const y = inv(ny);
  const z = inv(ny - bb / 200) * 1.08883;
  const out = [
    3.2406 * x - 1.5372 * y - 0.4986 * z,
    -0.9689 * x + 1.8758 * y + 0.0415 * z,
    0.0557 * x - 0.204 * y + 1.057 * z,
  ].map((c) => {
    const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.max(c, 0) ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, s)) * 255);
  });
  return `#${out.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** Dessus d'un mur coupé de ce style: teinte et liseré (`RoomStyle.cap`). */
function capLook(style: RoomPlan['style']): { top: Color; rim: { width: number; color: Color } } {
  return {
    top: new Color(darkenLightness(style.wall.color, style.cap.darken)),
    rim: { width: style.cap.rim, color: new Color(style.cap.rimColor) },
  };
}

/** Pierre d'un massif maçonné: celle du soubassement du style, son dessus coupé assombri. */
function masonryLook(style: RoomPlan['style']): { stone: Color; layer: number; top: Color } {
  return {
    stone: new Color(style.footing.color),
    layer: layerOf(style.footing.layer),
    top: new Color(darkenLightness(style.footing.color, style.cap.darken)),
  };
}

/**
 * La part haute des massifs appuyés sur ce mur, de la coupe au plafond: elle appartient au mur
 * entier (même maillage, aucun appel de dessin de plus) et disparaît avec lui quand il est coupé.
 */
function masonryAbove(c: Carver, plan: RoomPlan, wall: RoomWallPlan): void {
  const st = plan.style;
  const look = masonryLook(st);
  const rim = capLook(st).rim;
  for (const p of plan.partitions) {
    if (!p.masonry || p.against !== wall.side) continue;
    const alongX = wall.side === 'nord' || wall.side === 'sud';
    const u0 = alongX ? p.x0 - plan.x0 : p.z0 - plan.z0;
    const u1 = alongX ? p.x1 - plan.x0 : p.z1 - plan.z0;
    const depth =
      wall.side === 'nord'
        ? p.z1 - plan.z0
        : wall.side === 'sud'
          ? plan.z1 - p.z0
          : wall.side === 'ouest'
            ? p.x1 - plan.x0
            : plan.x1 - p.x0;
    c.piece(Math.hypot(u1 - u0, st.height, depth));
    wallBox(c, plan, wall.side, u0, u1, st.cut, st.height, -depth, 0, look.stone, {
      layer: look.layer,
      top: look.top,
      rim,
    });
  }
}

/** Pas des lames d'un plancher (m): celui des planches de la couche de traits `wood` (16 par carreau). */
const PLANK_PITCH = TILE_METRES / 16;

/** Boîte donnée dans le repère d'un mur: `u` le long, `y` en hauteur, `v` vers le dehors. */
function wallBox(
  c: Carver,
  plan: RoomPlan,
  side: RoomSide,
  u0: number,
  u1: number,
  y0: number,
  y1: number,
  v0: number,
  v1: number,
  color: Color,
  look: BoxLook & { readonly along?: boolean } = {},
): void {
  const a = wallPoint(plan, side, u0, v0);
  const b = wallPoint(plan, side, u1, v1);
  const alongX = side === 'nord' || side === 'sud';
  // `along`: le fil suit le mur; sinon `grain` est donné dans le repère du lieu (`y`: debout).
  const grain = look.along === true ? (alongX ? 'x' : 'z') : look.grain;
  c.box(
    Math.min(a.x, b.x),
    y0,
    Math.min(a.z, b.z),
    Math.max(a.x, b.x),
    y1,
    Math.max(a.z, b.z),
    color,
    grain === undefined ? look : { ...look, grain },
  );
}

/** Étendue d'un mur le long de `u`: les murs nord et sud portent les angles. */
function wallReach(plan: RoomPlan, wall: RoomWallPlan): readonly [number, number] {
  const corners = wall.side === 'nord' || wall.side === 'sud';
  return corners ? [-plan.thickness, wall.length + plan.thickness] : [0, wall.length];
}

/** Pans pleins d'un mur entre ses vides, sous `top`: [u0, u1, y0, y1]. */
function solids(
  from: number,
  to: number,
  top: number,
  openings: readonly RoomOpening[],
): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  let cursor = from;
  for (const o of openings) {
    if (o.y0 >= top) continue;
    if (o.u0 > cursor) out.push([cursor, o.u0, 0, top]);
    if (o.y0 > 0) out.push([o.u0, o.u1, 0, Math.min(o.y0, top)]);
    if (o.y1 < top) out.push([o.u0, o.u1, o.y1, top]);
    cursor = Math.max(cursor, o.u1);
  }
  if (cursor < to) out.push([cursor, to, 0, top]);
  return out;
}

/** Mur coupé (mur du devant): soubassement bas, tranche pleine, pierre de seuil aux portes. */
function stubWall(plan: RoomPlan, wall: RoomWallPlan, index: number): BufferGeometry {
  const st = plan.style;
  const t = plan.thickness;
  const c = new Carver(10 + index * 7);
  const [from, to] = wallReach(plan, wall);
  c.piece(Math.hypot(to - from, st.cut + st.footing.drop, t));
  const stone = new Color(st.footing.color);
  const cap = capLook(st);
  const doors = wall.openings.filter((o) => o.kind === 'door');
  let first = true;
  for (const [u0, u1, y0, y1] of solids(from, to, st.cut, doors)) {
    wallBox(c, plan, wall.side, u0, u1, y0 - st.footing.drop, y1, 0, t, stone, {
      layer: layerOf(st.footing.layer),
      top: cap.top,
      rim: cap.rim,
      joined: !first,
    });
    first = false;
  }
  // Pierre de seuil: elle porte la porte et ferme le plancher au droit du vide.
  for (const door of doors)
    wallBox(c, plan, wall.side, door.u0, door.u1, -st.footing.drop, 0.012, 0, t + 0.06, stone, {
      layer: LAYER.face,
      rank: 2,
    });
  return c.build();
}

/** Fenêtre: dormant, petits bois, vitre, tablette d'appui, rideaux sur leur tringle. */
function windowUnit(
  c: Carver,
  plan: RoomPlan,
  wall: RoomWallPlan,
  o: RoomOpening,
  index: number,
  settings: RoomSettings,
): void {
  const st = plan.style;
  const ws = settings.window;
  const t = plan.thickness;
  const side = wall.side;
  const frame = new Color(st.windows.frameColor);
  const width = o.u1 - o.u0;
  const height = o.y1 - o.y0;
  c.piece(Math.hypot(width, height));
  // La menuiserie est posée au nu extérieur: l'embrasure se voit de la pièce sur 20 cm.
  const v0 = t - 0.11;
  const v1 = t - 0.05;
  const f = ws.frame;
  const wood = { layer: LAYER.plain, rank: 2 } as const;
  wallBox(c, plan, side, o.u0, o.u0 + f, o.y0, o.y1, v0, v1, frame, wood);
  wallBox(c, plan, side, o.u1 - f, o.u1, o.y0, o.y1, v0, v1, frame, { ...wood, joined: true });
  wallBox(c, plan, side, o.u0 + f, o.u1 - f, o.y0, o.y0 + f, v0, v1, frame, {
    ...wood,
    joined: true,
  });
  wallBox(c, plan, side, o.u0 + f, o.u1 - f, o.y1 - f, o.y1, v0, v1, frame, {
    ...wood,
    joined: true,
  });
  const mid = (o.u0 + o.u1) / 2;
  const cross = o.y0 + height * 0.55;
  const b = ws.bar / 2;
  wallBox(c, plan, side, mid - b, mid + b, o.y0 + f, o.y1 - f, v0 + 0.01, v1 - 0.01, frame, {
    ...wood,
    joined: true,
  });
  wallBox(c, plan, side, o.u0 + f, o.u1 - f, cross - b, cross + b, v0 + 0.01, v1 - 0.01, frame, {
    ...wood,
    joined: true,
  });
  wallBox(
    c,
    plan,
    side,
    o.u0 + f,
    o.u1 - f,
    o.y0 + f,
    o.y1 - f,
    v0 + 0.025,
    v0 + 0.04,
    new Color(st.windows.glassColor),
    {
      kind: KIND.window,
      rank: 3,
    },
  );
  // Tablette: une planche qui déborde dans la pièce, sous l'embrasure.
  wallBox(c, plan, side, o.u0 - 0.05, o.u1 + 0.05, o.y0 - ws.ledge, o.y0, -ws.ledgeOut, v0, frame, {
    layer: LAYER.grain,
    along: true,
    rank: 2,
  });
  const curtains = st.windows.curtains;
  if (curtains === null || curtains.length === 0) return;
  const cloth = new Color(curtains[index % curtains.length] ?? '#ffffff');
  const rod = new Color(st.plinth.color);
  const out = ws.curtainOut;
  const top = Math.min(o.y1 + 0.1, st.height - 0.22);
  c.piece(height);
  wallBox(
    c,
    plan,
    side,
    o.u0 - out - 0.04,
    o.u1 + out + 0.04,
    top,
    top + 0.03,
    -0.085,
    -0.055,
    rod,
    { rank: 3 },
  );
  for (const [a, e] of [
    [o.u0 - out, o.u0 - out + ws.curtainWidth],
    [o.u1 + out - ws.curtainWidth, o.u1 + out],
  ] as const) {
    // Deux plis par pan: le tissu n'est pas une planche.
    const half = (a + e) / 2;
    wallBox(c, plan, side, a, half, o.y0 - 0.16, top, -ws.curtainDepth - 0.035, -0.035, cloth, {
      rank: 3,
    });
    wallBox(c, plan, side, half, e, o.y0 - 0.16, top, -ws.curtainDepth - 0.015, -0.015, cloth, {
      rank: 3,
    });
  }
}

/** Mur entier (mur du fond): enduit, plinthe, lambris, pan de bois, fenêtres, appliques. */
function fullWall(
  plan: RoomPlan,
  wall: RoomWallPlan,
  index: number,
  settings: RoomSettings,
): BufferGeometry {
  const st = plan.style;
  const t = plan.thickness;
  const side = wall.side;
  const c = new Carver(10 + index * 7);
  const [from, to] = wallReach(plan, wall);
  const h = st.height;
  c.piece(Math.hypot(to - from, h, t));
  const plaster = new Color(st.wall.color);
  const cap = capLook(st);
  const stone = new Color(st.footing.color);
  const pans = solids(from, to, h, wall.openings);
  pans.forEach(([u0, u1, y0, y1], i) => {
    const cut = y1 >= h - 1e-3;
    wallBox(c, plan, side, u0, u1, y0, y1, 0, t, plaster, {
      layer: layerOf(st.wall.layer),
      top: cut ? cap.top : plaster,
      ...(cut ? { rim: cap.rim } : {}),
      joined: i > 0,
    });
  });
  for (const door of wall.openings)
    if (door.kind === 'door')
      wallBox(c, plan, side, door.u0, door.u1, -st.footing.drop, 0.012, 0, t, stone, {
        layer: LAYER.face,
        rank: 2,
      });

  // Les bouts du mur: à l'encre comme sa tranche. On les voit quand le mur voisin est coupé
  // (c'est la coupe du bâtiment), jamais quand il est entier (ils sont dans son épaisseur).
  for (const [a, b] of [
    [from - 0.012, from],
    [to, to + 0.012],
  ] as const)
    wallBox(c, plan, side, a, b, st.cut, h, 0, t, cap.top, { joined: true });

  // Le dedans du mur ne s'habille que sur le nu intérieur (`u` de 0 à la longueur).
  const inner = solids(0, wall.length, h, wall.openings).filter(([, , y0]) => y0 === 0);
  const plinth = new Color(st.plinth.color);
  const dado = st.wainscot;
  const low = dado === null ? st.plinth.height : dado.height;
  for (const [u0, u1, , y1] of inner) {
    wallBox(c, plan, side, u0, u1, 0, Math.min(st.plinth.height, y1), -st.plinth.out, 0, plinth, {
      layer: LAYER.grain,
      along: true,
      rank: 2,
    });
    if (dado === null) continue;
    // Lambris: des planches debout, chacune un peu plus ou moins enfoncée et teintée.
    const top = Math.min(dado.height, y1);
    const count = Math.max(1, Math.round((u1 - u0) / dado.board));
    const step = (u1 - u0) / count;
    const base = new Color(dado.color);
    for (let i = 0; i < count; i += 1) {
      const seed = index * 131 + Math.round((u0 + i * step) * 97);
      const depth = 0.012 + rand(seed) * 0.008;
      const tone = base.clone().multiplyScalar(0.94 + rand(seed + 5) * 0.12);
      wallBox(
        c,
        plan,
        side,
        u0 + i * step + 0.003,
        u0 + (i + 1) * step - 0.003,
        st.plinth.height,
        top - 0.03,
        -depth,
        0,
        tone,
        {
          rank: 2,
        },
      );
    }
    if (top >= dado.height - 1e-3)
      wallBox(c, plan, side, u0, u1, top - 0.05, top, -0.04, 0, new Color(dado.railColor), {
        layer: LAYER.grain,
        along: true,
        rank: 2,
      });
  }
  if (st.timber !== null) {
    // Pan de bois: sablière sous le plafond, poteaux en saillie, jamais devant une ouverture.
    const timber = new Color(st.timber.color);
    c.piece(wall.length);
    wallBox(c, plan, side, 0, wall.length, h - 0.2, h - 0.04, -0.055, 0, timber, {
      layer: LAYER.grain,
      along: true,
      rank: 1,
    });
    const posts = Math.max(1, Math.round(wall.length / st.timber.every));
    for (let i = 0; i <= posts; i += 1) {
      const u = 0.09 + (i * (wall.length - 0.18)) / posts;
      if (wall.openings.some((o) => u > o.u0 - 0.22 && u < o.u1 + 0.22)) continue;
      if (wall.lamps.some((l) => Math.abs(l - u) < 0.3)) continue;
      wallBox(c, plan, side, u - 0.065, u + 0.065, low, h - 0.2, -0.04, 0, timber, {
        layer: LAYER.grain,
        grain: 'y',
        rank: 2,
      });
    }
  }
  wall.openings
    .filter((o) => o.kind === 'window')
    .forEach((o, i) => {
      windowUnit(c, plan, wall, o, index + i, settings);
    });
  if (st.lamps !== null) {
    const lm = settings.lamp;
    const iron = new Color(lm.ironColor);
    const y = st.lamps.height;
    for (const u of wall.lamps) {
      // Applique: platine au mur, bras, coupelle, et le globe (il luit quand les lampes s'allument).
      c.piece(0.3);
      wallBox(c, plan, side, u - 0.05, u + 0.05, y - 0.2, y + 0.02, -0.02, 0, iron, { rank: 3 });
      wallBox(c, plan, side, u - 0.015, u + 0.015, y - 0.16, y - 0.13, -lm.out, -0.02, iron, {
        rank: 3,
        joined: true,
      });
      wallBox(
        c,
        plan,
        side,
        u - 0.06,
        u + 0.06,
        y - 0.13,
        y - 0.1,
        -lm.out - 0.06,
        -lm.out + 0.06,
        iron,
        { rank: 3, joined: true },
      );
      wallBox(
        c,
        plan,
        side,
        u - 0.045,
        u + 0.045,
        y - 0.1,
        y + 0.06,
        -lm.out - 0.045,
        -lm.out + 0.045,
        new Color(lm.globeColor),
        {
          kind: KIND.flame,
          rank: 3,
        },
      );
    }
  }
  masonryAbove(c, plan, wall);
  return c.build();
}

/** Plancher, carrelage ou dallage posé pièce par pièce, cloisons coupées et tapis. */
function floorGeometry(plan: RoomPlan, settings: RoomSettings): BufferGeometry {
  const st = plan.style;
  const f = st.floor;
  const { x0, z0, x1, z1 } = plan;
  const c = new Carver(1);
  c.piece(Math.hypot(x1 - x0, z1 - z0));
  const joint = new Color(f.jointColor);
  // Le fond des joints: une dalle sombre sous tout le sol, jusque sous les murs.
  c.box(x0 - 0.05, -st.footing.drop, z0 - 0.05, x1 + 0.05, -0.022, z1 + 0.05, joint);
  const tones = f.colors.map((color) => new Color(color));
  const tone = (seed: number): Color => tones[Math.floor(rand(seed) * tones.length)] ?? joint;
  const g = f.joint / 2;
  if (f.kind === 'carreaux') {
    // Damier calé sur le milieu de la pièce: les coupes sont les mêmes des deux côtés.
    const nx = Math.ceil((x1 - x0) / f.size / 2) * 2;
    const nz = Math.ceil((z1 - z0) / f.size / 2) * 2;
    const ox = (x0 + x1) / 2 - (nx * f.size) / 2;
    const oz = (z0 + z1) / 2 - (nz * f.size) / 2;
    for (let i = 0; i < nx; i += 1)
      for (let k = 0; k < nz; k += 1) {
        const ax = Math.max(x0, ox + i * f.size + g);
        const bx = Math.min(x1, ox + (i + 1) * f.size - g);
        const az = Math.max(z0, oz + k * f.size + g);
        const bz = Math.min(z1, oz + (k + 1) * f.size - g);
        const color = tones[(i + k) % tones.length] ?? joint;
        const shade = 0.96 + rand(i * 17 + k * 53) * 0.08;
        c.box(
          ax,
          -0.03,
          az,
          bx,
          -rand(i * 7 + k * 13) * 0.003,
          bz,
          color.clone().multiplyScalar(shade),
          {
            layer: LAYER.tile,
            rank: 2,
          },
        );
      }
  } else if (f.kind === 'lames') {
    // Lames le long du grand côté, au pas de la couche de traits `wood` et calées sur elle: le
    // joint dessiné tombe dans le joint creusé, les abouts, le fil et les noeuds sont les siens.
    const alongX = x1 - x0 >= z1 - z0;
    const from = alongX ? z0 : x0;
    const to = alongX ? z1 : x1;
    const first = Math.floor(from / PLANK_PITCH);
    for (let row = first; row * PLANK_PITCH < to - 1e-6; row += 1) {
      const a = Math.max(from, row * PLANK_PITCH + g);
      const b = Math.min(to, (row + 1) * PLANK_PITCH - g);
      const color = tone(row * 7 + 3)
        .clone()
        .multiplyScalar(0.94 + rand(row * 11 + 2) * 0.12);
      const top = -rand(row * 5 + 1) * 0.004;
      const look: BoxLook = {
        layer: LAYER.wood,
        grain: alongX ? 'x' : 'z',
        joined: row > first,
        rank: 2,
      };
      if (alongX) c.box(x0, -0.03, a, x1, top, b, color, look);
      else c.box(a, -0.03, z0, b, top, z1, color, look);
    }
  } else {
    // Dalles en rangs le long du grand côté; chacune a sa longueur, sa teinte, un rien de désaffleur.
    const alongX = x1 - x0 >= z1 - z0;
    const span = alongX ? x1 - x0 : z1 - z0;
    const across = alongX ? z1 - z0 : x1 - x0;
    let v = 0;
    let row = 0;
    while (v < across - 0.02) {
      const rest = across - v;
      const wanted = f.size * (0.8 + rand(row * 3.3) * 0.4);
      const width = rest - wanted < f.size * 0.4 ? rest : wanted;
      let u = 0;
      let k = 0;
      while (u < span - 0.02) {
        const seed = row * 29 + k * 5 + 1;
        const want = f.size * (0.9 + rand(seed) * 0.9);
        const length = span - u - want < f.size * 0.5 ? span - u : want;
        const a = alongX ? x0 + u + g : x0 + v + g;
        const b = alongX ? x0 + u + length - g : x0 + v + width - g;
        const d = alongX ? z0 + v + g : z0 + u + g;
        const e = alongX ? z0 + v + width - g : z0 + u + length - g;
        const color = tone(seed + 3)
          .clone()
          .multiplyScalar(0.94 + rand(seed + 2) * 0.12);
        c.box(a, -0.03, d, b, -rand(seed + 1) * 0.006, e, color, { layer: LAYER.tile, rank: 2 });
        u += length;
        k += 1;
      }
      v += width;
      row += 1;
    }
  }
  // Cloisons: des murs de refend coupés à la même hauteur que les murs du devant.
  const plaster = new Color(st.wall.color);
  const cap = capLook(st);
  const plinth = new Color(st.plinth.color);
  plan.partitions.forEach((p) => {
    c.piece(Math.hypot(p.x1 - p.x0, p.z1 - p.z0, st.cut));
    if (p.masonry) {
      // Massif maçonné (conduit): la pierre du soubassement, sans plinthe; contre un mur entier,
      // ce mur porte la suite jusqu'au plafond (`masonryAbove`).
      const look = masonryLook(st);
      c.box(p.x0, 0, p.z0, p.x1, st.cut, p.z1, look.stone, {
        layer: look.layer,
        top: look.top,
        rim: cap.rim,
      });
      return;
    }
    // Un mur mince montre sa coupe; un massif (estrade, pile, souche) un dessus plus clair.
    const thin = Math.min(p.x1 - p.x0, p.z1 - p.z0) <= settings.partitionThickness + 0.05;
    c.box(p.x0, 0, p.z0, p.x1, st.cut, p.z1, plaster, {
      layer: layerOf(st.wall.layer),
      top: thin ? cap.top : cap.top.clone().lerp(plaster, 0.5),
      rim: cap.rim,
    });
    const o = st.plinth.out;
    c.box(p.x0 - o, 0, p.z0 - o, p.x1 + o, st.plinth.height, p.z1 + o, plinth, {
      layer: LAYER.grain,
      rank: 2,
    });
  });
  // Tapis: une laine épaisse, un liseré clair, des franges aux deux bouts.
  const rug = settings.rug;
  for (const r of plan.rugs) {
    c.piece(Math.hypot(r.x1 - r.x0, r.z1 - r.z0));
    const edge = new Color(rug.borderColor);
    c.box(r.x0, 0, r.z0, r.x1, rug.height * 0.7, r.z1, edge, { rank: 2 });
    c.box(
      r.x0 + rug.border,
      0,
      r.z0 + rug.border,
      r.x1 - rug.border,
      rug.height,
      r.z1 - rug.border,
      new Color(r.color),
      {
        rank: 2,
      },
    );
    const inset = rug.border * 2.2;
    c.box(
      r.x0 + inset,
      0,
      r.z0 + inset,
      r.x1 - inset,
      rug.height + 0.004,
      r.z1 - inset,
      new Color(r.color).multiplyScalar(0.82),
      {
        rank: 3,
      },
    );
  }
  return c.build();
}

/**
 * Coque d'ombre: le plafond et les quatre murs à leur nu extérieur, percés des seules fenêtres
 * (croisillon compris: il se dessine dans la nappe de lumière). Les portes y sont pleines: elles
 * sont fermées.
 */
function shellGeometry(plan: RoomPlan, settings: RoomSettings): BufferGeometry {
  const st = plan.style;
  const t = plan.thickness;
  const sh = settings.shell;
  const c = new Carver(60);
  const any = new Color('#000000');
  const top = st.height + sh.roof;
  c.box(
    plan.x0 - t - 0.2,
    st.height + 0.02,
    plan.z0 - t - 0.2,
    plan.x1 + t + 0.2,
    top,
    plan.z1 + t + 0.2,
    any,
  );
  for (const wall of plan.walls) {
    const [from, to] = wallReach(plan, wall);
    const windows = wall.openings.filter((o) => o.kind === 'window');
    for (const [u0, u1, y0, y1] of solids(from, to, top, windows))
      wallBox(
        c,
        plan,
        wall.side,
        u0,
        u1,
        y0 === 0 ? -st.footing.drop : y0,
        y1,
        t - sh.thickness,
        t,
        any,
        {
          joined: true,
        },
      );
    for (const o of windows) {
      const mid = (o.u0 + o.u1) / 2;
      const cross = o.y0 + (o.y1 - o.y0) * 0.55;
      const b = settings.window.bar * 0.8;
      wallBox(c, plan, wall.side, mid - b, mid + b, o.y0, o.y1, t - sh.thickness, t, any, {
        joined: true,
      });
      wallBox(c, plan, wall.side, o.u0, o.u1, cross - b, cross + b, t - sh.thickness, t, any, {
        joined: true,
      });
    }
  }
  return c.build();
}

/** Une teinte d'écran (`#rrggbb`) telle quelle, sans conversion d'espace de couleur. */
function screenColor(hex: string): Color {
  const value = Number.parseInt(hex.slice(1), 16);
  return new Color().setRGB(
    ((value >> 16) & 255) / 255,
    ((value >> 8) & 255) / 255,
    (value & 255) / 255,
  );
}

/**
 * Teinte de la nappe à `d` mètres du pied des murs: le terre-plein (sol du dehors très
 * assombri) jusqu'à `apron`, puis une descente adoucie vers le sombre chaud à `halo`, puis la
 * vignette jusqu'à `edge`. Courbe en S: aucun palier ne se lit entre deux anneaux.
 */
function backdropTone(d: number, b: RoomSettings['backdrop'], tones: readonly Color[]): Color {
  const [ground, far, edge] = tones;
  const out = new Color();
  if (ground === undefined || far === undefined || edge === undefined) return out;
  const ease = (t: number): number => {
    const k = Math.min(1, Math.max(0, t));
    return k * k * (3 - 2 * k);
  };
  if (d <= b.apron) return out.copy(ground);
  if (d <= b.halo) return out.copy(ground).lerp(far, ease((d - b.apron) / (b.halo - b.apron)));
  return out.copy(far).lerp(edge, ease((d - b.halo) / (b.edge - b.halo)));
}

/**
 * Nappe du fond: la pièce posée sur un terre-plein sombre et chaud, qui s'éteint en douceur vers
 * une vignette (revue du 2026-12-04, défaut 13: un noir plat découpait la pièce). Anneaux à
 * coins arrondis (le décalé d'un rectangle), une teinte par anneau dans les couleurs des
 * sommets: le dégradé ne coûte aucune lecture de texture ni calcul par pixel, et ne dépend que du
 * plan de la pièce, donc il est le même chez les deux joueurs. Teintes d'écran (sRGB) écrites
 * telles quelles: son matériau ne les convertit pas.
 */
function backdropGeometry(plan: RoomPlan, settings: RoomSettings): BufferGeometry {
  const b = settings.backdrop;
  const c = new Carver(0);
  const tones = [screenColor(b.groundColor), screenColor(b.farColor), screenColor(b.color)];
  const y = -plan.style.footing.drop;
  const t = plan.thickness;
  const ax = plan.x0 - t;
  const az = plan.z0 - t;
  const bx = plan.x1 + t;
  const bz = plan.z1 + t;
  // Le contour décalé de `d`: quatre arcs de `b.corner` segments autour des coins de la pièce.
  const corners: readonly (readonly [number, number, number])[] = [
    [bx, bz, 0],
    [ax, bz, 0.5],
    [ax, az, 1],
    [bx, az, 1.5],
  ];
  const loop = (d: number): [number, number][] => {
    const out: [number, number][] = [];
    for (const [cx, cz, turn] of corners)
      for (let i = 0; i <= b.corner; i += 1) {
        const angle = (turn + (0.5 * i) / b.corner) * Math.PI;
        out.push([cx + Math.cos(angle) * d, cz + Math.sin(angle) * d]);
      }
    return out;
  };
  // Un quadrilatère tourné vers le haut, quel que soit le sens de ses coins.
  const quad = (
    q: readonly [number, number][],
    tint: readonly Color[],
    glow: readonly number[],
  ): void => {
    const [p0, p1, p2] = q;
    if (p0 === undefined || p1 === undefined || p2 === undefined) return;
    const up = (p1[1] - p0[1]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[1] - p0[1]);
    if (up >= 0) c.flat(q, y, tint, glow);
    else c.flat([...q].reverse(), y, [...tint].reverse(), [...glow].reverse());
  };
  // Reflet des lampes: entier au pied des murs, éteint à `glowReach` mètres.
  const glowAt = (d: number): number => b.glow * Math.max(0, 1 - d / b.glowReach) ** 2;
  const inner = tones[0] ?? new Color();
  quad(
    [
      [ax, az],
      [ax, bz],
      [bx, bz],
      [bx, az],
    ],
    [inner],
    [glowAt(0)],
  );
  let previous = loop(0);
  let previousTone = backdropTone(0, b, tones);
  let previousD = 0;
  for (const d of b.rings) {
    const next = loop(d);
    const tone = backdropTone(d, b, tones);
    for (let i = 0; i < next.length; i += 1) {
      const j = (i + 1) % next.length;
      const a0 = previous[i];
      const a1 = previous[j];
      const b0 = next[i];
      const b1 = next[j];
      if (a0 === undefined || a1 === undefined || b0 === undefined || b1 === undefined) continue;
      const g0 = glowAt(previousD);
      const g1 = glowAt(d);
      quad([a0, b0, b1, a1], [previousTone, tone, tone, previousTone], [g0, g1, g1, g0]);
    }
    previous = next;
    previousTone = tone;
    previousD = d;
  }
  return c.build();
}

export interface RoomWallGeometry {
  readonly side: RoomSide;
  readonly nx: number;
  readonly nz: number;
  readonly full: BufferGeometry;
  readonly stub: BufferGeometry;
}

export interface RoomGeometry {
  readonly floor: BufferGeometry;
  readonly walls: readonly RoomWallGeometry[];
  readonly shell: BufferGeometry;
  readonly backdrop: BufferGeometry;
}

/** Toutes les géométries d'une pièce; l'appelant les suit et les libère avec le lieu. */
export function buildRoom(plan: RoomPlan, settings: RoomSettings = ROOM_SETTINGS): RoomGeometry {
  return {
    floor: floorGeometry(plan, settings),
    walls: plan.walls.map((wall, index) => ({
      side: wall.side,
      nx: wall.nx,
      nz: wall.nz,
      full: fullWall(plan, wall, index, settings),
      stub: stubWall(plan, wall, index),
    })),
    shell: shellGeometry(plan, settings),
    backdrop: backdropGeometry(plan, settings),
  };
}
