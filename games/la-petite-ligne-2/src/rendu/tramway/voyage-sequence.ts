/**
 * Déroulé du voyage en tramway, logique pure testée dans Node. Tout se tire du `RideMoment`
 * donné par l'état (clé et graine du tronçon, avancement, durée) et de l'heure du jeu: l'hôte et
 * l'invité calculent la même image. La ville est une suite de morceaux de 16 m tirée une fois au
 * début du tronçon; la rame n'est qu'une distance parcourue sur cette suite.
 */
import type { RideCast } from './equipage';
import type { Scenery } from '../../donnees/schemas/tramway';
import {
  legDistance,
  middleOf,
  rideMotion,
  type RideMotion,
  sceneryRow,
  smooth,
} from '../../simulation/tramway/parcours';
import { RIDE_SETTINGS, type RideSettings } from './voyage-reglages';

export { legDistance, rideMotion };
export type { RideMotion, Scenery };

/** Un arrêt vu du tram: le décor de son quartier, et le nom écrit sur ses plaques. */
export interface StopLook {
  readonly scenery: Scenery;
  readonly name: string;
}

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
  /** L'arrêt quitté, puis l'arrêt atteint; absent: deux fois `stopName`, dans une rue. */
  ends?: readonly [StopLook, StopLook];
  /** On croise la rame d'en face sur l'ouvrage du tronçon. */
  crosses?: boolean;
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

/** Reste positif d'une division (les décors défilent aussi pour des abscisses négatives). */
export function wrap(value: number, period: number): number {
  return value - Math.floor(value / period) * period;
}

/** Abscisse du milieu de l'avenue de l'autre rive, la plus proche du centre de l'image. */
export function avenueX(
  distance: number,
  share: number,
  { mid, avenue }: RideSettings = RIDE_SETTINGS,
): number {
  const x = (avenue.from + avenue.to - mid.period) / 2 - wrap(distance * share, mid.period);
  return x < -mid.period / 2 ? x + mid.period : x;
}

/**
 * Où l'on voit la tour de loin: jusqu'à `until` m du départ, puis de nouveau à partir de `again`. Entre
 * les deux, la vraie est à l'image. Elle ne paraît et ne disparaît qu'avec l'avenue hors du cadre:
 * jamais une tour qui s'allume au milieu du ciel.
 */
