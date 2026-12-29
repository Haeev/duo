/**
 * Système « briques » (lot L2): la touche d'action. À chaque pas il calcule la cible de chaque
 * joueur (`visee.ts`) et l'écrit dans `player.aim`; à l'appui il refuse (ce qui manque), lance le
 * geste de l'action, ou agit tout de suite. L'effet d'un geste tombe à sa fin, après un nouveau
 * contrôle: si l'autre joueur a pris la cible entre-temps, le premier appui gagne.
 */
import type { BrickId } from '../../donnees/schemas/briques';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Stack } from '../../etat/joueur';
import { exhaustedActionRefusal } from '../besoins/blocage';
import { eatFrom, heldMeal } from '../besoins/manger';
import { isObjectAbsent } from '../lieux/presents';
import { SIM_HZ } from '../noyau/constantes';
import { startGesture } from '../noyau/gestes';
import { findProp, footprintOf, type PropInstance } from '../noyau/obstacles';
import { takeDesk } from '../rapprochements/index';
import { useService } from '../service/index';
import { refuseVehicle, useVehicle } from '../vehicules/cible';
import { tram } from '../tramway/porte';
import { isAboard } from '../tramway/places';
import type { GameSystem, SimContext } from '../noyau/systemes';
import { sleepThroughNight } from './dormir';
import { gestureOf, gestureTicks } from './geste';
import { postureOf } from './postures';
import { isGroundGone } from './ramasser';
import { declineAlarm, ringAlarm } from './reveil';
import { storePut, storeTake } from './ranger';
import { BRICK_BEHAVIOURS, ENTITY_BEHAVIOURS } from './registre';
import type { ActionId, AimKind } from './types';
import { aimOf, behaviourOf, brickView } from './visee';

/** L'action qu'un geste en cours accomplira à sa fin. Hors de l'état: un geste ne survit pas à une reprise. */
interface Pending {
  readonly kind: AimKind;
  readonly id: string;
  readonly action: ActionId;
  readonly clip: string;
}

const pendings = new WeakMap<object, [Pending | null, Pending | null]>();

function pendingOf(world: object): [Pending | null, Pending | null] {
  let pending = pendings.get(world);
  if (pending === undefined) {
    pending = [null, null];
    pendings.set(world, pending);
  }
  return pending;
}

const PLAYERS: readonly PlayerIndex[] = [0, 1];

/** Prise d'un objet au sol qu'un joueur visait, par lui ou par l'autre: le pas, et ce qu'il vise depuis. */
interface Taken {
  readonly tick: number;
  readonly next: string | null;
}
const taken = new WeakMap<object, [Taken | null, Taken | null]>();

function takenOf(world: object): [Taken | null, Taken | null] {
  let both = taken.get(world);
  if (both === undefined) {
    both = [null, null];
    taken.set(world, both);
  }
  return both;
}

/**
 * Appui parti pour un objet au sol qui vient de disparaître: il ne sert à rien d'autre. `gone`: l'écran
 * montrait encore l'objet; `late`: il montre depuis moins de `pickGraceSeconds` ce que la prise a
 * découvert (`aim`), le doigt était déjà parti. Une cible venue autrement (on s'est tourné vers un
 * habitant) n'est pas retenue. `shown`: le pas que l'écran du joueur montrait à l'appui.
 */
function pressForGround(
  sim: SimContext,
  player: PlayerIndex,
  shown: number,
  aim: string | null,
): 'gone' | 'late' | null {
  const last = takenOf(sim.world)[player];
  if (last === null) return null;
  if (shown < last.tick) return 'gone';
  const grace = sim.content.settings.gestures.pickGraceSeconds * SIM_HZ;
  return shown < last.tick + grace && aim === last.next ? 'late' : null;
}

/** Le meuble de cet identifiant et sa brique, avec l'état modifiable de ses briques. */
function propBrick(
  sim: SimContext,
  id: string,
  brickId: BrickId,
): { prop: PropInstance; target: ReturnType<typeof brickView> } | null {
  const { world, content } = sim;
  const placeContent = content.places[world.common.place];
  const place = world.places[world.common.place];
  if (placeContent === undefined || place === undefined) return null;
  // Un meuble conditionné absent (`when` de la carte) n'existe pas: aucune brique ne s'y joue.
  const prop = isObjectAbsent(sim, id) ? null : findProp(placeContent, place, id);
  const brick =
    prop === null ? undefined : content.props[prop.type]?.bricks.find((b) => b.brick === brickId);
  if (prop === null || brick === undefined) return null;
  return { prop, target: brickView(place, prop, brick) };
}

/** Distance du joueur à l'emprise d'un meuble (m). */
function distanceToProp(sim: SimContext, player: PlayerIndex, prop: PropInstance): number {
  const def = sim.content.props[prop.type];
  if (def === undefined) return Number.POSITIVE_INFINITY;
  const size = footprintOf(def, prop.rotation);
  const { x, y } = sim.world.players[player].body;
  const nx = Math.max(prop.x - size.w / 2, Math.min(x, prop.x + size.w / 2));
  const ny = Math.max(prop.y - size.h / 2, Math.min(y, prop.y + size.h / 2));
  return Math.hypot(x - nx, y - ny);
}

