/**
 * Se mettre face au meuble pendant un geste du service. La visée accepte un meuble de biais, ou à un
 * bon pas (`reach.action`): sans cela, la main servait dans le vide au coin d'une table. L'hôte
 * tourne le joueur et l'avance d'un petit pas; l'invité suit sa position, comme pour tout geste.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { bodyCollides, moveBody } from '../noyau/grille';
import { currentBlockers, findProp, footprintOf } from '../noyau/obstacles';
import type { SimContext } from '../noyau/systemes';
import { SERVICE } from './reglages';

interface Stand {
  /** Où se tenir, et vers où regarder. */
  readonly x: number;
  readonly y: number;
  readonly facing: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/**
 * La place la plus proche face à un côté du meuble `w` x `h` centré en (cx, cy), parmi celles où l'on
 * tient (`free`): les chaises d'une table prennent souvent tout son grand côté. `null`: aucune.
 */
export function standFacing(
  from: { readonly x: number; readonly y: number },
  cx: number,
  cy: number,
  w: number,
  h: number,
  free: (x: number, y: number) => boolean,
): Stand | null {
  const { gap, inset } = SERVICE.stand;
  const sideX = from.x < cx ? -1 : 1;
  const sideY = from.y < cy ? -1 : 1;
  const stands: Stand[] = [
    {
      x: cx + clamp(from.x - cx, inset - w / 2, w / 2 - inset),
      y: cy + sideY * (h / 2 + gap),
      facing: (-sideY * Math.PI) / 2,
    },
    {
      x: cx + sideX * (w / 2 + gap),
      y: cy + clamp(from.y - cy, inset - h / 2, h / 2 - inset),
      facing: sideX < 0 ? 0 : Math.PI,
    },
  ];
  let best: Stand | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const stand of stands) {
    const distance = Math.hypot(stand.x - from.x, stand.y - from.y);
    if (distance >= bestDistance || !free(stand.x, stand.y)) continue;
    bestDistance = distance;
    best = stand;
  }
  return best;
}

/** Un pas de l'approche; sans effet une fois en place, ou si un obstacle barre la route. */
export function approach(sim: SimContext, player: PlayerIndex, target: string): void {
  const { content, world } = sim;
  const placeContent = content.places[world.common.place];
  const place = world.places[world.common.place];
  const blockers = currentBlockers(content, world);
  if (placeContent === undefined || place === undefined || blockers === null) return;
  const prop = findProp(placeContent, place, target);
  const sheet = prop === null ? undefined : content.props[prop.type];
  if (prop === null || sheet === undefined) return;
  const { w, h } = footprintOf(sheet, prop.rotation);
  const { body } = world.players[player];
  const { walkSpeed, radius } = content.settings.movement;
  const stand = standFacing(
    body,
    prop.x,
    prop.y,
    w,
    h,
    (x, y) => !bodyCollides(blockers, x, y, radius),
  );
  const dx = stand === null ? 0 : stand.x - body.x;
  const dy = stand === null ? 0 : stand.y - body.y;
  const distance = Math.hypot(dx, dy);
  if (distance > 1e-3) {
    const share = Math.min(1, (walkSpeed * sim.dt) / distance);
    moveBody(blockers, body, dx * share, dy * share, radius);
  }
  if (stand !== null && Math.hypot(stand.x - body.x, stand.y - body.y) < 0.05) {
    body.facing = stand.facing;
    return;
  }
  // En chemin, ou la route barrée: on regarde déjà le meuble.
  const x = clamp(body.x, prop.x - w / 2, prop.x + w / 2);
  const y = clamp(body.y, prop.y - h / 2, prop.y + h / 2);
  if (x !== body.x || y !== body.y) body.facing = Math.atan2(y - body.y, x - body.x);
}
