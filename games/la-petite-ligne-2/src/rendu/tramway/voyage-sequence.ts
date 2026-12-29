/**
 * Déroulé du voyage en tramway, logique pure testée dans Node. Tout se tire du `RideMoment`
 * donné par l'état (clé et graine du tronçon, avancement, durée) et de l'heure du jeu: l'hôte et
 * l'invité calculent la même image. La ville est une suite de morceaux de 16 m tirée une fois au
 * début du tronçon; la rame n'est qu'une distance parcourue sur cette suite.
 */
import type { RideCast } from './equipage';
import type { Scenery } from '../../donnees/schemas/tramway';
import { RIDE_SETTINGS, type RideSettings } from './voyage-reglages';

export type { Scenery };

export interface RideMoment {
  /** Clé stable du tronçon (ligne, service, rang). */
  leg: string;
  scenery: readonly Scenery[];
  /** Avancement du tronçon (0 à 1). */
  progress: number;
  /** Durée réelle du tronçon (s). */
  seconds: number;
  /** Rame arrêtée à un arrêt, portes fermées ou ouvertes. */
  stopped: boolean;
  doorsOpen: boolean;
  /** Nom de l'arrêt où l'on arrive. */
  stopName: string;
  seed: number;
  aboard: readonly [boolean, boolean];
  /** Qui est à bord avec eux; absent: la scène garde les siens (démonstration, tests). */
  cast?: RideCast;
}

