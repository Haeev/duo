/**
 * Contrôles de la foule d'un lieu (`foule.json`) contre sa carte: ce que le schéma seul ne voit
 * pas. Les nœuds des couloirs existent dans le graphe du plan, chaque couloir a sa zone de
 * densité, et aucun axe de couloir ne frôle une porte du dehors, sauf le bout qui y entre
 * (ADR 0026, décision 5: une file de passants devant un seuil le boucherait).
 */
import { CROWD } from '../simulation/foule/reglages';
import { perSegment } from '../simulation/foule/trottoirs';
import type { CrowdDef } from './schemas/foule';
import type { MapDef } from './schemas/lieu';

/** Distance minimale (m) entre l'axe d'un couloir et une porte qu'il ne dessert pas (ADR 0026). */
export const CROWD_DOOR_CLEARANCE = 1.0;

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

/** Les fautes de `crowd` posée sur `map`, chacune préfixée de `path`. */
export function crowdProblems(path: string, map: MapDef, crowd: CrowdDef): string[] {
  const problems: string[] = [];
  const nodes = map.graph?.nodes ?? {};
  const doors = Object.entries(map.doors ?? {});
  for (const [id, corridor] of Object.entries(crowd.corridors)) {
    const at = `${path}, corridors.${id}`;
    if (!(corridor.zone in crowd.zones))
      problems.push(`${at}: zone « ${corridor.zone} » absente de zones`);
    const points = corridor.nodes.map((node) => nodes[node]);
    corridor.nodes.forEach((node, i) => {
      if (points[i] === undefined) problems.push(`${at}: nœud « ${node} » absent du graphe`);
    });
    const placed = points.filter((point) => point !== undefined);
    if (placed.length !== points.length) continue;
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
    problems.push(...laneProblems(at, map, crowd, corridor, placed));
  }
  return problems;
}

/** Écart (m) entre un trottoir et l'axe d'une voie ferrée: le gabarit d'un wagon, plus un pas. */
export const CROWD_RAIL_CLEARANCE = 2.2;
/** Bord de chaussée et bord de façade laissés libres d'un trottoir (m): ceux de la simulation. */
const CURB = CROWD.walk.curb;
const EDGE = CROWD.lane.edge;
const SIDEWALK = CROWD.walk.sidewalk;

function inBlocked(map: MapDef, x: number, y: number): boolean {
  for (const r of map.blocked)
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return true;
  return false;
}

function nearRail(map: MapDef, x: number, y: number): boolean {
  for (const rail of map.rails ?? []) {
    if (rail.tunnel === true) continue;
    for (let i = 1; i < rail.points.length; i++) {
      const a = rail.points[i - 1];
      const b = rail.points[i];
      if (a === undefined || b === undefined) continue;
      if (segmentDistance(x, y, a[0], a[1], b[0], b[1]) < CROWD_RAIL_CLEARANCE) return true;
    }
  }
  return false;
}

/**
 * Contrôles d'un couloir à trottoirs (chaussée, vitrines, arrêts, types, côté): chaque champ cite
 * ce qui existe, et les bandes où l'on marche, sondées tous les mètres hors des coins (toute la
 * largeur sur une place, les trottoirs le long d'une chaussée), ne passent ni dans un mur ni sur
 * une voie ferrée.
 */
function laneProblems(
  at: string,
  map: MapDef,
  crowd: CrowdDef,
  corridor: CrowdDef['corridors'][string],
  points: readonly { readonly x: number; readonly y: number }[],
): string[] {
  const problems: string[] = [];
  const segments = points.length - 1;
  const road = corridor.roadway;
  for (const [name, value] of [
    ['roadway', road],
    ['sidewalk', corridor.sidewalk],
  ] as const)
    if (Array.isArray(value) && value.length !== segments)
      problems.push(
        `${at}: ${name} a ${String(value.length)} valeurs pour ${String(segments)} tronçons`,
      );
  for (const kind of corridor.kinds ?? [])
    if (crowd.kinds?.[kind] === undefined)
      problems.push(`${at}: type de passant « ${kind} » absent de kinds`);
  for (const w of corridor.windows ?? [])
    if (!corridor.nodes.includes(w.node))
      problems.push(`${at}: vitrine sur « ${w.node} », qui n'est pas un nœud du couloir`);
  // Les couloirs simples (un sens par côté) gardent leur contrôle d'origine: les portes.
  const lanes =
    road !== undefined ||
    corridor.windows !== undefined ||
    corridor.stops !== undefined ||
    corridor.kinds !== undefined ||
    corridor.sides !== undefined;
  if (!lanes || problems.length > 0) return problems;
  const door = (p: { readonly x: number; readonly y: number } | undefined): boolean =>
    p !== undefined &&
    [
      ...Object.values(map.doors ?? {}),
      ...Object.values(map.buildings ?? {}).flatMap((b) => (b.door === null ? [] : [b.door])),
    ].some((d) => Math.hypot(d.x - p.x, d.y - p.y) <= CROWD.walk.doorReach);
  const doorStart = door(points[0]);
  const doorEnd = door(points[points.length - 1]);
  const half = corridor.width / 2;
  const sides = corridor.sides === 'right' ? [1] : corridor.sides === 'left' ? [-1] : [1, -1];
  for (let i = 0; i < segments; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (a === undefined || b === undefined) continue;
    // Le bout d'une porte: la file s'y resserre sur l'axe, qui mène au seuil (contrôle des portes).
    if ((i === 0 && doorStart) || (i === segments - 1 && doorEnd)) continue;
    const r = perSegment(road, i, 0);
    const sidewalk = perSegment(corridor.sidewalk, i, SIDEWALK);
    const wall = half - EDGE;
    const inner = r > 0 ? r / 2 + CURB : Math.min(wall, CROWD.lane.inner);
    const outer = r > 0 ? Math.max(inner, r / 2 + sidewalk - CROWD.walk.wall) : wall;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const tx = (b.x - a.x) / length;
    const ty = (b.y - a.y) / length;
    // Hors des coins: les files y tournent, et le bout d'une porte entre dans le mur.
    const skip = outer + 1;
    let fault = '';
    for (let s = skip; s <= length - skip && fault === ''; s += 1)
      for (const side of sides)
        for (const d of [inner, (inner + outer) / 2, outer]) {
          const x = a.x + tx * s - ty * d * side;
          const y = a.y + ty * s + tx * d * side;
          if (inBlocked(map, x, y))
            fault = `trottoir dans un mur en (${x.toFixed(1)}; ${y.toFixed(1)})`;
          else if (nearRail(map, x, y))
            fault = `trottoir sur une voie ferrée en (${x.toFixed(1)}; ${y.toFixed(1)})`;
          if (fault !== '') break;
        }
    if (fault !== '')
      problems.push(
        `${at}: tronçon ${corridor.nodes[i] ?? ''} - ${corridor.nodes[i + 1] ?? ''}, ${fault}`,
      );
  }
  return problems;
}
