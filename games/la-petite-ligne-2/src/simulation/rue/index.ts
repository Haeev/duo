/**
 * Système « rue »: ce que les briques de la rue font hors de l'appui sur la touche d'action.
 * - Attendre (`wait`): fin de l'attente (passage arrivé, ou joueur reparti) et, quand les deux
 *   joueurs attendent le même passage, le temps qui file (même règle que dormir à deux). Seul,
 *   on attend en temps réel: l'autre ne voit aucun saut d'heure.
 * - Regarder une vitrine (`browse`): noter ou rayer une envie (`wish_note`), contrôlé ici.
 */
import type { Brick } from '../../donnees/schemas/briques';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { WorldState } from '../../etat/monde';
import { shopDef } from '../commerces/prix';
import { addMinutes } from '../noyau/horloge';
import { findProp, footprintOf, type PropInstance } from '../noyau/obstacles';
import type { GameSystem, SimContext } from '../noyau/systemes';
import { forget, recall, remember } from '../regles/memoire';
import { clockStands } from '../scenes/tenue';
import { minutesUntil, wishKey, wishesOf, windowItems } from './lecture';
import { STREET } from './reglages';

type WaitBrick = Extract<Brick, { brick: 'wait' }>;
const PLAYERS: readonly PlayerIndex[] = [0, 1];

/** Distance du joueur à l'emprise du meuble (m). */
function distanceTo(sim: SimContext, player: PlayerIndex, prop: PropInstance): number {
  const def = sim.content.props[prop.type];
  if (def === undefined) return Number.POSITIVE_INFINITY;
  const size = footprintOf(def, prop.rotation);
  const { x, y } = sim.world.players[player].body;
  const nx = Math.max(prop.x - size.w / 2, Math.min(x, prop.x + size.w / 2));
  const ny = Math.max(prop.y - size.h / 2, Math.min(y, prop.y + size.h / 2));
  return Math.hypot(x - nx, y - ny);
}

interface Waiting {
  readonly target: string;
  readonly player: PlayerIndex;
  readonly at: number;
  readonly what: string;
}

/**
 * Minutes restantes vues au pas précédent, par attente: le passage est arrivé quand elles
 * remontent (l'heure l'a franchi). Hors de l'état: après une reprise, la mesure repart.
 */
const lastLeft = new WeakMap<WorldState, Map<string, number>>();

function memoOf(world: WorldState): Map<string, number> {
  let memo = lastLeft.get(world);
  if (memo === undefined) {
    memo = new Map();
    lastLeft.set(world, memo);
  }
  return memo;
}

/** L'heure en fait partie: un passage retardé (`simulation/tramway/`) n'est pas un passage arrivé. */
function memoKey({ target, player, at }: Waiting): string {
  return `${target}:${String(player)}:${String(at)}`;
}

function endWait(sim: SimContext, wait: Waiting, arrived: boolean): void {
  const states = sim.world.places[sim.world.common.place]?.objects[wait.target];
  if (states?.wait !== undefined) states.wait[wait.player] = null;
  memoOf(sim.world).delete(memoKey(wait));
  sim.touch('place');
  sim.emit({ type: 'wait_ended', player: wait.player, target: wait.target, arrived });
}

/** Les attentes en cours dans le lieu courant; celles des joueurs repartis sont closes. */
function currentWaits(sim: SimContext): Waiting[] {
  const { world, content } = sim;
  const place = world.places[world.common.place];
  const placeContent = content.places[world.common.place];
  if (place === undefined || placeContent === undefined) return [];
  const out: Waiting[] = [];
  for (const target in place.objects) {
    const waiting = place.objects[target]?.wait;
    if (waiting === undefined) continue;
    for (const player of PLAYERS) {
      const at = waiting[player];
      if (at === null || at === undefined) continue;
      const prop = findProp(placeContent, place, target);
      const brick = prop === null ? undefined : content.props[prop.type]?.bricks;
      const params = brick?.find((b): b is WaitBrick => b.brick === 'wait');
      const wait: Waiting = { target, player, at, what: params?.what ?? '' };
      const body = world.players[player].body;
      const gone =
        prop === null ||
        params === undefined ||
        body.speed > STREET.wait.leaveSpeed ||
        distanceTo(sim, player, prop) > STREET.wait.leaveDistance;
      if (gone) endWait(sim, wait, false);
      else out.push(wait);
    }
  }
  return out;
}

function stepWaits(sim: SimContext): void {
  if (sim.world.common.phase !== 'day') return;
  const waits = currentWaits(sim);
  if (waits.length === 0) return;
  const [first, second] = waits;
  // À deux devant le même passage: l'heure file, jamais au-delà du passage ni pendant une scène.
  if (
    !clockStands(sim) &&
    waits.length === 2 &&
    first !== undefined &&
    second !== undefined &&
    first.player !== second.player &&
    first.at === second.at &&
    first.what === second.what
  ) {
    const rate = (sim.dt * 60) / sim.content.settings.clock.secondsPerHour;
    const extra = Math.min(
      rate * (STREET.wait.together - 1),
      minutesUntil(sim.world.minutes, first.at),
    );
    if (extra > 0) addMinutes(sim, extra);
  }
  const memo = memoOf(sim.world);
  for (const wait of waits) {
    const key = memoKey(wait);
    const left = minutesUntil(sim.world.minutes, wait.at);
    const before = memo.get(key);
    memo.set(key, left);
    if (left < 1e-6 || (before !== undefined && left > before + 1e-6)) endWait(sim, wait, true);
  }
}

/** Noter ou rayer une envie: vitrine à portée, article montré par ce commerce. */
function noteWish(sim: SimContext, player: PlayerIndex, target: string, item: string): void {
  const { world, content } = sim;
  const place = world.places[world.common.place];
  const placeContent = content.places[world.common.place];
  const prop =
    place === undefined || placeContent === undefined
      ? null
      : findProp(placeContent, place, target);
  const brick =
    prop === null ? undefined : content.props[prop.type]?.bricks.find((b) => b.brick === 'browse');
  if (prop === null || brick?.brick !== 'browse') return;
  const shop = shopDef(sim, brick.shop);
  if (shop === null || !windowItems(shop).includes(item)) return;
  if (distanceTo(sim, player, prop) > STREET.browse.reach) {
    sim.emit({ type: 'refused', player, reason: 'too-far', target });
    return;
  }
  const key = wishKey(item, player);
  if (recall(world, key) !== null) {
    forget(sim, key);
    sim.emit({ type: 'wish_noted', player, item, on: false });
    return;
  }
  if (
    wishesOf(world, player).length >= STREET.browse.maxWishes ||
    !remember(sim, key, shop.id, player)
  ) {
    sim.emit({ type: 'refused', player, reason: 'wishes-full', target });
    return;
  }
  sim.emit({ type: 'wish_noted', player, item, on: true });
}

export const streetSystem: GameSystem = {
  id: 'rue',
  intent(sim, player, intent) {
    if (intent.type === 'wish_note') noteWish(sim, player, intent.target, intent.item);
  },
  step: stepWaits,
};
