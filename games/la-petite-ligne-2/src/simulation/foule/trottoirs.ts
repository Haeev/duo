/**
 * Couloirs à trottoirs de la foule (ADR 0026): ce que `index.ts` fait pour un couloir posé sur une
 * carte dessinée (chaussée, murs, meubles) ou qui déclare une chaussée, des vitrines, des arrêts,
 * des types de passants ou un seul trottoir. Toujours une fonction pure de l'heure et de la
 * graine: rien ne s'intègre d'une image à l'autre.
 *
 * Le trottoir de chaque côté de chaque tronçon se lit de la carte (`carte.ts`): la bordure est où
 * la chaussée finit, le bord extérieur est la façade, la chaussée suivante ou le ballast; un
 * arbre ou un banc qui en prend une bande la laisse de côté (on garde la plus large bande libre).
 * Sur une place (pas de chaussée sous l'axe), la largeur déclarée du couloir borne la bande; sur
 * une traversée (chaussée de part et d'autre, loin), on reste près de l'axe, sur le passage.
 *
 * Chaque passant suit sa propre ligne, parallèle à l'axe: un trottoir (le sien), une file dans ce
 * trottoir (il tient sa droite), et un tracé qui tourne aux coins sur cette ligne. Où la bande
 * change, il change de file en biais. Un bout posé sur une porte resserre la file sur la porte.
 * Au bout d'un arrêt, il gagne sa place d'attente, donnée par son numéro de départ. Le tracé se
 * calcule pour chaque passant dans des tableaux préparés: aucune allocation.
 */
import { drain, type Steps } from '../../donnees/etapes';
import type { CrowdCorridorDef, CrowdDef } from '../../donnees/schemas/foule';
import type { MapDef } from '../../donnees/schemas/lieu';
import { GROUND, GROUND_STEP, groundAt, railGap, type CrowdGround } from './carte';
import type { PassagesOf, StopPassage } from './passages';
import type { CrowdSettings } from './reglages';

/** Arrêt à un bout: passages toutes les `every` minutes de jeu depuis `phase`. */
export interface LaneStop {
  readonly every: number;
  readonly phase: number;
  readonly spread: number;
  /** Les vrais passages d'un tram, s'il y en a un: ils remplacent le rythme. */
  readonly passages: readonly StopPassage[] | null;
}

/**
 * Un bout de couloir qui n'est pas une porte: les places (x, y alternés) où l'on attend, d'où
 * l'on part et où l'on finit, prises par numéro de départ; vide: le bout lui-même. Plusieurs
 * couloirs qui partagent un bout se partagent ses places (`share` couloirs, celui-ci au rang
 * `rank`): personne ne finit sur la place d'un autre.
 */
export interface LaneEnd {
  readonly spots: Float64Array;
  rank: number;
  share: number;
}

/** La place que prend le départ `j` à ce bout (-1: le bout lui-même). */
export function spotOf(end: LaneEnd, j: number): number {
  const count = end.spots.length / 2;
  const per = Math.floor(count / Math.max(1, end.share));
  if (per < 1) return -1;
  return (((j % per) + per) % per) * end.share + end.rank;
}

/** Ce qu'un couloir à trottoirs prépare une fois par lieu (tableaux réutilisés ensuite). */
export interface LaneCorridor {
  readonly segments: number;
  /** Direction unité, normale (vers la droite du premier sens) et longueur de chaque tronçon. */
  readonly dx: Float64Array;
  readonly dy: Float64Array;
  readonly nx: Float64Array;
  readonly ny: Float64Array;
  readonly len: Float64Array;
  /**
   * Bande où l'on marche, en distance à l'axe (m), par tronçon, du côté de la normale (`P`) et de
   * l'autre (`N`): du bord intérieur au bord extérieur.
   */
  readonly innerP: Float64Array;
  readonly outerP: Float64Array;
  readonly innerN: Float64Array;
  readonly outerN: Float64Array;
  /** Tronçons sans bande libre d'un côté (le contrôle les nomme): 1 côté normale, 2 l'autre. */
  readonly closed: Uint8Array;
  /** Tronçons qui traversent la chaussée sur un passage piéton (1), où l'on passe les rails du tram. */
  readonly crossing: Uint8Array;
  /**
   * Trottoir de chaque tronçon: 0 les deux (chacun le sien), 1 celui de droite (côté normale),
   * -1 celui de gauche.
   */
  readonly sideOf: Int8Array;
  /** Porte où entre le premier bout et le dernier (le tracé y commence ou y finit), sinon `null`. */
  readonly doorStart: LaneDoor | null;
  readonly doorEnd: LaneDoor | null;
  /** Types de passants: parts cumulées (0 à 1), allure (m/s) et goût des vitrines. */
  readonly kindCum: Float64Array;
  readonly kindMin: Float64Array;
  readonly kindMax: Float64Array;
  readonly kindBrowse: Float64Array;
  readonly minSpeed: number;
  readonly meanSpeed: number;
  /** Vitrines: distance sur l'axe depuis le premier nœud (croissante), durées (minutes de jeu). */
  readonly windowAt: Float64Array;
  readonly windowMin: Float64Array;
  readonly windowMax: Float64Array;
  /** Somme des plus longs arrêts aux vitrines (minutes de jeu). */
  readonly maxPause: number;
  /** Arrêt au premier nœud [0] et au dernier [1]. */
  readonly stops: readonly [LaneStop | null, LaneStop | null];
  /** Places du premier bout [0] et du dernier [1]. */
  readonly ends: readonly [LaneEnd, LaneEnd];
  /** Distance la plus grande d'une file à l'axe (m). */
  readonly maxOut: number;
  /** Tracé du passant en cours (sommets, longueurs cumulées, tronçon de chaque morceau). */
  readonly vx: Float64Array;
  readonly vy: Float64Array;
  readonly vc: Float64Array;
  readonly vs: Int32Array;
}