/** Contrôle puis effet d'une action. `clip`: geste qui vient de finir, `null` pour un effet immédiat. */
function perform(
  sim: SimContext,
  player: PlayerIndex,
  kind: AimKind,
  id: string,
  action: ActionId,
  clip: string | null,
): void {
  let refusal: string | null = 'gone';
  let use: (() => void) | null = null;
  if (kind === 'prop') {
    const found =
      action === 'pickup' ||
      action === 'talk' ||
      action === 'vehicle' ||
      action === 'service' ||
      action === 'tram' ||
      action === 'archive'
        ? null
        : propBrick(sim, id, action);
    const behaviour =
      found === null ? undefined : behaviourOf(BRICK_BEHAVIOURS, found.target.params.brick);
    if (found !== null && behaviour !== undefined) {
      refusal =
        clip !== null && behaviour.recheckAtEnd === false
          ? null
          : behaviour.refuse(sim, player, found.target);
      // L'autre a pu changer la cible pendant le geste (plante récoltée): la touche ferait alors autre
      // chose que ce que le joueur a demandé (semer). Un geste qui n'est plus le même ne fait rien.
      const now =
        behaviour.recheckAtEnd === false ? null : behaviour.gesture?.(sim, player, found.target);
      if (clip !== null && refusal === null && now && now.clip !== clip) refusal = 'gone';
      const place = sim.world.places[sim.world.common.place];
      // L'état des briques du meuble, modifiable: créé s'il manquait (meuble sans mémoire).
      const states = place === undefined ? {} : (place.objects[id] ??= {});
      const brick = found.target.params.brick;
      use = (): void => {
        behaviour.use(sim, player, { ...found.target, states });
        sim.emit({ type: 'brick_used', player, target: id, brick });
      };
    }
  } else if (kind === 'vehicle') {
    refusal = refuseVehicle(sim, player, id);
    use = (): void => {
      useVehicle(sim, player, id);
    };
  } else {
    const behaviour = kind === 'ground' ? ENTITY_BEHAVIOURS.pickup : ENTITY_BEHAVIOURS.talk;
    refusal = behaviour.refuse(sim, player, id);
    use = (): void => {
      behaviour.use(sim, player, id);
    };
  }
  if (refusal !== null || use === null) {
    sim.emit({ type: 'refused', player, reason: refusal ?? 'gone', target: id });
    return;
  }
  use();
  if (clip !== null) sim.emit({ type: 'gesture_done', player, clip, target: id });
}

/** Lance l'action sur la cible: le geste s'il y en a un, sinon l'effet tout de suite. */
function begin(
  sim: SimContext,
  player: PlayerIndex,
  kind: AimKind,
  id: string,
  action: ActionId,
  x: number,
  y: number,
): void {
  const actor = sim.world.players[player];
  const dx = x - actor.body.x;
  const dy = y - actor.body.y;
  if (Math.hypot(dx, dy) > 1e-6) actor.body.facing = Math.atan2(dy, dx);
  if (action === 'service') {
    useService(sim, player, id);
    return;
  }
  if (action === 'tram') {
    tram.now()?.useTram(sim, player, id);
    return;
  }
  if (action === 'archive') {
    takeDesk(sim, player, id);
    return;
  }
  const spec = gestureOf(sim, player, kind, id, action);
  if (spec === null) {
    perform(sim, player, kind, id, action, null);
    return;
  }
  const until = sim.world.tick + gestureTicks(sim.content, spec);
  pendingOf(sim.world)[player] = { kind, id, action, clip: spec.clip };
  startGesture(sim, player, { clip: spec.clip, target: id, until, long: spec.long === true });
}

/** Libre d'agir: en journée, debout (ni assis ni à bord d'un véhicule), sans geste ni dialogue en cours. */
function canAct(sim: SimContext, player: PlayerIndex): boolean {
  const { world } = sim;
  const actor = world.players[player];
  if (world.common.phase !== 'day' && world.common.phase !== 'boarding') return false;
  if (actor.gesture !== null || actor.talk !== null) return false;
  if (world.common.travel?.boarded[player] === true) return false;
  const place = world.places[world.common.place];
  if (place === undefined || isAboard(place, player)) return false;
  return postureOf(place, player) === null;
}

/** Les cases d'un rangement à portée du joueur, `null` sinon (rien n'est dit: l'interface a fermé). */
function storeInReach(sim: SimContext, player: PlayerIndex, id: string): (Stack | null)[] | null {
  if (!canAct(sim, player)) return null;
  const found = propBrick(sim, id, 'store');
  if (found === null) return null;
  if (distanceToProp(sim, player, found.prop) > sim.content.settings.reach.action) return null;
  return sim.world.places[sim.world.common.place]?.objects[id]?.store ?? null;
}

