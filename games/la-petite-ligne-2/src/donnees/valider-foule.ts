/**
 * Contrôles de la foule d'un lieu (`foule.json`) contre sa carte: ce que le schéma seul ne voit
 * pas. Les nœuds des couloirs existent dans le graphe du plan (et s'y relient), chaque couloir a
 * sa zone de densité, aucun axe de couloir ne frôle une porte du dehors, sauf le bout qui y entre
 * (ADR 0026, décision 5: une file de passants devant un seuil le boucherait), et les files
 * qu'on y marche, tracées comme les passants les tracent, ne passent ni dans un mur, ni dans un
 * meuble solide, ni sur une voie ferrée, ni le long d'une voie de tram hors d'un passage piéton.
 */
import {
  corridorPath,
  groundSteps,
  GROUND,
  groundAt,
  railGap,
  type CrowdBox,
  type CrowdGround,
} from '../simulation/foule/carte';
import { CROWD } from '../simulation/foule/reglages';
import { buildLane, laneSteps, wantsLanes } from '../simulation/foule/trottoirs';
import { drain, type Steps } from './etapes';
import type { CrowdDef } from './schemas/foule';
import type { MapDef } from './schemas/lieu';

/** Distance minimale (m) entre l'axe d'un couloir et une porte qu'il ne dessert pas (ADR 0026). */
export const CROWD_DOOR_CLEARANCE = 1.0;
/** Écart (m) entre un trottoir et l'axe d'une voie ferrée (réglages de la foule). */
export const CROWD_RAIL_CLEARANCE = CROWD.walk.railClearance;
/** Un point de file à moins de cette distance (m) d'une porte est son seuil: il y entre. */
const THRESHOLD = 1.5;

function segmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const span = dx * dx + dy * dy;
  const t = span === 0 ? 0 : Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / span));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

/**
 * Les fautes de `crowd` posée sur `map`, chacune préfixée de `path`. `solids`: les emprises des
 * meubles solides de la carte (`crowdSolids`), que les files contournent.
 */
export function crowdProblems(
  path: string,
  map: MapDef,
  crowd: CrowdDef,
  solids: readonly CrowdBox[] = [],
): string[] {
  return drain(crowdChecks(path, map, crowd, solids));
}

/** Les mêmes contrôles, qui cèdent la main entre deux files (le plus long du chargement d'un lieu). */
export function* crowdChecks(
  path: string,
  map: MapDef,
  crowd: CrowdDef,
  solids: readonly CrowdBox[],
): Steps<string[]> {
  const problems: string[] = [];
  const doors = Object.entries(map.doors ?? {});
  const ground = map.terrain === undefined ? null : yield* groundSteps(map, solids);
  yield;
  for (const [id, corridor] of Object.entries(crowd.corridors)) {
    const at = `${path}, corridors.${id}`;
    if (!(corridor.zone in crowd.zones))
      problems.push(`${at}: zone « ${corridor.zone} » absente de zones`);
    const { path: route, faults } = corridorPath(map.graph, corridor.nodes);
    for (const fault of faults) problems.push(`${at}: ${fault}`);
    if (route === null) continue;
    const placed = route.points;
    let length = 0;
    for (let i = 1; i < placed.length; i++) {
      const a = placed[i - 1];
      const b = placed[i];
      if (a !== undefined && b !== undefined) length += Math.hypot(b.x - a.x, b.y - a.y);
    }
    if (length < 1) problems.push(`${at}: couloir de moins d'un mètre`);
    const first = placed[0];
    const last = placed[placed.length - 1];
    if (first === undefined || last === undefined) continue;
    for (const [door, spot] of doors) {
      // Le bout posé sur cette porte la dessert: c'est sa raison d'être.
      const reach = CROWD_DOOR_CLEARANCE;
      if (
        Math.hypot(spot.x - first.x, spot.y - first.y) <= reach ||
        Math.hypot(spot.x - last.x, spot.y - last.y) <= reach
      )
        continue;
      for (let i = 1; i < placed.length; i++) {
        const a = placed[i - 1];
        const b = placed[i];
        if (a === undefined || b === undefined) continue;
        if (segmentDistance(spot.x, spot.y, a.x, a.y, b.x, b.y) < CROWD_DOOR_CLEARANCE) {
          problems.push(
            `${at}: passe à moins de ${String(CROWD_DOOR_CLEARANCE)} m de la porte « ${door} »`,
          );
          break;
        }
      }
    }
    problems.push(...(yield* laneProblems(at, map, ground, crowd, corridor, route)));
    yield;
  }
  return problems;
}