/**
 * Le couloir a-t-il besoin du mode à trottoirs ? Oui s'il déclare l'un de ses champs, ou si la
 * carte a un terrain dessiné (ses trottoirs se lisent alors de la carte). Sinon, `index.ts` garde
 * son tracé simple, un sens par côté.
 */
export function wantsLanes(def: CrowdCorridorDef, ground: CrowdGround | null = null): boolean {
  return (
    ground?.terrain === true ||
    def.roadway !== undefined ||
    def.windows !== undefined ||
    def.stops !== undefined ||
    def.kinds !== undefined ||
    def.sides !== undefined
  );
}

/** Valeur d'un champ donné pour tout le couloir ou par tronçon déclaré (`roadway`, `sidewalk`). */
export function perSegment(
  value: number | readonly number[] | undefined,
  segment: number,
  fallback: number,
): number {
  if (value === undefined) return fallback;
  if (typeof value === 'number') return value;
  return value[segment] ?? value[value.length - 1] ?? fallback;
}

/** Une porte où entre un bout de couloir: son seuil et la normale qui sort du bâtiment (0 si inconnue). */
export interface LaneDoor {
  readonly x: number;
  readonly y: number;
  readonly ox: number;
  readonly oy: number;
}

/**
 * La porte la plus proche de (x, y) à moins de `reach` m: d'abord les portes des bâtiments du plan
 * (le bord de leur emprise donne le sens de la sortie), sinon les portes d'intérieur.
 */
function nearDoor(map: MapDef, x: number, y: number, reach: number): LaneDoor | null {
  let best: LaneDoor | null = null;
  let gap = reach;
  for (const id in map.buildings ?? {}) {
    const building = map.buildings?.[id];
    const door = building?.door;
    if (building === undefined || door === undefined || door === null) continue;
    const d = Math.hypot(door.x - x, door.y - y);
    if (d > gap) continue;
    const r = building.rect;
    // Le bord de l'emprise où la porte est posée: on sort perpendiculairement à lui.
    const edges = [
      { e: Math.abs(door.y - r.y), ox: 0, oy: -1 },
      { e: Math.abs(door.y - (r.y + r.h)), ox: 0, oy: 1 },
      { e: Math.abs(door.x - r.x), ox: -1, oy: 0 },
      { e: Math.abs(door.x - (r.x + r.w)), ox: 1, oy: 0 },
    ].sort((a, b) => a.e - b.e);
    const edge = edges[0];
    gap = d;
    best = { x: door.x, y: door.y, ox: edge?.ox ?? 0, oy: edge?.oy ?? 0 };
  }
  if (best !== null) return best;
  for (const id in map.doors ?? {}) {
    const door = map.doors?.[id];
    if (door === undefined) continue;
    const d = Math.hypot(door.x - x, door.y - y);
    if (d > gap) continue;
    gap = d;
    best = { x: door.x, y: door.y, ox: 0, oy: 0 };
  }
  return best;
}

/** Ce qui arrête une bande: son bord, et l'écart à garder. */
type Edge = 'curb' | 'axis' | 'solid' | 'wall' | 'road' | 'limit';

function margin(edge: Edge, settings: CrowdSettings, street: boolean): number {
  const walk = settings.walk;
  switch (edge) {
    case 'curb':
    case 'road':
      return walk.curb;
    case 'axis':
      return settings.lane.inner;
    case 'solid':
      return walk.solidMargin;
    case 'wall':
      return walk.wall;
    case 'limit':
      return street ? walk.wall : 0;
  }
}

/** Le bit gênant au point (x, y) pour qui marche le long: mur, meuble, ballast, rail trop près. */
function hardAt(
  ground: CrowdGround,
  x: number,
  y: number,
  settings: CrowdSettings,
  crossing: boolean,
): number {
  const bits = groundAt(ground, x, y);
  if ((bits & (GROUND.wall | GROUND.ballast)) !== 0) return GROUND.wall;
  if ((bits & GROUND.solid) !== 0) return GROUND.solid;
  if (railGap(ground, x, y, true) < settings.walk.railClearance) return GROUND.ballast;
  // Les rails du tram se longent à distance; sur un passage piéton, on les traverse.
  if (!crossing && railGap(ground, x, y, false) < settings.walk.streetRail) return GROUND.ballast;
  return 0;
}

