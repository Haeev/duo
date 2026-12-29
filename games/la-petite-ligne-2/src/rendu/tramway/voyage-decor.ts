/**
 * Les morceaux de ville du voyage en tramway: chacun fait 16 m le long de la voie, centré sur
 * x = 0, en formes simples dans une seule géométrie (`Mold`). Du sud au nord: chaussée, trottoir de
 * l'arrêt, voie de la rame, voie d'en face, trottoir nord avec ses mâts, façades. Les plans
 * lointains (rangée d'immeubles de l'autre rive, ligne des toits, tour de l'Horloge) sont à part:
 * ils défilent moins vite.
 */
import { KIND, LAYER } from '../encre/couches';
import { letters } from './girouette';
import { type Ink, Mold, type Shape } from './voyage-formes';
import { RIDE_SETTINGS, type RideSettings } from './voyage-reglages';
import type { Seat, Wear } from './equipage';
import { type Scenery, seeded } from './voyage-sequence';

type Random = () => number;

const WALL: Ink = { layer: LAYER.wall };
const SLAB: Ink = { layer: LAYER.slab };
const WOOD: Ink = { layer: LAYER.wood };
const ROOF: Ink = { layer: LAYER.roof };
const LEAF: Ink = { layer: LAYER.leaf };
const BARK: Ink = { layer: LAYER.bark };
const FACE: Ink = { layer: LAYER.face };
const PANE: Ink = { kind: KIND.window };
const FLAME: Ink = { kind: KIND.flame };

function pick<T>(list: readonly T[], random: Random): T {
  const item = list[Math.floor(random() * list.length)] ?? list[0];
  if (item === undefined) throw new Error('liste de décor vide');
  return item;
}

/** Demi-longueur d'un morceau, avec un recouvrement d'un centimètre: aucun jour entre deux. */
const H = 8.01;

export const VARIANTS = RIDE_SETTINGS.variants;

export class RideDecor {
  private readonly ground: number;
  private readonly walk: number;

  constructor(private readonly s: RideSettings) {
    this.ground = s.street.ground;
    this.walk = s.street.ground + s.street.kerb;
  }

  // ---- Sols -------------------------------------------------------------------------------

  /** Chaussée, trottoir de l'arrêt et trottoir nord jusqu'à `back`, sur une assise profonde. */
  private streetGround(m: Mold, back: number, north: string = this.s.colors.pavement): void {
    const { street: t, colors: c } = this.s;
    const g = this.ground;
    m.seamless();
    m.slab(-H, H, t.southWalk, t.south, g, c.road, SLAB);
    m.slab(-H, H, t.northKerb, t.southKerb, g, c.road, SLAB);
    m.slab(-H, H, t.southKerb + 0.2, t.southWalk, this.walk, c.pavement, SLAB);
    m.box(-H, H, g, this.walk + 0.005, t.southKerb, t.southKerb + 0.22, c.kerb);
    m.panel(-H, H, g, this.walk, t.southWalk, c.kerb);
    m.slab(-H, H, back, t.northKerb - 0.2, this.walk, north, SLAB);
    m.box(-H, H, g, this.walk + 0.005, t.northKerb - 0.22, t.northKerb, c.kerb);
    // Flanc de l'assise: le mur de quai qu'on voit quand un morceau d'eau précède.
    m.quad([-H, -9, back, -H, -9, t.south, -H, g, t.south, -H, g, back], c.quay, WALL, 20);
  }

  /** Mât du trottoir nord: il porte les fils des deux voies et une lanterne. */
  private mast(m: Mold, z: number = this.s.street.mastZ, foot = this.walk, lantern = true): void {
    const { colors: c, street: t, tram } = this.s;
    const wire = this.ground + tram.wire;
    m.piece(5);
    m.drum(0.17, 0.12, foot, foot + 0.7, 0, z, c.iron, 8);
    m.drum(0.075, 0.055, foot + 0.7, wire + 0.75, 0, z, c.iron, 6);
    m.ball(0.1, 0.12, 0.1, 0, wire + 0.85, z, c.brass, {}, 6, 4);
    // Potence jusqu'au-dessus de la voie de la rame, son hauban et les deux suspentes du fil.
    m.box(-0.035, 0.035, wire + 0.3, wire + 0.37, z, 0.25, c.iron);
    for (const track of [0, t.secondTrack])
      m.box(-0.03, 0.03, wire, wire + 0.3, track - 0.03, track + 0.03, c.iron);
    if (!lantern) return;
    const y = this.s.lamps.street.y;
    const lz = this.s.street.lampZ;
    m.box(-0.03, 0.03, y + 0.42, y + 0.48, lz, z, c.iron);
    m.drum(0.2, 0.05, y + 0.22, y + 0.42, 0, lz, c.iron, 6);
    m.drum(0.1, 0.17, y - 0.2, y + 0.22, 0, lz, c.lamp, 6, FLAME);
    m.drum(0.05, 0.1, y - 0.26, y - 0.2, 0, lz, c.iron, 6);
  }

  // ---- Mobilier et verdure ----------------------------------------------------------------

  private tree(
    m: Mold,
    x: number,
    z: number,
    height: number,
    random: Random,
    foot = this.walk,
  ): void {
    const c = this.s.colors;
    m.piece(4);
    m.drum(0.16, 0.1, foot, foot + height * 0.6, x, z, c.trunk, 7, BARK);
    const crown = foot + height * 0.68;
    const wide = height * 0.24;
    const tint = pick(c.leaf, random);
    const other = pick(c.leaf, random);
    m.ball(wide, wide * 0.85, wide, x - wide * 0.6, crown, z + 0.1, tint, LEAF);
    m.ball(wide, wide * 0.9, wide, x + wide * 0.65, crown + wide * 0.15, z, other, LEAF);
    m.ball(wide * 1.05, wide, wide, x + wide * 0.05, crown + wide * 0.85, z - 0.1, tint, LEAF);
    // Grille au pied, comme à toute plantation de trottoir.
    m.slab(x - 0.55, x + 0.55, z - 0.55, z + 0.55, foot + 0.015, c.groove);
  }

  /** `face`: 1, on s'y assoit face au sud; -1, face à la voie. */
  private bench(m: Mold, x: number, z: number, foot = this.walk, face: 1 | -1 = 1): void {
    const c = this.s.colors;
    m.piece(1.6);
    m.box(x - 0.75, x + 0.75, foot + 0.4, foot + 0.46, z - 0.2, z + 0.22, c.bench, WOOD);
    m.box(
      x - 0.75,
      x + 0.75,
      foot + 0.55,
      foot + 0.86,
      z - face * 0.235 - 0.025,
      z - face * 0.235 + 0.025,
      c.bench,
      WOOD,
    );
    for (const dx of [-0.6, 0.6])
      m.box(x + dx - 0.04, x + dx + 0.04, foot, foot + 0.55, z - 0.24, z + 0.18, c.iron);
  }

  /** Un passant arrêté ou, à l'origine, le modèle d'un passant qui marche (`stride`: son pas). */
  person(
    m: Mold,
    x: number,
    y: number,
    z: number,
    yaw: number,
    look: number,
    stride = 0,
    seated = false,
    wear: Wear | null = null,
  ): void {
    const c = this.s.colors;
    const coat = wear?.coat ?? c.coat[look % c.coat.length] ?? c.coat[0];
    const skin = wear?.skin ?? c.skin[(look * 3 + 1) % c.skin.length] ?? c.skin[0];
    const cloth = wear?.trousers ?? c.trousers[look % c.trousers.length] ?? c.trousers[0];
    const hat = wear?.hat ?? c.hat[(look * 5) % c.hat.length] ?? c.hat[0];
    m.piece(1.7);
    m.at(x, seated ? y - 0.36 : y, z, yaw);
    m.whole = true;
    for (const side of [-1, 1]) {
      const step = side * stride;
      m.box(
        side * 0.1 - 0.07,
        side * 0.1 + 0.07,
        seated ? 0.36 : 0,
        0.8,
        step - 0.08,
        step + 0.08,
        cloth,
      );
      if (seated) m.box(side * 0.1 - 0.07, side * 0.1 + 0.07, 0.74, 0.88, 0, 0.42, cloth);
      m.box(
        side * 0.1 - 0.075,
        side * 0.1 + 0.075,
        seated ? 0.34 : 0,
        seated ? 0.42 : 0.09,
        step - 0.09,
        step + 0.17,
        c.groove,
      );
      m.box(
        side * 0.27 - 0.055,
        side * 0.27 + 0.055,
        0.78,
        1.36,
        -step * 0.6 - 0.06,
        -step * 0.6 + 0.07,
        coat,
      );
    }
    m.drum(look % 2 === 0 ? 0.25 : 0.31, 0.19, look % 2 === 0 ? 0.62 : 0.45, 1.42, 0, 0, coat, 7);
    m.ball(0.125, 0.15, 0.13, 0, 1.56, 0.01, skin, {}, 7, 4);
    if (look % 3 !== 2) {
      m.drum(0.21, 0.21, 1.635, 1.66, 0, 0, hat, 7);
      m.drum(0.135, 0.12, 1.66, 1.79, 0, 0, hat, 6);
    } else m.ball(0.145, 0.13, 0.15, 0, 1.615, -0.03, hat, {}, 7, 4);
    m.whole = false;
    m.at(0, 0, 0);
  }

  /** Colonne d'affichage: cylindre à dôme, affiches en aplats sans texte. */
  private column(m: Mold, x: number, z: number): void {
    const c = this.s.colors;
    const f = this.walk;
    m.piece(3);
    m.drum(0.62, 0.62, f, f + 0.35, x, z, c.iron, 10);
    m.drum(0.52, 0.52, f + 0.35, f + 2.4, x, z, c.trim, 10);
    m.drum(0.72, 0.6, f + 2.4, f + 2.58, x, z, c.iron, 10);
    m.drum(0.6, 0.05, f + 2.58, f + 3.1, x, z, c.iron, 10);
    m.panel(x - 0.3, x + 0.02, f + 0.8, f + 1.7, z + 0.535, c.awning[0]);
    m.panel(x + 0.08, x + 0.33, f + 1.1, f + 2.1, z + 0.535, c.awning[1]);
  }

  /** Terrasse de café: tables rondes, chaises et parasols fermés contre la façade. */
  private terrace(m: Mold, x: number, z: number, random: Random): void {
    const c = this.s.colors;
    const f = this.walk;
    for (const dx of [-1.6, 0, 1.6]) {
      m.piece(1.2);
      m.drum(0.05, 0.05, f, f + 0.7, x + dx, z, c.iron, 6);
      m.drum(0.36, 0.36, f + 0.7, f + 0.74, x + dx, z, c.trim, 10);
      for (const side of [-1, 1]) {
        const cx = x + dx + side * 0.58;
        m.box(cx - 0.17, cx + 0.17, f + 0.4, f + 0.45, z - 0.17, z + 0.17, c.bench, WOOD);
        m.box(
          cx + side * 0.15 - 0.02,
          cx + side * 0.15 + 0.02,
          f,
          f + 0.85,
          z - 0.17,
          z + 0.17,
          c.bench,
        );
      }
      if (random() < 0.7)
        this.person(m, x + dx - 0.55, f + 0.44, z, Math.PI / 2, Math.floor(random() * 12), 0, true);
    }
  }

  // ---- Immeubles --------------------------------------------------------------------------

  /** Une fenêtre d'étage: encadrement, vitre (allumée la nuit ou non), et ce qui l'habille. */
  private window(
    m: Mold,
    x: number,
    y: number,
    w: number,
    h: number,
    z: number,
    random: Random,
    shutter: string | null,
    trim: string,
  ): void {
    const c = this.s.colors;
    const lit = random() < this.s.litShare;
    m.box(x - w / 2 - 0.09, x + w / 2 + 0.09, y - 0.08, y + h + 0.1, z, z + 0.05, trim);
    if (lit) m.panel(x - w / 2, x + w / 2, y, y + h, z + 0.06, pick(c.glass, random), PANE);
    else m.panel(x - w / 2, x + w / 2, y, y + h, z + 0.06, pick(c.dark, random));
    m.panel(x - 0.03, x + 0.03, y, y + h, z + 0.075, trim);
    m.panel(x - w / 2, x + w / 2, y + h * 0.68, y + h * 0.68 + 0.05, z + 0.075, trim);
    const dress = random();
    if (dress < 0.3) {
      m.panel(x - w / 2, x - w / 2 + 0.2, y, y + h, z + 0.07, c.curtain);
      m.panel(x + w / 2 - 0.2, x + w / 2, y, y + h, z + 0.07, c.curtain);
    } else if (dress < 0.42)
      m.panel(x - w / 2, x + w / 2, y + h * 0.45, y + h, z + 0.08, c.curtain);
    if (shutter !== null)
      for (const side of [-1, 1]) {
        const sx = x + side * (w / 2 + 0.29);
        m.box(sx - 0.2, sx + 0.2, y - 0.04, y + h + 0.04, z, z + 0.07, shutter, WOOD);
      }
    if (dress > 0.8) {
      // Jardinière sur l'appui.
      m.box(x - w / 2, x + w / 2, y - 0.08, y + 0.1, z + 0.06, z + 0.26, c.awning[3]);
      m.ball(w * 0.45, 0.13, 0.13, x, y + 0.16, z + 0.17, pick(c.flower, random), LEAF, 7, 4);
    }
  }

  /** Balcon filant: dalle sur consoles et garde-corps de fonte. */
  private balcony(m: Mold, x0: number, x1: number, y: number, z: number): void {
    const c = this.s.colors;
    m.box(x0, x1, y - 0.16, y, z, z + 0.62, c.trim);
    for (let x = x0 + 0.5; x < x1; x += 2)
      m.box(x - 0.1, x + 0.1, y - 0.46, y - 0.16, z, z + 0.4, c.trim);
    m.panel(x0, x1, y + 0.84, y + 0.92, z + 0.6, c.iron);
    m.panel(x0, x1, y + 0.06, y + 0.11, z + 0.6, c.iron);
    for (let x = x0 + 0.06; x < x1; x += 0.27)
      m.panel(x - 0.02, x + 0.02, y, y + 0.88, z + 0.59, c.iron);
  }