/**
 * Ce qui ne va pas au point (x, y) d'une file, ou `null`. `crossing`: le point est sur une
 * traversée du plan (arête piétonne posée sur la chaussée), où l'on passe les rails du tram.
 */
function fault(
  ground: CrowdGround | null,
  map: MapDef,
  x: number,
  y: number,
  crossing: boolean,
): string | null {
  const where = `en (${x.toFixed(1)}; ${y.toFixed(1)})`;
  if (ground === null) {
    for (const r of map.blocked)
      if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)
        return `trottoir dans un mur ${where}`;
    for (const rail of map.rails ?? []) {
      if (rail.tunnel === true) continue;
      for (let i = 1; i < rail.points.length; i++) {
        const a = rail.points[i - 1];
        const b = rail.points[i];
        if (a === undefined || b === undefined) continue;
        if (segmentDistance(x, y, a[0], a[1], b[0], b[1]) < CROWD_RAIL_CLEARANCE)
          return `trottoir sur une voie ferrée ${where}`;
      }
    }
    return null;
  }
  // Le corps du passant (0,25 m de rayon) hors des murs et des meubles solides.
  for (const [ox, oy] of [
    [0, 0],
    [0.25, 0],
    [-0.25, 0],
    [0, 0.25],
    [0, -0.25],
  ] as const) {
    const bits = groundAt(ground, x + ox, y + oy);
    if ((bits & GROUND.wall) !== 0) return `trottoir dans un mur ${where}`;
    if ((bits & GROUND.solid) !== 0) return `trottoir dans un meuble solide ${where}`;
  }
  if (railGap(ground, x, y, true) < CROWD_RAIL_CLEARANCE)
    return `trottoir sur une voie ferrée ${where}`;
  // Une voie de tram noyée dans la chaussée se traverse, sur un passage piéton seulement.
  if (
    !crossing &&
    railGap(ground, x, y, false) < CROWD.walk.streetRail &&
    (groundAt(ground, x, y) & GROUND.road) !== 0
  )
    return `traverse la voie du tram hors d'un passage piéton ${where}`;
  return null;
}

/**
 * Contrôles d'un couloir à trottoirs: chaque champ cite ce qui existe, chaque côté pris a une
 * bande libre sur chaque tronçon, et les files elles-mêmes (bords et milieu de chaque trottoir,
 * tracées comme les passants les tracent, coins, biais et places d'attente compris) sont sondées
 * tous les 0,5 m: ni mur, ni meuble, ni voie ferrée, ni voie de tram longée.
 */
