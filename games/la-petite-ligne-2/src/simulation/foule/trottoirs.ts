/**
 * Couloirs à trottoirs de la foule (ADR 0026): ce que `index.ts` fait pour un couloir qui déclare
 * une chaussée, des vitrines, des arrêts, des types de passants ou un seul trottoir. Toujours une
 * fonction pure de l'heure et de la graine: rien ne s'intègre d'une image à l'autre.
 *
 * Chaque passant suit sa propre ligne, parallèle à l'axe du couloir: un trottoir (le sien, tiré
 * au départ), une file dans ce trottoir (il tient sa droite), et un tracé qui tourne aux coins sur
 * cette ligne, sans repasser en arrière ni couper le coin d'un immeuble. Où la chaussée commence
 * ou finit (une place qui devient une rue), il change de file en biais. Un bout posé sur une porte
 * resserre la file sur la porte: on entre et on sort par elle. Le tracé se calcule pour chaque
 * passant dans des tableaux préparés: aucune allocation.
 */
import type { CrowdCorridorDef, CrowdDef } from '../../donnees/schemas/foule';
import type { MapDef } from '../../donnees/schemas/lieu';
import type { CrowdSettings } from './reglages';

/** Arrêt à un bout: passages toutes les `every` minutes de jeu depuis `phase`. */
export interface LaneStop {
  readonly every: number;
  readonly phase: number;
  readonly spread: number;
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
  /** Bande où l'on marche, en distance à l'axe (m), par tronçon: du bord de chaussée au mur. */
  readonly inner: Float64Array;
  readonly outer: Float64Array;
  /** 0: les deux trottoirs; 1: celui de droite (côté normale); -1: celui de gauche. */
  readonly sides: number;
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
  /** Distance la plus grande d'une file à l'axe (m). */
  readonly maxOut: number;
  /** Tracé du passant en cours (sommets, longueurs cumulées, tronçon de chaque morceau). */
  readonly vx: Float64Array;
  readonly vy: Float64Array;
  readonly vc: Float64Array;
  readonly vs: Int32Array;
}

/** Le couloir a-t-il besoin du mode à trottoirs ? Sinon, `index.ts` garde son tracé simple. */
export function wantsLanes(def: CrowdCorridorDef): boolean {
  return (
    def.roadway !== undefined ||
    def.windows !== undefined ||
    def.stops !== undefined ||
    def.kinds !== undefined ||
    def.sides !== undefined
  );
}

/** Valeur d'un champ donné pour tout le couloir ou par tronçon (`roadway`, `sidewalk`). */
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

/**
 * Prépare un couloir à trottoirs. `xs`, `ys`, `cum`: ses nœuds et leurs longueurs cumulées sur
 * l'axe (déjà calculés par `prepareCrowd`).
 */
