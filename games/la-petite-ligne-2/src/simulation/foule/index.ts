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
import { CROWD, type CrowdSettings } from './reglages';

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

function combine(a: number, b: number): number {
  return mixHash((a ^ Math.imul(b | 0, 0x9e3779b1)) + 0x6d2b79f5);
}

/** Part de 0 à 1 (1 exclu) tirée d'un hachage. */
function unit(h: number): number {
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
): CrowdPlan | null {
  const crowd = place.crowd;
  if (crowd === null) return null;
  const nodes = place.map.graph?.nodes ?? {};
  const secondsPerMinute = secondsPerHour / 60;
  const meanSpeed = (settings.speed.min + settings.speed.max) / 2;
  const placeSalt = combine(seed, textHash(place.def.id));
  const corridors: CrowdCorridor[] = [];
  // Ordre des identifiants: le numéro d'un couloir est le même sur les deux machines.
  for (const id of Object.keys(crowd.corridors).sort()) {
    const def = crowd.corridors[id];
    const keys = def === undefined ? undefined : crowd.zones[def.zone]?.keys;
    if (def === undefined || keys === undefined) continue;
    const points = def.nodes.map((node) => nodes[node]);
    if (points.some((point) => point === undefined)) continue;
    const n = points.length;
    const xs = new Float64Array(n);
    const ys = new Float64Array(n);
    const cum = new Float64Array(n);
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    points.forEach((point, i) => {
      if (point === undefined) return;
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
      headway: length / (meanSpeed * secondsPerMinute) / def.capacity,
      salt: combine(placeSalt, textHash(id)),
      minX: minX - halfWidth,
      minY: minY - halfWidth,
      maxX: maxX + halfWidth,
      maxY: maxY + halfWidth,
    });
  }
  return { place: place.def.id, seed, cap: crowd.cap, secondsPerMinute, corridors, settings };
}

function smooth(t: number): number {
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

function freshWalker(): CrowdWalker {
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

/** Comme `crowdAt`, l'heure en minutes depuis le début de la partie (continue à minuit). */
export function crowdAtTime(
  plan: CrowdPlan,
  time: number,
  rect: CrowdRect,
  out: CrowdWalker[],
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
        if (unit(mixHash(own + 2)) >= densityAt(corridor.keys, start)) continue;
        if (count >= plan.cap) return count;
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
        walker.look = mixHash(own + 5);
        count++;
      }
    }
  }
  return count;
}