/** Part de l'axe d'un tronçon posée sur la chaussée (sondée tous les 0,5 m). */
function onRoad(
  ground: CrowdGround,
  ax: number,
  ay: number,
  tx: number,
  ty: number,
  len: number,
): number {
  let on = 0;
  let all = 0;
  for (let s = 0; s <= len; s += 0.5) {
    all++;
    if ((groundAt(ground, ax + tx * s, ay + ty * s) & GROUND.road) !== 0) on++;
  }
  return all === 0 ? 0 : on / all;
}

/** Les sondes le long d'un tronçon: leur nombre et la distance de la k-ième au premier nœud. */
function probes(
  len: number,
  settings: CrowdSettings,
): { count: number; at: (k: number) => number } {
  const skip = Math.min(settings.walk.band.skip, len / 2);
  const span = len - 2 * skip;
  const count = span <= 0.5 ? 1 : Math.floor(span / 0.5) + 1;
  return { count, at: (k) => (count === 1 ? len / 2 : skip + (span * k) / (count - 1)) };
}

/**
 * La bordure d'un côté d'un tronçon (m depuis l'axe): où la chaussée finit, médiane des sondes;
 * 0 si l'axe n'est pas sur une chaussée (une place), `Infinity` si la chaussée court au-delà de
 * `kerbMax` (une rue qui débouche de ce côté, ou une traversée).
 */
export function mapKerb(
  ground: CrowdGround,
  ax: number,
  ay: number,
  tx: number,
  ty: number,
  len: number,
  side: number,
  settings: CrowdSettings,
): number {
  const band = settings.walk.band;
  const nx = -ty * side;
  const ny = tx * side;
  const { count, at } = probes(len, settings);
  const kerbs: number[] = [];
  for (let k = 0; k < count; k++) {
    const s = at(k);
    const px = ax + tx * s;
    const py = ay + ty * s;
    if ((groundAt(ground, px, py) & GROUND.road) === 0) {
      kerbs.push(0);
      continue;
    }
    let kerb = Infinity;
    const road = (d: number): boolean =>
      (groundAt(ground, px + nx * d, py + ny * d) & GROUND.road) !== 0;
    for (let d = GROUND_STEP; d <= band.kerbMax; d += GROUND_STEP)
      if (!road(d)) {
        // Le bord exact de la chaussée, entre les deux dernières sondes.
        let lo = d - GROUND_STEP;
        let hi = d;
        for (let k = 0; k < 10; k++) {
          const mid = (lo + hi) / 2;
          if (road(mid)) lo = mid;
          else hi = mid;
        }
        kerb = hi;
        break;
      }
    kerbs.push(kerb);
  }
  kerbs.sort((a, b) => a - b);
  return kerbs[Math.floor(kerbs.length / 2)] ?? 0;
}

/**
 * La bande libre d'un côté d'un tronçon, lue de la carte: `[inner, outer]` en distance à l'axe,
 * `null` si aucune bande assez large (le contrôle le nomme). `kerb`: sa bordure (`mapKerb`);
 * `half`: demi-largeur déclarée du couloir (elle borne la bande sur une place); `sidewalk`:
 * largeur imposée par le fichier.
 */
export function mapBand(
  ground: CrowdGround,
  ax: number,
  ay: number,
  tx: number,
  ty: number,
  len: number,
  side: number,
  kerb: number,
  half: number,
  sidewalk: number | undefined,
  settings: CrowdSettings,
): readonly [number, number] | null {
  const band = settings.walk.band;
  const nx = -ty * side;
  const ny = tx * side;
  const { count, at } = probes(len, settings);
  const skip = Math.min(band.skip, len / 2);
  // Une traversée (la chaussée court au loin de part et d'autre): on passe sur le passage, près
  // de l'axe, la chaussée n'y est pas un bord.
  const crossing = kerb === Infinity;
  const street = !crossing && kerb > 0;
  const start = street ? kerb : 0;
  const limit = street
    ? kerb + (sidewalk ?? band.sidewalkMax)
    : crossing
      ? Math.min(half - settings.lane.edge, band.crossHalf)
      : half - settings.lane.edge;
  let best: readonly [number, number] | null = null;
  let runStart = start;
  let startEdge: Edge = street ? 'curb' : 'axis';
  const close = (end: number, edge: Edge): void => {
    const inner = runStart + margin(startEdge, settings, street);
    const outer = end - margin(edge, settings, street);
    if (outer - inner < band.minWidth) return;
    if (best === null || outer - inner > best[1] - best[0] + 1e-9) best = [inner, outer];
  };
  let d = start;
  let stopped = false;
  for (; d < limit - 1e-9; d += GROUND_STEP) {
    const c = d + GROUND_STEP / 2;
    let walls = 0;
    let roads = 0;
    let hard = 0;
    for (let k = 0; k < count; k++) {
      const s = at(k);
      const px = ax + tx * s + nx * c;
      const py = ay + ty * s + ny * c;
      const bits = groundAt(ground, px, py);
      // Juste après la bordure, la médiane peut laisser un peu de chaussée: ce n'est pas un bord.
      if ((bits & GROUND.road) !== 0 && !crossing && !(street && c < kerb + 0.5)) roads++;
      const h = hardAt(ground, px, py, settings, crossing);
      if (h === GROUND.wall) walls++;
      if (h !== 0) hard = hard === GROUND.wall ? hard : h;
    }
    // Les meubles se cherchent aussi aux deux bouts (un banc ou une fontaine près d'un nœud).
    for (let s = 0; hard === 0 && s <= len; s += 0.5) {
      if (s > skip && s < len - skip) continue;
      const bits = groundAt(ground, ax + tx * s + nx * c, ay + ty * s + ny * c);
      if ((bits & GROUND.solid) !== 0) hard = GROUND.solid;
    }
    // Un mur, le ballast ou une autre chaussée sur la plupart du tronçon: le bord extérieur.
    if (walls * 2 > count || roads * 2 > count) {
      close(d, walls >= roads ? 'wall' : 'road');
      stopped = true;
      break;
    }
    // Un arbre, un banc, un coin de mur, un rail: la bande s'interrompt, une autre commence après.
    if (hard !== 0) {
      close(d, hard === GROUND.wall ? 'solid' : 'solid');
      runStart = d + GROUND_STEP;
      startEdge = 'solid';
    }
  }
  if (!stopped) close(Math.max(runStart, limit), 'limit');
  return best;
}