  /** Rez-de-chaussée commercial: coffrage de bois, vitrines garnies, porte, bandeau et store. */
  private shop(m: Mold, x0: number, x1: number, z: number, h: number, random: Random): void {
    const c = this.s.colors;
    const f = this.walk;
    const paint = pick(c.shop, random);
    m.piece(5);
    m.box(x0 + 0.12, x1 - 0.12, f, f + h - 0.1, z, z + 0.14, paint, WOOD);
    const door = random() < 0.5 ? x0 + 0.95 : x1 - 0.95;
    m.panel(door - 0.46, door + 0.46, f + 0.08, f + 2.2, z + 0.16, c.trim);
    m.panel(door - 0.36, door + 0.36, f + 0.75, f + 2.1, z + 0.18, c.glass[1], PANE);
    const from = door < (x0 + x1) / 2 ? door + 0.7 : x0 + 0.4;
    const to = door < (x0 + x1) / 2 ? x1 - 0.4 : door - 0.7;
    const panes = Math.max(1, Math.round((to - from) / 1.9));
    const wide = (to - from) / panes;
    const kind = Math.floor(random() * 4);
    for (let i = 0; i < panes; i += 1) {
      const a = from + i * wide + 0.07;
      const b = from + (i + 1) * wide - 0.07;
      m.panel(a, b, f + 0.6, f + 2.25, z + 0.16, pick(c.glass, random), PANE);
      // L'étalage: bocaux, chapeaux sur pied, étoffes ou livres, en aplats devant la vitre.
      for (let x = a + 0.22; x < b - 0.12; x += kind === 2 ? 0.52 : 0.34) {
        const tint = pick([...c.awning, ...c.flower, c.brass, c.curtain], random);
        const base = f + 0.64;
        if (kind === 0)
          m.box(x - 0.1, x + 0.1, base, base + 0.22 + random() * 0.2, z + 0.16, z + 0.24, tint);
        else if (kind === 1) {
          m.panel(x - 0.015, x + 0.015, base, base + 0.5, z + 0.18, c.iron);
          m.ball(0.14, 0.1, 0.05, x, base + 0.55, z + 0.2, tint, {}, 7, 4);
        } else if (kind === 2) m.panel(x - 0.19, x + 0.19, base + 0.25, base + 1.3, z + 0.18, tint);
        else {
          m.box(x - 0.13, x + 0.13, base, base + 0.12, z + 0.16, z + 0.24, tint);
          m.box(x - 0.11, x + 0.11, base + 0.12, base + 0.22, z + 0.16, z + 0.23, c.brass);
        }
      }
    }
    // Bandeau de l'enseigne: une couleur et un filet, aucun texte.
    m.box(x0 + 0.05, x1 - 0.05, f + h - 0.62, f + h - 0.06, z, z + 0.22, pick(c.sign, random));
    m.panel(x0 + 0.25, x1 - 0.25, f + h - 0.52, f + h - 0.47, z + 0.235, c.trim);
    m.panel(x0 + 0.25, x1 - 0.25, f + h - 0.22, f + h - 0.17, z + 0.235, c.trim);
    if (random() < 0.75) this.awning(m, from - 0.1, to + 0.1, f + h - 0.66, z + 0.2, random);
    if (random() < 0.65) {
      // Enseigne en drapeau, sur sa potence.
      const x = door < (x0 + x1) / 2 ? x1 - 0.5 : x0 + 0.5;
      m.piece(1);
      m.box(x - 0.03, x + 0.03, f + h + 0.72, f + h + 0.77, z, z + 0.95, c.iron);
      m.drum(0.3, 0.3, f + h + 0.1, f + h + 0.68, x, z + 0.62, pick(c.sign, random), 10);
      m.drum(0.2, 0.2, f + h + 0.2, f + h + 0.58, x, z + 0.73, c.trim, 10);
    }
  }

  /** Store de toile rayé en saillie, tenu par ses bras. */
  private awning(m: Mold, x0: number, x1: number, y: number, z: number, random: Random): void {
    const c = this.s.colors;
    const tint = pick(c.awning, random);
    const stripes = Math.max(3, Math.round((x1 - x0) / 0.42));
    const w = (x1 - x0) / stripes;
    m.piece(3);
    for (let i = 0; i < stripes; i += 1) {
      const a = x0 + i * w;
      const b = a + w;
      const color = i % 2 === 0 ? tint : c.awningPale;
      m.quad([a, y - 0.38, z + 1, b, y - 0.38, z + 1, b, y, z, a, y, z], color, {}, 3);
      m.quad(
        [a, y - 0.57, z + 1, b, y - 0.57, z + 1, b, y - 0.38, z + 1, a, y - 0.38, z + 1],
        color,
        {},
        3,
      );
    }
  }

  /** Porte cochère et ses fenêtres hautes, au rez-de-chaussée d'un immeuble d'habitation. */
  private porch(m: Mold, x0: number, x1: number, z: number, h: number, random: Random): void {
    const c = this.s.colors;
    const f = this.walk;
    const x = (x0 + x1) / 2;
    m.box(x0, x1, f, f + 0.75, z, z + 0.08, c.base, FACE);
    m.box(x - 0.95, x + 0.95, f, f + h - 0.35, z, z + 0.12, c.trim);
    m.panel(x - 0.72, x + 0.72, f, f + h - 0.6, z + 0.13, pick(c.shutter, random), WOOD);
    m.panel(x - 0.02, x + 0.02, f, f + h - 0.6, z + 0.14, c.groove);
    m.ball(0.05, 0.05, 0.05, x + 0.12, f + 1.1, z + 0.18, c.brass, {}, 6, 4);
    for (let wx = x0 + 1; wx < x1 - 0.6; wx += 1.7)
      if (Math.abs(wx - x) > 1.7) this.window(m, wx, f + 1.05, 0.8, 1.35, z, random, null, c.trim);
  }

  /** Immeuble de `levels` niveaux, sa façade au nu `z`; du haut, la caméra ne voit que l'amorce. */
  private building(
    m: Mold,
    x0: number,
    x1: number,
    z: number,
    levels: number,
    random: Random,
    shop: boolean,
  ): void {
    const c = this.s.colors;
    const f = this.walk;
    const low = 3.1;
    const floor = 2.55;
    const top = f + low + (levels - 1) * floor;
    const stone = pick(c.stone, random);
    const brick = stone === c.stone[5];
    const trim = brick ? c.trim : pick([c.trim, c.trim, c.base], random);
    m.piece(20);
    m.box(x0, x1, f, top, z - 6, z, stone, WALL);
    m.box(x0, x1, f + low - 0.04, f + low + 0.16, z, z + 0.2, trim);
    const bays = Math.max(2, Math.round((x1 - x0) / 1.95));
    const wide = (x1 - x0) / bays;
    const shutter = random() < 0.4 && wide > 1.85 ? pick(c.shutter, random) : null;
    for (let level = 1; level < levels; level += 1) {
      const y = f + low + (level - 1) * floor;
      const filant = level === 1 ? random() < 0.35 : level === 2 && random() < 0.45;
      const tall = filant || level === 1 ? 1.75 : 1.5;
      for (let i = 0; i < bays; i += 1)
        this.window(
          m,
          x0 + (i + 0.5) * wide,
          y + (filant ? 0.22 : 0.5),
          0.86,
          tall,
          z,
          random,
          shutter,
          trim,
        );
      if (filant) {
        m.piece(4);
        this.balcony(m, x0 + 0.3, x1 - 0.3, y + 0.18, z);
        m.piece(20);
      } else m.box(x0, x1, y + floor - 0.08, y + floor + 0.02, z, z + 0.08, trim);
    }
    // Chaînes d'angle, corniche et brisis de zinc.
    for (const x of [x0 + 0.14, x1 - 0.14])
      m.box(x - 0.14, x + 0.14, f + low, top, z, z + 0.05, trim);
    m.box(x0 - 0.05, x1 + 0.05, top - 0.12, top + 0.16, z - 6, z + 0.4, trim);
    m.quad(
      [
        x0,
        top + 0.16,
        z + 0.1,
        x1,
        top + 0.16,
        z + 0.1,
        x1,
        top + 2,
        z - 0.8,
        x0,
        top + 2,
        z - 0.8,
      ],
      random() < 0.6 ? c.zinc : c.slate,
      ROOF,
      8,
    );
    m.piece(5);
    if (shop) this.shop(m, x0, x1, z, low, random);
    else this.porch(m, x0, x1, z, low, random);
    m.drum(0.05, 0.05, f, top, x1 - 0.32, z + 0.12, c.zinc, 5);
  }

  /** Ruelle entre deux immeubles: grille basse, linge aux fenêtres, la ville au fond. */
  private alley(m: Mold, x0: number, x1: number, z: number, random: Random): void {
    const c = this.s.colors;
    const f = this.walk;
    const y = f + 4.4;
    m.piece(2);
    m.box(x0, x1, y, y + 0.03, z - 1.5, z - 1.47, c.groove);
    for (let x = x0 + 0.3; x < x1 - 0.3; x += 0.52)
      m.panel(
        x,
        x + 0.36,
        y - 0.4 - random() * 0.35,
        y,
        z - 1.46,
        pick([c.awningPale, ...c.coat, ...c.flower], random),
      );
    m.piece(1);
    m.box(x0 + 0.3, x0 + 0.95, f, f + 0.85, z - 1.2, z - 0.6, c.bench, WOOD);
    m.box(x0 + 0.45, x0 + 1.05, f + 0.85, f + 1.4, z - 1.15, z - 0.7, c.deck, WOOD);
    m.drum(0.24, 0.27, f, f + 0.75, x1 - 0.45, z - 0.8, c.zinc, 8);
  }

  // ---- Morceaux ---------------------------------------------------------------------------

  /** Un morceau de pleine ville; le premier modèle porte le détail à voir. */
  chunk(scenery: Scenery, variant: number): Shape {
    const m = new Mold();
    this.paint(m, scenery, variant);
    if (variant === 0 && scenery === 'quai') this.garden(m, -4.95, -15.5);
    return m.finish();
  }

  private paint(m: Mold, scenery: Scenery, variant: number): void {
    switch (scenery) {
      case 'rue': {
        this.street(m, variant);
        return;
      }
      case 'boulevard': {
        this.boulevard(m, variant);
        return;
      }
      case 'pont': {
        this.bridge(m, variant);
        return;
      }
      case 'quai': {
        this.quay(m, variant);
        return;
      }
      case 'viaduc': {
        this.viaduct(m, variant);
        return;
      }
      case 'tunnel': {
        this.tunnel(m, variant);
        return;
      }
      case 'jardins': {
        this.gardens(m, variant);
        return;
      }
      case 'tour': {
        this.esplanade(m, variant);
        return;
      }
      case 'tournant':
        this.swingBridge(m, variant);
        return;
      case 'voies':
        this.stoneBridge(m, variant);
        return;
      case 'arcades': {
        this.arcades(m, variant);
        return;
      }
    }
  }

  private street(m: Mold, variant: number): void {
    const random = seeded(this.s.seed + 101 * (variant + 1));
    const z = this.s.street.north;
    this.streetGround(m, -20);
    this.mast(m);
    if (variant === 0) {
      this.building(m, -8, -0.4, z, 5, random, true);
      this.building(m, -0.4, 8, z, 4, random, true);
    } else if (variant === 1) {
      this.building(m, -8, -3, z, 4, random, true);
      this.building(m, -3, 2.6, z, 6, random, false);
      this.building(m, 2.6, 8, z, 5, random, true);
    } else if (variant === 2) {
      this.building(m, -8, 0.6, z, 4, random, true);
      this.alley(m, 0.6, 3.4, z, random);
      this.building(m, 3.4, 8, z, 5, random, true);
    } else {
      this.building(m, -8, -2.4, z, 6, random, true);
      this.building(m, -2.4, 3, z, 5, random, true);
      this.building(m, 3, 8, z, 4, random, false);
    }
    this.streetFurniture(m, variant);
  }

  private streetFurniture(m: Mold, variant: number): void {
    const c = this.s.colors;
    const f = this.walk;
    // Trottoir étroit: la colonne d'affichage est aux boulevards, le banc sous des fenêtres sans
    // vitrine, et ceux qui causent sont contre le mur: on passe devant eux.
    if (variant === 1) this.bench(m, -2, -7.68);
    if (variant === 3) this.bench(m, 3.9, -7.68);
    this.person(m, 2.1, f, -7.62, Math.PI * 0.95, variant * 5 + 2);
    this.person(m, 2.75, f, -7.6, -Math.PI * 0.8, variant * 3 + 7);
    // Cageots devant une devanture.
    for (const [i, x] of [-5.9, -5.3, -4.7].entries()) {
      m.piece(0.8);
      m.box(x - 0.27, x + 0.27, f, f + 0.55, -7.95, -7.5, c.deck, WOOD);
      m.box(x - 0.22, x + 0.22, f + 0.55, f + 0.64, -7.9, -7.55, c.flower[i % 3] ?? c.flower[0]);
    }
    for (const x of [-6, -2, 2, 6]) this.bollard(m, x, this.s.street.southWalk - 0.3);
  }

  private bollard(m: Mold, x: number, z: number, foot = this.walk): void {
    const c = this.s.colors;
    m.piece(0.9);
    m.drum(0.09, 0.07, foot, foot + 0.72, x, z, c.iron, 6);
    m.ball(0.1, 0.1, 0.1, x, foot + 0.78, z, c.iron, {}, 6, 4);
  }

  private boulevard(m: Mold, variant: number): void {
    const random = seeded(this.s.seed + 211 * (variant + 1));
    const z = -13.2;
    this.streetGround(m, -20);
    this.mast(m);
    if (variant === 0) {
      this.building(m, -8, 0.5, z, 5, random, true);
      this.building(m, 0.5, 8, z, 6, random, true);
    } else {
      this.building(m, -8, -2.2, z, 6, random, true);
      this.building(m, -2.2, 8, z, 5, random, true);
    }
    for (const x of [-5.4, 5.4]) this.tree(m, x, -7.95, 5, random);
    for (const x of [-1.4, 7.2]) this.tree(m, x, -10, 5.4, random);
    this.terrace(m, variant === 0 ? -4.6 : 3.2, -11.4, random);
    this.bench(m, -3, -7.7);
    if (variant === 0) this.newsstand(m, 2.6, -8.7);
    else this.column(m, 2.4, -8.2);
    this.person(m, -1, this.walk, -8.6, 0.7, variant * 4 + 1);
    this.person(m, 0.2, this.walk, -8.9, -1.1, variant * 4 + 3);
    for (const x of [-6, -2, 2, 6]) this.bollard(m, x, this.s.street.southWalk - 0.3);
  }

