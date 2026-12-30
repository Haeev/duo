/**
 * Où poser l'avis d'une scène et la carte de ses consignes. L'avis: la première place qui ne cache aucune tête (joueurs, habitants) ni rien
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

/** Les places de la carte des consignes, en bas, dans l'ordre de préférence. */
const SIDES = ['centre', 'gauche', 'droite'] as const;

/**
 * Pose la carte des consignes: au centre si elle n'y cache aucune tête, sinon contre le bord qui en cache
 * le moins. À appeler une fois par scène, carte affichée: elle ne saute pas d'une consigne à l'autre.
 */
export function placeCard(card: HTMLElement, heads: readonly Box[]): void {
  // Mesurée posée, pas dans son mouvement d'entrée.
  card.style.animation = 'none';
  let best: { side: string; cost: number } = { side: SIDES[0], cost: Number.POSITIVE_INFINITY };
  for (const side of SIDES) {
    card.dataset.side = side;
    const box = card.getBoundingClientRect();
    const cost = heads.filter((h) => crosses(box, h)).length;
    if (cost < best.cost) best = { side, cost };
    if (cost === 0) break;
  }
  card.dataset.side = best.side;
  card.style.animation = '';
}

/** La bulle peut mordre d'autant (px) sur la carte: sa bordure et sa marge, jamais ses mots. */
const PROMPT_BITE = 10;

/** Le plus court déplacement (px) qui dégage les mots de la carte: vers le haut, ou de côté sans sortir. */
function stepAside(own: Box, over: Box, width: number): readonly [number, number] {
  const up = own.bottom - over.top - PROMPT_BITE;
  const right = over.right - PROMPT_BITE - own.left;
  const left = own.right - over.left - PROMPT_BITE;
  const shortest = Math.min(
    up,
    own.right + right <= width ? right : Number.POSITIVE_INFINITY,
    own.left - left >= 0 ? left : Number.POSITIVE_INFINITY,
  );
  if (shortest <= 0) return [0, 0];
  if (shortest === up) return [0, -up];
  return [shortest === right ? right : -left, 0];
}

/**
 * La bulle d'action devant la carte des consignes: où elles se croisent, elle passe devant et s'écarte
 * juste assez pour ne couvrir aucun mot. À chaque image, la bulle suit ce que le joueur vise; `null`: plus
 * de carte.
 */
export function liftPrompt(root: HTMLElement, card: HTMLElement | null, zoom: number): void {
  const prompt = root.querySelector<HTMLElement>('.prompt');
  if (prompt === null) return;
  const translate = prompt.style.translate || '';
  let wanted = '';
  let front = false;
  if (card !== null && !prompt.hidden) {
    const [dx = 0, dy = 0] = translate.split(' ').map((v) => (Number.parseFloat(v) || 0) * zoom);
    const over = card.getBoundingClientRect();
    const { left, right, top, bottom } = prompt.getBoundingClientRect();
    const own = { left: left - dx, right: right - dx, top: top - dy, bottom: bottom - dy };
    front = crosses(over, own);
    if (front) {
      const [x, y] = stepAside(own, over, window.innerWidth).map((v) => Math.round(v / zoom));
      if (x !== 0 || y !== 0) wanted = `${String(x)}px ${String(y)}px`;
    }
  }
  if (translate !== wanted) prompt.style.translate = wanted;
  if (prompt.classList.contains('prompt--devant') !== front)
    prompt.classList.toggle('prompt--devant', front);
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