/**
 * Les bandes d'un couloir, tronçon par tronçon et côté par côté, écrites dans `lanes`: d'après le
 * fichier s'il impose une chaussée (`roadway`), sinon d'après la carte si elle a un terrain, sinon
 * la largeur déclarée (une place d'essai).
 */
function* fillBands(
  def: CrowdCorridorDef,
  ground: CrowdGround | null,
  legOf: readonly number[],
  edgeKinds: readonly (string | null)[],
  xs: Float64Array,
  ys: Float64Array,
  lanes: Pick<
    LaneCorridor,
    'dx' | 'dy' | 'len' | 'innerP' | 'outerP' | 'innerN' | 'outerN' | 'closed' | 'crossing'
  >,
  settings: CrowdSettings,
): Steps<void> {
  const walk = settings.walk;
  const half = def.width / 2;
  const wall = half - settings.lane.edge;
  const segments = lanes.len.length;
  // Côtés d'un tronçon qui longent le débouché d'une rue (1 côté normale, 2 l'autre).
  const mouths = new Uint8Array(segments);
  for (let i = 0; i < segments; i++) {
    yield;
    const leg = legOf[i] ?? i;
    const sidewalkOverride =
      def.sidewalk === undefined ? undefined : perSegment(def.sidewalk, leg, walk.sidewalk);
    let p: readonly [number, number] | null;
    let n: readonly [number, number] | null;
    if (def.roadway !== undefined || ground?.terrain !== true) {
      // La chaussée imposée par le fichier (ou une carte sans terrain): même bande des deux côtés.
      const road = perSegment(def.roadway, leg, 0);
      const sidewalk = sidewalkOverride ?? walk.sidewalk;
      const inner = road > 0 ? road / 2 + walk.curb : Math.min(wall, settings.lane.inner);
      const outer =
        road > 0 ? Math.max(inner, road / 2 + sidewalk - walk.wall) : Math.max(inner, wall);
      p = [inner, outer];
      n = [inner, outer];
    } else {
      const ax = xs[i] ?? 0;
      const ay = ys[i] ?? 0;
      const tx = lanes.dx[i] ?? 0;
      const ty = lanes.dy[i] ?? 0;
      const l = lanes.len[i] ?? 0;
      let kp = mapKerb(ground, ax, ay, tx, ty, l, 1, settings);
      let kn = mapKerb(ground, ax, ay, tx, ty, l, -1, settings);
      // Une arête piétonne du plan qui passe sur la chaussée: la traversée, sur son passage.
      const kind = edgeKinds[i] ?? null;
      if (kind !== null && kind !== 'route' && onRoad(ground, ax, ay, tx, ty, l) >= 0.3) {
        kp = Infinity;
        kn = Infinity;
        lanes.crossing[i] = 1;
      }
      // Une rue qui débouche d'un côté: la bordure d'en face vaut pour lui (on longe le débouché).
      if (kp === Infinity && kn !== Infinity) {
        kp = kn;
        mouths[i] = 1;
      } else if (kn === Infinity && kp !== Infinity) {
        kn = kp;
        mouths[i] = 2;
      }
      p = mapBand(ground, ax, ay, tx, ty, l, 1, kp, half, sidewalkOverride, settings);
      n = mapBand(ground, ax, ay, tx, ty, l, -1, kn, half, sidewalkOverride, settings);
      // Le long d'un débouché, la file passe à la même distance de l'axe que le trottoir d'en face.
      if (mouths[i] === 1 && p === null) p = n;
      if (mouths[i] === 2 && n === null) n = p;
    }
    const fallback = settings.lane.inner;
    lanes.innerP[i] = p?.[0] ?? fallback;
    lanes.outerP[i] = p?.[1] ?? fallback;
    lanes.innerN[i] = n?.[0] ?? fallback;
    lanes.outerN[i] = n?.[1] ?? fallback;
    lanes.closed[i] = (p === null ? 1 : 0) | (n === null ? 2 : 0);
  }
  // Le long d'un débouché, la file garde la bande du trottoir d'avant (ou d'après): on traverse
  // la rue qui débouche dans le prolongement de son trottoir.
  for (const [bit, inner, outer] of [
    [1, lanes.innerP, lanes.outerP],
    [2, lanes.innerN, lanes.outerN],
  ] as const)
    for (let i = 0; i < segments; i++) {
      if (((lanes.closed[i] ?? 0) & bit) === 0 || ((mouths[i] ?? 0) & bit) === 0) continue;
      // Le plus proche tronçon ouvert de ce côté; à égale distance, celui qui va dans le même
      // sens (la même rue).
      let from = -1;
      for (let d = 1; d < segments && from < 0; d++) {
        let best = -Infinity;
        for (const k of [i - d, i + d]) {
          if (k < 0 || k >= segments || ((lanes.closed[k] ?? 0) & bit) !== 0) continue;
          const dot =
            (lanes.dx[i] ?? 0) * (lanes.dx[k] ?? 0) + (lanes.dy[i] ?? 0) * (lanes.dy[k] ?? 0);
          if (dot > best) {
            best = dot;
            from = k;
          }
        }
      }
      if (from < 0) continue;
      inner[i] = inner[from] ?? 0;
      outer[i] = outer[from] ?? 0;
      lanes.closed[i] = (lanes.closed[i] ?? 0) & ~bit;
    }
}

