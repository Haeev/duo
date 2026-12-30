/**
 * Tri des exemplaires d'un maillage fusionné (végétation d'une tuile, meubles fixes): le maillage
 * reste un seul appel de dessin, mais seuls partent les triangles des exemplaires que la vue
 * montre, ou dont l'ombre y tombe. Sans lui, une tuile de 32 m qui touche le champ d'un coin était
 * dessinée en entier (audit du 2026-12-28, C70: 80 % des triangles d'une vue de bois pour rien).
 *
 * Le choix se fait au moment du dessin (`onBeforeRender`), pour la caméra de la passe: il ne peut
 * pas être en retard d'une image. Il est refait seulement quand la vue sort de la marge du dernier
 * (quelques fois par seconde en marchant), et ne renvoie alors que la liste des triangles gardés.
 * Toute passe que l'on ne reconnaît pas (carte d'abri, lampe) reçoit le maillage entier.
 */
import {
  type Box3,
  type BufferAttribute,
  type BufferGeometry,
  type Camera,
  type InstancedMesh,
  LOD,
  type Mesh,
  type OrthographicCamera,
  Sphere,
  Vector3,
} from 'three';
import { SUN_LAYER } from '../encre/ombres';
import { INK_SETTINGS } from '../encre/reglages';

/** La caméra de la vue du jeu, partagée par tout un lieu; `null`: rien n'est trié. */
export interface Eye {
  camera: OrthographicCamera | null;
}

/** Un exemplaire: sa plage d'index dans le maillage, et sa boîte dans le repère du lieu. */
export interface FusedPiece {
  readonly start: number;
  readonly count: number;
  readonly box: Box3;
  /**
   * Rayon autour de l'axe vertical du milieu de sa boîte, et rayon de sa sphère (m): vu de biais, un
   * arbre tient bien moins large que sa boîte. Absents: la boîte seule.
   */
  readonly round?: number;
  readonly ball?: number;
}

/** Passes où un maillage est dessiné: la vue, l'ombre du soleil, et les autres (en entier). */
export interface FusedPasses {
  readonly view: boolean;
  readonly sun: boolean;
  readonly others: boolean;
  /** Rien n'y plie au vent (sol, murs): ses boîtes ne débordent pas. */
  readonly rigid?: boolean;
}

export const TRIM_SETTINGS = {
  /**
   * Marge autour de la vue (m): le tri reste bon tant qu'elle n'en sort pas. Tout ce qu'elle
   * couvre part pour rien: à 3 m, la vue de 28 m envoyait deux tiers de surface en trop. Un tri
   * prend moins d'une demi-milliseconde, un ou deux par seconde en marchant.
   */
  margin: 1.35,
  /**
   * Écart de marge d'un maillage à l'autre (part de `margin`): tous choisis à l'ouverture d'un
   * lieu, ils sortaient tous de la même marge, et se refaisaient tous à la même image.
   */
  spread: 0.35,
  /**
   * Caméra qui tourne: les coins de la vue balaient vite, et tous les maillages sortaient de leur
   * marge ensemble, toutes les trois images. Un tri que la rotation demande garde donc aussi ce que
   * montreront les images suivantes: la vue tournée d'avance, jusqu'à un angle tiré entre `from` et
   * `to` (rad), par pas de `step` au plus. Une marge élargie de tous les côtés (2,5 à
   * 7 m) envoyait un tiers de triangles en plus (JH03). La vue arrêtée, chaque maillage revient à
   * la seule vue du moment, étalés sur `settle` images. `pivot`: hauteur du point visé (m).
   */
  turning: { from: 0.05, to: 0.34, step: 0.115, settle: 30, angle: 0.02, pivot: 1 },
  /** Vue gardée plus large que la vue actuelle, de tant de fois: un zoom avant refait le tri. */
  zoom: 1.3,
  /**
   * Ce dont le vent peut écarter un sommet de sa boîte, comme le nuanceur le plie (`SWAY` de
   * `matiere.ts`): par mètre du pied, jusqu'à `foot` m, puis au carré de la hauteur; `leaf` (m),
   * le frisson des feuilles. Au vent le plus fort des ambiances (`wind`).
   */
  sway: { foot: 0.5, perMetre: 0.08, square: 0.004, leaf: 0.022, wind: 2 },
  /** Plus bas point qui se voit (m): le fond de l'eau. */
  floor: -1,
} as const;

