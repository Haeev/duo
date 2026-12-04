/**
 * Modèle pur du mode déco (testé sans navigateur): meuble pointé par le rayon de la souris,
 * point du sol sous le pointeur, cadrage de la pièce, pas du clavier selon la caméra, et le texte
 * d'un refus calculé par les règles de pose (`simulation/logement/pose.ts`).
 */
import type { Content } from '../../donnees/charger';
import type { HousingDef } from '../../donnees/schemas/logement';
import type { Hold } from '../../etat/logement';
import type { PropDef } from '../../donnees/schemas/meuble';
import { poseRuleOf } from '../../simulation/logement/familles';
import {
  boxOf,
  decoOf,
  roomFits,
  type Box,
  type PlacementVerdict,
  type Rect,
} from '../../simulation/logement/pose';
import { DECO_UI } from './reglages';
import { NEAR_DEFAULT, NEAR_TEXTS, REFUSAL_TEXTS, ZONE_TEXTS, type RefusalText } from './textes';

/** Rayon sous le pointeur, repère de la carte (x est, y sud, z en hauteur). */
export interface Ray {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly dx: number;
  readonly dy: number;
  readonly dz: number;
}

/** Un meuble que l'on peut pointer: son identifiant, sa boîte au sol et ses hauteurs (m). */
export interface Pickable {
  readonly id: string;
  readonly box: Box;
  readonly z0: number;
  readonly z1: number;
}

/** Distance le long du rayon où il entre dans la boîte, `null` s'il la manque (méthode des tranches). */
export function rayHitsBox(ray: Ray, p: Pickable): number | null {
  let near = Number.NEGATIVE_INFINITY;
  let far = Number.POSITIVE_INFINITY;
  const axes: readonly (readonly [number, number, number, number])[] = [
    [ray.x, ray.dx, p.box.x0, p.box.x1],
    [ray.y, ray.dy, p.box.y0, p.box.y1],
    [ray.z, ray.dz, p.z0, p.z1],
  ];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return null;
      continue;
    }
    let a = (lo - o) / d;
    let b = (hi - o) / d;
    if (a > b) [a, b] = [b, a];
    near = Math.max(near, a);
    far = Math.min(far, b);
    if (near > far) return null;
  }
  return far < 0 ? null : near;
}

/** Le meuble le plus proche de l'œil sous le rayon, `null`: aucun. */
export function pickAlong(ray: Ray, candidates: readonly Pickable[]): string | null {
  let best: { id: string; t: number } | null = null;
  for (const p of candidates) {
    const t = rayHitsBox(ray, p);
    if (t !== null && (best === null || t < best.t)) best = { id: p.id, t };
  }
  return best?.id ?? null;
}

/** Hauteurs de visée d'un meuble selon sa couche (`height`: celle de son modèle, si connue). */
export function pickHeights(def: PropDef, height: number | null): { z0: number; z1: number } {
  const layer = decoOf(def).layer;
  const h = DECO_UI.pickHeights;
  if (layer === 'wall') return { z0: h.wall[0], z1: h.wall[1] };
  if (layer === 'top') return { z0: h.top[0], z1: h.top[1] };
  if (layer === 'rug') return { z0: 0, z1: 0.05 };
  return { z0: 0, z1: height ?? h.floorDefault };
}

/**
 * La main de l'interface (`local`) et sa source: `following`, la main a été reprise de l'état
 * de l'hôte et le joueur n'y a pas touché depuis.
 */
export interface HandSync {
  readonly local: Hold | null;
  readonly following: boolean;
}

/**
 * L'état de l'hôte rattrape la main: saisie confirmée, ou relâchée (posé, rangé, refusé). Une
 * saisie sans réponse après `pendingUntil` est abandonnée; si sa confirmation arrive ensuite (image
 * lente, accroc), la main reprend la place de l'hôte et la suit, sans la lui renvoyer: cet état
 * peut précéder un geste déjà parti (la chaise poussée d'une case revenait à sa place).
 */
export function catchUpHand(
  mine: Hold | null,
  hand: HandSync,
  now: number,
  pendingUntil: number,
  releasedUntil: number,
): HandSync {
  const { local } = hand;
  if (mine === null) {
    return local !== null && now > pendingUntil ? { local: null, following: false } : hand;
  }
  if (now <= releasedUntil) return hand;
  const same =
    local !== null &&
    mine.prop === local.prop &&
    mine.type === local.type &&
    mine.x === local.x &&
    mine.y === local.y &&
    mine.rotation === local.rotation;
  if (mine.prop !== local?.prop || (hand.following && !same))
    return { local: { ...mine }, following: true };
  return hand;
}

/** Le point du sol (hauteur `floor`) sous le rayon, `null` s'il ne descend pas. */
export function groundPoint(ray: Ray, floor = 0): { x: number; y: number } | null {
  if (ray.dz >= -1e-6) return null;
  const t = (floor - ray.z) / ray.dz;
  return { x: ray.x + ray.dx * t, y: ray.y + ray.dy * t };
}

/**
 * Cadrage de la pièce: point visé et largeur de vue pour que le morceau du logement tienne dans
 * la partie libre de l'écran (à droite du panneau, au-dessus de la barre des gestes). `yaw`: le
 * lacet de la vue, un quart de tour exact; `pitch` en radians.
 */