/** Hasard figé (même ville chez les deux joueurs, sans `Math.random`). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Empreinte d'un texte et d'une graine (FNV-1a), pour tirer le plan d'un tronçon. */
export function legSeed(leg: string, seed: number): number {
  let h = (2166136261 ^ seed) >>> 0;
  for (let i = 0; i < leg.length; i += 1) h = Math.imul(h ^ leg.charCodeAt(i), 16777619) >>> 0;
  return h;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function smooth(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

/** Reste positif d'une division (les décors défilent aussi pour des abscisses négatives). */
export function wrap(value: number, period: number): number {
  return value - Math.floor(value / period) * period;
}

/** Durée d'une rampe (s): celle voulue, bornée à une part d'un tronçon très court. */
function ramp(wanted: number, seconds: number, s: RideSettings): number {
  return Math.min(wanted, seconds * s.motion.maxRampShare);
}

/** Longueur du tronçon (m): la croisière visée, arrondie au pas qui raccorde deux tronçons. */
export function legDistance(seconds: number, s: RideSettings = RIDE_SETTINGS): number {
  const start = ramp(s.motion.startSeconds, seconds, s);
  const brake = ramp(s.motion.brakeSeconds, seconds, s);
  const wanted = s.motion.cruise * (seconds - (start + brake) / 2);
  return Math.max(2, Math.round(wanted / s.motion.distanceStep)) * s.motion.distanceStep;
}

/** Surface sous une rampe douce de durée 1, de 0 à `u`: la distance d'un démarrage. */
function rampArea(u: number): number {
  return u * u * u - (u * u * u * u) / 2;
}

/** Mouvement à un instant: distance parcourue (m) et vitesse (m/s). */
export interface RideMotion {
  distance: number;
  speed: number;
}

/** Démarrage doux, croisière, freinage doux: position et vitesse à `progress`, sans allocation. */
export function rideMotion(
  progress: number,
  seconds: number,
  out: RideMotion,
  s: RideSettings = RIDE_SETTINGS,
): RideMotion {
  const total = Math.max(1, seconds);
  const p = clamp01(progress);
  const length = legDistance(total, s);
  const start = ramp(s.motion.startSeconds, total, s);
  const brake = ramp(s.motion.brakeSeconds, total, s);
  const top = length / (total - (start + brake) / 2);
  const t = p * total;
  const left = total - t;
  if (t < start) {
    out.distance = top * start * rampArea(t / start);
    out.speed = top * smooth(t / start);
  } else if (left < brake) {
    out.distance = length - top * brake * rampArea(left / brake);
    out.speed = top * smooth(left / brake);
  } else {
    out.distance = top * (t - start / 2);
    out.speed = top;
  }
  return out;
}

/** Vitesse d'un plan lointain, en part de celle de la rame: un nombre entier de périodes par tronçon. */
export function layerShare(distance: number, period: number, share: number): number {
  return (Math.max(1, Math.round((distance * share) / period)) * period) / distance;
}

/** Morceau de décor: son décor, et lequel de ses modèles. */
export interface RideChunk {
  scenery: Scenery;
  /** Zone d'arrêt: -1 avant l'arrêt, 0 l'arrêt, 1 après; `null` en pleine ville. */
  stop: -1 | 0 | 1 | null;
  /** Tirage du morceau: le rendu en fait un rang parmi ses modèles du même décor. */
  variant: number;
}

/** La ville d'un tronçon. Le morceau 0 est centré sur l'arrêt de départ, `last` sur celui d'arrivée. */
export interface RidePlan {
  readonly distance: number;
  readonly last: number;
  readonly chunks: readonly RideChunk[];
  /** Milieu du décor de la tour (m depuis le départ), `null` si elle ne se voit pas. */
  readonly tower: number | null;
}

/** Tire la ville d'un tronçon (une fois, au changement de tronçon). */
export function planRide(
  moment: Pick<RideMoment, 'leg' | 'seed' | 'seconds' | 'scenery'>,
  s: RideSettings = RIDE_SETTINGS,
): RidePlan {
  const size = s.chunk.length;
  const distance = legDistance(moment.seconds, s);
  const last = Math.round(distance / size);
  const random = seeded(legSeed(moment.leg, moment.seed));
  const first = Math.floor(random() * 64);
  const scenery = moment.scenery.length === 0 ? (['rue'] as const) : moment.scenery;
  // Entre les deux zones d'arrêt (trois morceaux chacune), les décors se partagent la route.
  const free = last - 3;
  const chunks: RideChunk[] = [];
  for (let i = 0; i <= last; i += 1) {
    if (i <= 1) chunks.push({ scenery: 'rue', stop: i === 0 ? 0 : 1, variant: 0 });
    else if (i >= last - 1) chunks.push({ scenery: 'rue', stop: i === last ? 0 : -1, variant: 0 });
    else {
      const rank = Math.min(
        scenery.length - 1,
        Math.floor(((i - 2) * scenery.length) / Math.max(1, free)),
      );
      chunks.push({ scenery: scenery[rank] ?? 'rue', stop: null, variant: first + i });
    }
  }
  let from = -1;
  let to = -1;
  chunks.forEach((chunk, i) => {
    if (chunk.scenery !== 'tour') return;
    if (from < 0) from = i;
    to = i;
  });
  return { distance, last, chunks, tower: from < 0 ? null : ((from + to) / 2) * size };
}

const BEFORE: RideChunk = { scenery: 'rue', stop: -1, variant: 0 };
const AFTER: RideChunk = { scenery: 'rue', stop: 1, variant: 0 };

/** Morceau de rang `index`, y compris hors du tronçon (les abords des deux arrêts). */
export function chunkAt(plan: RidePlan, index: number): RideChunk {
  if (index < 0) return BEFORE;
  return plan.chunks[index] ?? AFTER;
}

/** Morceau sous l'abscisse `along` (m depuis le départ). */
export function chunkUnder(
  plan: RidePlan,
  along: number,
  s: RideSettings = RIDE_SETTINGS,
): RideChunk {
  return chunkAt(plan, Math.round(along / s.chunk.length));
}

/** Largeur de vue (m) à l'abscisse `along`: elle glisse d'un décor à l'autre. */
export function viewWidth(plan: RidePlan, along: number, s: RideSettings = RIDE_SETTINGS): number {
  const size = s.chunk.length;
  const at = along / size;
  const left = Math.floor(at);
  const a = s.widths[chunkAt(plan, left).scenery];
  const b = s.widths[chunkAt(plan, left + 1).scenery];
  const half = Math.min(1, s.camera.ease / size) / 2;
  return a + (b - a) * smooth((at - left - 0.5 + half) / (2 * half));
}

/** Point visé au sol (y de la carte) qui tient la rame à la même hauteur d'écran à toute largeur. */
export function cameraDepth(width: number, s: RideSettings = RIDE_SETTINGS): number {
  const c = s.camera;
  const pitch = (c.pitchDeg * Math.PI) / 180;
  const height = width / c.aspect;
  return (c.focusHeight * Math.cos(pitch) - c.rail * height) / Math.sin(pitch);
}

/** Ouvrages fermés aux piétons (règlement 14 bis): aucun passant n'y marche. */
export function walkable(chunk: RideChunk): boolean {
  return chunk.scenery !== 'pont' && chunk.scenery !== 'viaduc' && chunk.scenery !== 'tunnel';
}

/**
 * Présence (0 à 1) d'un passant à l'abscisse `along`: pleine dans la rue, nulle à l'entrée d'un
 * ouvrage (il s'arrête à la grille, derrière la pile).
 */
export function walkerShare(
  plan: RidePlan,
  along: number,
  s: RideSettings = RIDE_SETTINGS,
): number {
  if (!walkable(chunkUnder(plan, along, s))) return 0;
  const size = s.chunk.length;
  const inside = wrap(along + size / 2, size);
  const m = s.walkers.margin;
  if (inside < m && !walkable(chunkUnder(plan, along - size, s))) return inside / m;
  if (size - inside < m && !walkable(chunkUnder(plan, along + size, s))) return (size - inside) / m;
  return 1;
}

/** Fait-il nuit pour les passants (ils sont alors moins nombreux) ? */
export function quietHour(minutes: number, s: RideSettings = RIDE_SETTINGS): boolean {
  return minutes >= s.walkers.nightFrom || minutes < s.walkers.nightTo;
}

export interface RideActor {
  x: number;
  y: number;
  z?: number;
  facing: number;
  speed: number;
  visible: boolean;
}

export interface RideFrame {
  camera: { x: number; y: number; yaw: number; pitch: number; width: number };
  players: readonly [RideActor, RideActor];
}

export function createRideFrame(s: RideSettings = RIDE_SETTINGS): RideFrame {
  const width = s.widths.rue;
  const actor = (): RideActor => ({
    x: 0,
    y: 0,
    z: 0,
    facing: Math.PI / 2,
    speed: 0,
    visible: false,
  });
  return {
    camera: {
      x: s.camera.x,
      y: cameraDepth(width, s),
      yaw: (s.camera.yawDeg * Math.PI) / 180,
      pitch: (s.camera.pitchDeg * Math.PI) / 180,
      width,
    },
    players: [actor(), actor()],
  };
}