  /** Kiosque à journaux: cabane octogonale vitrée, revues en aplats. */
  private newsstand(m: Mold, x: number, z: number): void {
    const c = this.s.colors;
    const f = this.walk;
    m.piece(3);
    m.box(x - 1.1, x + 1.1, f, f + 2.3, z - 0.7, z + 0.6, c.iron, WOOD);
    m.panel(x - 0.95, x + 0.95, f + 1, f + 2.1, z + 0.62, c.glass[1], PANE);
    m.box(x - 1.05, x + 1.05, f + 0.8, f + 0.95, z + 0.6, z + 0.95, c.deck, WOOD);
    for (let i = 0; i < 6; i += 1)
      m.panel(
        x - 0.9 + i * 0.31,
        x - 0.65 + i * 0.31,
        f + 0.95,
        f + 1.32,
        z + 0.8,
        c.flower[i % 3] ?? c.trim,
      );
    m.box(x - 1.35, x + 1.35, f + 2.3, f + 2.44, z - 0.95, z + 1, c.ironLight);
    m.drum(0.95, 0.12, f + 2.44, f + 3, x, z, c.ironLight, 8);
  }

  // ---- Eau et ouvrages --------------------------------------------------------------------

  /** Nappe d'eau du canal ou de la Mirande et ses reflets, qui défilent avec elle. */
  private water(m: Mold, z0: number, z1: number, random: Random): void {
    const { colors: c, street: t } = this.s;
    m.seamless();
    m.slab(-H, H, z0, z1, t.water, c.water);
    for (let i = 0; i < 46; i += 1) {
      const w = 0.5 + random() * 1.5;
      const x = -H + random() * (2 * H - w);
      const z = z0 + 0.4 + random() * (z1 - z0 - 0.8);
      m.slab(x, x + w, z, z + 0.1 + random() * 0.1, t.water + 0.01, c.waterLight);
    }
  }

  /** Péniche le long de x: coque, cale bâchée, marquise du patron, linge et pots de fleurs. */
  private barge(m: Mold, x: number, z: number, length: number, hull: number): void {
    const { colors: c, street: t } = this.s;
    const w = t.water;
    const a = x - length / 2;
    const b = x + length / 2;
    const side = c.hull[hull % c.hull.length] ?? c.hull[0];
    m.piece(12);
    m.box(a + 0.9, b - 1.2, w, w + 1.35, z - 1.7, z + 1.7, side);
    // Étrave en biseau et poupe rétrécie.
    m.quad([b - 1.2, w, z + 1.7, b, w, z, b, w + 1.6, z, b - 1.2, w + 1.35, z + 1.7], side, {}, 4);
    m.quad([a, w, z, a + 0.9, w, z + 1.7, a + 0.9, w + 1.35, z + 1.7, a, w + 1.35, z], side, {}, 4);
    m.quad(
      [a, w + 1.35, z, a + 0.9, w + 1.35, z + 1.7, a + 0.9, w + 1.35, z - 1.7, a, w + 1.35, z],
      c.deck,
      WOOD,
      3,
    );
    m.quad(
      [b - 1.2, w + 1.35, z + 1.7, b, w + 1.6, z, b, w + 1.6, z, b - 1.2, w + 1.35, z - 1.7],
      c.deck,
      WOOD,
      3,
    );
    m.panel(a + 0.9, b - 1.2, w + 1.08, w + 1.2, z + 1.715, c.trim);
    m.box(a + 4.2, b - 2, w + 1.35, w + 1.95, z - 1.2, z + 1.25, c.deck, WOOD);
    m.piece(3);
    m.box(a + 1.1, a + 3.7, w + 1.35, w + 2.9, z - 1.1, z + 1.1, c.cabin);
    m.box(a + 0.95, a + 3.85, w + 2.9, w + 3.02, z - 1.25, z + 1.25, c.awning[0]);
    for (const dx of [1.7, 2.6])
      m.panel(a + dx, a + dx + 0.55, w + 2, w + 2.55, z + 1.115, c.glass[0], PANE);
    m.drum(0.09, 0.09, w + 3, w + 3.6, a + 1.5, z - 0.4, c.groove, 6);
  }

  /** Quai du canal: bord de pierre, bollards d'amarrage, péniches, une grue ou des caisses. */
  private quay(m: Mold, variant: number): void {
    const { colors: c, street: t } = this.s;
    const random = seeded(this.s.seed + 307 * (variant + 1));
    const edge = -8.6;
    this.streetGround(m, edge);
    this.mast(m);
    this.water(m, t.farBank, edge, random);
    m.seamless();
    m.box(-H, H, this.walk, this.walk + 0.1, edge, edge + 0.45, c.kerb);
    m.panel(-H, H, -6, this.walk, edge - 0.01, c.quayDark, WALL);
    for (const x of [-6, -2.4, 2.4, 6]) this.bollard(m, x, edge + 0.7);
    for (const x of [-6, -2, 2, 6]) this.bollard(m, x, t.southWalk - 0.3);
    if (variant === 0) {
      this.barge(m, -0.6, -15.5, 13.5, 0);
      this.tree(m, 0.5, -7.9, 5, random);
      this.crates(m, 4.05, -7.76);
      this.person(m, 2.8, this.walk, -7.62, 1.9, 4);
    } else {
      this.barge(m, 0.4, -15, 14, 1);
      this.barge(m, -1.2, -21.6, 12, 2);
      this.crane(m, 3.7, -7.93);
      this.bench(m, -4.2, -7.72);
      this.person(m, -5.5, this.walk, -7.62, -2.4, 9);
    }
  }

  /** Le potager d'une péniche, en rangs sur la marquise, et le chat qui le garde. */
  private garden(m: Mold, x: number, z: number): void {
    const c = this.s.colors;
    const y = this.s.street.water + 3.02;
    m.piece(1.6);
    for (const dz of [-0.7, 0.1, 0.9]) {
      m.box(x - 1.15, x + 1.15, y, y + 0.2, z + dz - 0.25, z + dz + 0.2, c.bench, WOOD);
      for (let i = 0; i < 6; i += 1)
        m.ball(
          0.17,
          0.2,
          0.17,
          x - 0.92 + i * 0.37,
          y + 0.3,
          z + dz,
          c.leaf[i % 4] ?? c.hedge,
          LEAF,
          6,
          4,
        );
    }
    // Assis au bord du toit, il regarde l'eau; ses oreilles dépassent des radis.
    const cat = x + 1.62;
    m.piece(0.7);
    m.drum(0.17, 0.1, y - 0.12, y + 0.3, cat, z + 1, c.groove, 7);
    m.ball(0.13, 0.12, 0.12, cat, y + 0.4, z + 1.02, c.groove, {}, 7, 5);
    for (const dx of [-0.08, 0.08]) m.spire(0.05, y + 0.48, y + 0.6, cat + dx, z + 1, c.groove);
  }

  private crates(m: Mold, x: number, z: number): void {
    const c = this.s.colors;
    const f = this.walk;
    m.piece(1.6);
    m.box(x - 0.9, x - 0.1, f, f + 0.8, z - 0.4, z + 0.4, c.deck, WOOD);
    m.box(x, x + 0.85, f, f + 0.7, z - 0.4, z + 0.35, c.bench, WOOD);
    m.box(x - 0.5, x + 0.35, f + 0.8, f + 1.45, z - 0.35, z + 0.3, c.deck, WOOD);
    m.drum(0.33, 0.33, f, f + 0.9, x + 1.4, z, c.bench, 9, WOOD);
  }

  /** Grue de quai à main: pied, fût, flèche vers l'eau et son crochet. */
  private crane(m: Mold, x: number, z: number): void {
    const c = this.s.colors;
    const f = this.walk;
    m.piece(5);
    m.drum(0.62, 0.52, f, f + 0.5, x, z, c.quay, 10, FACE);
    m.drum(0.17, 0.13, f + 0.5, f + 4, x, z, c.trussDark, 7);
    m.bar(x, f + 1.4, x - 3, f + 5.2, z + 0.16, 0.2, c.trussDark);
    m.bar(x, f + 4, x - 3, f + 5.2, z + 0.15, 0.07, c.trussDark);
    m.box(x - 0.1, x + 0.75, f + 1.1, f + 1.8, z - 0.35, z + 0.35, c.awning[1]);
    m.panel(x - 2.93, x - 2.9, f + 3, f + 5.1, z + 0.15, c.groove);
    m.box(x - 3.06, x - 2.78, f + 2.75, f + 3, z + 0.05, z + 0.25, c.iron);
  }

  /** Poutre en treillis debout au nu `z`, de `y0` à `y1`: membrures, montants, croix. */
  private truss(m: Mold, z: number, y0: number, y1: number, step: number, tint: string): void {
    m.seamless();
    m.box(-H, H, y1 - 0.14, y1 + 0.14, z - 0.16, z + 0.16, tint);
    m.box(-H, H, y0 - 0.14, y0 + 0.14, z - 0.16, z + 0.16, tint);
    for (let x = -8; x < 8 - 0.01; x += step) {
      m.bar(x, y0, x + step, y1, z + 0.02, 0.12, tint);
      m.bar(x, y1, x + step, y0, z + 0.04, 0.12, tint);
      m.box(x - 0.09, x + 0.09, y0, y1, z - 0.1, z + 0.12, tint);
      m.box(x - 0.24, x + 0.24, y1 - 0.42, y1 + 0.02, z + 0.12, z + 0.17, tint);
    }
  }

  /** Tablier de fer commun au pont et au viaduc: platelage, garde-corps bas et poutre de rive. */
  private deck(m: Mold, north: number): void {
    const c = this.s.colors;
    const g = this.ground;
    const south = 1.75;
    m.seamless();
    m.slab(-H, H, north, south, g, c.deck, { layer: LAYER.wood, kind: 8 });
    m.box(-H, H, g, g + 0.16, south, south + 0.24, c.truss);
    m.panel(-H, H, g - 1.05, g, south + 0.22, c.trussDark);
    m.box(-H, H, g - 1.2, g - 1.02, south, south + 0.34, c.truss);
    for (let x = -7.5; x < 8; x += 1)
      m.box(x - 0.05, x + 0.05, g - 1.02, g, south + 0.2, south + 0.3, c.truss);
  }

  /** Pont de fer sur la Mirande: haut treillis au nord, l'eau dessous et tout autour. */
  private bridge(m: Mold, variant: number): void {
    const { colors: c, street: t } = this.s;
    const random = seeded(this.s.seed + 401 * (variant + 1));
    this.water(m, t.farBank, t.south, random);
    this.deck(m, -4.9);
    this.truss(m, -5.1, this.ground + 0.1, this.ground + 3.6, 2, c.truss);
    this.mast(m, -4.75, this.ground, false);
    // Pile de pierre sous le tablier, au droit du mât.
    m.piece(6);
    m.box(-1, 1, -9, this.ground - 1.2, -5.2, 1.6, c.quay, WALL);
    m.drum(1, 1, -9, this.ground - 1.35, 0, 1.6, c.quay, 10, WALL);
    if (variant === 0) {
      this.barge(m, 1, -17, 13, 1);
    } else {
      this.rowboat(m, -4.5, -14.5);
      this.rowboat(m, 3.4, -19);
    }
  }

  /** Le linge du pontier, entre deux montants du treillis: des chaussettes, rien que des chaussettes. */
  private socks(m: Mold, x: number): void {
    const c = this.s.colors;
    const y = this.ground + 2.7;
    const z = -5.2;
    m.piece(1);
    m.panel(x - 0.2, x + 3.8, y, y + 0.03, z, c.groove);
    for (let i = 0; i < 8; i += 1) {
      const a = x + i * 0.48;
      const tint = [c.awning[0], c.awningPale, c.awning[1]][i % 3] ?? c.trim;
      m.panel(a, a + 0.17, y - 0.52, y, z + 0.02, tint);
      m.panel(a, a + 0.34, y - 0.62, y - 0.44, z + 0.03, tint, { same: true });
    }
  }

  /** Le pont tournant: bas sur l'eau, une seule volée tenue par un mât, la cabine du pontier. */
  private swingBridge(m: Mold, variant: number): void {
    const { colors: c, street: t } = this.s;
    const random = seeded(this.s.seed + 431 * (variant + 1));
    const g = this.ground;
    this.water(m, t.farBank, t.south, random);
    this.deck(m, -4.9);
    m.seamless();
    m.box(-H, H, g + 0.95, g + 1.05, -5.05, -4.95, c.ironLight);
    m.box(-H, H, g, g + 0.2, -5.15, -4.9, c.ironLight);
    for (let x = -7.5; x < 8; x += 1)
      m.box(x - 0.04, x + 0.04, g + 0.2, g + 0.95, -5.04, -4.96, c.ironLight);
    this.mast(m, -4.75, g, false);
    if (variant !== 0) {
      this.rowboat(m, -3.2, -13);
      this.rowboat(m, 4.6, -20);
      return;
    }
    // Le pivot: une pile ronde; dessus, le mât et ses haubans jusqu'aux bouts de la volée.
    m.piece(6);
    m.drum(2.6, 2.4, -9, g - 1.2, 0.6, -1.4, c.quay, 14, WALL);
    m.drum(2.7, 2.7, g - 1.35, g - 1.15, 0.6, -1.4, c.trim, 14);
    m.piece(5);
    for (const dx of [-0.55, 0.55])
      m.box(0.6 + dx - 0.12, 0.6 + dx + 0.12, g, g + 6.2, -5.3, -5.05, c.ironLight);
    m.box(-0.2, 1.4, g + 6.1, g + 6.4, -5.35, -5, c.ironLight);
    for (const side of [-1, 1]) {
      m.bar(0.6 + side * 0.5, g + 6.2, 0.6 + side * 8.2, g + 0.9, -5.04, 0.09, c.iron);
      m.bar(0.6 + side * 0.5, g + 4.6, 0.6 + side * 4.4, g + 0.9, -5.03, 0.07, c.iron);
    }
    // La cabine du pontier, sur sa pile, et son linge jusqu'au mât.
    m.piece(4);
    m.box(4.6, 7.6, -9, g + 0.1, -8.4, -5.6, c.quay, WALL);
    m.box(5, 7.2, g + 0.1, g + 2.5, -8, -6, c.cabin, WOOD);
    m.box(4.75, 7.45, g + 2.5, g + 2.68, -8.25, -5.75, c.awning[0], ROOF);
    m.panel(5.35, 6.15, g + 1.2, g + 2.05, -5.98, c.glass[1], PANE);
    m.panel(6.4, 7, g + 0.1, g + 2.1, -5.98, c.hull[2], WOOD);
    this.socks(m, 1.3);
  }