/**
 * Places d'attente au bout (x, y) d'un couloir: sur une grille autour du nœud, hors de la chaussée,
 * des murs, des meubles et à l'écart de tout rail, jointes au nœud en ligne droite libre, rangées
 * de la plus proche à la plus lointaine.
 */
function* waitingSpots(
  ground: CrowdGround | null,
  x: number,
  y: number,
  nx: number,
  ny: number,
  out: number,
  settings: CrowdSettings,
): Steps<Float64Array> {
  if (ground?.terrain !== true) return new Float64Array(0);
  const q = settings.walk.queue;
  const body = 0.35;
  // Seuls les rails à portée d'une place ou d'une file comptent: des milliers de points à contrôler.
  const far = Math.max(q.radius, out) + settings.walk.railClearance;
  const near = {
    ...ground,
    rails: ground.rails.filter((r) => railGap({ ...ground, rails: [r] }, x, y, r.railway) <= far),
  };
  const free = (px: number, py: number): boolean => {
    for (const [ox, oy] of [
      [0, 0],
      [body, 0],
      [-body, 0],
      [0, body],
      [0, -body],
    ] as const) {
      const bits = groundAt(ground, px + ox, py + oy);
      if ((bits & (GROUND.road | GROUND.wall | GROUND.solid | GROUND.ballast)) !== 0) return false;
    }
    return (
      railGap(near, px, py, true) >= settings.walk.railClearance &&
      railGap(near, px, py, false) >= settings.walk.railClearance
    );
  };
  // Joint au nœud en ligne droite, le corps compris (on n'enjambe pas un banc pour s'asseoir).
  const line = (x: number, y: number, px: number, py: number): boolean => {
    const d = Math.hypot(px - x, py - y);
    const steps = Math.max(1, Math.ceil(d / GROUND_STEP));
    const ox = d === 0 ? 0 : (-(py - y) / d) * body;
    const oy = d === 0 ? 0 : ((px - x) / d) * body;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      for (const side of [-1, 0, 1]) {
        const bits = groundAt(ground, x + (px - x) * t + ox * side, y + (py - y) * t + oy * side);
        if ((bits & (GROUND.wall | GROUND.solid | GROUND.ballast)) !== 0) return false;
      }
      // Ni rail du tram ni voie ferrée à passer pour gagner sa place.
      const cx = x + (px - x) * t;
      const cy = y + (py - y) * t;
      if (
        railGap(near, cx, cy, false) < settings.walk.streetRail ||
        railGap(near, cx, cy, true) < settings.walk.railClearance
      )
        return false;
    }
    return true;
  };
  // Jointe en ligne droite libre depuis le nœud et depuis chaque file qui y arrive (de `-out` à
  // `out` le long de la normale du dernier tronçon).
  const reach = (px: number, py: number): boolean => {
    for (const f of [-1, -0.5, 0, 0.5, 1])
      if (!line(x + nx * out * f, y + ny * out * f, px, py)) return false;
    return true;
  };
  const found: { x: number; y: number; d: number }[] = [];
  const cells = Math.ceil(q.radius / q.gap);
  for (let j = -cells; j <= cells; j++) {
    yield;
    for (let i = -cells; i <= cells; i++) {
      const px = x + i * q.gap;
      const py = y + j * q.gap;
      const d = Math.hypot(px - x, py - y);
      if (d > q.radius || !free(px, py) || !reach(px, py)) continue;
      found.push({ x: px, y: py, d });
    }
  }
  found.sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);
  const kept = found.slice(0, q.count);
  const spots = new Float64Array(kept.length * 2);
  kept.forEach((spot, k) => {
    spots[2 * k] = spot.x;
    spots[2 * k + 1] = spot.y;
  });
  return spots;
}

/**
 * Prépare un couloir à trottoirs. `xs`, `ys`, `cum`: ses nœuds et leurs longueurs cumulées sur
 * l'axe (déjà calculés par `prepareCrowd`); `legOf`: le tronçon déclaré de chacun de ses tronçons,
 * `edgeKinds`: la sorte de l'arête du graphe sous chacun.
 */