/** Rectangle vu par une caméra orthographique, dans son plan: axes et bornes, en mètres. */
class Screen {
  readonly right = new Vector3();
  readonly up = new Vector3();
  readonly back = new Vector3();
  u = 0;
  v = 0;
  halfWidth = 0;
  halfHeight = 0;

  read(camera: OrthographicCamera): void {
    camera.matrixWorld.extractBasis(this.right, this.up, this.back);
    corner.setFromMatrixPosition(camera.matrixWorld);
    this.u = corner.dot(this.right) + (camera.left + camera.right) / 2;
    this.v = corner.dot(this.up) + (camera.top + camera.bottom) / 2;
    this.halfWidth = (camera.right - camera.left) / 2 / camera.zoom;
    this.halfHeight = (camera.top - camera.bottom) / 2 / camera.zoom;
  }

  /** `other`, la caméra ayant tourné de `angle` autour du point qu'elle vise. */
  turn(other: Screen, angle: number): void {
    this.copy(other);
    const slope = other.back.y;
    if (slope < 0.05) return;
    const y = TRIM_SETTINGS.turning.pivot;
    corner
      .copy(other.right)
      .multiplyScalar(other.u)
      .addScaledVector(other.up, other.v)
      .addScaledVector(other.back, (y - other.v * other.up.y) / slope);
    for (const axis of [this.right, this.up, this.back]) axis.applyAxisAngle(VERTICAL, angle);
    this.u = corner.dot(this.right);
    this.v = corner.dot(this.up);
  }

  copy(other: Screen): void {
    this.right.copy(other.right);
    this.up.copy(other.up);
    this.back.copy(other.back);
    this.u = other.u;
    this.v = other.v;
    this.halfWidth = other.halfWidth;
    this.halfHeight = other.halfHeight;
  }

  /**
   * Tout ce que montre `other` entre les hauteurs `low` et `high` tient-il dans ce rectangle élargi
   * de `margin` ? Les huit coins suffisent: la projection est affine.
   */
  holds(other: Screen, low: number, high: number, margin: number): boolean {
    const slope = other.back.y;
    if (margin < 0 || slope < 0.05) return false;
    for (let k = 0; k < 8; k++) {
      const u = other.u + ((k & 1) === 0 ? -other.halfWidth : other.halfWidth);
      const v = other.v + ((k & 2) === 0 ? -other.halfHeight : other.halfHeight);
      const y = (k & 4) === 0 ? low : high;
      const depth = (y - u * other.right.y - v * other.up.y) / slope;
      corner
        .copy(other.right)
        .multiplyScalar(u)
        .addScaledVector(other.up, v)
        .addScaledVector(other.back, depth);
      if (Math.abs(corner.dot(this.right) - this.u) > this.halfWidth + margin) return false;
      if (Math.abs(corner.dot(this.up) - this.v) > this.halfHeight + margin) return false;
    }
    return true;
  }
}

/** Les vues pour lesquelles un choix a été fait, gardé d'une image à l'autre. */
interface Views {
  /** La vue du choix, puis celles où la rotation la mène; seules les `used` premières comptent. */
  readonly screens: readonly Screen[];
  used: number;
  valid: boolean;
  /** Axe droit de la vue au dernier dessin, et depuis combien d'images il ne bouge plus. */
  readonly seen: Vector3;
  still: number;
}

/** Un choix dans un maillage fusionné: pour quel soleil, et sa plage d'index. */
interface Pick extends Views {
  readonly offset: number;
  readonly toSun: Vector3;
  count: number;
}

/** Le tirage d'un maillage (0 à 1): il décale ses tris de ceux des autres. */
interface Lot {
  lot: number;
}

const corner = new Vector3();
const centre = new Vector3();
const half = new Vector3();
const sun = new Vector3();
const now = new Screen();
const SQRT3 = Math.sqrt(3);
const VERTICAL = new Vector3(0, 1, 0);
/** Vues gardées d'avance, au plus. */
const AHEAD_VIEWS = Math.ceil(TRIM_SETTINGS.turning.to / TRIM_SETTINGS.turning.step);

const newViews = (): Views => ({
  screens: Array.from({ length: 1 + AHEAD_VIEWS }, () => new Screen()),
  used: 1,
  valid: false,
  seen: new Vector3(),
  still: 0,
});

