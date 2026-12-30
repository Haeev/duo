/**
 * La foule d'ambiance d'un lieu (ADR 0026, décision 2): où est chaque passant à une heure donnée.
 * Fonction pure de l'heure de jeu, de la graine du monde et des couloirs du lieu: l'hôte et
 * l'invité obtiennent les mêmes passants, aux mêmes places, sans rien se transmettre, après un
 * chargement comme après une nuit sautée. Rien n'est sauvegardé. La simulation ne les lit pas:
 * un passant ne bloque personne.
 *
 * Modèle: chaque sens d'un couloir a des départs réguliers (l'intervalle vient de sa longueur, de
 * sa capacité et de la vitesse moyenne), chacun légèrement décalé par hachage. Un départ a lieu si
 * son hachage tombe sous la densité de la zone **à l'heure du départ**; le passant marche alors
 * d'un bout à l'autre à sa vitesse. Il n'apparaît ni ne disparaît au milieu d'une rue: il entre
 * et sort par un bout qui a sa raison (`ends` du couloir). Sa position se calcule de l'heure,
 * jamais en ajoutant des pas: un saut d'une heure donne la même image que cent petits pas.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { CrowdDef, CrowdKey } from '../../donnees/schemas/foule';
import { MINUTES_PER_DAY } from '../noyau/constantes';
import { corridorPath, crowdGround, type CrowdGround } from './carte';
import { CROWD, type CrowdSettings } from './reglages';
import { boardingAfter, type Boarding, type PassagesOf } from './passages';
import {
  addDoor,
  buildLane,
  laneBounds,
  nextService,
  sideAt,
  spotOf,
  prepareLanes,
  wantsLanes,
  type LaneCorridor,
  type LaneEnd,
  type LaneStop,
} from './trottoirs';

/** Un couloir prêt à parcourir: points, longueurs cumulées, emprise et graine propre. */
export interface CrowdCorridor {
  readonly id: string;
  readonly index: number;
  readonly keys: readonly CrowdKey[];
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  /** Longueur cumulée au nœud i (m). */
  readonly cum: Float64Array;
  readonly length: number;
  readonly halfWidth: number;
  /** Sens parcourus: 1 du premier nœud au dernier, 2 l'inverse, 3 les deux. */
  readonly flows: number;
  /** Minutes de jeu entre deux départs d'un même sens. */
  readonly headway: number;
  readonly salt: number;
  /** Couloir à trottoirs (`trottoirs.ts`), `null`: tracé simple, un sens par côté. */
  readonly lanes: LaneCorridor | null;
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/** La foule d'un lieu préparée pour une graine: rien ne s'y alloue ensuite. */
export interface CrowdPlan {
  readonly place: string;
  readonly seed: number;
  readonly cap: number;
  /** Secondes réelles par minute de jeu (horloge du jeu). */
  readonly secondsPerMinute: number;
  readonly corridors: readonly CrowdCorridor[];
  readonly settings: CrowdSettings;
}

/**
 * Quand les passants ne marchent pas à l'heure du jeu (une scène la fige, pas la rue): ce qu'elle
 * disait à une minute montrée, et la minute montrée où elle est arrivée à une heure. Qui monte dans un
 * tram ou en descend le fait à l'heure du jeu, et la densité s'y lit.
 */
export interface CrowdClock {
  gameAt(shown: number): number;
  shownAt(game: number): number;
  /** L'avance la plus grande encore en mémoire (minutes). */
  readonly slack: number;
}

/** Les passants marchent à l'heure du jeu. */
const ON_TIME: CrowdClock = { gameAt: (t) => t, shownAt: (t) => t, slack: 0 };

/** Un passant à l'heure demandée, en coordonnées de la carte (x est, y sud). */
export interface CrowdWalker {
  /** Identifiant stable tant qu'il marche: couloir, sens et numéro de départ. */
  id: number;
  corridor: number;
  /** 0: du premier nœud vers le dernier; 1: l'inverse. */
  dir: number;
  /** Place de base (trottoir compris), sans le pas de côté d'évitement. */
  x: number;
  y: number;
  /** Sens de la marche (vecteur unité) et cap au sens de `Object3D.rotation.y`. */
  fx: number;
  fy: number;
  yaw: number;
  /** Normale du couloir à cet endroit (vers la droite du premier sens). */
  nx: number;
  ny: number;
  /** Décalage de trottoir le long de la normale (m), et le jeu laissé de part et d'autre. */
  lateral: number;
  low: number;
  high: number;
  /** Chemin fait depuis son bout d'entrée, et longueur du couloir (m). */
  along: number;
  length: number;
  /** Vitesse (m/s réelles) et phase du cycle de marche (0 à 1). */
  speed: number;
  cycle: number;
  /**
   * Ampleur de la marche: 1 en marche, 0 arrêté (vitrine, arrêt de tram), entre les deux en
   * freinant. Absente: 1.
   */
  moving?: number;
  /** Client de terrasse (`terrasses.ts`): 0 debout, 1 assis. Absent: un passant, debout. */
  sitting?: number;
  /** Hachage d'apparence (silhouette, teintes, accessoires), le même sur les deux machines. */
  look: number;
}

/** Rectangle de la carte où l'on veut les passants (la vue, avec sa marge). */
export interface CrowdRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Mélange d'entier sur 32 bits (sans biais visible), opérations exactes sur toute machine. */
export function mixHash(value: number): number {
  let h = value | 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Hachage d'une chaîne (FNV-1a sur 32 bits), pour tirer une graine d'un identifiant. */
export function textHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function combine(a: number, b: number): number {
  return mixHash((a ^ Math.imul(b | 0, 0x9e3779b1)) + 0x6d2b79f5);
}

/** Rang `j` de la suite de Weyl du nombre d'or, décalée de `offset`: de 0 à 1, bien étalée. */
export function weyl(j: number, offset: number): number {
  const v = j * 0.6180339887498949 + offset;
  return v - Math.floor(v);
}

/** Part de 0 à 1 (1 exclu) tirée d'un hachage. */
export function unit(h: number): number {
  return h / 4294967296;
}

/** Densité de repères à la minute du jour `minute` (interpolée, en boucle sur minuit). */
export function densityAt(keys: readonly CrowdKey[], minute: number): number {
  const count = keys.length;
  const first = keys[0];
  const last = keys[count - 1];
  if (first === undefined || last === undefined) return 0;
  if (count === 1) return first.density;
  const m = ((minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  if (m < first.minute || m >= last.minute) {
    // Entre le dernier repère et le premier du lendemain.
    const span = first.minute + MINUTES_PER_DAY - last.minute;
    const t =
      span <= 0
        ? 0
        : (m >= last.minute ? m - last.minute : m + MINUTES_PER_DAY - last.minute) / span;
    return last.density + (first.density - last.density) * t;
  }
  for (let i = 1; i < count; i++) {
    const b = keys[i];
    const a = keys[i - 1];
    if (a === undefined || b === undefined || m >= b.minute) continue;
    return a.density + ((b.density - a.density) * (m - a.minute)) / (b.minute - a.minute);
  }
  return last.density;
}

/**
 * Densité d'une zone de la foule à la minute `minutes` (0 si la zone n'existe pas). Une seule
 * valeur pour les passants et pour la rumeur sonore (ADR 0026, décision 7).
 */
export function crowdDensity(crowd: CrowdDef, zone: string, minutes: number): number {
  const keys = crowd.zones[zone]?.keys;
  return keys === undefined ? 0 : densityAt(keys, minutes);
}

/**
 * Prépare la foule d'un lieu pour la graine du monde (`world.seed`), `null` si le lieu n'en a pas.
 * `secondsPerHour`: l'horloge du jeu (`settings.clock.secondsPerHour`), qui convertit la vitesse
 * de marche réelle en mètres par minute de jeu.
 */
export function prepareCrowd(
  place: PlaceContent,
  seed: number,
  secondsPerHour: number,
  settings: CrowdSettings = CROWD,
  /** Les vrais passages du tramway du lieu, s'il en a un (`stops[].tram`). */
  passages?: PassagesOf,
): CrowdPlan | null {
  const crowd = place.crowd;
  if (crowd === null) return null;
  const ground: CrowdGround | null =
    place.map.terrain === undefined ? null : crowdGround(place.map, place.crowdSolids);
  const secondsPerMinute = secondsPerHour / 60;
  const meanSpeed = (settings.speed.min + settings.speed.max) / 2;
  const placeSalt = combine(seed, textHash(place.def.id));
  const corridors: CrowdCorridor[] = [];
  // Ordre des identifiants: le numéro d'un couloir est le même sur les deux machines.
  for (const id of Object.keys(crowd.corridors).sort()) {
    const def = crowd.corridors[id];
    const keys = def === undefined ? undefined : crowd.zones[def.zone]?.keys;
    if (def === undefined || keys === undefined) continue;
    // Les nœuds déclarés, dépliés sur le graphe du plan (un nœud absent: pas de couloir; le
    // contrôle du chargement l'a déjà nommé).
    const { path } = corridorPath(place.map.graph, def.nodes);
    if (path === null) continue;
    const points = path.points;
    const n = points.length;
    const xs = new Float64Array(n);
    const ys = new Float64Array(n);
    const cum = new Float64Array(n);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    points.forEach((point, i) => {
      xs[i] = point.x;
      ys[i] = point.y;
      if (i > 0)
        cum[i] =
          (cum[i - 1] ?? 0) + Math.hypot(point.x - (xs[i - 1] ?? 0), point.y - (ys[i - 1] ?? 0));
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    });
    const length = cum[n - 1] ?? 0;
    if (length < 1) continue;
    const halfWidth = def.width / 2;
    const flows = def.flows === 'forward' ? 1 : def.flows === 'backward' ? 2 : 3;
    const lanes = wantsLanes(def, ground)
      ? prepareLanes(
          def,
          crowd,
          place.map,
          ground,
          path.legOf,
          path.kinds,
          xs,
          ys,
          cum,
          settings,
          passages,
        )
      : null;
    const speed = lanes?.meanSpeed ?? meanSpeed;
    // La file la plus éloignée de l'axe borne l'emprise (un passant peut s'écarter de 0,8 m).
    const reach = Math.max(halfWidth, (lanes?.maxOut ?? 0) + 1);
    corridors.push({
      id,
      index: corridors.length,
      keys,
      xs,
      ys,
      cum,
      length,
      halfWidth,
      flows,
      headway: length / (speed * secondsPerMinute) / def.capacity,
      salt: combine(placeSalt, textHash(id)),
      lanes,
      minX: minX - reach,
      minY: minY - reach,
      maxX: maxX + reach,
      maxY: maxY + reach,
    });
  }
  // Les couloirs qui finissent au même nœud se partagent ses places, chacun à son rang.
  const byNode = new Map<string, LaneEnd[]>();
  for (const corridor of corridors) {
    const nodes = crowd.corridors[corridor.id]?.nodes ?? [];
    const lanes = corridor.lanes;
    if (lanes === null) continue;
    for (const [k, node] of [
      [0, nodes[0]],
      [1, nodes[nodes.length - 1]],
    ] as const) {
      const end = lanes.ends[k];
      if (node === undefined || end.spots.length === 0) continue;
      byNode.set(node, [...(byNode.get(node) ?? []), end]);
    }
  }
  for (const ends of byNode.values())
    ends.forEach((end, rank) => {
      end.rank = rank;
      end.share = ends.length;
    });
  return { place: place.def.id, seed, cap: crowd.cap, secondsPerMinute, corridors, settings };
}

export function smooth(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** Point de l'axe à `s` mètres du premier nœud, et sa tangente lissée aux coudes (dans `out`). */
function axisAt(corridor: CrowdCorridor, s: number, blend: number, out: CrowdWalker): void {
  const { xs, ys, cum } = corridor;
  const last = cum.length - 1;
  let i = 1;
  while (i < last && (cum[i] ?? 0) < s) i++;
  const a = i - 1;
  const ax = xs[a] ?? 0;
  const ay = ys[a] ?? 0;
  const span = (cum[i] ?? 0) - (cum[a] ?? 0);
  const tx = ((xs[i] ?? 0) - ax) / span;
  const ty = ((ys[i] ?? 0) - ay) / span;
  const along = s - (cum[a] ?? 0);
  out.x = ax + tx * along;
  out.y = ay + ty * along;
  let dx = tx;
  let dy = ty;
  // Près d'un coude, la direction se mêle à celle du tronçon voisin (fenêtre de part et d'autre).
  if (a > 0 && along < blend) {
    const pa = a - 1;
    const pspan = (cum[a] ?? 0) - (cum[pa] ?? 0);
    const window = Math.min(blend, span / 2, pspan / 2);
    if (along < window) {
      const w = smooth(0.5 + along / (2 * window));
      dx = ((ax - (xs[pa] ?? 0)) / pspan) * (1 - w) + tx * w;
      dy = ((ay - (ys[pa] ?? 0)) / pspan) * (1 - w) + ty * w;
    }
  }
  if (i < last && span - along < blend) {
    const nx = (xs[i + 1] ?? 0) - (xs[i] ?? 0);
    const ny = (ys[i + 1] ?? 0) - (ys[i] ?? 0);
    const nspan = (cum[i + 1] ?? 0) - (cum[i] ?? 0);
    const window = Math.min(blend, span / 2, nspan / 2);
    const before = span - along;
    if (before < window) {
      const w = smooth(0.5 - before / (2 * window));
      dx = dx * (1 - w) + (nx / nspan) * w;
      dy = dy * (1 - w) + (ny / nspan) * w;
    }
  }
  const norm = Math.hypot(dx, dy) || 1;
  out.fx = dx / norm;
  out.fy = dy / norm;
}

export function freshWalker(): CrowdWalker {
  return {
    id: 0,
    corridor: 0,
    dir: 0,
    x: 0,
    y: 0,
    fx: 0,
    fy: 1,
    yaw: 0,
    nx: 1,
    ny: 0,
    lateral: 0,
    low: 0,
    high: 0,
    along: 0,
    length: 0,
    speed: 0,
    cycle: 0,
    moving: 1,
    sitting: 0,
    look: 0,
  };
}

/**
 * Les passants présents au jour `day` à la minute `minutes` (0 à 1440) dans `rect`, écrits dans
 * `out` (réutilisé d'un appel à l'autre, agrandi au besoin); rend leur nombre, plafonné à `cap` du
 * lieu. Aucune allocation une fois `out` à sa taille.
 */
export function crowdAt(
  plan: CrowdPlan,
  day: number,
  minutes: number,
  rect: CrowdRect,
  out: CrowdWalker[],
): number {
  return crowdAtTime(plan, day * MINUTES_PER_DAY + minutes, rect, out);
}

/**
 * Comme `crowdAt`, l'heure en minutes depuis le début de la partie (continue à minuit). `limit`:
 * le plafond du compte (par défaut `cap` du lieu); le rendu en demande plus et garde les plus
 * proches du milieu de la vue, pour que le plafond ne coupe jamais un couloir entier. `clock`: ce que
 * dit l'heure du jeu quand `time` n'est pas la sienne.
 */
export function crowdAtTime(
  plan: CrowdPlan,
  time: number,
  rect: CrowdRect,
  out: CrowdWalker[],
  limit: number = plan.cap,
  clock: CrowdClock = ON_TIME,
): number {
  const s = plan.settings;
  const jitter = s.departureJitter;
  const minSpeed = s.speed.min;
  const spread = s.speed.max - s.speed.min;
  let count = 0;
  for (const corridor of plan.corridors) {
    if (
      corridor.maxX < rect.minX ||
      corridor.minX > rect.maxX ||
      corridor.maxY < rect.minY ||
      corridor.minY > rect.maxY
    )
      continue;
    if (corridor.lanes !== null) {
      count = laneWalkers(plan, corridor, corridor.lanes, time, rect, out, count, limit, clock);
      if (count >= limit) return count;
      continue;
    }
    const h = corridor.headway;
    const longest = corridor.length / (minSpeed * plan.secondsPerMinute);
    const laneSpan = Math.max(0, corridor.halfWidth - s.lane.edge - s.lane.inner);
    const room = Math.max(0, corridor.halfWidth - s.lane.edge);
    for (let dir = 0; dir < 2; dir++) {
      if ((corridor.flows & (dir + 1)) === 0) continue;
      const stream = combine(corridor.salt, dir + 1);
      const phase = unit(combine(stream, 0x51ed));
      const from = Math.floor((time - longest) / h - phase - jitter);
      const to = Math.floor(time / h - phase + jitter);
      for (let j = from; j <= to; j++) {
        const own = combine(stream, j);
        const start = (j + phase + jitter * (2 * unit(own) - 1)) * h;
        if (start > time) continue;
        const speed = minSpeed + unit(mixHash(own + 1)) * spread;
        const walked = speed * plan.secondsPerMinute * (time - start);
        if (walked >= corridor.length) continue;
        // La densité se lit à l'heure du départ: il est parti ou pas, il ne s'efface pas en route.
        if (unit(mixHash(own + 2)) >= densityAt(corridor.keys, clock.gameAt(start))) continue;
        if (count >= limit) return count;
        const walker = (out[count] ??= freshWalker());
        const sAxis = dir === 0 ? walked : corridor.length - walked;
        axisAt(corridor, sAxis, s.cornerBlend, walker);
        const nx = -walker.fy;
        const ny = walker.fx;
        // Trottoir de droite de chaque sens: le premier sens du côté +normale, l'autre en face.
        const lateral = (dir === 0 ? 1 : -1) * (s.lane.inner + unit(mixHash(own + 3)) * laneSpan);
        const x = walker.x + nx * lateral;
        const y = walker.y + ny * lateral;
        if (x < rect.minX || x > rect.maxX || y < rect.minY || y > rect.maxY) continue;
        walker.x = x;
        walker.y = y;
        if (dir === 1) {
          walker.fx = -walker.fx;
          walker.fy = -walker.fy;
        }
        walker.yaw = Math.atan2(walker.fx, walker.fy);
        walker.nx = nx;
        walker.ny = ny;
        walker.lateral = lateral;
        walker.low = -room - lateral;
        walker.high = room - lateral;
        walker.id = (j * 2 + dir) * 256 + corridor.index;
        walker.corridor = corridor.index;
        walker.dir = dir;
        walker.along = walked;
        walker.length = corridor.length;
        walker.speed = speed;
        const stride = walked / s.stride + unit(mixHash(own + 4));
        walker.cycle = stride - Math.floor(stride);
        walker.moving = 1;
        walker.sitting = 0;
        walker.look = mixHash(own + 5);
        count++;
      }
    }
  }
  return count;
}

/** Écart d'angle le plus court de `from` à `to` (radians, de -π à π). */
function angleDelta(from: number, to: number): number {
  const d = (to - from) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
}

/** Où en est un passant de son horaire, à l'heure demandée (écrit par `timeline`). */
interface Progress {
  /** Chemin fait sur son tracé (m). */
  walked: number;
  /** Minutes passées devant la vitrine où il est arrêté, et la durée de cet arrêt (-1: il marche). */
  paused: number;
  pauseLength: number;
  /** Minutes passées à attendre le tram au bout (-1: il n'attend pas). */
  waiting: number;
  /** Place de l'arrêt d'avant et de l'arrêt suivant sur son tracé (m), pour freiner et repartir. */
  lastStop: number;
  nextStop: number;
}

const PROGRESS: Progress = {
  walked: 0,
  paused: -1,
  pauseLength: 0,
  waiting: -1,
  lastStop: 0,
  nextStop: 0,
};

/**
 * L'horaire d'un passant: marche à `v` m par minute de jeu depuis `start`, arrêts aux vitrines
 * qui lui plaisent (décalés de `shift` m le long de la façade), puis sortie au bout (faux), ou
 * attente du passage suivant s'il y a un arrêt.
 */
function timeline(
  lanes: LaneCorridor,
  dir: number,
  own: number,
  browse: number,
  v: number,
  start: number,
  elapsed: number,
  total: number,
  scale: number,
  shift: number,
  out: Progress,
): boolean {
  let budget = v * elapsed;
  out.paused = -1;
  out.waiting = -1;
  out.lastStop = -Infinity;
  out.nextStop = Infinity;
  const windows = lanes.windowAt.length;
  for (let w = 0; w < windows; w++) {
    const index = dir === 0 ? w : windows - 1 - w;
    if (unit(mixHash(own + 16 + index)) >= browse) continue;
    const canonical = (lanes.windowAt[index] ?? 0) * scale;
    // Devant la même vitrine, chacun son pas de façade (`shift`): on ne se tient pas l'un dans l'autre.
    const p = Math.min(total, Math.max(0, (dir === 0 ? canonical : total - canonical) + shift));
    const lo = lanes.windowMin[index] ?? 0;
    const minutes = lo + unit(mixHash(own + 40 + index)) * ((lanes.windowMax[index] ?? lo) - lo);
    if (budget <= p) {
      out.nextStop = p;
      break;
    }
    if (budget < p + v * minutes) {
      out.walked = p;
      out.paused = (budget - p) / v;
      out.pauseLength = minutes;
      return true;
    }
    budget -= v * minutes;
    out.lastStop = p;
  }
  if (budget < total) {
    out.walked = budget;
    return true;
  }
  const endStop = lanes.stops[dir === 0 ? 1 : 0];
  if (endStop === null) return false;
  const since = (budget - total) / v;
  // Arrivé à l'arrêt `since` minutes plus tôt: il attend le passage suivant, puis il monte.
  const arrived = start + elapsed - since;
  // À une vraie rame, c'est `boardsAt` qui dit quand il part vers la portière.
  if (endStop.passages === null && start + elapsed >= nextService(endStop, arrived)) return false;
  out.walked = total;
  out.waiting = since;
  return true;
}

/** L'attente la plus longue à cet arrêt (minutes de jeu), montée ou descente comprise. */
function waitOf(stop: LaneStop, patience: number): number {
  return stop.passages === null ? stop.every : patience * 2;
}

/** Minutes que ce passant passera en tout devant les vitrines de son trajet (comme `timeline`). */
function pausesOf(lanes: LaneCorridor, own: number, browse: number): number {
  let sum = 0;
  for (let index = 0; index < lanes.windowAt.length; index++) {
    if (unit(mixHash(own + 16 + index)) >= browse) continue;
    const lo = lanes.windowMin[index] ?? 0;
    sum += lo + unit(mixHash(own + 40 + index)) * ((lanes.windowMax[index] ?? lo) - lo);
  }
  return sum;
}

/** Un trajet vers une portière, réécrit à chaque passant. */
const BOARDING: Boarding = { at: 0, door: { x: 0, y: 0 }, walk: 0 };

/**
 * Les passants d'un couloir à trottoirs (`trottoirs.ts`) présents à `time` dans `rect`, écrits
 * dans `out` à partir de `first`; rend le nouveau compte. Départ calé sur le passage du tram pour
 * qui en descend, allure de son type, file dans son trottoir.
 */
function laneWalkers(
  plan: CrowdPlan,
  corridor: CrowdCorridor,
  lanes: LaneCorridor,
  time: number,
  rect: CrowdRect,
  out: CrowdWalker[],
  first: number,
  limit: number,
  clock: CrowdClock,
): number {
  const game = clock.gameAt(time);
  const s = plan.settings;
  const walk = s.walk;
  const spm = plan.secondsPerMinute;
  const jitter = s.departureJitter;
  const h = corridor.headway;
  const { xs, ys } = corridor;
  const progress = PROGRESS;
  // Le tracé d'une file est plus long que l'axe d'au plus deux biais par coin.
  const bound = corridor.length + (xs.length - 1) * (4 * lanes.maxOut + 2 * walk.ramp);
  let count = first;
  for (let dir = 0; dir < 2; dir++) {
    if ((corridor.flows & (dir + 1)) === 0) continue;
    const startStop = lanes.stops[dir === 0 ? 0 : 1];
    const endStop = lanes.stops[dir === 0 ? 1 : 0];
    const longest =
      bound / (lanes.minSpeed * spm) +
      lanes.maxPause +
      (endStop === null ? 0 : waitOf(endStop, walk.tram.patience)) +
      (startStop === null ? 0 : waitOf(startStop, walk.tram.patience) + startStop.spread);
    const stream = combine(corridor.salt, dir + 1);
    const phase = unit(combine(stream, 0x51ed));
    // Descendu d'un tram: il part à l'heure du jeu. Les autres, à la leur.
    const leaves = startStop?.passages ?? null;
    const now = leaves === null ? time : game;
    const from = Math.floor((now - longest - clock.slack) / h - phase - jitter);
    const to = Math.floor(now / h - phase + jitter);
    for (let j = from; j <= to; j++) {
      const own = combine(stream, j);
      const natural = (j + phase + jitter * (2 * unit(own) - 1)) * h;
      if (natural > now) continue;
      // La densité se lit à l'heure où il se décide: il part ou pas, il ne s'efface pas en route.
      if (
        unit(mixHash(own + 2)) >=
        densityAt(corridor.keys, leaves === null ? clock.gameAt(natural) : natural)
      )
        continue;
      // Descendu d'un tram: il part au passage, un peu après les autres. Les écarts suivent son
      // numéro de départ (suite de Weyl): deux voisins de départ ne sortent jamais ensemble.
      let start =
        startStop === null || leaves !== null
          ? natural
          : nextService(startStop, natural) + startStop.spread * weyl(j, phase);
      if (start > time) continue;
      const pick = unit(mixHash(own + 6));
      let kind = 0;
      while (kind < lanes.kindCum.length - 1 && pick >= (lanes.kindCum[kind] ?? 1)) kind++;
      const slow = lanes.kindMin[kind] ?? s.speed.min;
      const speed = slow + unit(mixHash(own + 1)) * ((lanes.kindMax[kind] ?? slow) - slow);
      const v = speed * spm;
      // Son trottoir et sa file: il tient sa droite dans le trottoir qu'il a pris. Sa place dans
      // la file suit son numéro de départ: deux départs voisins ne marchent pas dans les pas
      // l'un de l'autre.
      const mine = (mixHash(own + 3) & 1) === 0 ? 1 : -1;
      const u = 0.1 + 0.8 * weyl(j, phase + 0.5);
      // Sa place à chaque bout (arrêt, hall, bord), selon son numéro de départ.
      let vertices = buildLane(
        lanes,
        xs,
        ys,
        mine,
        u,
        dir,
        walk.ramp,
        walk.doorstep,
        spotOf(lanes.ends[0], j),
        spotOf(lanes.ends[1], j),
      );
      const base = lanes.vc[vertices - 1] ?? 0;
      const browse = lanes.kindBrowse[kind] ?? 0;
      const scale = base / corridor.length;
      // Vraie rame à l'arrivée du couloir ou à son départ: le tracé va jusqu'à une portière.
      let total = base;
      let boardsAt = Infinity;
      if (leaves !== null && startStop !== null) {
        const from = dir === 0 ? 0 : vertices - 1;
        const [px, py] = [lanes.vx[from] ?? 0, lanes.vy[from] ?? 0];
        const share = weyl(j, phase);
        const patience = walk.tram.patience;
        if (
          !boardingAfter(
            leaves,
            'alights',
            natural,
            px,
            py,
            v,
            startStop.spread,
            share,
            patience,
            BOARDING,
          )
        )
          continue;
        if (BOARDING.at > game) continue;
        start = clock.shownAt(BOARDING.at);
        const { door } = BOARDING;
        vertices = addDoor(lanes, vertices, dir === 0 ? 'from' : 'to', door.x, door.y);
        total = lanes.vc[vertices - 1] ?? 0;
      }
      const arrives = endStop?.passages ?? null;
      if (arrives !== null) {
        const to = dir === 0 ? vertices - 1 : 0;
        const [px, py] = [lanes.vx[to] ?? 0, lanes.vy[to] ?? 0];
        const arrived = start + total / v + pausesOf(lanes, own, browse);
        const { patience, boardSpread } = walk.tram;
        // Il vient ou pas selon l'heure prévue; arrivé, il prend le premier tram de l'heure du jeu.
        const there = clock.gameAt(arrived);
        let comes = false;
        for (let k = arrived <= time && there < arrived ? 0 : 1; k < 2 && !comes; k++)
          comes = boardingAfter(
            arrives,
            'boards',
            k === 0 ? there : arrived,
            px,
            py,
            v,
            boardSpread,
            weyl(j, phase),
            patience,
            BOARDING,
          );
        if (!comes) continue;
        boardsAt = BOARDING.at;
        if (game >= boardsAt + BOARDING.walk / v) continue;
        const { door } = BOARDING;
        vertices = addDoor(lanes, vertices, dir === 0 ? 'to' : 'from', door.x, door.y);
      }
      const drawn = lanes.vc[vertices - 1] ?? 0;
      // Sa place devant une vitrine suit son numéro de départ (`windowSlots` places de façade).
      const slots = walk.windowSlots;
      const slot = (((j + corridor.index) % slots) + slots) % slots;
      const shift = (slot - (slots - 1) / 2) * walk.windowGap;
      const boarding = game >= boardsAt;
      if (boarding) {
        progress.walked = total + v * (game - boardsAt);
        progress.paused = -1;
        progress.waiting = -1;
        progress.lastStop = total;
        progress.nextStop = Infinity;
      } else if (
        !timeline(lanes, dir, own, browse, v, start, time - start, total, scale, shift, progress)
      )
        continue;
      if (count >= limit) return count;
      const walker = (out[count] ??= freshWalker());
      const walked = progress.walked;
      // Place sur son tracé (dans le sens du premier nœud au dernier), et le morceau où il est.
      const at = dir === 0 ? walked : drawn - walked;
      let k = 0;
      while (k < vertices - 2 && (lanes.vc[k + 1] ?? 0) <= at) k++;
      const ax = lanes.vx[k] ?? 0;
      const ay = lanes.vy[k] ?? 0;
      const piece = Math.max(1e-6, (lanes.vc[k + 1] ?? 0) - (lanes.vc[k] ?? 0));
      const tx = ((lanes.vx[k + 1] ?? 0) - ax) / piece;
      const ty = ((lanes.vy[k + 1] ?? 0) - ay) / piece;
      const into = Math.min(piece, Math.max(0, at - (lanes.vc[k] ?? 0)));
      const x = ax + tx * into;
      const y = ay + ty * into;
      if (x < rect.minX || x > rect.maxX || y < rect.minY || y > rect.maxY) continue;
      // Le regard tourne d'un morceau à l'autre de part et d'autre du sommet.
      let fx = tx;
      let fy = ty;
      if (k > 0) {
        const prev = Math.max(1e-6, (lanes.vc[k] ?? 0) - (lanes.vc[k - 1] ?? 0));
        const window = Math.min(walk.yawBlend, piece / 2, prev / 2);
        if (into < window) {
          const mix = smooth(0.5 + into / (2 * window));
          fx = (((lanes.vx[k] ?? 0) - (lanes.vx[k - 1] ?? 0)) / prev) * (1 - mix) + tx * mix;
          fy = (((lanes.vy[k] ?? 0) - (lanes.vy[k - 1] ?? 0)) / prev) * (1 - mix) + ty * mix;
        }
      }
      if (k + 2 < vertices) {
        const next = Math.max(1e-6, (lanes.vc[k + 2] ?? 0) - (lanes.vc[k + 1] ?? 0));
        const window = Math.min(walk.yawBlend, piece / 2, next / 2);
        const before = piece - into;
        if (before < window) {
          const mix = smooth(0.5 - before / (2 * window));
          fx = fx * (1 - mix) + (((lanes.vx[k + 2] ?? 0) - (lanes.vx[k + 1] ?? 0)) / next) * mix;
          fy = fy * (1 - mix) + (((lanes.vy[k + 2] ?? 0) - (lanes.vy[k + 1] ?? 0)) / next) * mix;
        }
      }
      const norm = Math.hypot(fx, fy) || 1;
      fx /= norm;
      fy /= norm;
      // Normale du morceau (vers la droite du premier sens), comme celle de l'axe en mode simple.
      const nx = -ty;
      const ny = tx;
      if (dir === 1) {
        fx = -fx;
        fy = -fy;
      }
      const segment = lanes.vs[k] ?? 0;
      const sigma = sideAt(lanes, segment, mine);
      let yaw = Math.atan2(fx, fy);
      if (progress.paused >= 0) {
        // Devant la vitrine: tourné vers la façade de son trottoir, le temps de regarder.
        const facade = Math.atan2(sigma * nx, sigma * ny);
        const turn =
          smooth(progress.paused / walk.turn) *
          smooth((progress.pauseLength - progress.paused) / walk.turn);
        yaw += angleDelta(yaw, facade) * turn;
      } else if (progress.waiting >= 0) {
        yaw +=
          (unit(mixHash(own + 9)) - 0.5) * 2 * walk.waitYaw * smooth(progress.waiting / walk.turn);
      }
      const sx = xs[segment] ?? 0;
      const sy = ys[segment] ?? 0;
      const lateral = (x - sx) * (lanes.nx[segment] ?? 0) + (y - sy) * (lanes.ny[segment] ?? 0);
      const [low, high] = laneBounds(lanes, segment, sigma);
      walker.x = x;
      walker.y = y;
      walker.fx = fx;
      walker.fy = fy;
      walker.yaw = yaw;
      walker.nx = nx;
      walker.ny = ny;
      walker.lateral = lateral;
      // Jeu laissé au pas de côté: rester dans la bande de son trottoir.
      // Dans un biais (changement de file), il garde au moins `walk.room` de chaque côté: le bord
      // de chaussée et l'écart au mur couvrent ce pas.
      walker.low = Math.min(-walk.room, low - lateral);
      walker.high = Math.max(walk.room, high - lateral);
      // Près de la portière, plus de pas de côté: la caisse est là.
      const toDoor = boarding ? drawn - walked : leaves === null ? Infinity : walked;
      const loose = Math.max(0, (toDoor - walk.tram.doorRoom) / 2);
      walker.low = Math.max(-loose, walker.low);
      walker.high = Math.min(loose, walker.high);
      walker.id = (j * 2 + dir) * 256 + corridor.index;
      walker.corridor = corridor.index;
      walker.dir = dir;
      walker.along = walked;
      walker.length = drawn;
      walker.speed = speed;
      const stride = walked / s.stride + unit(mixHash(own + 4));
      walker.cycle = stride - Math.floor(stride);
      if (progress.paused >= 0 || progress.waiting >= 0) walker.moving = 0;
      else {
        // Il freine avant une vitrine ou l'arrêt, et reprend son pas après.
        let gap = Math.min(walked - progress.lastStop, progress.nextStop - walked);
        if (endStop !== null && !boarding) gap = Math.min(gap, total - walked);
        walker.moving = 0.25 + 0.75 * smooth(gap / walk.easeSteps);
      }
      walker.sitting = 0;
      walker.look = mixHash(own + 5);
      count++;
    }
  }
  return count;
}
