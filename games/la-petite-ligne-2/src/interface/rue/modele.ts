/**
 * Modèles de vue purs des briques de la rue (testés dans Node): la carte de lecture, la vitrine,
 * le compte à rebours de l'attente. Ils lisent l'état transmis et le contenu, rien d'autre.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld, WorldState } from '../../etat/monde';
import { dailyNeed, isTrading, shopDef } from '../../simulation/commerces/prix';
import { findProp } from '../../simulation/noyau/obstacles';
import { minutesUntil, noveltyOfWeek, windowItems, wishKey } from '../../simulation/rue/lecture';
import { SIM_DT } from '../../simulation/noyau/constantes';
import { sceneHolds } from '../../simulation/scenes/tenue';
import { formatEuros } from '../../simulation/sac/argent';
import { fill } from '../textes';
import { STREET_TEXTS as T } from './textes';

export interface ReadCard {
  readonly title: string;
  readonly text: string;
}

/** La carte de lecture d'un meuble à la variante annoncée par l'hôte; `null`: rien à lire. */
export function readCard(content: Content, prop: string, variant: number): ReadCard | null {
  const brick = content.props[prop]?.bricks.find((b) => b.brick === 'read');
  if (brick?.brick !== 'read') return null;
  const text = brick.texts[variant];
  return text === undefined ? null : { title: brick.title, text };
}

export interface WindowRow {
  readonly item: string;
  readonly name: string;
  /** Prix de base affiché sur l'étiquette (celui de la fiche du commerce). */
  readonly price: string;
  readonly need: boolean;
  readonly novelty: boolean;
  readonly mine: boolean;
  readonly theirs: boolean;
}

export interface WindowView {
  readonly title: string;
  readonly open: boolean;
  readonly rows: readonly WindowRow[];
}

/** La vitrine du commerce `shop` du lieu courant, vue par ce joueur; `null`: pas de commerce. */
export function windowView(
  content: Content,
  world: ReadonlyWorld,
  me: PlayerIndex,
  shop: string,
): WindowView | null {
  const look = { content, world };
  const def = shopDef(look, shop);
  if (def === null) return null;
  const other: PlayerIndex = me === 0 ? 1 : 0;
  const need = dailyNeed(look, def);
  const novelty = noveltyOfWeek(look, def);
  const prices = new Map<string, number>();
  for (const line of def.rotating?.lines ?? []) prices.set(line.item, line.price);
  for (const line of def.sells) prices.set(line.item, line.price);
  const rows = windowItems(def).map((item) => ({
    item,
    name: content.items[item]?.name ?? item,
    price: formatEuros(prices.get(item) ?? 0),
    need: item === need,
    novelty: item === novelty,
    mine: world.progress.memory[wishKey(item, me)] !== undefined,
    theirs: world.progress.memory[wishKey(item, other)] !== undefined,
  }));
  return {
    title: fill(T.browse.title, { commerce: def.name }),
    open: isTrading(look, def),
    rows,
  };
}

export interface WaitView {
  /** Le meuble où l'on attend et ce qu'on y attend (« la rame »). */
  readonly target: string;
  readonly what: string;
  /** Le compte à rebours affiché. */
  readonly line: string;
}

/** L'attente de ce joueur et son compte à rebours, `null` s'il n'attend pas. */
export function waitView(content: Content, world: ReadonlyWorld, me: PlayerIndex): WaitView | null {
  const place = world.places[world.common.place];
  const placeContent = content.places[world.common.place];
  if (place === undefined || placeContent === undefined) return null;
  for (const id in place.objects) {
    const at = place.objects[id]?.wait?.[me];
    if (at === null || at === undefined) continue;
    const prop = findProp(placeContent, place, id);
    const brick = prop === null ? undefined : content.props[prop.type]?.bricks;
    const wait = brick?.find((b) => b.brick === 'wait');
    const what = wait?.brick === 'wait' ? wait.what : '';
    const left = Math.ceil(minutesUntil(world.minutes, at));
    const line =
      left <= 1 ? fill(T.wait.soon, { quoi: what }) : fill(T.wait.left, { quoi: what, n: left });
    // L'autre attend le même passage (même minute): l'hôte fait filer l'heure, sauf si une scène la
    // tient.
    const other = me === 0 ? 1 : 0;
    const together =
      Object.values(place.objects).some((s) => s.wait?.[other] === at) &&
      !sceneHolds(
        // Lecture pure: elle ne demande un monde modifiable que par ses types.
        { content, world: world as WorldState, dt: SIM_DT },
      );
    return { target: id, what, line: together ? `${line}. ${T.wait.together}` : line };
  }
  return null;
}