/**
 * Le choix fait pour ces vues vaut-il encore pour celle du moment (`now`) ? Sinon elles la suivent,
 * avec celles où la rotation la mène, et il faut le refaire. `margin`: celle du choix; `slack`: ce
 * qu'il en reste.
 */
function outgrown(views: Views, own: Lot, top: number, margin: number, slack: number): boolean {
  const { floor, zoom, turning } = TRIM_SETTINGS;
  // De combien la vue a tourné depuis l'image d'avant (rad, signé).
  const spin = Math.asin(Math.max(-1, Math.min(1, corner.crossVectors(views.seen, now.right).y)));
  views.still = Math.abs(spin) > 1e-5 ? 0 : views.still + 1;
  views.seen.copy(now.right);
  // La vue ne tourne plus: ce maillage revient à la seule vue du moment, à son tour.
  if (views.used > 1 && views.still > 1 + own.lot * turning.settle) views.valid = false;
  const [first] = views.screens;
  const loose = first === undefined || first.halfWidth > now.halfWidth * zoom + margin;
  if (views.valid && !loose)
    for (let i = 0; i < views.used; i++)
      if (views.screens[i]?.holds(now, floor, top, slack) === true) return false;
  const turned =
    views.valid && views.still === 0 && (first?.right.distanceTo(now.right) ?? 0) > turning.angle;
  views.used = 1;
  let step = 0;
  if (turned) {
    // Suite du nombre d'or: les avances d'un même maillage ne se répètent pas.
    own.lot = (own.lot + 0.618034) % 1;
    const ahead = turning.from + (turning.to - turning.from) * own.lot;
    const count = Math.ceil(ahead / turning.step);
    views.used += count;
    step = (Math.sign(spin) * ahead) / count;
  }
  views.screens.forEach((screen, ahead) => {
    if (ahead < views.used) screen.turn(now, step * ahead);
  });
  views.valid = true;
  return true;
}

/** Tirage d'un maillage, de 0 à 1, d'après sa place: toujours le même, rarement celui du voisin. */
function drawOf(pieces: readonly FusedPiece[]): number {
  const at = pieces[0]?.box.min;
  const draw = at === undefined ? 0.5 : Math.sin(at.x * 12.9898 + at.z * 78.233) * 43758.5453;
  return draw - Math.floor(draw);
}

/** Débord au plus d'un exemplaire de cette hauteur (m), le vent au plus fort. */
export function swayOf(height: number): number {
  const { foot, perMetre, square, leaf, wind } = TRIM_SETTINGS.sway;
  return wind * (Math.min(height, foot) * perMetre + height * height * square + leaf);
}

/** Longueur du rayon du soleil d'une hauteur `y` jusqu'au plus bas point visible (m). */
function sunReach(y: number, toSun: Vector3): number {
  const s = INK_SETTINGS.sunShadow;
  const rise = Math.max(0, y - TRIM_SETTINGS.floor);
  return Math.min(s.maxRadius * 2, rise / Math.max(toSun.y, s.cullMinSine));
}

/** La boîte (`toSun` nul), ou son ombre, peut-elle paraître dans la vue élargie de `margin` ? */
function shows(
  screen: Screen,
  { box, round = Infinity, ball = Infinity }: FusedPiece,
  toSun: Vector3 | null,
  margin: number,
  rigid: boolean,
): boolean {
  box.getCenter(centre);
  box.getSize(half);
  const sway = rigid ? 0 : swayOf(half.y);
  half.multiplyScalar(0.5).addScalar(sway);
  const { right, up } = screen;
  const spread = (axis: Vector3): number => {
    const flat = Math.min(
      half.x * Math.abs(axis.x) + half.z * Math.abs(axis.z),
      (round + sway * Math.SQRT2) * Math.hypot(axis.x, axis.z),
    );
    return Math.min(flat + half.y * Math.abs(axis.y), ball + sway * SQRT3);
  };
  const u = centre.dot(right) - screen.u;
  const v = centre.dot(up) - screen.v;
  const reachU = screen.halfWidth + margin + spread(right);
  const reachV = screen.halfHeight + margin + spread(up);
  if (toSun === null) return Math.abs(u) <= reachU && Math.abs(v) <= reachV;
  // L'ombre: la boîte traînée le long du rayon, donc un segment épais à l'écran.
  const length = sunReach(box.max.y + sway, toSun);
  const du = -length * toSun.dot(right);
  const dv = -length * toSun.dot(up);
  if (Math.min(u, u + du) > reachU || Math.max(u, u + du) < -reachU) return false;
  if (Math.min(v, v + dv) > reachV || Math.max(v, v + dv) < -reachV) return false;
  return Math.abs(u * dv - v * du) <= reachU * Math.abs(dv) + reachV * Math.abs(du);
}