export function prepareLanes(
  def: CrowdCorridorDef,
  crowd: CrowdDef,
  map: MapDef,
  ground: CrowdGround | null,
  legOf: readonly number[],
  edgeKinds: readonly (string | null)[],
  xs: Float64Array,
  ys: Float64Array,
  cum: Float64Array,
  settings: CrowdSettings,
  passages?: PassagesOf,
): LaneCorridor {
  return drain(
    laneSteps(def, crowd, map, ground, legOf, edgeKinds, xs, ys, cum, settings, passages),
  );
}

/** La même préparation, qui cède la main en route (contrôle d'un lieu qui arrive, ADR 0029). */
export function* laneSteps(
  def: CrowdCorridorDef,
  crowd: CrowdDef,
  map: MapDef,
  ground: CrowdGround | null,
  legOf: readonly number[],
  edgeKinds: readonly (string | null)[],
  xs: Float64Array,
  ys: Float64Array,
  cum: Float64Array,
  settings: CrowdSettings,
  passages?: PassagesOf,
): Steps<LaneCorridor> {
  const n = xs.length;
  const segments = n - 1;
  const walk = settings.walk;
  const dx = new Float64Array(segments);
  const dy = new Float64Array(segments);
  const nx = new Float64Array(segments);
  const ny = new Float64Array(segments);
  const len = new Float64Array(segments);
  for (let i = 0; i < segments; i++) {
    const ex = (xs[i + 1] ?? 0) - (xs[i] ?? 0);
    const ey = (ys[i + 1] ?? 0) - (ys[i] ?? 0);
    const l = Math.hypot(ex, ey) || 1;
    dx[i] = ex / l;
    dy[i] = ey / l;
    nx[i] = -ey / l;
    ny[i] = ex / l;
    len[i] = l;
  }
  const bands = {
    dx,
    dy,
    len,
    innerP: new Float64Array(segments),
    outerP: new Float64Array(segments),
    innerN: new Float64Array(segments),
    outerN: new Float64Array(segments),
    closed: new Uint8Array(segments),
    crossing: new Uint8Array(segments),
  };
  yield* fillBands(def, ground, legOf, edgeKinds, xs, ys, bands, settings);
  let maxOut = 0;
  for (let i = 0; i < segments; i++)
    maxOut = Math.max(maxOut, bands.outerP[i] ?? 0, bands.outerN[i] ?? 0);
  // Types de passants: ceux du couloir, sinon tous ceux du fichier, sinon l'allure des réglages.
  const ids = def.kinds ?? Object.keys(crowd.kinds ?? {}).sort();
  const kinds = ids.flatMap((id) => {
    const kind = crowd.kinds?.[id];
    return kind === undefined || kind.share <= 0 ? [] : [kind];
  });
  const count = Math.max(1, kinds.length);
  const kindCum = new Float64Array(count);
  const kindMin = new Float64Array(count);
  const kindMax = new Float64Array(count);
  const kindBrowse = new Float64Array(count);
  let minSpeed = Infinity;
  let meanSpeed = 0;
  if (kinds.length === 0) {
    kindCum[0] = 1;
    kindMin[0] = settings.speed.min;
    kindMax[0] = settings.speed.max;
    kindBrowse[0] = walk.browse;
    minSpeed = settings.speed.min;
    meanSpeed = (settings.speed.min + settings.speed.max) / 2;
  } else {
    const total = kinds.reduce((sum, kind) => sum + kind.share, 0);
    let acc = 0;
    kinds.forEach((kind, i) => {
      acc += kind.share / total;
      kindCum[i] = i === kinds.length - 1 ? 1 : acc;
      kindMin[i] = kind.speed[0];
      kindMax[i] = kind.speed[1];
      kindBrowse[i] = kind.browse;
      minSpeed = Math.min(minSpeed, kind.speed[0]);
      meanSpeed += ((kind.speed[0] + kind.speed[1]) / 2) * (kind.share / total);
    });
  }
  // Vitrines: leur place sur l'axe (au nœud déclaré, plus le décalage), du premier nœud au dernier.
  const length = cum[n - 1] ?? 0;
  const windows = (def.windows ?? [])
    .map((w) => {
      const index = nodeIndex(def, legOf, w.node);
      const at = Math.min(length, Math.max(0, (cum[index] ?? 0) + (w.offset ?? 0)));
      return { at, min: w.minutes[0], max: w.minutes[1] };
    })
    .sort((a, b) => a.at - b.at);
  const stopAt = (end: 'from' | 'to'): LaneStop | null => {
    const stop = def.stops?.find((s) => s.end === end);
    if (stop === undefined) return null;
    const { tram } = stop;
    const real = tram === undefined ? undefined : passages?.(tram.stop, tram.line);
    return {
      every: stop.every,
      phase: stop.phase ?? 0,
      spread: stop.spread ?? 0,
      passages: real === undefined || real.length === 0 ? null : real,
    };
  };
  const doorStart = nearDoor(map, xs[0] ?? 0, ys[0] ?? 0, walk.doorReach);
  const doorEnd = nearDoor(map, xs[n - 1] ?? 0, ys[n - 1] ?? 0, walk.doorReach);
  // Un bout sans porte (arrêt, hall, bord de carte) étale ceux qui y finissent ou en partent.
  function* endAt(k: number, door: LaneDoor | null): Steps<LaneEnd> {
    const segment = k === 0 ? 0 : segments - 1;
    const out = Math.max(bands.outerP[segment] ?? 0, bands.outerN[segment] ?? 0);
    return {
      spots:
        door === null
          ? yield* waitingSpots(
              ground,
              xs[k] ?? 0,
              ys[k] ?? 0,
              nx[segment] ?? 0,
              ny[segment] ?? 0,
              out,
              settings,
            )
          : new Float64Array(0),
      rank: 0,
      share: 1,
    };
  }
  const ends = [yield* endAt(0, doorStart), yield* endAt(n - 1, doorEnd)] as const;
  const vertices = 2 * n + 6;
  return {
    segments,
    dx,
    dy,
    nx,
    ny,
    len,
    innerP: bands.innerP,
    outerP: bands.outerP,
    innerN: bands.innerN,
    outerN: bands.outerN,
    closed: bands.closed,
    crossing: bands.crossing,
    sideOf: Int8Array.from(legOf, (leg) => {
      const side = typeof def.sides === 'string' ? def.sides : def.sides?.[leg];
      return side === 'right' ? 1 : side === 'left' ? -1 : 0;
    }),
    doorStart,
    doorEnd,
    kindCum,
    kindMin,
    kindMax,
    kindBrowse,
    minSpeed,
    meanSpeed,
    windowAt: Float64Array.from(windows.map((w) => w.at)),
    windowMin: Float64Array.from(windows.map((w) => w.min)),
    windowMax: Float64Array.from(windows.map((w) => w.max)),
    maxPause: windows.reduce((sum, w) => sum + w.max, 0),
    stops: [stopAt('from'), stopAt('to')],
    ends: [ends[0], ends[1]],
    maxOut,
    vx: new Float64Array(vertices),
    vy: new Float64Array(vertices),
    vc: new Float64Array(vertices),
    vs: new Int32Array(vertices),
  };
}

