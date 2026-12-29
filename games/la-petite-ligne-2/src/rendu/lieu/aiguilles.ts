/**
 * Aiguilles des horloges livrées (meubles et bâtiments): leurs modèles les portent peintes à une
 * heure fixe, dans le même maillage que le reste. Ici, on les reconnaît dans la géométrie et on les
 * fait tourner sur place à l'heure du monde, une fois par minute de jeu: ni nœud, ni maillage, ni
 * appel de dessin de plus, et tous les exemplaires d'un modèle partagent la même géométrie. Les
 * cadrans peints des immeubles, eux, se règlent dans le nuanceur (`dialPaint`).
 *
 * Une horloge de plus: une ligne par cadran dans `CLOCK_FACES`. Une horloge arrêtée ou qui hésite:
 * rien ici, sa marche se dit dans sa donnée (`donnees/schemas/horloge.ts`).
 */
import type { ClockPace } from '../../donnees/schemas/horloge';
import { type BufferAttribute, type BufferGeometry, Vector3 } from 'three';

export interface ClockFace {
  /** Centre du cadran dans le repère du modèle, et son rayon (m). */
  readonly at: readonly [number, number, number];
  readonly radius: number;
  /** Quarts de tour du côté d'où on le lit: 0 vers +z, 1 vers +x, 2 vers -z, 3 vers -x. */
  readonly side: 0 | 1 | 2 | 3;
}

/** Cadrans par modèle de décor, ou par bâtiment (`lieu/identifiant`). */
export const CLOCK_FACES: Readonly<Record<string, readonly ClockFace[]>> = {
  'standing-clock': ([0, 1, 2, 3] as const).map((side) => ({
    at: [[0, 0.333, 0, -0.333][side] ?? 0, 2.35, [0.333, 0, -0.333, 0][side] ?? 0],
    radius: 0.23,
    side,
  })),
  'great-clock': [{ at: [0, 2.42, -0.37], radius: 0.546, side: 0 }],
  'station-arch': [
    { at: [0, 4.88, 0.13], radius: 0.39, side: 0 },
    { at: [0, 4.88, -0.13], radius: 0.39, side: 2 },
  ],
  'wall-clock': [{ at: [0, 2.06, -0.375], radius: 0.15, side: 0 }],
  'mantel-clock': [{ at: [0, 0.19, 0.078], radius: 0.075, side: 0 }],
  'aubrune/halte': [{ at: [-5.1, 4.44, 0], radius: 0.45, side: 3 }],
  'aubrune/ecole': [{ at: [0, 5.91, 3.1], radius: 0.35, side: 0 }],
  'aubrune/horloger': [{ at: [0, 3.95, 3.1], radius: 0.45, side: 0 }],
};

/** Épaisseur où se cherchent les aiguilles, de part et d'autre du cadran (m). */
const DEPTH = 0.06;
const UP = new Vector3(0, 1, 0);
const point = new Vector3();

interface Hand {
  readonly face: ClockFace;
  /** Minutes de jeu pour un tour: 720 ou 60. */
  readonly turn: number;
  /** Heure peinte par le modèle, en angle depuis midi. */
  readonly painted: number;
  readonly vertices: readonly number[];
  readonly positions: readonly Vector3[];
  readonly normals: readonly Vector3[];
}

interface Clock {
  readonly geometry: BufferGeometry;
  readonly hands: readonly Hand[];
  readonly model: string;
  /** Sa marche; `null`: l'heure du monde. */
  readonly pace: ClockPace | null;
  /** Minute que montrent ses aiguilles. */
  shown: number;
  /** Elle attendait encore son fait à la dernière image; absent: jamais lue. */
  held?: boolean;
  /** Remise en marche: secondes écoulées depuis qu'elle a quitté l'heure où elle s'était arrêtée. */
  sweep: number | null;
}

/** Un fait d'histoire est-il vrai ? Lu dans la progression, la même chez l'hôte et l'invité. */
export type KnownFact = (key: string) => boolean;

/** Durée (s) où une horloge réparée file rattraper l'heure, sous les yeux des joueurs. */
export const SWEEP_SECONDS = 3;
const HALF_DAY = 720;
/** Classe de taille « petit » d'un morceau (`aInk.w`, `couches.ts`): ni hachure ni noir. */
const SMALL_PART = 128;