export class FusedTrim {
  private readonly margin: number;
  private readonly rigid: boolean;
  private readonly own: Lot;
  /** Triangles gardés à part: la plage de la vue ou de l'ombre est réécrite depuis eux. */
  private readonly source: Uint16Array | Uint32Array;
  private readonly index: BufferAttribute;
  private readonly whole: boolean;
  private readonly view: Pick | null;
  private readonly shadow: Pick | null;
  private readonly top: number;

  constructor(
    private readonly geometry: BufferGeometry,
    private readonly pieces: readonly FusedPiece[],
    private readonly eye: Eye,
    passes: FusedPasses,
  ) {
    this.own = { lot: drawOf(pieces) };
    const { margin, spread } = TRIM_SETTINGS;
    this.margin = margin * (1 + spread * (this.own.lot * 2 - 1));
    const index = geometry.index;
    if (index === null) throw new Error('tri des exemplaires: géométrie sans index');
    this.source = index.array as Uint16Array | Uint32Array;
    this.top = pieces.reduce<number>(
      (top, piece) => Math.max(top, piece.box.max.y),
      TRIM_SETTINGS.floor,
    );
    // La plage entière ne va au processeur graphique que si une passe la demande.
    this.whole = passes.others;
    this.rigid = passes.rigid === true;
    const size = this.source.length;
    let slots = this.whole ? 1 : 0;
    const pick = (wanted: boolean): Pick | null =>
      wanted
        ? {
            ...newViews(),
            offset: size * slots++,
            toSun: new Vector3(),
            count: size,
          }
        : null;
    this.view = pick(passes.view);
    this.shadow = pick(passes.sun);
    const array =
      this.source instanceof Uint16Array
        ? new Uint16Array(size * slots)
        : new Uint32Array(size * slots);
    for (let slot = 0; slot < slots; slot++) array.set(this.source, size * slot);
    index.array = array;
    (index as { count: number }).count = array.length;
    this.index = index;
    geometry.setDrawRange(0, size);
  }

  /** Oublie ses choix: le prochain dessin les refait. */
  forget(): void {
    for (const pick of [this.view, this.shadow]) if (pick !== null) pick.valid = false;
  }

  /** Ses triangles à elle, sans les plages que le tri a ajoutées à l'index. */
  get triangles(): number {
    return this.source.length / 3;
  }

  /** Règle ce que la passe de `camera` va dessiner. À appeler juste avant le dessin. */
  apply(camera: Camera): void {
    const eye = this.eye.camera;
    if (eye !== null && camera === eye && this.view !== null) {
      now.read(eye);
      this.draw(this.view, null);
      return;
    }
    if (eye !== null && camera.layers.isEnabled(SUN_LAYER) && this.shadow !== null) {
      now.read(eye);
      // La caméra d'ombre regarde depuis le soleil: son axe arrière pointe vers lui.
      sun.setFromMatrixColumn(camera.matrixWorld, 2);
      this.draw(this.shadow, sun);
      return;
    }
    this.all();
  }

  /** Le maillage entier: sa plage à lui, ou une des autres remplie de tout. */
  private all(): void {
    const size = this.source.length;
    if (this.whole) {
      this.geometry.setDrawRange(0, size);
      return;
    }
    const pick = this.view ?? this.shadow;
    if (pick === null) return;
    if (pick.count !== size) {
      (this.index.array as Uint32Array).set(this.source, pick.offset);
      this.send(pick, size);
    }
    pick.valid = false;
    this.geometry.setDrawRange(pick.offset, size);
  }

  private draw(pick: Pick, toSun: Vector3 | null): void {
    // Un soleil qui tourne déplace le bout des ombres: autant de marge en moins.
    const drift = toSun === null ? 0 : sunReach(this.top, toSun) * pick.toSun.distanceTo(toSun);
    if (outgrown(pick, this.own, this.top, this.margin, this.margin - drift)) {
      if (toSun !== null) pick.toSun.copy(toSun);
      this.select(pick, toSun);
    }
    this.geometry.setDrawRange(pick.offset, pick.count);
  }