function* laneProblems(
  at: string,
  map: MapDef,
  ground: CrowdGround | null,
  crowd: CrowdDef,
  corridor: CrowdDef['corridors'][string],
  route: NonNullable<ReturnType<typeof corridorPath>['path']>,
): Steps<string[]> {
  const problems: string[] = [];
  const legs = corridor.nodes.length - 1;
  for (const [name, value] of [
    ['roadway', corridor.roadway],
    ['sidewalk', corridor.sidewalk],
    ['sides', corridor.sides],
  ] as const)
    if (Array.isArray(value) && value.length !== legs)
      problems.push(
        `${at}: ${name} a ${String(value.length)} valeurs pour ${String(legs)} tronçons`,
      );
  for (const kind of corridor.kinds ?? [])
    if (crowd.kinds?.[kind] === undefined)
      problems.push(`${at}: type de passant « ${kind} » absent de kinds`);
  for (const w of corridor.windows ?? [])
    if (!corridor.nodes.includes(w.node))
      problems.push(`${at}: vitrine sur « ${w.node} », qui n'est pas un nœud du couloir`);
  // Les couloirs simples (un sens par côté, carte sans terrain) gardent leur contrôle: les portes.
  if (!wantsLanes(corridor, ground) || problems.length > 0) return problems;
  const n = route.points.length;
  const xs = Float64Array.from(route.points.map((p) => p.x));
  const ys = Float64Array.from(route.points.map((p) => p.y));
  const cum = new Float64Array(n);
  for (let i = 1; i < n; i++)
    cum[i] =
      (cum[i - 1] ?? 0) +
      Math.hypot((xs[i] ?? 0) - (xs[i - 1] ?? 0), (ys[i] ?? 0) - (ys[i - 1] ?? 0));
  const lanes = yield* laneSteps(
    corridor,
    crowd,
    map,
    ground,
    route.legOf,
    route.kinds,
    xs,
    ys,
    cum,
    CROWD,
  );
  yield;
  const name = (i: number): string =>
    `tronçon ${route.nodes[i] ?? ''} - ${route.nodes[i + 1] ?? ''}`;
  const both = lanes.sideOf.some((side) => side === 0);
  // Un tronçon qui passe une voie ferrée (posée sur son ballast): jamais, passage ou pas.
  if (ground !== null)
    for (let i = 0; i < lanes.segments; i++) {
      const ax = xs[i] ?? 0;
      const ay = ys[i] ?? 0;
      const bx = xs[i + 1] ?? 0;
      const by = ys[i + 1] ?? 0;
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.25));
      for (let s = 0; s <= steps; s++)
        if (
          railGap(ground, ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps, true) < 0.5
        ) {
          problems.push(`${at}: ${name(i)}, traverse une voie ferrée`);
          break;
        }
    }
  let closed = false;
  for (let i = 0; i < lanes.segments; i++) {
    // Le tronçon d'une porte se marche sur l'axe, jusqu'au seuil: pas de trottoir à y chercher.
    if (
      (i === 0 && lanes.doorStart !== null) ||
      (i === lanes.segments - 1 && lanes.doorEnd !== null)
    )
      continue;
    const side = lanes.sideOf[i] ?? 0;
    for (const sigma of side === 0 ? [1, -1] : [side])
      if (((lanes.closed[i] ?? 0) & (sigma > 0 ? 1 : 2)) !== 0) {
        closed = true;
        problems.push(
          `${at}: ${name(i)}, aucun trottoir libre ${sigma > 0 ? 'à droite' : 'à gauche'} (en allant de « ${route.nodes[i] ?? ''} » vers « ${route.nodes[i + 1] ?? ''} »)`,
        );
      }
  }
  if (closed) return problems;
  const doors = [
    ...Object.values(map.doors ?? {}),
    ...Object.values(map.buildings ?? {}).flatMap((b) => (b.door === null ? [] : [b.door])),
  ];
  const atDoor = (x: number, y: number): boolean =>
    doors.some((d) => Math.hypot(d.x - x, d.y - y) < THRESHOLD);
  const reported = new Set<number>();
  const spots = [
    Math.max(1, lanes.ends[0].spots.length / 2),
    Math.max(1, lanes.ends[1].spots.length / 2),
  ];
  const tries = Math.max(3, spots[0] ?? 1, spots[1] ?? 1);
  const starts = lanes.ends[0].spots.length > 0;
  const ends = lanes.ends[1].spots.length > 0;
  // Chaque trottoir tiré, chaque sens, les deux bords et le milieu de chaque moitié en entier;
  // puis, pour chaque place des bouts, le morceau qui la rejoint.
  for (const own of both ? [1, -1] : [1])
    for (let t = 0; t < 2 * tries; t++) {
      yield;
      const dir = t % 2;
      const k3 = Math.floor(t / 2);
      const full = k3 < 3;
      const u = full ? k3 / 2 : (k3 * 0.618) % 1;
      const count = buildLane(
        lanes,
        xs,
        ys,
        own,
        u,
        dir,
        CROWD.walk.ramp,
        CROWD.walk.doorstep,
        lanes.ends[0].spots.length === 0 ? -1 : k3 % (spots[0] ?? 1),
        lanes.ends[1].spots.length === 0 ? -1 : k3 % (spots[1] ?? 1),
      );
      for (let k = 1; k < count; k++) {
        if (!full && !(k === 1 && starts) && !(k === count - 1 && ends)) continue;
        const ax = lanes.vx[k - 1] ?? 0;
        const ay = lanes.vy[k - 1] ?? 0;
        const bx = lanes.vx[k] ?? 0;
        const by = lanes.vy[k] ?? 0;
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5));
        for (let s = 0; s <= steps; s++) {
          const x = ax + ((bx - ax) * s) / steps;
          const y = ay + ((by - ay) * s) / steps;
          if (atDoor(x, y)) continue;
          const strict = fault(ground, map, x, y, false);
          if (strict === null) continue;
          // Le tronçon du point: celui dont l'axe passe au plus près.
          let segment = 0;
          let gap = Infinity;
          for (let i = 0; i < lanes.segments; i++) {
            const d = segmentDistance(x, y, xs[i] ?? 0, ys[i] ?? 0, xs[i + 1] ?? 0, ys[i + 1] ?? 0);
            if (d < gap) {
              gap = d;
              segment = i;
            }
          }
          const wrong =
            (lanes.crossing[segment] ?? 0) === 1 ? fault(ground, map, x, y, true) : strict;
          if (wrong === null) continue;
          if (reported.has(segment)) break;
          reported.add(segment);
          problems.push(`${at}: ${name(segment)}, ${wrong}`);
          break;
        }
      }
    }
  return problems;
}