function minuteOf(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Vers le lecteur, et la droite du lecteur. */
function axes(side: number): { out: Vector3; right: Vector3 } {
  const out = new Vector3(0, 0, 1).applyAxisAngle(UP, (side * Math.PI) / 2);
  return { out, right: new Vector3().crossVectors(UP, out) };
}

/** Les deux aiguilles d'un cadran: les deux seuls morceaux qui partent du centre. */
export function findHands(geometry: BufferGeometry, face: ClockFace): Hand[] {
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const { index } = geometry;
  if (index === null) return [];
  const { out, right } = axes(face.side);
  const centre = new Vector3(...face.at);
  /** Sommet proche du cadran: sa place (droite, haut), sinon `null`. */
  const spot = (i: number): { u: number; v: number } | null => {
    point.fromBufferAttribute(positions, i).sub(centre);
    const u = point.dot(right);
    if (Math.abs(point.dot(out)) > DEPTH || Math.hypot(u, point.y) > face.radius * 0.95)
      return null;
    return { u, v: point.y };
  };
  // Morceaux d'un seul tenant: les triangles qui partagent un sommet, ou une même place.
  const parent = new Map<number, number>();
  const root = (i: number): number => {
    let at = i;
    for (let up = parent.get(at); up !== undefined && up !== at; up = parent.get(at)) at = up;
    return at;
  };
  const places = new Map<string, number>();
  for (let i = 0; i + 2 < index.count; i += 3) {
    const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (corners.some((corner) => spot(corner) === null)) continue;
    for (const corner of corners) {
      point.fromBufferAttribute(positions, corner);
      const key = point
        .toArray()
        .map((x) => Math.round(x * 5000))
        .join();
      const same = places.get(key) ?? corner;
      places.set(key, same);
      if (!parent.has(same)) parent.set(same, same);
      if (!parent.has(corner)) parent.set(corner, root(same));
      parent.set(root(corner), root(corners[0] ?? corner));
    }
  }
  const pieces = new Map<number, number[]>();
  for (const i of parent.keys()) {
    const key = root(i);
    pieces.set(key, [...(pieces.get(key) ?? []), i]);
  }
  const found = [...pieces.values()].flatMap((vertices) => {
    const spots = vertices.flatMap((i) => spot(i) ?? []);
    const reach = Math.max(...spots.map(({ u, v }) => Math.hypot(u, v)));
    const foot = Math.min(...spots.map(({ u, v }) => Math.hypot(u, v)));
    if (foot > face.radius * 0.25 || reach < face.radius * 0.35) return [];
    const tips = spots.filter(({ u, v }) => Math.hypot(u, v) > reach * 0.95);
    const sum = (key: 'u' | 'v'): number => tips.reduce((total, tip) => total + tip[key], 0);
    return [{ vertices, reach, painted: Math.atan2(sum('u'), sum('v')) }];
  });
  // La plus longue dit les minutes.
  found.sort((a, b) => a.reach - b.reach);
  if (found.length !== 2) return [];
  return found.map(({ vertices, painted }, i) => ({
    face,
    turn: i === 0 ? 720 : 60,
    painted,
    vertices,
    positions: vertices.map((k) => new Vector3().fromBufferAttribute(positions, k)),
    normals: vertices.map((k) => new Vector3().fromBufferAttribute(normals, k)),
  }));
}

/**
 * Le cadran se lit aussi à l'ombre: ses morceaux comptent comme petits, donc sans hachures (deux
 * traits de trop passaient pour des aiguilles).
 */
function clearDial(geometry: BufferGeometry, face: ClockFace): void {
  const ink = geometry.attributes.aInk;
  if (ink === undefined) return;
  const positions = geometry.getAttribute('position');
  const { out } = axes(face.side);
  const centre = new Vector3(...face.at);
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i).sub(centre);
    const depth = point.dot(out);
    if (Math.abs(depth) > DEPTH || point.addScaledVector(out, -depth).length() > face.radius * 1.15)
      continue;
    ink.setW(i, (ink.getW(i) % 64) + SMALL_PART);
  }
}

/** Les horloges du jeu: à l'heure du monde, sauf celles dont la donnée dit une autre marche. */
export class ClockHands {
  private readonly clocks: Clock[] = [];
  private readonly paces = new Map<string, ClockPace>();