  private select(pick: Pick, toSun: Vector3 | null): void {
    const array = this.index.array as Uint32Array;
    let at = pick.offset;
    let from = 0;
    let to = 0;
    const flush = (): void => {
      if (to === from) return;
      array.set(this.source.subarray(from, to), at);
      at += to - from;
    };
    for (const piece of this.pieces) {
      let shown = false;
      for (let i = 0; i < pick.used && !shown; i++) {
        const screen = pick.screens[i];
        shown = screen !== undefined && shows(screen, piece, toSun, this.margin, this.rigid);
      }
      if (!shown) continue;
      if (piece.start !== to) {
        flush();
        from = piece.start;
      }
      to = piece.start + piece.count;
    }
    flush();
    this.send(pick, at - pick.offset);
  }

  private send(pick: Pick, count: number): void {
    pick.count = count;
    if (count === 0) return;
    this.index.addUpdateRange(pick.offset, count);
    this.index.needsUpdate = true;
  }
}

/** Branche le tri sur un maillage fusionné. */
export function trimFused(
  mesh: Mesh,
  pieces: readonly FusedPiece[],
  eye: Eye,
  passes: FusedPasses,
): void {
  const trim = new FusedTrim(mesh.geometry, pieces, eye, passes);
  mesh.onBeforeRender = (_renderer, _scene, camera): void => {
    trim.apply(camera);
  };
}

/**
 * Règle le maillage qu'il porte avant que Three.js ne l'ajoute à la liste de dessin: `LOD.update`
 * est appelé juste avant, avec la caméra de la passe. Plus tard (`onBeforeRender`), les matrices
 * d'un `InstancedMesh` sont déjà parties (une image montrerait les places d'avant et le compte
 * d'après), et un maillage dont rien n'est gardé coûte quand même un appel.
 */
export class PassSorter extends LOD {
  constructor(private readonly choose: (camera: Camera) => void) {
    super();
    // Présent dans toutes les passes: chacune fait son choix.
    this.layers.enableAll();
  }

  override update(camera: Camera): void {
    this.choose(camera);
  }
}

/**
 * Trie des petits objets semés (touffes, cailloux: un `InstancedMesh` par tuile, sans ombre): seuls
 * ceux que la vue montre restent en tête des tampons, le compte dessiné s'arrête à eux. Une tuile de
 * 32 m en semait des centaines pour un coin de vue (JH03). Un seul appel, comme avant. Le maillage
 * passe sous un `PassSorter`, rendu à l'appelant: c'est lui qui choisit.
 */
export function trimSown(mesh: InstancedMesh, eye: Eye): PassSorter {
  const { count, instanceMatrix, instanceColor } = mesh;
  const matrices = Float32Array.from(instanceMatrix.array);
  const colors = instanceColor === null ? null : Float32Array.from(instanceColor.array);
  mesh.geometry.computeBoundingSphere();
  const { radius } = mesh.geometry.boundingSphere ?? { radius: 1 };
  /** Rayon de chaque objet: celui de sa forme, à sa plus grande échelle. */
  const reach = Float32Array.from({ length: count }, (_, i) => {
    const m = matrices.subarray(i * 16, i * 16 + 16);
    const scale = Math.max(
      ...[0, 4, 8].map((c) => Math.hypot(m[c] ?? 0, m[c + 1] ?? 0, m[c + 2] ?? 0)),
    );
    return scale * radius + swayOf(scale * radius * 2);
  });
  let top: number = TRIM_SETTINGS.floor;
  for (let i = 0; i < count; i++)
    top = Math.max(top, (matrices[i * 16 + 13] ?? 0) + (reach[i] ?? 0));
  const { margin: ordinary, spread } = TRIM_SETTINGS;
  const draw = Math.sin((matrices[12] ?? 0) * 12.9898 + (matrices[14] ?? 0) * 78.233) * 43758.5453;
  const own = { lot: draw - Math.floor(draw) };
  const margin = ordinary * (1 + spread * (own.lot * 2 - 1));
  const views = newViews();
  const show = (keep: (i: number) => boolean): void => {
    let at = 0;
    for (let i = 0; i < count; i++) {
      if (!keep(i)) continue;
      instanceMatrix.array.set(matrices.subarray(i * 16, i * 16 + 16), at * 16);
      if (colors !== null) instanceColor?.array.set(colors.subarray(i * 3, i * 3 + 3), at * 3);
      at += 1;
    }
    mesh.count = at;
    if (at === 0) return;
    // Seuls les objets gardés partent vers la carte graphique, pas les centaines de la tuile.
    instanceMatrix.addUpdateRange(0, at * 16);
    instanceMatrix.needsUpdate = true;
    if (instanceColor === null) return;
    instanceColor.addUpdateRange(0, at * 3);
    instanceColor.needsUpdate = true;
  };
  const sorter = new PassSorter((camera) => {
    const view = eye.camera;
    // Une passe qui ne le dessine pas (soleil: il est sans ombre; carte d'abri: trop menu) n'a pas à
    // défaire le choix de la vue.
    if (view !== null && camera !== view && !mesh.layers.test(camera.layers)) return;
    if (view === null || camera !== view) {
      if (mesh.count !== count) show(() => true);
      views.valid = false;
      return;
    }
    now.read(view);
    if (!outgrown(views, own, top, margin, margin)) return;
    show((i) => {
      corner.fromArray(matrices, i * 16 + 12);
      const room = margin + (reach[i] ?? 0);
      for (let k = 0; k < views.used; k++) {
        const screen = views.screens[k];
        if (
          screen !== undefined &&
          Math.abs(corner.dot(screen.right) - screen.u) <= screen.halfWidth + room &&
          Math.abs(corner.dot(screen.up) - screen.v) <= screen.halfHeight + room
        )
          return true;
      }
      return false;
    });
  });
  mesh.parent?.add(sorter);
  sorter.add(mesh);
  return sorter;
}