/** Finit les gestes arrivés à terme. Rend qui vient de prendre un objet au sol jusqu'au dernier. */
function finishGestures(sim: SimContext): [boolean, boolean] {
  const justTook: [boolean, boolean] = [false, false];
  const pending = pendingOf(sim.world);
  for (const player of PLAYERS) {
    const actor = sim.world.players[player];
    const gesture = actor.gesture;
    if (gesture === null || sim.world.tick < gesture.until) continue;
    const mine = pending[player];
    // Un geste d'un autre système (manger, lot L3) finit chez lui, au même pas, après celui-ci.
    // Passé ce pas, un geste resté là n'a plus de maître (partie reprise en plein geste): on le lève.
    if (mine === null && sim.world.tick <= gesture.until) continue;
    actor.gesture = null;
    pending[player] = null;
    sim.touch('players');
    if (mine === null) continue;
    perform(sim, player, mine.kind, mine.id, mine.action, mine.clip);
    // Ramassage partiel ou refusé: l'objet est toujours là, rien n'a disparu.
    if (mine.kind === 'ground' && isGroundGone(sim, mine.id)) justTook[player] = true;
  }
  return justTook;
}

/** Écrit la cible de chaque joueur dans l'état, quand elle change. */
function updateAims(sim: SimContext, justTook: readonly [boolean, boolean]): void {
  for (const player of PLAYERS) {
    const actor = sim.world.players[player];
    const aim = aimOf(sim, player)?.id ?? null;
    if (justTook[player] || (actor.aim !== null && isGroundGone(sim, actor.aim)))
      takenOf(sim.world)[player] = { tick: sim.world.tick, next: aim };
    if (aim === actor.aim) continue;
    actor.aim = aim;
    sim.touch('players');
  }
}

export const brickSystem: GameSystem = {
  id: 'briques',
  intent(sim, player, intent) {
    if (intent.type === 'act') {
      // À bord, la visée ne garde que le poteau du quai (pour redescendre): `aimOf` filtre.
      const aboard = sim.world.common.travel?.boarded[player] === true;
      const aim = aimOf(sim, player);
      // Couché, une seule action: le réveil de son lit, sans se relever ni se tourner.
      if (aim?.action === 'alarm') {
        perform(sim, player, aim.kind, aim.id, aim.action, null);
        return;
      }
      if (!aboard && !canAct(sim, player)) return;
      const press = pressForGround(sim, player, intent.tick ?? sim.world.tick, aim?.id ?? null);
      if (press !== null && aim?.kind !== 'ground') {
        // En retard: l'écran montre déjà la cible suivante, sa bulle clignote et le prochain appui agit.
        // En retard et sans rien de découvert: aucune bulle à montrer, donc ni refus ni son.
        if (press === 'gone' || aim !== null)
          sim.emit({ type: 'refused', player, reason: press, target: aim?.id ?? null });
        return;
      }
      // Sans cible: un plat en main se mange (cahier 5, CA-09). Le reste (filet, appareil) revient
      // aux autres systèmes.
      if (aim === null) {
        const meal = heldMeal(sim, player);
        if (meal !== null) eatFrom(sim, player, meal.from);
        return;
      }
      if (aim.refusal !== null)
        sim.emit({ type: 'refused', player, reason: aim.refusal, target: aim.id });
      else begin(sim, player, aim.kind, aim.id, aim.action, aim.x, aim.y);
    } else if (intent.type === 'alarm_decline') {
      const aim = aimOf(sim, player);
      if (aim?.action === 'alarm') declineAlarm(sim, player, aim.id);
    } else if (intent.type === 'use_brick') {
      if (!canAct(sim, player)) return;
      const found = propBrick(sim, intent.target, intent.brick);
      if (found === null) return;
      if (distanceToProp(sim, player, found.prop) > sim.content.settings.reach.action) {
        sim.emit({ type: 'refused', player, reason: 'too-far', target: intent.target });
        return;
      }
      const exhausted = exhaustedActionRefusal(sim, player, intent.brick);
      if (exhausted !== null) {
        sim.emit({ type: 'refused', player, reason: exhausted, target: intent.target });
        return;
      }
      begin(sim, player, 'prop', intent.target, intent.brick, found.prop.x, found.prop.y);
    } else if (intent.type === 'store_put') {
      const slots = storeInReach(sim, player, intent.target);
      if (slots !== null) storePut(sim, player, intent.target, slots, intent.from);
    } else if (intent.type === 'store_take') {
      const slots = storeInReach(sim, player, intent.target);
      if (slots !== null) storeTake(sim, player, intent.target, slots, intent.index);
    }
  },
  step(sim) {
    const justTook = finishGestures(sim);
    ringAlarm(sim);
    sleepThroughNight(sim);
    updateAims(sim, justTook);
  },
};