/** Rang, sur le couloir déplié, d'un nœud déclaré (le premier tronçon déplié de son tronçon déclaré). */
function nodeIndex(def: CrowdCorridorDef, legOf: readonly number[], node: string): number {
  const declared = def.nodes.indexOf(node);
  if (declared <= 0) return 0;
  const k = legOf.indexOf(declared);
  return k < 0 ? legOf.length : k;
}

/** Trottoir du passant (`own`: celui qu'il a tiré) sur le tronçon `i`: 1 côté normale, -1 l'autre. */
export function sideAt(lanes: LaneCorridor, i: number, own: number): number {
  const side = lanes.sideOf[i] ?? 0;
  return side === 0 ? own : side;
}

/**
 * Distance (m) de la file d'un passant à l'axe sur le tronçon `i`, signée (côté normale: +).
 * `own`: son trottoir tiré, `u` (0 à 1): sa place dans sa moitié de trottoir, `dir`: son sens (il
 * tient sa droite).
 */
function laneOffset(lanes: LaneCorridor, i: number, own: number, u: number, dir: number): number {
  if ((i === 0 && lanes.doorStart !== null) || (i === lanes.segments - 1 && lanes.doorEnd !== null))
    return 0;
  const sigma = sideAt(lanes, i, own);
  const q = ((dir === 0) === sigma > 0 ? 0.5 : 0) + u * 0.5;
  const a = (sigma > 0 ? lanes.innerP[i] : lanes.innerN[i]) ?? 0;
  const b = (sigma > 0 ? lanes.outerP[i] : lanes.outerN[i]) ?? 0;
  return sigma * (a + (b - a) * q);
}

/** Bande (bords signés, le plus petit d'abord) de la file `sigma` sur le tronçon `i`. */
export function laneBounds(lanes: LaneCorridor, i: number, sigma: number): [number, number] {
  const a = (sigma > 0 ? lanes.innerP[i] : lanes.innerN[i]) ?? 0;
  const b = (sigma > 0 ? lanes.outerP[i] : lanes.outerN[i]) ?? 0;
  return sigma > 0 ? [a, b] : [-b, -a];
}

/**
 * Le tracé d'un passant (trottoir tiré `own`, place `u` dans sa moitié, sens `dir`) dans les
 * tableaux du couloir; rend son nombre de sommets. Aux coins, la file tourne à l'intersection des deux lignes parallèles; là où la file
 * change de distance à l'axe (ou si le coin est trop serré), elle passe en biais. `startSpot` et
 * `endSpot`: place au premier bout ou au dernier (indice dans `ends`, -1 si aucune).
 */