/** Le tri de chaque géométrie de bâtiment: une tuile refaite, ou un état déjà vu, la retrouve. */
const trims = new WeakMap<BufferGeometry, FusedTrim>();

/** Triangles d'une géométrie, triée comme un bâtiment ou non. */
export function trianglesOf(geometry: BufferGeometry): number {
  return (
    trims.get(geometry)?.triangles ??
    (geometry.index?.count ?? geometry.getAttribute('position').count) / 3
  );
}

/**
 * Trie un bâtiment livré par morceaux (`spansOf`). Three.js le garde d'après sa sphère, bien plus
 * large que lui: une église partait entière, dans la vue et dans l'ombre, pour un coin de vue
 * qu'elle ne touche pas (JH03). Sa géométrie doit être à lui seul; l'histoire peut la remplacer.
 * `cut`: ses morceaux déjà coupés, étape par étape (`needsCut`), dans son repère. Rien à montrer:
 * il n'est pas dessiné du tout.
 */
export function trimBuilding(
  mesh: Mesh,
  eye: Eye,
  spansOf: (geometry: BufferGeometry) => readonly FusedPiece[],
  cut: readonly FusedPiece[] | null = null,
): PassSorter {
  const trimOf = (
    geometry: BufferGeometry,
    spans: readonly FusedPiece[] | null,
  ): FusedTrim | null => {
    const known = trims.get(geometry);
    if (known !== undefined) return known;
    if (geometry.index === null) return null;
    mesh.updateWorldMatrix(true, false);
    const pieces = (spans ?? spansOf(geometry)).map((piece) => ({
      ...piece,
      box: piece.box.clone().applyMatrix4(mesh.matrixWorld),
    }));
    const trim = new FusedTrim(geometry, pieces, eye, {
      view: true,
      sun: true,
      others: true,
      rigid: true,
    });
    trims.set(geometry, trim);
    return trim;
  };
  // Une tuile refaite repart d'un choix neuf.
  trimOf(mesh.geometry, cut)?.forget();
  const sorter = new PassSorter((camera) => {
    const { geometry } = mesh;
    trimOf(geometry, null)?.apply(camera);
    // Three.js écarte un maillage d'après sa sphère à lui, s'il en a une, avant celle de sa forme.
    if (geometry.drawRange.count === 0) (mesh as Bounded).boundingSphere = NOWHERE;
    else delete (mesh as Bounded).boundingSphere;
  });
  mesh.parent?.add(sorter);
  sorter.add(mesh);
  return sorter;
}

/** Cette géométrie de bâtiment n'est pas encore coupée en morceaux. */
export function needsCut(geometry: BufferGeometry): boolean {
  return !trims.has(geometry);
}

type Bounded = Mesh & { boundingSphere?: Sphere };
/** Une sphère qu'aucun champ ne touche. */
const NOWHERE = new Sphere(new Vector3(0, -1e6, 0), 0);