  /** Le pont du Port: en pierre, une arche au-dessus des voies; des wagons, des hangars, un signal. */
  private stoneBridge(m: Mold, variant: number): void {
    const { colors: c, street: t } = this.s;
    const random = seeded(this.s.seed + 457 * (variant + 1));
    const g = this.ground;
    const low = t.below;
    m.seamless();
    m.slab(-H, H, -40, t.south, low, c.quayDark, SLAB);
    m.slab(-H, H, -5.2, 2, g, c.road, SLAB);
    // Parapets: haut au nord, bas au sud, rien ne passe devant les joueurs.
    m.box(-H, H, g, g + 1, -5.5, -5.1, c.stone[1], WALL);
    m.box(-H, H, g + 1, g + 1.14, -5.58, -5.02, c.trim);
    m.box(-H, H, g, g + 0.3, 1.9, 2.3, c.stone[1], WALL);
    m.box(-H, H, g + 0.3, g + 0.4, 1.82, 2.38, c.trim);
    // La face sud et son arche, d'un pied à l'autre du morceau.
    const spring = low + 1.2;
    const reach = 6.6;
    const steps = 12;
    const at = (k: number): readonly [number, number] => {
      const a = Math.PI * (1 - k / steps);
      return [Math.cos(a) * reach, spring + Math.sin(a) * 3.1];
    };
    m.piece(12);
    for (let k = 0; k < steps; k += 1) {
      const [xa, ya] = at(k);
      const [xb, yb] = at(k + 1);
      m.quad(
        [xa, ya, 2.3, xb, yb, 2.3, xb, g, 2.3, xa, g, 2.3],
        c.stone[1],
        { ...WALL, same: k > 0 },
        12,
      );
      m.quad(
        [xa, ya, 2.33, xb, yb, 2.33, xb, yb + 0.34, 2.33, xa, ya + 0.34, 2.33],
        c.trim,
        { same: k > 0 },
        2,
      );
    }
    for (const [a, b] of [
      [-H, -reach],
      [reach, H],
    ] as const)
      m.panel(a, b, low, g, 2.3, c.stone[1], WALL);
    // Quatre rails vers le nord, ballast et traverses, entre deux rangées de hangars.
    m.slab(-3.4, 4.4, -40, 2, low + 0.02, c.base);
    for (let z = -27; z < 0; z += 0.8) m.slab(-2.9, 3.9, z, z + 0.24, low + 0.03, c.trunk);
    for (const track of [-1.4, 2.4])
      for (const side of [-0.72, 0.72])
        m.slab(track + side - 0.05, track + side + 0.05, -40, 2, low + 0.06, c.rail);
    for (const z of [-11, -17.5, -24.5]) {
      this.workshop(m, -8, -3.8, z, -2 + random() * 0.7, 4.6, low, random);
      this.workshop(m, 4.8, 8, z, -2 + random() * 0.7, 4.6, low, random);
    }
    const wagon = (x: number, z: number, hex: string): void => {
      m.piece(4);
      m.box(x - 1.35, x + 1.35, low + 0.8, low + 3.2, z - 6, z, hex, WOOD);
      m.box(x - 1.45, x + 1.45, low + 3.2, low + 3.4, z - 6.1, z + 0.1, c.slate, ROOF);
      for (const dx of [-0.75, 0.75]) this.wheel(m, x + dx, low + 0.45, z + 0.02, 0.36);
    };
    if (variant === 0) {
      wagon(-1.4, -12, c.shop[3]);
      wagon(-1.4, -19, c.shop[0]);
    } else {
      wagon(2.4, -14.5, c.shop[4]);
      // Le signal du faisceau, au vert.
      m.piece(3);
      m.box(0.42, 0.58, low, low + 6.4, -10.1, -9.95, c.iron);
      m.bar(0.5, low + 6.1, 1.9, low + 6.7, -9.9, 0.26, c.awning[0]);
      m.ball(0.14, 0.14, 0.1, 0.5, low + 5.6, -9.85, c.lamp, FLAME, 7, 5);
    }
    this.mast(m, -4.75, g, false);
  }

  private rowboat(m: Mold, x: number, z: number): void {
    const { colors: c, street: t } = this.s;
    m.piece(2);
    m.box(x - 1.3, x + 1.1, t.water, t.water + 0.45, z - 0.5, z + 0.5, c.awning[3], WOOD);
    m.quad(
      [
        x + 1.1,
        t.water,
        z + 0.5,
        x + 1.8,
        t.water + 0.1,
        z,
        x + 1.8,
        t.water + 0.6,
        z,
        x + 1.1,
        t.water + 0.45,
        z + 0.5,
      ],
      c.awning[3],
      WOOD,
      1,
    );
    this.person(m, x - 0.2, t.water + 0.42, z, Math.PI / 2, 5, 0, true);
  }

  /** Viaduc de fer: les toits des ateliers et leurs cheminées défilent en contrebas. */
  private viaduct(m: Mold, variant: number): void {
    const { colors: c, street: t } = this.s;
    const random = seeded(this.s.seed + 503 * (variant + 1));
    const low = t.underViaduct;
    m.seamless();
    m.slab(-H, H, -40, t.south, low, c.road, SLAB);
    for (const z of [6, 9])
      for (const dz of [-0.7, 0.7]) m.slab(-H, H, z + dz - 0.05, z + dz + 0.05, low + 0.02, c.rail);
    this.deck(m, -4.9);
    this.truss(m, -5.1, this.ground + 0.1, this.ground + 1.15, 1, c.truss);
    this.mast(m, -4.75, this.ground, false);
    // Palée de fer: deux jambes et leur croix.
    m.piece(8);
    for (const x of [-1.2, 1.2])
      m.box(x - 0.16, x + 0.16, low, this.ground - 1.2, 1.3, 1.62, c.trussDark);
    m.bar(-1.2, low, 1.2, this.ground - 1.2, 1.64, 0.12, c.trussDark);
    m.bar(1.2, low, -1.2, this.ground - 1.2, 1.65, 0.12, c.trussDark);
    if (variant === 0) this.bowls(m, 5, -1.2);
    // Trois rangs de toits d'ateliers, du plus proche au plus lointain.
    const rows = [
      { z: -11, y: -1.9, d: 4.4 },
      { z: -17.5, y: -1.6, d: 4.6 },
      { z: -24.5, y: -1.5, d: 5 },
    ];
    for (const row of rows) {
      let x = -8;
      while (x < 7.9) {
        const w = Math.min(8 - x, 3.6 + random() * 2.4);
        const x1 = 8 - (x + w) < 2.4 ? 8 : x + w;
        this.workshop(m, x, x1, row.z, row.y + random() * 0.7, row.d, low, random);
        x = x1;
      }
    }
  }

  /** Les aiguilleurs aux boules, entre deux trains, sous le tablier. */
  private bowls(m: Mold, x: number, z: number): void {
    const { colors: c, street: t } = this.s;
    m.seamless();
    m.slab(x - 2.8, x + 2.8, z - 1.4, z + 1.6, t.underViaduct + 0.03, c.pavement);
    for (const [dx, dz, yaw, look] of [
      [-2, 0, 1.4, 1],
      [-2.4, 0.8, 1.7, 4],
      [2.2, 0.3, -1.5, 9],
    ] as const)
      this.person(m, x + dx, t.underViaduct, z + dz, yaw, look);
    m.piece(0.4);
    for (const [dx, dz] of [
      [0.5, 0.2],
      [0.9, 0.6],
      [1.2, -0.1],
      [0.2, -0.4],
    ] as const)
      m.ball(0.13, 0.13, 0.13, x + dx, t.underViaduct + 0.15, z + dz, c.zinc, {}, 7, 5);
    m.ball(0.08, 0.08, 0.08, x + 0.8, t.underViaduct + 0.1, z + 0.2, c.awning[0], {}, 6, 4);
  }

  /** Atelier vu d'en haut: long pan de zinc ou de tuile, verrière, cheminée. */
  private workshop(
    m: Mold,
    x0: number,
    x1: number,
    z: number,
    eave: number,
    depth: number,
    low: number,
    random: Random,
  ): void {
    const c = this.s.colors;
    const tint = pick([c.zinc, c.slate, c.chimney, c.zinc], random);
    const ridge = eave + 1.5;
    m.piece(9);
    m.box(x0, x1, low, eave, z - depth, z, pick(c.stone, random), WALL);
    m.quad(
      [
        x0,
        eave - 0.1,
        z + 0.25,
        x1,
        eave - 0.1,
        z + 0.25,
        x1,
        ridge,
        z - depth / 2,
        x0,
        ridge,
        z - depth / 2,
      ],
      tint,
      ROOF,
      7,
    );
    const mid = (x0 + x1) / 2;
    if (random() < 0.7) {
      const lit = random() < this.s.litShare;
      const at = (k: number): readonly [number, number] => [
        eave + 1.6 * k,
        z + 0.25 - (depth / 2 + 0.25) * k,
      ];
      const [ya, za] = at(0.25);
      const [yb, zb] = at(0.72);
      m.quad(
        [
          mid - 0.9,
          ya,
          za + 0.03,
          mid + 0.9,
          ya,
          za + 0.03,
          mid + 0.9,
          yb,
          zb + 0.03,
          mid - 0.9,
          yb,
          zb + 0.03,
        ],
        lit ? c.glass[1] : c.dark[1],
        lit ? PANE : {},
        2,
      );
    }
    const x = x0 + 0.7;
    m.box(
      x - 0.25,
      x + 0.25,
      eave + 0.4,
      ridge + 0.75,
      z - depth * 0.42,
      z - depth * 0.42 + 0.5,
      c.chimney,
      WALL,
    );
    m.box(
      x - 0.31,
      x + 0.31,
      ridge + 0.75,
      ridge + 0.87,
      z - depth * 0.42 - 0.06,
      z - depth * 0.42 + 0.56,
      c.trim,
    );
    for (const dx of [-0.12, 0.12])
      m.drum(0.07, 0.06, ridge + 0.87, ridge + 1.15, x + dx, z - depth * 0.42 + 0.25, c.chimney, 6);
  }

  /** Tunnel en coupe: la voûte de brique, ses lampes et leur halo, et au-dessus la colline. */
  private tunnel(m: Mold, variant: number): void {
    const { colors: c, street: t } = this.s;
    const random = seeded(this.s.seed + 601 + variant * 7);
    const g = this.ground;
    const { crown, cut, wall } = this.s.tunnel;
    m.seamless();
    m.slab(-H, H, wall, cut, g, c.vault, FACE);
    m.panel(-H, H, -14, g, cut, c.rock[1]);
    m.panel(-H, H, crown, 24, cut, c.rock[1]);
    m.panel(-H, H, crown, crown + 0.42, cut + 0.12, c.brick[2], WALL);
    // Couches du sol: leurs vagues se referment sur 16 m, elles courent d'un morceau à l'autre.
    this.stratum(m, crown + 0.95, 0.5, 0.25, 0.4, cut + 0.02, c.rock[0]);
    this.stratum(m, crown + 2.5, 1, 0.35, 2.1, cut + 0.03, c.rock[2]);
    this.stratum(m, crown + 4.6, 0.5, 0.3, 4.4, cut + 0.04, c.rock[3]);
    this.stratum(m, crown + 5.9, 1.2, 0.3, 5.2, cut + 0.05, c.rock[0]);
    this.stratum(m, g - 2.1, 0.6, 0.2, 1.3, cut + 0.02, c.rock[0]);
    this.stratum(m, g - 4, 0.8, 0.25, 3.3, cut + 0.03, c.rock[2]);
    // Cailloux pris dans les couches.
    for (let i = 0; i < 26; i += 1) {
      m.piece(0.6);
      const x = -7.6 + random() * 15.2;
      const y = i < 20 ? crown + 0.8 + random() * 6.5 : g - 0.8 - random() * 3;
      const r = 0.1 + random() * 0.2;
      m.ball(r * 1.5, r, 0.04, x, y, cut + 0.07, pick(c.rock, random), {}, 6, 3);
    }
    this.pipes(m, crown + 4.35, cut);
    if (variant === 0) this.cellar(m, crown, cut);
    else this.roots(m, crown, cut);
    m.seamless();
    m.panel(-H, H, g, crown, wall, c.brick[1], WALL);
    m.box(-H, H, g, g + 0.5, wall, wall + 0.25, c.vault, FACE);
    for (const x of [-8, -4, 0, 4])
      m.box(x + 1.8, x + 2.2, g, crown, wall, wall + 0.22, c.brick[2], WALL);
    // Câbles le long du mur, sur leurs consoles.
    for (const y of [3.3, 3.5]) m.panel(-H, H, y, y + 0.05, wall + 0.24, c.groove);
    for (const x of [-4, 4]) {
      // Halo peint sur la brique: deux aplats, comme la flaque d'une lampe encrée.
      this.disc(m, x, 2.35, wall + 0.03, 1.5, c.halo[0]);
      this.disc(m, x, 2.35, wall + 0.05, 0.85, c.halo[1]);
      m.piece(0.8);
      m.box(x - 0.17, x + 0.17, 2.58, 2.66, wall, wall + 0.36, c.iron);
      m.ball(0.16, 0.19, 0.16, x, 2.38, wall + 0.24, c.lamp, FLAME, 8, 6);
      m.seamless();
    }
    // Suspentes des fils, scellées dans la voûte.
    const wire = g + this.s.tram.wire;
    m.piece(1);
    for (const track of [0, t.secondTrack])
      m.box(-0.03, 0.03, wire, crown + 0.1, track - 0.03, track + 0.03, c.iron);
  }

  /** Couche de terrain ondulée dans la coupe du tunnel. */
  private stratum(
    m: Mold,
    y: number,
    thick: number,
    wave: number,
    phase: number,
    z: number,
    hex: string,
  ): void {
    const steps = 12;
    const at = (i: number, shift: number): number =>
      y + Math.sin((i / steps) * Math.PI * 2 + phase + shift) * wave;
    const x = (i: number): number => -H + (i / steps) * 2 * H;
    for (let i = 0; i < steps; i += 1)
      m.quad(
        [
          ...[x(i), at(i, 0) - thick / 2, z],
          ...[x(i + 1), at(i + 1, 0) - thick / 2, z],
          ...[x(i + 1), at(i + 1, 0.6) + thick / 2, z],
          ...[x(i), at(i, 0.6) + thick / 2, z],
        ],
        hex,
        { same: i > 0 },
        20,
      );
  }

