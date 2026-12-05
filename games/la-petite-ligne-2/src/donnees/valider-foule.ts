/**
 * Contrôles de la foule d'un lieu (`foule.json`) contre sa carte: ce que le schéma seul ne voit
 * pas. Les nœuds des couloirs existent dans le graphe du plan, chaque couloir a sa zone de
 * densité, et aucun axe de couloir ne frôle une porte du dehors, sauf le bout qui y entre
 * (ADR 0026, décision 5: une file de passants devant un seuil le boucherait).
 */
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
  }
  return problems;
}
