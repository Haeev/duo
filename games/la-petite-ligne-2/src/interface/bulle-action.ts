/**
 * Où poser la bulle d'action: au-dessus de ce que le joueur vise, sans jamais couvrir sa tête. L'objet
 * est à côté de lui, donc une bulle large la mordait. Elle s'écarte du plus court, vers le haut ou de
 * côté, et sa pointe continue de montrer l'objet. Tout est en pixels de la page.
 */
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { ReadonlyWorld } from '../etat/monde';
import type { Aim } from '../simulation/briques/types';
import type { ProjectToScreen } from './hud';

export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export const crosses = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Une tête (m): du menton au chapeau, et sa demi-largeur; assis ou couché, elle est plus bas. */
const HEAD = { low: 1.35, high: 1.95, half: 0.25 } as const;
const LOWER = { stand: 0, sit: 0.5, sleep: 0.9 } as const;
export type Stance = keyof typeof LOWER;

/** La tête de ce corps à l'écran, `null`: hors du champ. */
export function headBox(
  project: ProjectToScreen,
  { x, y }: { readonly x: number; readonly y: number },
  stance: Stance = 'stand',
): Box | null {
  const down = LOWER[stance];
  const [low, high] = [project(x, y, HEAD.low - down), project(x, y, HEAD.high - down)];
  if (low === null || high === null) return null;
  const half = ((low.y - high.y) * HEAD.half) / (HEAD.high - HEAD.low);
  return { left: high.x - half, right: high.x + half, top: high.y, bottom: low.y };
}

/** L'air (px) entre la bulle et la tête. */
const GAP = 4;
/** La pointe reste à cela (px) du bord de la bulle. */
const POINT_MARGIN = 16;
/** Elle garde son côté tant qu'un autre n'est pas plus court d'autant (px): pas de va-et-vient. */
const STAY = 24;

export type Side = 'up' | 'left' | 'right';
export interface Step {
  readonly dx: number;
  readonly dy: number;
  readonly side: Side;
}

/** L'écart à donner à cette bulle pour dégager cette tête; `null`: elle ne la couvre pas. */
export function stepOffHead(
  bubble: Box,
  head: Box,
  screenWidth: number,
  last: Side | null,
): Step | null {
  const near = {
    left: head.left - GAP,
    right: head.right + GAP,
    top: head.top - GAP,
    bottom: head.bottom + GAP,
  };
  if (!crosses(bubble, near)) return null;
  const reach = (bubble.right - bubble.left) / 2 - POINT_MARGIN;
  const right = near.right - bubble.left;
  const left = bubble.right - near.left;
  const steps: Step[] = [{ dx: 0, dy: near.top - bubble.bottom, side: 'up' }];
  if (right <= reach && bubble.right + right <= screenWidth)
    steps.push({ dx: right, dy: 0, side: 'right' });
  if (left <= reach && bubble.left - left >= 0) steps.push({ dx: -left, dy: 0, side: 'left' });
  const length = (s: Step): number => Math.abs(s.dx) + Math.abs(s.dy);
  const best = steps.reduce((a, b) => (length(b) < length(a) ? b : a));
  const kept = steps.find((s) => s.side === last);
  return kept !== undefined && length(kept) <= length(best) + STAY ? kept : best;
}

type Words = (
  aim: string,
  refusal: string | null,
  world: ReadonlyWorld,
  me: PlayerIndex,
) => string | null;

/**
 * La cible, avec les mots d'un écran qui la connaît mieux (la portière d'un tram): son verbe, et sur la
 * seconde ligne son détail s'il en donne un. `null` du verbe: ce n'est pas sa cible.
 */
export function saidBy(
  aim: Aim | null,
  words: { readonly verb: Words; readonly detail?: Words },
  world: ReadonlyWorld,
  me: PlayerIndex,
): Aim | null {
  const verb = aim === null ? null : words.verb(aim.id, aim.refusal, world, me);
  if (aim === null || verb === null) return aim;
  const detail = words.detail?.(aim.id, aim.refusal, world, me) ?? null;
  return { ...aim, verb, ...(detail === null ? {} : { detail }) };
}