  /** Une cave voûtée de la ville haute, vue en coupe: tonneaux, casier à bouteilles, sa lampe. */
  private cellar(m: Mold, crown: number, cut: number): void {
    const c = this.s.colors;
    const y = crown + 0.75;
    const z = cut + 0.09;
    m.piece(5);
    this.disc(m, 0, y + 1.1, z, 2.2, c.brick[2], WALL, true);
    m.panel(-2.2, 2.2, y - 0.2, y + 1.1, z, c.brick[2], { ...WALL, same: true });
    this.disc(m, 0, y + 1.1, z + 0.02, 1.95, c.vault, {}, true);
    m.panel(-1.95, 1.95, y, y + 1.1, z + 0.02, c.vault, { same: true });
    this.disc(m, 0.1, y + 1.6, z + 0.03, 0.95, c.halo[0]);
    m.piece(1);
    for (const [x, dy] of [
      [-1.35, 0],
      [-0.55, 0],
      [-0.95, 0.66],
    ] as const) {
      this.disc(m, x, y + 0.38 + dy, z + 0.05, 0.38, c.bench);
      this.disc(m, x, y + 0.38 + dy, z + 0.06, 0.28, c.deck);
    }
    m.box(0.6, 1.7, y, y + 1.05, z + 0.03, z + 0.08, c.bench, WOOD);
    for (let i = 0; i < 12; i += 1)
      this.disc(
        m,
        0.76 + (i % 4) * 0.26,
        y + 0.22 + Math.floor(i / 4) * 0.3,
        z + 0.1,
        0.08,
        c.hedge,
      );
    // Une chaise, tournée vers les trams.
    m.panel(-0.02, 0.46, y + 0.42, y + 0.5, z + 0.09, c.trim);
    m.panel(-0.02, 0.05, y, y + 1, z + 0.09, c.trim);
    m.panel(0.39, 0.46, y, y + 1, z + 0.09, c.trim);
    m.panel(-0.02, 0.46, y + 0.78, y + 1, z + 0.1, c.trim);
    m.panel(0.09, 0.11, y + 1.9, y + 3.02, z + 0.05, c.iron);
    m.ball(0.12, 0.15, 0.06, 0.1, y + 1.8, z + 0.08, c.lamp, FLAME, 8, 5);
  }

  /** Conduite de fonte de la ville haute: elle court au-dessus de la voûte, bride après bride. */
  private pipes(m: Mold, y: number, cut: number): void {
    const c = this.s.colors;
    const z = cut + 0.08;
    m.seamless();
    m.box(-H, H, y, y + 0.34, z - 0.1, z + 0.08, c.trussDark);
    for (const x of [-6, -2, 2, 6])
      m.box(x - 0.09, x + 0.09, y - 0.08, y + 0.42, z - 0.1, z + 0.12, c.truss);
  }

  /** Racines d'un arbre des jardins, descendues jusque dans la coupe. */
  private roots(m: Mold, crown: number, cut: number): void {
    m.piece(4);
    for (const [i, [x0, y0, x1, y1, w]] of (
      [
        [-1, 9, -0.7, 4, 0.34],
        [-0.72, 4.3, -2, 2.4, 0.2],
        [-0.75, 4.2, 0.4, 2.7, 0.2],
        [-0.85, 5.8, 0.9, 4.3, 0.2],
        [-0.9, 6.2, -2.8, 4.5, 0.2],
        [-1.96, 2.5, -2.1, 1.4, 0.12],
        [0.36, 2.78, 0.7, 1.7, 0.12],
        [-2.7, 4.6, -3.6, 3.3, 0.12],
      ] as const
    ).entries())
      m.bar(x0, crown + y0, x1, crown + y1, cut + 0.2, w, this.s.colors.trunk, {
        ...BARK,
        same: i > 0,
      });
  }

  /** Disque face au sud (roue, halo, cadran), ou sa seule moitié haute (`arch`: une voûte). */
  private disc(
    m: Mold,
    x: number,
    y: number,
    z: number,
    r: number,
    hex: string,
    ink: Ink = {},
    arch = false,
  ): void {
    const steps = r > 0.5 ? 7 : 5;
    const from = arch ? 0 : -Math.PI / 2;
    for (let i = 0; i < steps; i += 1) {
      const a = from + (i / steps) * (Math.PI / 2 - from);
      const b = from + ((i + 1) / steps) * (Math.PI / 2 - from);
      const ca = Math.cos(a) * r;
      const cb = Math.cos(b) * r;
      const ya = y + Math.sin(a) * r;
      const yb = y + Math.sin(b) * r;
      // La première tranche d'un disque part d'un point: on la lit depuis son bord large.
      const corners =
        ca > cb
          ? [x - ca, ya, z, x + ca, ya, z, x + cb, yb, z, x - cb, yb, z]
          : [x + cb, yb, z, x - cb, yb, z, x - ca, ya, z, x + ca, ya, z];
      m.quad(corners, hex, { ...ink, same: i > 0 }, 2 * r);
    }
  }

  /** Jardins des Hauteurs: murs de terrasse, glycines sur pergola, villas et massifs. */
  private gardens(m: Mold, variant: number): void {
    const c = this.s.colors;
    const random = seeded(this.s.seed + 701 * (variant + 1));
    const f = this.walk;
    this.streetGround(m, -20);
    this.mast(m);
    // Mur de soutènement et sa terrasse plantée.
    const wall = -8.4;
    const top = f + 1.15;
    m.seamless();
    m.box(-H, H, f, top, -20, wall, c.stone[1], WALL);
    m.slab(-H, H, -20, wall - 0.3, top + 0.01, c.leaf[2], { layer: LAYER.grass });
    m.box(-H, H, top, top + 0.12, wall - 0.35, wall + 0.08, c.trim);
    // Au bout du jardin, le belvédère: au-delà, la ville est en contrebas (`valley`).
    m.box(-H, H, top + 0.95, top + 1.08, -19.9, -19.6, c.trim);
    for (let x = -7.5; x < 8; x += 1)
      m.box(x - 0.09, x + 0.09, top, top + 0.95, -19.85, -19.65, c.trim);
    if (variant === 0) {
      this.pergola(m, -7.2, 2.4, wall - 0.8, top, random);
      this.villa(m, 3.6, 8, -13.2, top, random);
      this.tree(m, 1.6, -13, 5.4, random, top);
      this.topiary(m, 3.4, -10, top);
    } else {
      this.villa(m, -7.4, -1.6, -13.4, top, random);
      this.pergola(m, 0.6, 7.6, wall - 0.8, top, random);
      this.tree(m, 3.4, -14, 5.8, random, top);
      this.topiary(m, -6.6, -10, top);
      this.topiary(m, -2.4, -10, top);
    }
    for (let x = -7.4; x < 8; x += 1.5) {
      // Pas de massif sous le banc ni là où l'on cause.
      if (Math.abs(x) < 0.5 || Math.abs(x - 3.9) < 1.4) continue;
      m.piece(0.9);
      m.ball(0.6, 0.34, 0.3, x, f + 0.24, -8.06, c.hedge, LEAF, 7, 4);
      m.ball(0.3, 0.18, 0.2, x + 0.3, f + 0.5, -7.9, pick(c.flower, random), LEAF, 6, 3);
    }
    this.bench(m, 4, -7.76);
    this.person(m, 2.9, f, -7.66, 1.2, variant * 7 + 3);
    for (const x of [-6, -2, 2, 6]) this.bollard(m, x, this.s.street.southWalk - 0.3);
  }

  private topiary(m: Mold, x: number, z: number, foot: number): void {
    const c = this.s.colors;
    m.piece(2);
    m.drum(0.3, 0.36, foot, foot + 0.5, x, z, c.awning[3], 8);
    m.drum(0.5, 0.06, foot + 0.5, foot + 2.3, x, z, c.hedge, 9, LEAF);
  }

