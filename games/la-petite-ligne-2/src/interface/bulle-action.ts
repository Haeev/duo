/**
 * Où poser la bulle d'action: au-dessus de ce que le joueur vise, sans jamais couvrir sa tête; sur un
 * habitant, au-dessus de la sienne, sans couvrir non plus celle de l'autre joueur. Elle s'écarte du plus
 * court, vers le haut ou de côté, et sa pointe continue de montrer la cible. En pixels de la page.
 */
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { VillagerLifeState } from '../etat/habitants';
import type { ReadonlyWorld } from '../etat/monde';
import { EMOTE_SIGNS, SIGN_SETTINGS } from '../rendu/signes/reglages';
import type { Aim } from '../simulation/briques/types';
import type { ProjectToScreen } from './hud';
import { UI_TUNING } from './reglages';

export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export const crosses = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Une tête (m): du menton au chapeau, et sa demi-largeur; plus bas assis (banc de 0,45 m) ou couché. */
const HEAD = { low: 1.35, high: 1.95, half: 0.25 } as const;
const LOWER = { stand: 0, sit: 0.38, sleep: 0.9 } as const;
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

/** L'écart à donner à cette bulle pour dégager ces têtes; `null`: elle n'en couvre aucune. */
export function stepOffHeads(
  bubble: Box,
  heads: readonly Box[],
  screenWidth: number,
  last: Side | null,
): Step | null {
  const near = heads.map((head) => ({
    left: head.left - GAP,
    right: head.right + GAP,
    top: head.top - GAP,
    bottom: head.bottom + GAP,
  }));
  if (!near.some((head) => crosses(bubble, head))) return null;
  const half = (bubble.right - bubble.left) / 2;
  /** Le chemin de ce côté, tête après tête: en dégager une peut en faire mordre une plus loin. */
  const toward = (side: Side): Step => {
    let [dx, dy] = [0, 0];
    const met = near.toSorted((a, b) =>
      side === 'up' ? b.top - a.top : side === 'right' ? a.left - b.left : b.right - a.right,
    );
    for (const head of met) {
      const at = {
        left: bubble.left + dx,
        right: bubble.right + dx,
        top: bubble.top + dy,
        bottom: bubble.bottom + dy,
      };
      if (!crosses(at, head)) continue;
      if (side === 'up') dy = head.top - bubble.bottom;
      else dx = side === 'right' ? head.right - bubble.left : head.left - bubble.right;
    }
    return { dx, dy, side };
  };
  const steps = [toward('up')];
  for (const side of ['right', 'left'] as const) {
    const step = toward(side);
    const inside = bubble.right + step.dx <= screenWidth && bubble.left + step.dx >= 0;
    if (inside && Math.abs(step.dx) <= half - POINT_MARGIN) steps.push(step);
  }
  const length = (s: Step): number => Math.abs(s.dx) + Math.abs(s.dy);
  const best = steps.reduce((a, b) => (length(b) < length(a) ? b : a));
  const kept = steps.find((s) => s.side === last);
  return kept !== undefined && length(kept) <= length(best) + STAY ? kept : best;
}

/** Le corps d'un habitant, comme celui d'un joueur. */
const STANCES = { stand: 'stand', walk: 'stand', sit: 'sit', lie: 'sleep' } as const;

/**
 * Hauteur (m) où pointe une bulle posée sur cet habitant: juste au-dessus de sa tête, assis ou couché
 * compris; plus haut tant qu'une onomatopée (« pff ») y est dessinée.
 */
export function overVillager(
  life: Pick<VillagerLifeState, 'pose' | 'emote' | 'emoteUntil'> | undefined,
  tick: number,
): number {
  const sign = life === undefined || life.emoteUntil <= tick ? null : life.emote;
  const drawn = sign !== null && EMOTE_SIGNS[sign] !== undefined;
  const above = drawn ? SIGN_SETTINGS.height + SIGN_SETTINGS.size / 2 : 0;
  return Math.max(above, UI_TUNING.requestBubble.height - LOWER[STANCES[life?.pose ?? 'stand']]);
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