export function frameRooms(
  rects: readonly Rect[],
  view: { readonly width: number; readonly height: number },
  yaw: number,
  pitch: number,
  limits: { readonly margin: number; readonly min: number; readonly max: number },
): { x: number; y: number; width: number } {
  const x0 = Math.min(...rects.map((r) => r.x)) - limits.margin;
  const y0 = Math.min(...rects.map((r) => r.y)) - limits.margin;
  const x1 = Math.max(...rects.map((r) => r.x + r.w)) + limits.margin;
  const y1 = Math.max(...rects.map((r) => r.y + r.h)) + limits.margin;
  const quarter = Math.round(yaw / (Math.PI / 2)) & 3;
  const across = quarter % 2 === 0 ? x1 - x0 : y1 - y0;
  const deep = quarter % 2 === 0 ? y1 - y0 : x1 - x0;
  const pad = DECO_UI.framePadding;
  const freeW = Math.max(1, view.width - DECO_UI.panelWidth - pad.right);
  const freeH = Math.max(1, view.height - pad.top - pad.bottom);
  const vw = Math.max(1, view.width);
  const need = Math.max((across * vw) / freeW, (deep * vw * Math.sin(pitch)) / freeH);
  const width = Math.min(limits.max, Math.max(limits.min, need));
  // Le milieu de la partie libre, rapporté au milieu de l'écran, en mètres de la carte.
  const perPixel = width / vw;
  const shiftRight = ((DECO_UI.panelWidth - pad.right) / 2) * perPixel;
  const shiftDown = ((pad.top - pad.bottom) / 2) * (perPixel / Math.sin(pitch));
  const right = screenAxis(yaw, 1, 0);
  const up = screenAxis(yaw, 0, 1);
  return {
    x: (x0 + x1) / 2 - right.x * shiftRight + up.x * shiftDown,
    y: (y0 + y1) / 2 - right.y * shiftRight + up.y * shiftDown,
    width,
  };
}

/**
 * Direction de la carte d'un pas à l'écran (`right`, `up`), arrondie à la case: avec un lacet au
 * quart de tour, la flèche droite pousse le meuble droit vers la droite de l'écran.
 */
export function screenAxis(yaw: number, right: number, up: number): { x: number; y: number } {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return {
    x: Math.round(right * cos + up * sin),
    y: Math.round(right * sin - up * cos),
  };
}

/** L'onglet de l'inventaire d'un meuble (groupe de familles de `DECO_UI.tabs`). */
export function stockTabOf(def: PropDef | undefined): string {
  const family = def === undefined ? null : poseRuleOf(def).famille;
  const group = DECO_UI.tabs.groups.find((g) => family !== null && g.families.includes(family));
  return group?.id ?? DECO_UI.tabs.rest;
}

/**
 * Les onglets à montrer pour ces types de meubles rangés, dans l'ordre de l'écran (« Tout » en
 * tête): aucun tant que l'inventaire ne dépasse pas `minTypes` types, et jamais un onglet vide.
 */
export function stockTabs(content: Content, types: readonly string[]): string[] {
  if (types.length <= DECO_UI.tabs.minTypes) return [];
  const present = new Set(types.map((t) => stockTabOf(content.props[t])));
  const order = [...DECO_UI.tabs.groups.map((g) => g.id), DECO_UI.tabs.rest];
  return ['all', ...order.filter((id) => present.has(id))];
}

/** Les types visibles sous l'onglet choisi (un onglet inconnu ou vide montre tout). */
export function stockInTab<T extends readonly [string, number]>(
  content: Content,
  types: readonly T[],
  tab: string,
): T[] {
  if (tab === 'all') return [...types];
  const shown = types.filter(([t]) => stockTabOf(content.props[t]) === tab);
  return shown.length === 0 ? [...types] : shown;
}

function fill(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/g, (_m, k: string) => values[k] ?? '');
}

/** Ce que le joueur voit d'un refus: le titre et le conseil, remplis pour ce meuble. */
export function refusalBubble(
  content: Content,
  housing: HousingDef,
  type: string,
  verdict: PlacementVerdict,
): RefusalText {
  const def = content.props[type];
  const name = def?.name ?? type;
  const other = verdict.blocker === null ? '' : (content.props[verdict.blocker.type]?.name ?? '');
  const base = REFUSAL_TEXTS[verdict.code];
  const near = def === undefined ? null : poseRuleOf(def).aupres;
  const neighbour =
    near === null ? NEAR_DEFAULT : (NEAR_TEXTS[near.familles[0] ?? ''] ?? NEAR_DEFAULT);
  const rooms =
    def === undefined
      ? ''
      : housing.rooms
          .filter((r) => roomFits(def, r))
          .map((r) => r.name)
          .join(', ');
  const zone =
    def === undefined
      ? ''
      : decoOf(def).layer === 'wall'
        ? ZONE_TEXTS.wall
        : decoOf(def).where === 'outdoor'
          ? ZONE_TEXTS.outdoor
          : ZONE_TEXTS.indoor;
  const values = {
    meuble: name.toLowerCase(),
    autre: other.toLowerCase(),
    voisin: neighbour,
    pieces: rooms === '' ? 'une autre maison' : rooms,
    ou: zone,
  };
  const title =
    verdict.code === 'overlap' && other === '' ? 'La place est prise' : fill(base.title, values);
  return { title, advice: fill(base.advice, values) };
}

/** Boîte au sol d'un meuble en main (pour ses contours). */
export function holdBox(
  content: Content,
  c: { type: string; x: number; y: number; rotation: number },
): Box | null {
  const def = content.props[c.type];
  return def === undefined ? null : boxOf(def, c);
}
