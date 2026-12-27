/**
 * Brique `desk`: un guichet tenu (badges, consigne, commissariat). L'habitant se tient derrière,
 * hors de portée de la touche d'action depuis le côté du public: la touche sur le guichet s'adresse
 * à lui. Rien ne se vend ici: il dit son dialogue le plus prioritaire, comme en face de lui. Le
 * comptoir d'un commerçant, lui, est la brique `shop` à `held` (`commerces/brique.ts`).
 *
 * Qui tient le guichet ne s'écrit pas dans le meuble: c'est l'habitant arrivé au plus près
 * derrière la façade (qui attend devant ne le tient pas). Son planning l'y mène (`side: "behind"`).
 */
import type { Brick } from '../../donnees/schemas/briques';
import { isOffstage } from '../../etat/habitants';
import { footprintOf } from '../noyau/obstacles';
import { talkBehaviour, talkTo } from './parler';
import type { BrickBehaviour, BrickView, Look } from './types';

type DeskBrick = Extract<Brick, { brick: 'desk' }>;

/** Écart au plus (m) entre l'habitant et l'emprise du guichet qu'il tient. */
export const DESK_REACH = 1;

/**
 * L'habitant qui tient ce guichet ou cet étal, `null`: personne. `only`: le seul qui puisse le
 * tenir (le commerçant d'un étal).
 */
export function deskKeeper(look: Look, target: BrickView, only?: string): string | null {
  const def = look.content.props[target.type];
  const villagers = look.world.places[look.world.common.place]?.villagers;
  if (def === undefined || villagers === undefined) return null;
  const size = footprintOf(def, target.rotation);
  // Profondeur derrière le plateau (m): la façade est au sud, à l'est, au nord puis à l'ouest.
  const behind = (x: number, y: number): number => {
    const d = target.rotation % 2 === 0 ? target.y - y : target.x - x;
    return target.rotation < 2 ? d : -d;
  };
  let best: string | null = null;
  let nearest = DESK_REACH;
  for (const [id, villager] of Object.entries(villagers)) {
    if (only !== undefined && id !== only) continue;
    if (isOffstage(villager.life?.presence)) continue;
    // En chemin, il n'est pas encore au guichet (sa pose est transmise: même réponse chez l'invité).
    if (villager.life?.pose === 'walk') continue;
    const { x, y } = villager.body;
    if (behind(x, y) <= 0) continue;
    const dx = Math.max(Math.abs(x - target.x) - size.w / 2, 0);
    const dy = Math.max(Math.abs(y - target.y) - size.h / 2, 0);
    const gap = Math.hypot(dx, dy);
    if (gap > nearest) continue;
    nearest = gap;
    best = id;
  }
  return best;
}

export const deskBehaviour: BrickBehaviour<DeskBrick> = {
  verb: talkBehaviour.verb,
  refuse(look, player, target) {
    const keeper = deskKeeper(look, target);
    return keeper === null ? 'desk-empty' : talkBehaviour.refuse(look, player, keeper);
  },
  use(sim, player, target) {
    const keeper = deskKeeper(sim, target);
    if (keeper !== null) talkTo(sim, player, keeper);
  },
};