  /** Marche de tous les cadrans d'un modèle ou d'un bâtiment (`lieu/identifiant`). */
  setPace(model: string, pace: ClockPace): void {
    this.paces.set(model, pace);
  }

  /** Prend en charge les cadrans d'un modèle (`CLOCK_FACES`); sans effet s'il n'en a pas. */
  add(model: string, geometry: BufferGeometry, pace?: ClockPace): void {
    // Une copie se lit sur le modèle déjà tourné: peu importe, l'heure peinte se mesure.
    const hands = (CLOCK_FACES[model] ?? []).flatMap((face) => findHands(geometry, face));
    if (hands.length === 0) return;
    // Ses sommets bougent: elle ne se recopie pas dans un maillage réuni (`fusableShape`).
    geometry.userData[LIVE_GEOMETRY] = true;
    for (const face of CLOCK_FACES[model] ?? []) clearDial(geometry, face);
    this.clocks.push({
      geometry,
      hands,
      model,
      pace: pace ?? null,
      shown: Number.NaN,
      sweep: null,
    });
  }

  remove(geometry: BufferGeometry): void {
    const at = this.clocks.findIndex((clock) => clock.geometry === geometry);
    if (at >= 0) this.clocks.splice(at, 1);
  }

  /** Met les horloges à l'heure (minutes depuis minuit); `dt`: secondes depuis la dernière image. */
  set(minutes: number, known: KnownFact = () => false, dt = 0): void {
    const now = Math.floor(minutes);
    for (const clock of this.clocks) {
      const wanted = this.minuteShown(clock, now, known, dt);
      if (wanted === clock.shown) continue;
      clock.shown = wanted;
      this.turn(clock);
    }
  }

  private minuteShown(clock: Clock, now: number, known: KnownFact, dt: number): number {
    const pace = clock.pace ?? this.paces.get(clock.model);
    if (pace === undefined) return now;
    // Une minute en avant, une en arrière, puis elle se reprend: jamais plus de deux de retard.
    if (pace.pace === 'hesitant') return now % 3 === 2 ? now - 2 : now;
    const stopped = minuteOf(pace.at);
    const held = pace.until === undefined || !known(pace.until);
    // Réparée sous nos yeux, elle file rattraper l'heure; déjà réparée au chargement, elle y est.
    if (clock.held === true && !held) clock.sweep = 0;
    clock.held = held;
    if (held) clock.sweep = null;
    if (held) return stopped;
    if (clock.sweep === null) return now;
    clock.sweep += dt;
    const t = clock.sweep / SWEEP_SECONDS;
    if (t >= 1) {
      clock.sweep = null;
      return now;
    }
    const late = (((now - stopped) % HALF_DAY) + HALF_DAY) % HALF_DAY;
    return stopped + late * t * t * (3 - 2 * t);
  }

  private turn({ geometry, hands, shown }: Clock): void {
    const positions = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    for (const { face, turn, painted, vertices, positions: from, normals: facing } of hands) {
      const { out } = axes(face.side);
      // Sens des aiguilles vu du lecteur: à rebours autour de l'axe qui vient vers lui.
      const angle = painted - ((shown % turn) / turn) * Math.PI * 2;
      const centre = new Vector3(...face.at);
      vertices.forEach((vertex, i) => {
        const at = from[i];
        const normal = facing[i];
        if (at === undefined || normal === undefined) return;
        point.copy(at).sub(centre).applyAxisAngle(out, angle).add(centre);
        positions.setXYZ(vertex, point.x, point.y, point.z);
        point.copy(normal).applyAxisAngle(out, angle);
        normals.setXYZ(vertex, point.x, point.y, point.z);
      });
    }
    for (const attribute of [positions, normals] as BufferAttribute[]) {
      // Seules les aiguilles repartent au processeur graphique, pas la gare entière.
      attribute.clearUpdateRanges();
      for (const { vertices } of hands) {
        const first = Math.min(...vertices);
        const count = Math.max(...vertices) - first + 1;
        attribute.addUpdateRange(first * attribute.itemSize, count * attribute.itemSize);
      }
      attribute.needsUpdate = true;
    }
  }
}

/** `userData` d'une géométrie dont le jeu déplace des sommets. */
export const LIVE_GEOMETRY = 'liveGeometry';

/** Les horloges de la partie: les modèles s'y inscrivent à leur chargement. */
export const gameClocks = new ClockHands();