  /** Pergola couverte de glycine: poteaux, longerons, grappes qui pendent. */
  private pergola(m: Mold, x0: number, x1: number, z: number, foot: number, random: Random): void {
    const c = this.s.colors;
    const h = foot + 2.5;
    m.piece(6);
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 4)
      for (const dz of [0, -1.6])
        m.box(x - 0.08, x + 0.08, foot, h, z + dz - 0.08, z + dz + 0.08, c.trim, WOOD);
    for (const dz of [0, -1.6])
      m.box(x0 - 0.3, x1 + 0.3, h, h + 0.14, z + dz - 0.06, z + dz + 0.06, c.trim, WOOD);
    m.piece(5);
    for (let x = x0; x <= x1; x += 0.75) {
      m.ball(
        0.62,
        0.3,
        0.8,
        x,
        h + 0.28 + random() * 0.1,
        z - 0.7,
        pick(c.leaf, random),
        LEAF,
        8,
        5,
      );
      for (const dx of [0, 0.25, 0.5]) {
        const long = 0.2 + random() * 0.2;
        const tint = pick(c.wisteria, random);
        m.ball(0.15, long, 0.13, x + dx, h + 0.06 - long, z + 0.12, tint, LEAF, 5, 3);
      }
    }
  }

  /** Villa des Hauteurs: deux niveaux, perron, toit brisé et lucarnes. */
  private villa(m: Mold, x0: number, x1: number, z: number, foot: number, random: Random): void {
    const c = this.s.colors;
    const eave = foot + 5;
    const mid = (x0 + x1) / 2;
    const stone = pick([c.stone[2], c.stone[0], c.stone[4]], random);
    m.piece(12);
    m.box(x0, x1, foot, eave, z - 5, z, stone, WALL);
    m.box(x0, x1, foot + 2.5, foot + 2.62, z, z + 0.1, c.trim);
    const bays = Math.max(3, Math.round((x1 - x0) / 1.6));
    const wide = (x1 - x0) / bays;
    for (let i = 0; i < bays; i += 1) {
      const x = x0 + (i + 0.5) * wide;
      this.window(m, x, foot + 3.05, 0.75, 1.35, z, random, null, c.trim);
      if (Math.abs(x - mid) < 0.3) {
        m.box(x - 0.6, x + 0.6, foot, foot + 2.3, z, z + 0.08, c.trim);
        m.panel(
          x - 0.45,
          x + 0.45,
          foot + 0.1,
          foot + 2.1,
          z + 0.09,
          pick(c.shutter, random),
          WOOD,
        );
      } else this.window(m, x, foot + 0.6, 0.75, 1.5, z, random, null, c.trim);
    }
    for (let i = 0; i < 3; i += 1)
      m.box(mid - 0.9, mid + 0.9, foot, foot + 0.3 - i * 0.1, z, z + 0.35 + i * 0.3, c.trim);
    m.box(x0 - 0.2, x1 + 0.2, eave - 0.05, eave + 0.15, z - 5.2, z + 0.3, c.trim);
    m.quad(
      [
        x0 - 0.1,
        eave + 0.15,
        z + 0.2,
        x1 + 0.1,
        eave + 0.15,
        z + 0.2,
        x1 - 0.5,
        eave + 2.1,
        z - 1,
        x0 + 0.5,
        eave + 2.1,
        z - 1,
      ],
      c.slate,
      ROOF,
      6,
    );
    for (const x of [mid - 1.1, mid + 1.1]) {
      m.box(x - 0.42, x + 0.42, eave + 0.45, eave + 1.55, z - 1, z + 0.12, c.trim);
      m.panel(x - 0.28, x + 0.28, eave + 0.6, eave + 1.4, z + 0.13, c.glass[1], PANE);
    }
    m.box(x1 - 1, x1 - 0.5, eave + 1, eave + 3, z - 2, z - 1.5, c.chimney, WALL);
  }

  /**
   * Les Arcades: une rue marchande couverte. Cinq arches par morceau portent les étages; dessous,
   * à l'abri, les vitrines, leurs lanternes et ceux qui flânent.
   */
  private arcades(m: Mold, variant: number): void {
    const { colors: c } = this.s;
    const random = seeded(this.s.seed + 853 * (variant + 1));
    const f = this.walk;
    const z = this.s.street.north;
    const shops = z - 3.2;
    const bay = 3.2;
    const spring = f + 2.1;
    const top = f + 3.75;
    const stone = c.stone[variant === 0 ? 0 : 2];
    this.streetGround(m, shops - 1, c.stone[2]);
    this.mast(m);
    for (let i = 0; i < 5; i += 1) {
      const a = -8 + i * bay;
      this.shop(m, a, a + bay, shops, 3.1, random);
    }
    // Le plafond de la galerie, dans l'ombre, puis les piles et leurs arcs.
    m.seamless();
    m.panel(-H, H, f + 3.05, top, shops + 0.3, c.dark[1]);
    for (let i = 0; i <= 5; i += 1) {
      const x = -8 + i * bay;
      const [a, b] = [Math.max(-8, x - 0.36), Math.min(8, x + 0.36)];
      m.piece(4);
      m.box(a, b, f, spring, z - 0.7, z, stone, WALL);
      m.box(a, b, f, f + 0.42, z - 0.76, z + 0.07, c.base, FACE);
      m.box(a, b, spring - 0.16, spring, z - 0.76, z + 0.07, c.trim);
    }
    const reach = bay / 2 - 0.36;
    for (let i = 0; i < 5; i += 1) {
      const x = -8 + (i + 0.5) * bay;
      const steps = 8;
      m.piece(4);
      const rise = (k: number): readonly [number, number] => {
        const angle = Math.PI * (1 - k / steps);
        return [x + Math.cos(angle) * reach, spring + Math.sin(angle) * reach];
      };
      for (let k = 0; k < steps; k += 1) {
        const [xa, ya] = rise(k);
        const [xb, yb] = rise(k + 1);
        m.quad([xa, ya, z, xb, yb, z, xb, top, z, xa, top, z], stone, { ...WALL, same: k > 0 }, 4);
      }
      for (const side of [-1, 1])
        m.panel(
          Math.min(x + side * reach, x + (side * bay) / 2),
          Math.max(x + side * reach, x + (side * bay) / 2),
          spring,
          top,
          z,
          stone,
          { ...WALL, same: true },
        );
      // Clé de l'arc, et la lanterne pendue dessous.
      m.box(x - 0.14, x + 0.14, spring + reach - 0.05, top - 0.1, z, z + 0.1, c.trim);
      m.box(x - 0.02, x + 0.02, f + 2.75, spring + reach, z - 0.4, z - 0.36, c.iron);
      m.drum(0.1, 0.16, f + 2.38, f + 2.75, x, z - 0.38, c.lamp, 6, FLAME);
    }
    // Deux étages et leur corniche: la même ordonnance tout du long, c'est à elle qu'on les reconnaît.
    const floor = 2.7;
    const eave = top + 2 * floor;
    m.seamless();
    m.box(-H, H, top, eave, z - 5, z, stone, WALL);
    m.box(-H, H, top - 0.08, top + 0.14, z, z + 0.22, c.trim);
    m.box(-H, H, eave - 0.1, eave + 0.18, z - 5, z + 0.4, c.trim);
    m.quad(
      [
        -H,
        eave + 0.18,
        z + 0.1,
        H,
        eave + 0.18,
        z + 0.1,
        H,
        eave + 2,
        z - 0.9,
        -H,
        eave + 2,
        z - 0.9,
      ],
      c.slate,
      ROOF,
      20,
    );
    for (let level = 0; level < 2; level += 1)
      for (let i = 0; i < 5; i += 1) {
        const x = -8 + (i + 0.5) * bay;
        m.piece(3);
        for (const dx of [-0.68, 0.68])
          this.window(m, x + dx, top + 0.45 + level * floor, 0.8, 1.7, z, random, null, c.trim);
        m.box(x + bay / 2 - 0.12, x + bay / 2, top + 0.14, eave - 0.1, z, z + 0.06, c.trim);
      }
    // Sous les arches: des bancs entre deux piles, des gens à l'abri.
    this.bench(m, variant === 0 ? -3.2 : 3.2, z - 0.9);
    for (const [i, x] of (variant === 0
      ? [-6.2, -5.5, 0.4, 5.9]
      : [-6.5, -0.4, 0.3, 6.6]
    ).entries())
      this.person(m, x, f, z - 1.2 - (i % 2) * 0.7, i * 1.9, variant * 5 + i * 3);
    for (const x of [-6, -2, 2, 6]) this.bollard(m, x, this.s.street.southWalk - 0.3);
  }

  /** Esplanade d'où la tour de l'Horloge se voit en entier: rien de haut ne la cache. */
  private esplanade(m: Mold, variant: number): void {
    const c = this.s.colors;
    const random = seeded(this.s.seed + 809 * (variant + 1));
    const f = this.walk;
    this.streetGround(m, -24, c.stone[2]);
    this.mast(m);
    // Bandes du dallage, vers la tour.
    m.seamless();
    for (const x of [-6, -2, 2, 6]) m.slab(x - 0.2, x + 0.2, -24, -8.6, f + 0.01, c.base);
    m.slab(-H, H, -12.6, -12.2, f + 0.012, c.base);
    // Balustrade au bord de l'esplanade.
    m.seamless();
    m.box(-H, H, f + 0.75, f + 0.9, -9.1, -8.75, c.trim);
    m.box(-H, H, f, f + 0.14, -9.1, -8.75, c.trim);
    for (let x = -7.75; x < 8; x += 0.5)
      m.box(x - 0.08, x + 0.08, f + 0.14, f + 0.75, -9, -8.85, c.trim);
    for (const x of [-7, -3, 1, 5]) m.box(x - 0.25, x + 0.25, f, f + 1.05, -9.2, -8.65, c.trim);
    if (variant === 0) {
      this.tower(m);
      this.fountain(m, 4.6, -13.6);
      this.bench(m, 6, -10.4);
    } else {
      this.bench(m, -4.6, -11.2);
      this.bench(m, 4.4, -11.2);
    }
    for (const [i, x] of [-6.2, -1.2, 1.8, 6.6].entries())
      this.person(m, x, f, -10.8 - (i % 3) * 2.2, i * 1.7, variant * 5 + i * 2 + 1);
    // Tilleuls taillés bas, en boule, au pied desquels on s'assoit.
    for (const x of [-7.2, 7.4]) this.tree(m, x, -10.2, 2.7, random);
    for (const x of [-6, -2, 2, 6]) this.bollard(m, x, this.s.street.southWalk - 0.3);
  }

  private fountain(m: Mold, x: number, z: number): void {
    const c = this.s.colors;
    const f = this.walk;
    m.piece(4);
    m.drum(1.7, 1.7, f, f + 0.45, x, z, c.trim, 14, FACE);
    m.drum(1.5, 1.5, f + 0.4, f + 0.47, x, z, c.waterLight, 14);
    m.drum(0.24, 0.16, f + 0.45, f + 1.7, x, z, c.trim, 8);
    m.drum(0.25, 0.8, f + 1.7, f + 1.95, x, z, c.trim, 12);
    m.drum(0.7, 0.7, f + 1.93, f + 1.97, x, z, c.waterLight, 12);
    m.drum(0.1, 0.06, f + 1.95, f + 2.5, x, z, c.trim, 7);
  }

  // ---- Arrêts et raccords -----------------------------------------------------------------

  /**
   * Zone d'un arrêt: son quartier (canal, arcades, jardins, tour), son poteau et son abri à son nom.
   * Toujours la même pour un arrêt donné: la fin d'un tronçon se raccorde au début du suivant.
   */
  stop(side: -1 | 0 | 1, scenery: Scenery, name: string): Shape {
    const m = new Mold();
    const f = this.walk;
    this.paint(m, scenery, side === 0 ? 0 : 1);
    this.foreground(m, scenery, side);
    if (side === -1) this.shelter(m, 4.6, name);
    else if (side === 0) {
      this.sign(m, 7.35, 2.6, name);
      // Quai: bande claire où s'arrêtent les portes, et ceux qui vont monter, entre deux portes.
      m.slab(-7.4, 5.4, 2.2, 2.45, f + 0.012, this.s.colors.trim);
      this.person(m, -4.4, f, 3.3, Math.PI, 5);
      this.person(m, -0.9, f, 3.3, Math.PI * 0.92, 12);
    } else {
      this.person(m, -6.6, f, 3.26, -Math.PI / 2, 6);
      this.person(m, -5.9, f, 3.26, -Math.PI * 0.7, 10);
    }
    return m.finish();
  }

  /** Une plaque d'émail au nom de l'arrêt, centrée en `x`, son pied à `y`: on la lit en passant. */
  private plate(m: Mold, x: number, y: number, z: number, name: string, tall: number): void {
    const c = this.s.colors;
    const lines = letters(name);
    const unit = tall / 4;
    const step = unit * 3.1;
    const half = Math.max(0.7, (lines.length * step) / 2 + 0.22);
    m.piece(2);
    m.box(x - half, x + half, y, y + tall + 0.44, z - 0.06, z, c.tramRed);
    // Émail éclairé par-derrière la nuit: le nom se lit à toute heure.
    m.panel(x - half + 0.07, x + half - 0.07, y + 0.07, y + tall + 0.37, z + 0.01, c.trim, FLAME);
    m.piece(0.3);
    lines.forEach((strokes, i) => {
      const left = x + (i - lines.length / 2) * step + (step - unit * 2) / 2;
      for (const [ax, ay, bx, by] of strokes)
        m.bar(
          left + ax * unit,
          y + 0.22 + ay * unit,
          left + bx * unit,
          y + 0.22 + by * unit,
          z + 0.03,
          tall * 0.17,
          c.groove,
          { same: true },
        );
    });
  }

  /** Poteau de l'arrêt, au droit de la cabine: sa plaque est au-dessus des têtes des joueurs. */
  private sign(m: Mold, x: number, z: number, name: string): void {
    const c = this.s.colors;
    const f = this.walk;
    m.piece(3);
    m.drum(0.065, 0.05, f, f + 4.15, x, z, c.iron, 7);
    m.ball(0.1, 0.1, 0.1, x, f + 4.2, z, c.brass, {}, 6, 4);
    this.plate(m, x, f + 3.1, z + 0.12, name, 0.5);
  }

  /**
   * L'abri, du côté où l'on monte, derrière la queue de la rame à l'arrêt. Son toit est plus haut que
   * la tête des joueurs à l'image: à l'arrivée, il passe au-dessus d'eux.
   */
  private shelter(m: Mold, x: number, name: string): void {
    const c = this.s.colors;
    const f = this.walk;
    const roof = f + 3.35;
    m.piece(5);
    for (const dx of [-1.75, 1.75])
      for (const z of [2.4, 3.5]) m.drum(0.05, 0.04, f, roof, x + dx, z, c.iron, 6);
    m.box(x - 2, x + 2, roof, roof + 0.12, 2.25, 3.6, c.ironLight, ROOF);
    this.bench(m, x + 0.35, 3.33, f, -1);
    this.person(m, x - 1.1, f, 3.3, Math.PI, 3);
    this.person(m, x + 0.5, f + 0.44, 3.3, Math.PI, 8, 0, true);
    this.plate(m, x, roof + 0.14, 3.55, name, 0.36);
  }

  /** Ce qui se passe sur la chaussée devant un arrêt: à chaque quartier le sien, bas sur l'image. */
  private foreground(m: Mold, scenery: Scenery, side: -1 | 0 | 1): void {
    const c = this.s.colors;
    const g = this.ground;
    const box = (x: number, z: number, w: number, h: number, hex: string, y = 0): void => {
      m.box(x - w / 2, x + w / 2, g + y, g + y + h, z - w * 0.35, z + w * 0.35, hex, WOOD);
    };
    if (side === 0) return;
    if (scenery === 'tour') {
      // La station de fiacres: ils attendent les voyageurs du train, l'un derrière l'autre.
      if (side === 1) for (const x of [-4.6, 1.4]) this.carriage(m, x, 8, -1, 0);
      else this.person(m, 6.2, g, 7.4, Math.PI * 0.8, 9);
    } else if (scenery === 'quai') {
      if (side === 1) this.carriage(m, -3.4, 8.4, 1, 1);
      else {
        // Déchargement: caisses et tonneaux d'une péniche, et le docker qui les compte.
        m.piece(2.4);
        for (const [x, y] of [
          [1.4, 0],
          [2.3, 0],
          [3.2, 0],
          [1.85, 0.62],
          [2.75, 0.62],
        ] as const)
          box(x, 7.8, 0.82, 0.6, y > 0 ? c.bench : c.deck, y);
        for (const x of [4.4, 5.1, 5.8]) m.drum(0.31, 0.29, g, g + 0.85, x, 7.8, c.bench, 9, WOOD);
        this.person(m, 0.2, g, 7.7, Math.PI / 2, 4);
      }
    } else if (scenery === 'arcades') {
      if (side === -1) {
        // La marchande de fleurs et sa voiture à bras.
        m.piece(2.4);
        m.box(1.6, 4.4, g + 0.7, g + 0.95, 7.3, 8.3, c.hull[2], WOOD);
        for (let i = 0; i < 10; i += 1)
          m.ball(
            0.2,
            0.2,
            0.2,
            1.85 + (i % 5) * 0.58,
            g + 1.08,
            i < 5 ? 7.55 : 8.05,
            c.flower[i % 3] ?? c.trim,
            LEAF,
            6,
            4,
          );
        for (const x of [2.1, 3.9]) this.disc(m, x, g + 0.4, 8.34, 0.4, c.groove);
        m.bar(4.4, g + 0.85, 5.3, g + 0.98, 8.2, 0.07, c.bench);
        this.person(m, 5.5, g, 7.8, -Math.PI / 2, 7);
      } else this.bicycle(m, -4.2, 8.2);
    } else if (scenery === 'jardins') {
      if (side === -1) {
        // Le jardinier: sa brouette, et les arbustes qu'il va planter.
        m.piece(1.8);
        m.box(1.8, 3, g + 0.42, g + 0.78, 7.5, 8.1, c.hedge, WOOD);
        m.ball(0.55, 0.26, 0.32, 2.4, g + 0.85, 7.8, c.trunk, {}, 8, 5);
        this.disc(m, 1.65, g + 0.27, 8.12, 0.27, c.groove);
        m.bar(3, g + 0.6, 3.9, g + 0.85, 8.05, 0.07, c.bench);
        this.person(m, 4.1, g, 7.8, -Math.PI / 2, 2);
        for (const x of [5.6, 6.5, 7.4]) {
          m.piece(1.2);
          m.drum(0.2, 0.26, g, g + 0.35, x, 7.8, c.awning[3], 8);
          m.ball(0.36, 0.42, 0.36, x, g + 0.75, 7.8, c.leaf[2], LEAF, 8, 5);
        }
      } else this.bicycle(m, -3.6, 8.4);
    } else if (side === 1) this.carriage(m, -3.6, 8.6, 1, 1);
  }

  /** Un garçon livreur à bicyclette, un panier devant. */
  private bicycle(m: Mold, x: number, z: number): void {
    const c = this.s.colors;
    const g = this.ground;
    m.piece(1.8);
    for (const dx of [-0.55, 0.55]) {
      this.disc(m, x + dx, g + 0.36, z, 0.36, c.groove);
      this.disc(m, x + dx, g + 0.36, z + 0.02, 0.29, c.road);
    }
    m.bar(x - 0.55, g + 0.36, x - 0.12, g + 0.92, z + 0.04, 0.06, c.awning[0]);
    m.bar(x - 0.12, g + 0.88, x + 0.5, g + 0.9, z + 0.04, 0.06, c.awning[0]);
    m.bar(x + 0.55, g + 0.36, x + 0.44, g + 1.08, z + 0.04, 0.06, c.awning[0]);
    m.box(x + 0.5, x + 0.95, g + 0.85, g + 1.15, z - 0.2, z + 0.2, c.deck, WOOD);
    this.person(m, x - 0.1, g + 0.5, z - 0.05, Math.PI / 2, 8, 0, true);
  }

  // ---- Circulation ------------------------------------------------------------------------

  /** Un fiacre (0) ou une charrette chargée (1), attelés, menés vers `dir` (+1: l'est). */
  vehicle(kind: number, dir: 1 | -1): Shape {
    const m = new Mold();
    this.carriage(m, 0, 0, dir, kind);
    return m.finish();
  }

  /** Bas de caisse sur la chaussée: au sud, rien n'en monte jusqu'aux joueurs. */
  private carriage(m: Mold, x: number, z: number, dir: 1 | -1, kind: number): void {
    const c = this.s.colors;
    const g = this.ground;
    const box = (
      a: number,
      b: number,
      y0: number,
      y1: number,
      deep: number,
      hex: string,
      ink: Ink = {},
    ): void => {
      m.box(
        x + Math.min(a * dir, b * dir),
        x + Math.max(a * dir, b * dir),
        g + y0,
        g + y1,
        z - deep,
        z + deep,
        hex,
        ink,
      );
    };
    // Le cheval: croupe et poitrail, encolure et tête, quatre jambes au pas, la queue.
    const coat = kind === 0 ? c.trunk : c.base;
    m.piece(1.8);
    m.ball(0.72, 0.33, 0.27, x + 1.95 * dir, g + 1.2, z, coat, {}, 9, 6);
    m.ball(0.2, 0.42, 0.15, x + 2.62 * dir, g + 1.55, z, coat, {}, 7, 5);
    m.ball(0.3, 0.14, 0.12, x + 2.86 * dir, g + 1.86, z, coat, {}, 7, 5);
    box(2.42, 2.52, 1.45, 1.98, 0.05, c.groove);
    for (const [leg, lean] of [
      [1.45, 0.12],
      [1.6, -0.1],
      [2.3, 0.14],
      [2.46, -0.06],
    ] as const)
      box(leg + lean - 0.055, leg + lean + 0.055, 0, 1.05, 0.12, coat);
    box(1.18, 1.27, 0.7, 1.3, 0.05, c.groove);
    // Brancards, puis la caisse sur ses roues.
    box(0.2, 2.5, 0.98, 1.05, 0.34, c.bench, WOOD);
    if (kind === 0) {
      m.piece(2.4);
      box(-1.5, 0.1, 0.62, 1.95, 0.6, c.dark[0]);
      box(-1.6, 0.2, 1.95, 2.05, 0.68, c.groove);
      const pane = [x - 1.1 * dir, x - 0.3 * dir].sort((a, b) => a - b);
      m.panel(pane[0] ?? x, pane[1] ?? x, g + 1.25, g + 1.8, z + 0.62, c.glass[1], PANE);
      box(0.1, 0.65, 0.62, 1.1, 0.5, c.tramRed);
      this.person(m, x + 0.36 * dir, g + 1.02, z, (dir * Math.PI) / 2, 0, 0, true);
    } else {
      m.piece(2.4);
      box(-1.7, 0.35, 0.72, 1.1, 0.62, c.deck, WOOD);
      for (const [i, dx] of [-1.35, -0.8, -0.2].entries())
        m.drum(0.27, 0.25, g + 1.1, g + 1.62 + (i % 2) * 0.14, x + dx * dir, z, c.bench, 9, WOOD);
      this.person(m, x + 0.75 * dir, g + 0.98, z + 0.1, (dir * Math.PI) / 2, 3, 0, true);
    }
    for (const dx of [-1.15, 0.05]) {
      this.disc(m, x + dx * dir, g + 0.42, z + 0.68, 0.42, c.groove);
      this.disc(m, x + dx * dir, g + 0.42, z + 0.7, 0.31, c.awning[1]);
      this.disc(m, x + dx * dir, g + 0.42, z + 0.72, 0.09, c.groove);
    }
  }

  /** La rame d'en face quand le modèle livré manque: les mêmes caisses que la nôtre, sans les portes. */
  crossing(length: number): Shape {
    const m = new Mold();
    for (const [i, x] of [-length / 2, length / 2].entries()) {
      m.at(x, 0, 0);
      this.shell(m, length, i === 0);
    }
    m.at(0, 0, 0);
    return m.finish();
  }

  /** Tête d'un ouvrage: pile de pierre et sa grille (ouvrage réservé au service des tramways). */
  pier(): Shape {
    const c = this.s.colors;
    const m = new Mold();
    const g = this.ground;
    m.piece(8);
    m.box(-1.1, 1.1, -9, g + 5.6, -8.8, -5, c.stone[1], WALL);
    m.box(-1.3, 1.3, g + 5.6, g + 5.95, -9, -4.8, c.trim);
    m.box(-0.9, 0.9, g + 5.95, g + 6.5, -8.6, -5.2, c.zinc, ROOF);
    m.box(-1.25, 1.25, g, g + 0.5, -8.9, -4.85, c.base, FACE);
    m.panel(-0.5, 0.5, g + 2.6, g + 4.2, -4.98, c.trim);
    m.panel(-0.35, 0.35, g + 2.75, g + 4.05, -4.96, c.tramRed);
    // Côté caméra: culée basse seulement, rien ne passe devant les joueurs.
    m.piece(5);
    m.box(-1.1, 1.1, -9, g + 0.75, 1.9, 5.2, c.stone[1], WALL);
    m.box(-1.25, 1.25, g + 0.75, g + 0.95, 1.8, 5.35, c.trim);
    m.box(-0.8, 0.8, -9, g - 0.02, 5.2, this.s.street.south, c.quay, WALL);
    return m.finish();
  }

  /** Tête du tunnel: le flanc de la colline et l'arc de pierre du portail. */
  portal(): Shape {
    const c = this.s.colors;
    const m = new Mold();
    const random = seeded(this.s.seed + 1009);
    const g = this.ground;
    m.piece(14);
    const { crown, cut } = this.s.tunnel;
    m.box(-0.8, 0.8, crown, 24, -20, cut + 0.3, c.stone[1], WALL);
    m.box(-0.8, 0.8, g, crown, -20, -4.6, c.stone[1], WALL);
    // Le pied sud du portail: la pierre de la colline repose sur la rue, elle n'y pend pas.
    m.box(-0.8, 0.8, g, crown, 2.7, cut + 0.3, c.stone[1], WALL);
    m.box(-0.95, 0.95, g, g + 0.55, 2.55, cut + 0.45, c.base, FACE);
    m.box(-1, 1, crown - 0.35, crown + 0.3, cut - 0.2, cut + 0.4, c.trim);
    m.box(-0.8, 0.8, -14, g + 0.35, cut - 0.1, cut + 0.3, c.quay, WALL);
    // Lierre accroché à la pierre.
    m.piece(3);
    for (let i = 0; i < 7; i += 1)
      m.ball(
        0.45,
        0.55,
        0.16,
        -0.5 + random(),
        crown + 1 + random() * 5,
        cut + 0.32,
        pick(c.leaf, random),
        LEAF,
        7,
        5,
      );
    return m.finish();
  }

  // ---- Plans lointains --------------------------------------------------------------------

  /** Rangée d'immeubles de l'autre rive: petits, entiers, toits et cheminées visibles. */
  midground(copies: number): Shape {
    const { colors: c, street: t } = this.s;
    const m = new Mold();
    const period = this.s.mid.period;
    const z = t.farBank;
    const foot = -2.35;
    m.seamless();
    m.box(0, copies * period, -9, foot, z - 1, z, c.quay, WALL);
    m.panel(0, copies * period, foot - 0.02, foot + 0.1, z + 0.05, c.trim);
    for (let copy = 0; copy < copies; copy += 1) {
      const random = seeded(this.s.seed + 1103);
      const x = copy * period;
      // Une avenue s'ouvre entre les maisons: on y voit loin (`avenue`).
      const { from, to } = this.s.avenue;
      m.seamless();
      m.slab(x + from, x + to, z - 14, z - 0.4, foot + 0.02, c.road);
      for (const [start, end] of [
        [0, from],
        [to, period],
      ] as const) {
        let a = x + start;
        while (a < x + end - 0.1) {
          let b = a + 2.6 + random() * 2.2;
          if (x + end - b < 2.4) b = x + end;
          this.smallHouse(m, a, b, z - 0.9, foot, 4 + Math.floor(random() * 3), random);
          a = b;
        }
      }
      for (let i = 0; i < 14; i += 1) {
        const tx = x + 1.4 + i * (period / 14);
        m.piece(1.4);
        m.drum(0.05, 0.04, foot, foot + 0.6, tx, z - 0.4, c.trunk, 5);
        m.ball(0.5, 0.52, 0.4, tx, foot + 0.95, z - 0.4, pick(c.leaf, random), LEAF, 7, 4);
      }
    }
    return m.finish();
  }

  private smallHouse(
    m: Mold,
    x0: number,
    x1: number,
    z: number,
    foot: number,
    levels: number,
    random: Random,
  ): void {
    const c = this.s.colors;
    const floor = 1.02;
    const top = foot + 0.25 + levels * floor;
    m.piece(5);
    m.box(x0, x1, foot, top, z - 1.5, z, pick(c.stone, random));
    m.box(x0, x1, top, top + 0.1, z - 1.5, z + 0.12, c.trim);
    const roof = pick([c.zinc, c.slate, c.zinc], random);
    m.quad(
      [
        x0,
        top + 0.1,
        z,
        x1,
        top + 0.1,
        z,
        x1 - 0.12,
        top + 0.85,
        z - 0.5,
        x0 + 0.12,
        top + 0.85,
        z - 0.5,
      ],
      roof,
      {},
      3,
    );
    m.quad(
      [
        x0,
        top + 0.1,
        z - 1.5,
        x0,
        top + 0.1,
        z,
        x0 + 0.12,
        top + 0.85,
        z - 0.5,
        x0 + 0.12,
        top + 0.85,
        z - 1.4,
      ],
      roof,
      {},
      3,
    );
    const bays = Math.max(2, Math.round((x1 - x0) / 0.85));
    const wide = (x1 - x0) / bays;
    for (let level = 0; level < levels; level += 1)
      for (let i = 0; i < bays; i += 1) {
        const x = x0 + (i + 0.5) * wide;
        const y = foot + 0.42 + level * floor;
        const lit = random() < this.s.litShare;
        const w = level === 0 ? 0.28 : 0.2;
        if (lit) m.panel(x - w, x + w, y, y + 0.62, z + 0.03, pick(c.glass, random), PANE);
        else m.panel(x - w, x + w, y, y + 0.62, z + 0.03, pick(c.dark, random));
      }
    const cx = x0 + 0.5 + random() * 0.6;
    m.box(cx - 0.18, cx + 0.18, top + 0.3, top + 1.25, z - 0.9, z - 0.6, c.chimney);
    m.box(cx - 0.23, cx + 0.23, top + 1.25, top + 1.33, z - 0.95, z - 0.55, c.trim);
  }

  /** Ligne des toits au loin, dans la brume: pignons, dômes et hautes cheminées d'usine. */
  skyline(copies: number): Shape {
    const c = this.s.colors;
    const m = new Mold();
    const period = this.s.far.period;
    const z = -44;
    const foot = -9;
    for (let copy = 0; copy < copies; copy += 1) {
      const random = seeded(this.s.seed + 1201);
      const x = copy * period;
      let a = x;
      while (a < x + period - 0.05) {
        let b = a + 1.6 + random() * 2;
        if (x + period - b < 1.5) b = x + period;
        const tint = pick(c.skyline, random);
        const top = -0.6 + random() * 1.5;
        m.piece(4);
        m.panel(a, b, foot, top, z + random() * 0.5, tint);
        const mid = (a + b) / 2;
        const shape = random();
        if (shape < 0.4)
          m.quad(
            [a, top, z, b, top, z, mid + 0.1, top + 0.8, z, mid - 0.1, top + 0.8, z],
            tint,
            {},
            3,
          );
        else if (shape < 0.55)
          m.ball((b - a) * 0.36, 0.95, 0.4, mid, top, z - 0.3, tint, {}, 10, 6);
        else if (shape < 0.72) m.drum(0.17, 0.11, top - 0.2, top + 2.3, mid, z - 0.3, tint, 6);
        a = b;
      }
    }
    return m.finish();
  }

  /** Ciel en bandes et nuages bas: il ne défile pas, il suit la lumière de l'heure. */
  private sky(m: Mold): void {
    const c = this.s.colors;
    const z = -64;
    const band = (y0: number, y1: number, hex: string): void => {
      m.quad([-40, y0, z, 40, y0, z, 40, y1, z, -40, y1, z], hex, {}, 40);
    };
    m.piece(80);
    // Tout le ciel visible tient entre -11 et -5: si loin au nord, la vue plongeante passe dessous.
    band(-40, -9.2, c.sky[0]);
    band(-9.2, -7.9, c.sky[1]);
    band(-7.9, -6.6, c.sky[2]);
    band(-6.6, 12, c.sky[3]);
  }

  /** La tour entière, vue du Port au bout de l'avenue: soubassement, fût, cadran, beffroi, flèche. */
  distantTower(): Shape {
    const c = this.s.colors;
    const m = new Mold();
    const f = 0;
    m.piece(9);
    m.box(-1.9, 1.9, f, f + 0.22, -1.9, 1.9, c.trim);
    m.box(-1.55, 1.55, f + 0.22, f + 1.5, -1.5, 1.5, c.stone[1], WALL);
    m.box(-1.65, 1.65, f + 1.5, f + 1.64, -1.6, 1.6, c.trim);
    m.panel(-0.38, 0.38, f + 0.22, f + 1.15, 1.52, c.iron);
    for (const x of [-1, 1]) m.panel(x - 0.18, x + 0.18, f + 0.5, f + 1.12, 1.52, c.glass[0], PANE);
    m.box(-0.95, 0.95, f + 1.64, f + 5.1, -0.95, 0.95, c.stone[0], WALL);
    for (const x of [-0.85, 0.85]) m.box(x - 0.12, x + 0.12, f + 1.64, f + 5.1, 0.95, 1, c.trim);
    for (const y of [2.15, 3.05]) {
      m.panel(-0.2, 0.2, f + y, f + y + 0.6, 0.97, c.glass[1], PANE);
      m.panel(-0.29, 0.29, f + y - 0.1, f + y - 0.03, 1, c.trim);
    }
    m.box(-1.08, 1.08, f + 5.1, f + 5.26, -1.08, 1.08, c.trim);
    // Cadran: couronne de laiton, émail clair (éclairé la nuit), douze repères sans chiffres.
    this.disc(m, 0, f + 4.35, 1.02, 0.68, c.brass);
    this.dial(m, 0, f + 4.35, 1.05, 1);
    // Beffroi ajouré, cloche, flèche de zinc et sa girouette.
    m.box(-0.86, 0.86, f + 5.26, f + 5.36, -0.86, 0.86, c.trim);
    for (const x of [-0.74, 0, 0.74])
      m.box(x - 0.11, x + 0.11, f + 5.36, f + 6.2, 0.6, 0.82, c.stone[0]);
    m.panel(-0.8, 0.8, f + 5.36, f + 6.2, 0.2, c.dark[2]);
    m.drum(0.22, 0.1, f + 5.5, f + 5.95, -0.36, 0.45, c.brass, 8);
    m.drum(0.22, 0.1, f + 5.5, f + 5.95, 0.36, 0.45, c.brass, 8);
    m.box(-0.98, 0.98, f + 6.2, f + 6.34, -0.98, 0.98, c.trim);
    m.spire(1.02, f + 6.34, f + 7.75, 0, 0, c.zinc, ROOF);
    m.drum(0.03, 0.02, f + 7.7, f + 8.15, 0, 0, c.brass, 5);
    return m.finish();
  }

  /**
   * La tour de l'Horloge, 50 m, au bout de l'esplanade: elle domine les toits et le cadre la coupe.
   * Une seconde horloge, au-dessus de la porte, pour ceux qui ne lèvent pas la tête.
   */
  private tower(m: Mold): void {
    const c = this.s.colors;
    const f = this.walk;
    const { x, z, half, height, door, dial } = this.s.tower;
    const box = (
      w: number,
      y0: number,
      y1: number,
      out: number,
      hex: string,
      ink: Ink = {},
    ): void => {
      m.box(x - w, x + w, f + y0, f + y1, z - 2 * half, z + out, hex, ink);
    };
    m.piece(24);
    // Trois marches, le soubassement, le fût et ses chaînes d'angle. Au-delà de 28 m, plus rien n'est
    // dans le cadre le plus haut: on ne bâtit pas le reste.
    for (const step of [0, 1, 2])
      box(half + 0.9 - step * 0.3, 0, 0.17 * (step + 1), 1.5 - step * 0.35, c.trim);
    box(half + 0.3, 0.5, 4.9, 0.3, c.stone[1], WALL);
    box(half + 0.42, 4.9, 5.2, 0.42, c.trim);
    box(half, 5.2, Math.min(height, 28), 0, c.stone[0], WALL);
    for (const side of [-1, 1])
      for (let y = 5.2; y < 20; y += 1.2)
        m.box(
          x + side * half - 0.45,
          x + side * half + 0.45,
          f + y,
          f + y + 0.8,
          z,
          z + 0.12,
          c.trim,
        );
    // La porte, à taille humaine, sous son arc.
    m.box(x - 1.15, x + 1.15, f + 0.5, f + 0.5 + door + 0.35, z + 0.3, z + 0.42, c.trim);
    m.panel(x - 0.85, x + 0.85, f + 0.5, f + 0.5 + door, z + 0.44, c.hull[2], WOOD);
    m.panel(x - 0.02, x + 0.02, f + 0.5, f + 0.5 + door, z + 0.46, c.groove);
    this.disc(m, x, f + 0.5 + door, z + 0.43, 0.85, c.glass[1], PANE, true);
    for (const side of [-1, 1])
      this.window(m, x + side * 2.5, f + 1.7, 0.9, 1.9, z + 0.3, () => 0.6, null, c.trim);
    // L'horloge basse, son cadre, et les fenêtres de l'escalier qui montent hors du cadre.
    this.disc(m, x, f + dial, z + 0.06, 1.55, c.brass);
    this.dial(m, x, f + dial, z + 0.09, 2.3);
    for (const y of [10, 13.6, 17.2]) {
      m.box(x - 1.9, x + 1.9, f + y - 0.35, f + y - 0.15, z, z + 0.25, c.trim);
      for (const dx of [-1.1, 1.1])
        this.window(m, x + dx, f + y, 0.85, 2.3, z, () => 0.6, null, c.trim);
    }
  }

  private dial(m: Mold, x: number, y: number, z: number, scale: number): void {
    const c = this.s.colors;
    const sides = 12;
    for (let i = 0; i < sides / 2; i += 1) {
      const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
      const b = ((i + 1) / sides) * Math.PI * 2 - Math.PI / 2;
      const r = 0.58 * scale;
      m.quad(
        [
          x - Math.cos(a) * r,
          y + Math.sin(a) * r,
          z,
          x + Math.cos(a) * r,
          y + Math.sin(a) * r,
          z,
          x + Math.cos(b) * r,
          y + Math.sin(b) * r,
          z,
          x - Math.cos(b) * r,
          y + Math.sin(b) * r,
          z,
        ],
        c.lamp,
        FLAME,
        3,
      );
    }
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      m.bar(
        x + Math.sin(a) * 0.45 * scale,
        y + Math.cos(a) * 0.45 * scale,
        x + Math.sin(a) * 0.54 * scale,
        y + Math.cos(a) * 0.54 * scale,
        z + 0.02,
        0.05 * scale,
        c.groove,
      );
    }
  }

  /** Aiguille de la tour, pied à l'origine, dressée vers midi. */
  hand(length: number, thick: number): Shape {
    const m = new Mold();
    m.piece(0.5);
    m.bar(0, -0.08, 0, length, 0, thick, this.s.colors.groove);
    return m.finish();
  }

  /** Ce qui ne défile pas: rails noyés des deux voies, fils de contact, et le ciel. */
  line(): Shape {
    const { colors: c, street: t, tram } = this.s;
    const m = new Mold();
    const y = this.ground + 0.012;
    const wire = this.ground + tram.wire;
    m.seamless();
    for (const track of [0, t.secondTrack]) {
      for (const side of [-1, 1]) {
        const z = track + (side * t.gauge) / 2;
        m.slab(-26, 26, z - 0.09, z + 0.09, y, c.groove);
        m.slab(-26, 26, z - 0.045, z + 0.045, y + 0.006, c.rail);
      }
      m.box(-26, 26, wire, wire + 0.035, track - 0.018, track + 0.018, c.groove);
    }
    this.sky(m);
    return m.finish();
  }

  // ---- Rame -------------------------------------------------------------------------------

  /**
   * L'intérieur d'une caisse, qui reste plein devant les joueurs: plancher, paroi nord, bancs,
   * voyageurs, et à l'avant de la motrice le poste de conduite (`driver`).
   */
  carInterior(length: number, seats: readonly Seat[], driver: Wear | null = null): Shape {
    const { colors: c, tram } = this.s;
    const m = new Mold();
    const a = -length / 2 + 0.16;
    const b = length / 2 - 0.16;
    const w = tram.halfWidth;
    m.piece(6);
    m.box(a, b, -0.12, 0, -w + 0.02, w - 0.05, c.floor, { layer: LAYER.wood });
    m.panel(a, b, 0, 0.95, -w + 0.1, c.interior, WOOD);
    m.panel(a, b, 1.95, 2.12, -w + 0.1, c.interior, WOOD);
    const bays = 5;
    for (let i = 0; i <= bays; i += 1) {
      const x = a + ((b - a) * i) / bays;
      m.box(x - 0.07, x + 0.07, 0.95, 1.95, -w + 0.04, -w + 0.1, c.interior);
    }
    m.box(a, b, 0.92, 0.98, -w + 0.08, -w + 0.16, c.bench);
    // Châssis et roues: ils portent encore la caisse quand la coque s'efface.
    m.piece(5);
    m.box(a + 0.15, b - 0.15, -0.3, -0.12, -0.9, 0.9, c.tramFrame);
    for (const x of [-1, 1]) this.wheel(m, x, this.ground + 0.29, 0.8, 0.28);
    // Banquette le long de la paroi nord, dossier de lattes.
    m.piece(3);
    m.box(a + 0.7, b - 0.7, 0.38, 0.46, -w + 0.12, -w + 0.6, c.bench, WOOD);
    m.box(a + 0.7, b - 0.7, 0, 0.38, -w + 0.2, -w + 0.5, c.floor, WOOD);
    // Barres d'appui et poignées de cuir.
    m.piece(2);
    m.box(a + 0.3, b - 0.3, 2.02, 2.06, 0.1, 0.14, c.brass);
    for (const x of [a + 0.9, 0.75, b - 0.9]) m.drum(0.025, 0.025, 0, 2.04, x, 0.12, c.brass, 6);
    for (let x = a + 1.4; x < b - 1; x += 0.7)
      m.panel(x - 0.03, x + 0.03, 1.8, 2.02, 0.14, c.bench);
    this.passengers(m, length, seats);
    if (driver !== null) this.post(m, b, driver);
    return m.finish();
  }

  /** La coque provisoire d'une caisse, à part de ses portes: elle s'efface devant les joueurs. */
  carShell(length: number, motor: boolean): Shape {
    const m = new Mold();
    this.shell(m, length, motor);
    return m.finish();
  }

  private shell(m: Mold, length: number, motor: boolean): void {
    const { colors: c, tram } = this.s;
    const a = -length / 2 + 0.12;
    const b = length / 2 - 0.12;
    const w = tram.halfWidth;
    const g = this.ground;
    const roof = tram.roof - tram.floor;
    const da = tram.door.x - tram.door.width / 2;
    const db = tram.door.x + tram.door.width / 2;
    m.piece(7);
    const span = (x0: number, x1: number): void => {
      m.box(x0, x1, -0.18, 0.55, w - 0.07, w, c.tramRed);
      m.box(x0, x1, 0.55, 0.62, w - 0.07, w + 0.03, c.brass);
      m.box(x0, x1, 0.62, 0.98, w - 0.07, w, c.tramCream);
      const n = Math.max(1, Math.round((x1 - x0) / 1.05));
      for (let i = 0; i <= n; i += 1) {
        const x = x0 + ((x1 - x0) * i) / n;
        m.box(x - 0.05, x + 0.05, 0.98, 1.95, w - 0.07, w, c.tramCream);
      }
      m.panel(x0, x1, 1.72, 1.77, w - 0.02, c.tramCream);
    };
    span(a, da);
    span(db, b);
    m.box(a, b, 1.95, 2.25, w - 0.07, w + 0.01, c.tramRed);
    // Bouts de caisse (la face ouest se voit), toit bombé et lanterneau.
    m.box(a, a + 0.08, -0.18, 2.25, -w, w, c.tramRed);
    m.box(b - 0.08, b, -0.18, 2.25, -w, w, c.tramRed);
    m.quad(
      [
        a - 0.1,
        2.22,
        w + 0.1,
        b + 0.1,
        2.22,
        w + 0.1,
        b + 0.1,
        roof - 0.05,
        w - 0.3,
        a - 0.1,
        roof - 0.05,
        w - 0.3,
      ],
      c.tramRoof,
      {},
      6,
    );
    m.slab(a - 0.1, b + 0.1, -w - 0.05, w - 0.3, roof - 0.05, c.tramRoof);
    m.box(a + 0.6, b - 0.6, roof - 0.05, roof + 0.12, -0.5, 0.5, c.tramRoof);
    // Châssis, marchepied, roues et chasse-pierres.
    m.box(a + 0.1, b - 0.1, -0.32, -0.16, -0.9, w - 0.06, c.tramFrame);
    m.box(da, db, -0.3, -0.22, w - 0.1, w + 0.14, c.tramFrame);
    m.piece(1);
    for (const x of [-1.5, 1.5]) this.wheel(m, x, g + 0.3, 0.78, 0.29);
    if (motor) {
      m.piece(1);
      m.ball(0.06, 0.13, 0.13, b + 0.03, 0.72, 0, c.lamp, FLAME, 7, 5);
      m.ball(0.12, 0.12, 0.06, b - 0.35, 0.3, w + 0.02, c.lamp, FLAME, 8, 5);
    }
  }

  private wheel(m: Mold, x: number, y: number, z: number, r: number): void {
    const c = this.s.colors;
    this.disc(m, x, y, z, r, c.tramFrame);
    this.disc(m, x, y, z + 0.02, r * 0.55, c.rail);
  }

  /** Un vantail de porte provisoire, son milieu à l'origine. */
  door(): Shape {
    const { colors: c, tram } = this.s;
    const m = new Mold();
    const w = tram.door.width / 4;
    m.piece(2);
    m.box(-w, w, -0.16, 0.75, 0, 0.04, c.tramRed);
    m.box(-w, w, 1.9, 1.95, 0, 0.04, c.tramRed);
    m.box(-w, -w + 0.09, 0.75, 1.9, 0, 0.04, c.tramRed);
    m.box(w - 0.09, w, 0.75, 1.9, 0, 0.04, c.tramRed);
    return m.finish();
  }

  /** Pantographe provisoire de la motrice: du toit au fil de contact. */
  pantograph(): Shape {
    const { colors: c, tram } = this.s;
    const m = new Mold();
    const y0 = tram.roof - tram.floor + 0.12;
    const y1 = tram.wire - tram.floor;
    const mid = (y0 + y1) / 2;
    m.piece(2);
    m.box(-0.5, 0.5, y0, y0 + 0.08, -0.45, 0.45, c.tramFrame);
    for (const z of [-0.38, 0.38]) {
      m.bar(-0.4, y0 + 0.05, 0.55, mid, z, 0.06, c.tramFrame);
      m.bar(0.55, mid, 0, y1 - 0.04, z, 0.05, c.tramFrame);
    }
    m.box(-0.12, 0.12, y1 - 0.06, y1, -0.6, 0.6, c.tramFrame);
    return m.finish();
  }

  /** Le poste de conduite, contre la face avant (x `front`): pupitre, manivelle, et qui la tient. */
  private post(m: Mold, front: number, driver: Wear): void {
    const { colors: c, riders } = this.s;
    m.piece(2);
    m.box(front - 0.42, front - 0.08, 0, 0.92, -0.5, 0.42, c.tramFrame);
    m.box(front - 0.46, front - 0.06, 0.92, 0.98, -0.54, 0.46, c.bench, WOOD);
    m.drum(0.09, 0.09, 0.98, 1.06, front - 0.28, -0.05, c.brass, 8);
    m.box(front - 0.48, front - 0.2, 1.06, 1.1, -0.07, -0.02, c.brass);
    this.person(m, front - riders.post, 0, -0.1, Math.PI / 2, 0, 0, false, driver);
  }

  /** Les autres voyageurs d'une caisse: assis sur la banquette, debout à une barre. */
  private passengers(m: Mold, length: number, seats: readonly Seat[]): void {
    const w = this.s.tram.halfWidth;
    for (const [share, look, seated] of seats) {
      const x = share * (length / 2);
      if (seated) this.person(m, x, 0.4, -w + 0.4, 0, look, 0, true);
      else this.person(m, x, 0, 0.35, look % 2 === 0 ? 0 : 0.5, look);
    }
  }

  /** Modèle d'un passant qui marche vers +z, à dupliquer. */
  walker(look: number): Shape {
    const m = new Mold();
    this.person(m, 0, 0, 0, 0, look, 0.17);
    return m.finish();
  }
}