export function distantTowerSpan(
  plan: Pick<RidePlan, 'distance' | 'tower'>,
  share: number,
  s: RideSettings = RIDE_SETTINGS,
): { readonly until: number; readonly again: number } {
  if (plan.tower === null) return { until: Infinity, again: Infinity };
  const { real, edge } = s.avenue.tower;
  const out = (d: number): boolean => Math.abs(avenueX(d, share, s)) > edge;
  let until = plan.tower - real;
  while (until >= 0 && !out(until)) until -= 0.5;
  let again = plan.tower + real;
  while (again <= plan.distance && !out(again)) again += 0.5;
  return {
    until: until < 0 ? -Infinity : until,
    again: again > plan.distance ? Infinity : again,
  };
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

/** Ce qui roule à côté de la rame: où elle le croise (m), sa file (z), sa vitesse signée (m/s). */
export interface RideTraffic {
  readonly kind: 'fiacre' | 'charrette' | 'rame';
  readonly at: number;
  readonly z: number;
  readonly pace: number;
}

/** La ville d'un tronçon. Le morceau 0 est centré sur l'arrêt de départ, `last` sur celui d'arrivée. */
export interface RidePlan {
  readonly distance: number;
  readonly last: number;
  readonly chunks: readonly RideChunk[];
  /** Les abords des deux arrêts, hors du tronçon. */
  readonly before: RideChunk;
  readonly after: RideChunk;
  /** Milieu du morceau qui porte la tour (m depuis le départ), `null` s'il n'y en a pas. */
  readonly tower: number | null;
  readonly traffic: readonly RideTraffic[];
}

type PlannedLeg = Pick<RideMoment, 'leg' | 'seed' | 'seconds' | 'scenery' | 'ends' | 'crosses'>;

/** Tire la ville d'un tronçon (une fois, au changement de tronçon). */
export function planRide(moment: PlannedLeg, s: RideSettings = RIDE_SETTINGS): RidePlan {
  const size = s.chunk.length;
  const distance = legDistance(moment.seconds, s.motion);
  const random = seeded(legSeed(moment.leg, moment.seed));
  const first = Math.floor(random() * 64);
  const [from, to] = [moment.ends?.[0].scenery ?? 'rue', moment.ends?.[1].scenery ?? 'rue'];
  const row = sceneryRow(
    { seconds: moment.seconds, scenery: moment.scenery, ends: [from, to] },
    s.motion,
  );
  const last = row.length - 1;
  const chunks = row.map((scenery, i): RideChunk => {
    if (i <= 1) return { scenery, stop: i === 0 ? 0 : 1, variant: 0 };
    if (i >= last - 1) return { scenery, stop: i === last ? 0 : -1, variant: 0 };
    // Le premier modèle, celui du détail à voir, une seule fois: au milieu de la traversée.
    const bank = s.banks[scenery];
    const others = s.variants[scenery] - (bank === undefined ? 1 : 2);
    const middle = middleOf(row, scenery);
    const opens = bank !== undefined && row[i - 1] !== scenery && middle !== i;
    const variant = middle === i ? 0 : opens ? bank : 1 + ((first + i) % others);
    return { scenery, stop: null, variant };
  });
  // La tour n'est que dans un morceau: celui de l'arrêt, ou le milieu de l'esplanade traversée.
  const tower = to === 'tour' ? last : from === 'tour' ? 0 : middleOf(row, 'tour');
  return {
    distance,
    last,
    chunks,
    before: { scenery: from, stop: -1, variant: 0 },
    after: { scenery: to, stop: 1, variant: 0 },
    tower: tower === null ? null : tower * size,
    traffic: trafficOf(chunks, moment.crosses === true, first, s),
  };
}

/**
 * La circulation d'un tronçon. Chaque attelage croise la rame au milieu d'une rue dont les deux
 * voisines sont aussi des rues: tant qu'on le voit, il n'atteint jamais le bord d'un ouvrage. La
 * rame d'en face passe au milieu du premier ouvrage de fer.
 */
function trafficOf(
  chunks: readonly RideChunk[],
  crosses: boolean,
  first: number,
  s: RideSettings,
): RideTraffic[] {
  const size = s.chunk.length;
  const t = s.traffic;
  const traffic: RideTraffic[] = [];
  chunks.forEach((chunk, i) => {
    const around = [chunks[i - 1], chunk, chunks[i + 1]];
    if (chunk.stop !== null || !around.every((c) => c !== undefined && walkable(c))) return;
    const lane = t.lanes[(first + i) % t.lanes.length] ?? t.lanes[0];
    const kind = (first + i) % 2 === 0 ? 'fiacre' : 'charrette';
    traffic.push({ kind, at: i * size, z: lane.z, pace: lane.pace });
  });
  const iron = chunks.flatMap((c, i) =>
    c.scenery === 'viaduc' || c.scenery === 'pont' ? [{ i, scenery: c.scenery }] : [],
  );
  const span = iron.filter((c) => c.scenery === iron[0]?.scenery).map((c) => c.i);
  if (crosses && span.length > 0) {
    const middle = ((span[0] ?? 0) + (span[span.length - 1] ?? 0)) / 2;
    traffic.push({ kind: 'rame', at: middle * size, z: s.street.secondTrack, pace: t.tram });
  }
  return traffic;
}

/** Morceau de rang `index`, y compris hors du tronçon (les abords des deux arrêts). */
export function chunkAt(plan: RidePlan, index: number): RideChunk {
  if (index < 0) return plan.before;
  return plan.chunks[index] ?? plan.after;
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

const WORKS: readonly Scenery[] = ['pont', 'viaduc', 'tunnel', 'tournant', 'voies'];

/** Ouvrages fermés aux piétons (règlement 14 bis): aucun passant n'y marche. */
export function walkable(chunk: RideChunk): boolean {
  return !WORKS.includes(chunk.scenery);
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
