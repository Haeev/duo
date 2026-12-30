/**
 * Où poser l'avis d'une scène: la première place qui ne cache aucune tête (joueurs, habitants) ni rien
 * d'affiché; à défaut, celle qui en cache le moins. Choisie quand l'avis paraît, puis tenue: il ne
 * change pas de place pendant qu'on le lit.
 */
import type { ReadonlyWorld } from '../../etat/monde';
import { isOffstage } from '../../etat/habitants';
import type { ProjectToScreen } from '../hud';

/** Les places (`histoire.css`): hors scène, puis pendant une scène, dans l'ordre de préférence. */
const PLACES = { free: ['bas', 'haut'], scene: ['haut', 'sous', 'sous-gauche'] } as const;

/** Ce qui est déjà à l'écran et doit rester lisible ou se toucher. */
const SHOWN = [
  '.hud-clock',
  '.needs',
  '.stamina',
  '.decision-rappel',
  '.annonce',
  '.notice',
  '.prompt',
  '.scene-card',
  '.scene-pin',
  '.annonce-coup-d-oeil',
].join(', ');

/** Une tête (m): du menton au chapeau, et sa demi-largeur. */
const HEAD = { low: 1.35, high: 1.95, half: 0.25 } as const;

interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

const crosses = (a: Box, b: Box): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Les têtes à l'écran, en pixels de la page. */
export function headsOf(world: ReadonlyWorld, project: ProjectToScreen): Box[] {
  const villagers = Object.values(world.places[world.common.place]?.villagers ?? {});
  const bodies = [
    ...world.players.map((p) => p.body),
    ...villagers.filter((v) => !isOffstage(v.life?.presence)).map((v) => v.body),
  ];
  return bodies.flatMap(({ x, y }) => {
    const [low, high] = [project(x, y, HEAD.low), project(x, y, HEAD.high)];
    if (low === null || high === null) return [];
    const half = ((low.y - high.y) * HEAD.half) / (HEAD.high - HEAD.low);
    return [{ left: high.x - half, right: high.x + half, top: high.y, bottom: low.y }];
  });
}

export function placeNotice(
  node: HTMLElement,
  root: HTMLElement,
  heads: readonly Box[],
  inScene: boolean,
): void {
  const shown = [...root.querySelectorAll<HTMLElement>(SHOWN)]
    .filter((e) => !e.hidden)
    .map((e) => e.getBoundingClientRect())
    .filter((b) => b.width > 0);
  let best: { place: string; cost: number } | null = null;
  for (const place of PLACES[inScene ? 'scene' : 'free']) {
    node.dataset.place = place;
    const box = node.getBoundingClientRect();
    const cost = [...heads, ...shown].filter((b) => crosses(box, b)).length;
    if (best === null || cost < best.cost) best = { place, cost };
    if (cost === 0) break;
  }
  if (best !== null) node.dataset.place = best.place;
}