export function prepareLanes(
  def: CrowdCorridorDef,
  crowd: CrowdDef,
  map: MapDef,
  xs: Float64Array,
  ys: Float64Array,
  cum: Float64Array,
  settings: CrowdSettings,
): LaneCorridor {
  const n = xs.length;
  const segments = n - 1;
  const walk = settings.walk;
  const dx = new Float64Array(segments);
  const dy = new Float64Array(segments);
  const nx = new Float64Array(segments);
  const ny = new Float64Array(segments);
  const len = new Float64Array(segments);
  const inner = new Float64Array(segments);
  const outer = new Float64Array(segments);
  const half = def.width / 2;
  let maxOut = 0;
  for (let i = 0; i < segments; i++) {
    const ex = (xs[i + 1] ?? 0) - (xs[i] ?? 0);
    const ey = (ys[i + 1] ?? 0) - (ys[i] ?? 0);
    const l = Math.hypot(ex, ey) || 1;
    dx[i] = ex / l;
    dy[i] = ey / l;
    nx[i] = -ey / l;
    ny[i] = ex / l;
    len[i] = l;
    const road = perSegment(def.roadway, i, 0);
    const sidewalk = perSegment(def.sidewalk, i, walk.sidewalk);
    const wall = half - settings.lane.edge;
    if (road > 0) {
      // Le long d'une chaussée, le trottoir fait la bande (la largeur du couloir vaut pour les places).
      inner[i] = road / 2 + walk.curb;
      outer[i] = Math.max(inner[i] ?? 0, road / 2 + sidewalk - walk.wall);
    } else {
      inner[i] = Math.min(wall, settings.lane.inner);
      outer[i] = Math.max(inner[i] ?? 0, wall);
    }
    maxOut = Math.max(maxOut, outer[i] ?? 0);
  }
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
  // Vitrines: leur place sur l'axe, rangées du premier nœud au dernier.
  const length = cum[n - 1] ?? 0;
  const windows = (def.windows ?? [])
    .map((w) => {
      const index = def.nodes.indexOf(w.node);
      const at = Math.min(length, Math.max(0, (cum[index] ?? 0) + (w.offset ?? 0)));
      return { at, min: w.minutes[0], max: w.minutes[1] };
    })
    .sort((a, b) => a.at - b.at);
  const stopAt = (end: 'from' | 'to'): LaneStop | null => {
    const stop = def.stops?.find((s) => s.end === end);
    return stop === undefined
      ? null
      : { every: stop.every, phase: stop.phase ?? 0, spread: stop.spread ?? 0 };
  };
  const vertices = 2 * n + 4;
  return {
    segments,
    dx,
    dy,
    nx,
    ny,
    len,
    inner,
    outer,
    sides: def.sides === 'right' ? 1 : def.sides === 'left' ? -1 : 0,
    doorStart: nearDoor(map, xs[0] ?? 0, ys[0] ?? 0, walk.doorReach),
    doorEnd: nearDoor(map, xs[n - 1] ?? 0, ys[n - 1] ?? 0, walk.doorReach),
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
    maxOut,
    vx: new Float64Array(vertices),
    vy: new Float64Array(vertices),
    vc: new Float64Array(vertices),
    vs: new Int32Array(vertices),
  };
}

/** Distance (m) de la file d'un passant à l'axe sur le tronçon `i`, signée (côté normale: +). */
function laneOffset(lanes: LaneCorridor, i: number, sigma: number, q: number): number {
  if ((i === 0 && lanes.doorStart !== null) || (i === lanes.segments - 1 && lanes.doorEnd !== null))
    return 0;
  const a = lanes.inner[i] ?? 0;
  const b = lanes.outer[i] ?? 0;
  return sigma * (a + (b - a) * q);
}

/**
 * Le tracé d'un passant (file `sigma`, `q`) dans les tableaux du couloir; rend son nombre de
 * sommets. Aux coins, la file tourne à l'intersection des deux lignes parallèles; là où la file
 * change de distance à l'axe (ou si le coin est trop serré), elle passe en biais.
 */
export function buildLane(
  lanes: LaneCorridor,
  xs: Float64Array,
  ys: Float64Array,
  sigma: number,
  q: number,
  ramp: number,
  doorstep: number,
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
  let l1 = laneOffset(lanes, 0, sigma, q);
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
    const l2 = laneOffset(lanes, j, sigma, q);
    const cross = d1x * d2y - d1y * d2x;
    let joined = false;
    if (Math.abs(cross) > 0.2) {
      // Intersection des deux lignes de la file: p + n1 l1 + d1 t = p + n2 l2 + d2 s.
      const wx = n2x * l2 - n1x * l1;
      const wy = n2y * l2 - n1y * l1;
      const t = (wx * d2y - wy * d2x) / cross;
      const s = (wx * d1y - wy * d1x) / cross;
      if (Math.abs(t) <= 0.45 * len1 && Math.abs(s) <= 0.45 * len2) {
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
  return k;
}

/** Prochain passage à un arrêt, à `time` ou après (minutes de jeu). */
export function nextService(stop: LaneStop, time: number): number {
  return stop.phase + Math.ceil((time - stop.phase) / stop.every - 1e-9) * stop.every;
}
