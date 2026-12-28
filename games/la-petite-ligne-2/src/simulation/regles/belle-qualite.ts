/**
 * Belle qualité: un objet demandé (étape de quête, dialogue) se paie aussi avec sa version mieux
 * venue. Le lien n'est écrit nulle part ailleurs que dans la culture (`qualities`, de la plus simple
 * à la plus belle): qui apporte des radis croquants apporte des radis. Les commerces, la cuisine et
 * les commandes gardent l'objet exact, dont le prix dépend.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerState } from '../../etat/joueur';
import type { ReadonlyWorld } from '../../etat/monde';
import { countItem, removeItem } from '../sac/inventaire';

type Crops = Pick<Content, 'crops'>;

const FINER = new WeakMap<object, ReadonlyMap<string, readonly string[]>>();

function finerByItem(crops: Content['crops']): ReadonlyMap<string, readonly string[]> {
  const known = FINER.get(crops);
  if (known !== undefined) return known;
  const finer = new Map<string, string[]>();
  for (const crop of Object.values(crops))
    crop.qualities.forEach((quality, i) => {
      const list = finer.get(quality.item) ?? [];
      for (const better of crop.qualities.slice(i + 1))
        if (better.item !== quality.item && !list.includes(better.item)) list.push(better.item);
      finer.set(quality.item, list);
    });
  FINER.set(crops, finer);
  return finer;
}

/** Les objets qui valent celui-ci quand on le demande: lui d'abord, puis ses belles qualités. */
export function acceptedFor(content: Crops, item: string): readonly string[] {
  return [item, ...(finerByItem(content.crops).get(item) ?? [])];
}

/** Exemplaires acceptés pour cet objet, dans la barre et le sac. */
export function countAccepted(
  content: Crops,
  player: ReadonlyWorld['players'][number],
  item: string,
): number {
  return acceptedFor(content, item).reduce((n, id) => n + countItem(player as PlayerState, id), 0);
}

/** Retire `count` exemplaires acceptés, les plus simples d'abord; rien n'est retiré s'il en manque. */
export function removeAccepted(
  content: Crops,
  player: PlayerState,
  item: string,
  count: number,
): boolean {
  if (countAccepted(content, player, item) < count) return false;
  let left = count;
  for (const id of acceptedFor(content, item)) {
    const taken = Math.min(left, countItem(player, id));
    if (taken > 0) removeItem(player, id, taken);
    left -= taken;
  }
  return true;
}