export function buildLane(
  lanes: LaneCorridor,
  xs: Float64Array,
  ys: Float64Array,
  own: number,
  u: number,
  dir: number,
  ramp: number,
  doorstep: number,
  startSpot = -1,
  endSpot = -1,
): number {
  const { vx, vy, vc, vs, dx, dy, nx, ny, len } = lanes;
  let k = 0;
  const push = (x: number, y: number, segment: number): void => {
    vx[k] = x;
    vy[k] = y;
    vs[k] = segment;
    vc[k] = k === 0 ? 0 : (vc[k - 1] ?? 0) + Math.hypot(x - (vx[k - 1] ?? 0), y - (vy[k - 1] ?? 0));
    k++;
  };
  const first = lanes.ends[0].spots;
  if (startSpot >= 0 && 2 * startSpot + 1 < first.length)
    push(first[2 * startSpot] ?? 0, first[2 * startSpot + 1] ?? 0, 0);
  let l1 = laneOffset(lanes, 0, own, u, dir);
  // Un bout sur une porte: le tracé sort de la porte même (et y rentre), pas du trottoir devant.
  const start = lanes.doorStart;
  if (start !== null) {
    // On sort de la porte droit devant soi, puis on rejoint sa file.
    push(start.x, start.y, 0);
    if (start.ox !== 0 || start.oy !== 0)
      push(start.x + start.ox * doorstep, start.y + start.oy * doorstep, 0);
  } else push((xs[0] ?? 0) + (nx[0] ?? 0) * l1, (ys[0] ?? 0) + (ny[0] ?? 0) * l1, 0);
  for (let j = 1; j < lanes.segments; j++) {
    const px = xs[j] ?? 0;
    const py = ys[j] ?? 0;
    const d1x = dx[j - 1] ?? 0;
    const d1y = dy[j - 1] ?? 0;
    const d2x = dx[j] ?? 0;
    const d2y = dy[j] ?? 0;
    const n1x = nx[j - 1] ?? 0;
    const n1y = ny[j - 1] ?? 0;
    const n2x = nx[j] ?? 0;
    const n2y = ny[j] ?? 0;
    const len1 = len[j - 1] ?? 0;
    const len2 = len[j] ?? 0;
    const l2 = laneOffset(lanes, j, own, u, dir);
    const cross = d1x * d2y - d1y * d2x;
    let joined = false;
    if (Math.abs(cross) > 1e-3) {
      // Intersection des deux lignes de la file: p + n1 l1 + d1 t = p + n2 l2 + d2 s.
      const wx = n2x * l2 - n1x * l1;
      const wy = n2y * l2 - n1y * l1;
      const t = (wx * d2y - wy * d2x) / cross;
      const s = (wx * d1y - wy * d1x) / cross;
      // Un coin franc tourne au croisement des deux files; un angle trop ouvert (le croisement
      // part au loin) ou un tronçon trop court passe en biais.
      const far = 2 * Math.max(Math.abs(l1), Math.abs(l2)) + 1;
      if (Math.abs(t) <= Math.min(0.9 * len1, far) && Math.abs(s) <= Math.min(0.9 * len2, far)) {
        push(px + n1x * l1 + d1x * t, py + n1y * l1 + d1y * t, j);
        joined = true;
      }
    } else if (Math.abs(l2 - l1) < 1e-6 && d1x * d2x + d1y * d2y > 0) {
      // Tout droit, même file: rien à joindre.
      joined = true;
    }
    if (!joined) {
      const r = Math.min(Math.max(ramp, Math.abs(l2 - l1) * 1.2), 0.45 * Math.min(len1, len2));
      push(px + n1x * l1 - d1x * r, py + n1y * l1 - d1y * r, j);
      push(px + n2x * l2 + d2x * r, py + n2y * l2 + d2y * r, j);
    }
    l1 = l2;
  }
  const last = lanes.segments - 1;
  const n = xs.length - 1;
  const end = lanes.doorEnd;
  if (end !== null) {
    if (end.ox !== 0 || end.oy !== 0)
      push(end.x + end.ox * doorstep, end.y + end.oy * doorstep, last);
    push(end.x, end.y, last);
  } else push((xs[n] ?? 0) + (nx[last] ?? 0) * l1, (ys[n] ?? 0) + (ny[last] ?? 0) * l1, last);
  const final = lanes.ends[1].spots;
  if (endSpot >= 0 && 2 * endSpot + 1 < final.length)
    push(final[2 * endSpot] ?? 0, final[2 * endSpot + 1] ?? 0, last);
  return k;
}

/** Ajoute au tracé la portière d'un tram, avant son début ou après sa fin; rend le nouveau compte. */
export function addDoor(
  lanes: LaneCorridor,
  vertices: number,
  end: 'from' | 'to',
  x: number,
  y: number,
): number {
  const { vx, vy, vc, vs } = lanes;
  if (end === 'to') {
    const last = vertices - 1;
    vx[vertices] = x;
    vy[vertices] = y;
    vs[vertices] = vs[last] ?? 0;
    vc[vertices] = (vc[last] ?? 0) + Math.hypot(x - (vx[last] ?? 0), y - (vy[last] ?? 0));
    return vertices + 1;
  }
  const d = Math.hypot(x - (vx[0] ?? 0), y - (vy[0] ?? 0));
  for (let k = vertices; k > 0; k--) {
    vx[k] = vx[k - 1] ?? 0;
    vy[k] = vy[k - 1] ?? 0;
    vs[k] = vs[k - 1] ?? 0;
    vc[k] = (vc[k - 1] ?? 0) + d;
  }
  vx[0] = x;
  vy[0] = y;
  vc[0] = 0;
  return vertices + 1;
}

/** Prochain passage à un arrêt, à `time` ou après (minutes de jeu). */
export function nextService(stop: LaneStop, time: number): number {
  return stop.phase + Math.ceil((time - stop.phase) / stop.every - 1e-9) * stop.every;
}
