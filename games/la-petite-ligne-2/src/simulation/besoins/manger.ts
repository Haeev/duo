/**
 * Manger (cahier 4.4 et 5, CA-09): depuis le sac (intention `eat`) ou par la touche d'action, un
 * plat en main et sans cible. Un plat qui n'apporterait rien (ventre plein, souffle plein) n'est
 * pas consommé. Lectures pures partagées: l'hôte s'en sert pour agir, l'interface pour montrer
 * « Manger » avant l'appui ou griser le bouton avec sa raison.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Look } from '../briques/types';
import { postureOf } from '../briques/postures';
import { SIM_HZ } from '../noyau/constantes';
import type { SimContext } from '../noyau/systemes';
import { awaitedByQuest } from '../quetes/attendus';
import { RULES } from '../regles/reglages';
import type { SlotRef } from '../sac/cases';
import { stackAt, takeOne } from '../sac/inventaire';
import { gestureInReach } from '../scenes/portee';
import { postOf } from '../service/lecture';
import { isAboard } from '../tramway/places';
import { applyFoodStamina, staminaCapacity } from './endurance';
import { relieveNeed } from './soins';

/** Ce renfort apporterait quelque chose: aucun d'actif, plus fort, ou l'actif touche à sa fin. */
function boostHelps(
  active: { readonly strength: number; readonly until: number } | null,
  offered: { readonly strength: number; readonly seconds: number },
  tick: number,
): boolean {
  if (active === null || tick >= active.until || offered.strength > active.strength) return true;
  const left = (active.until - tick) / SIM_HZ;
  return left <= offered.seconds * RULES.needs.eating.renewBelow;
}

/** Pourquoi ce joueur ne peut pas manger cet objet maintenant (clé de texte), `null`: il peut. */
export function eatRefusal(
  look: Look,
  player: PlayerIndex,
  item: string | null,
): 'not-edible' | 'not-hungry' | null {
  const food = item === null ? null : (look.content.items[item]?.food ?? null);
  if (food === null) return 'not-edible';
  const state = look.world.players[player];
  const { fullFrom, staminaGap } = RULES.needs.eating;
  const { tick } = look.world;
  const mods = state.staminaMods;
  if (food.hunger > 0 && state.needs.hunger < fullFrom) return null;
  const { capacity, recovery, refill } = food.stamina ?? {};
  if (
    capacity !== undefined &&
    boostHelps(
      mods.capacity && { strength: mods.capacity.extra, until: mods.capacity.until },
      { strength: capacity.extra, seconds: capacity.seconds },
      tick,
    )
  )
    return null;
  if (
    recovery !== undefined &&
    boostHelps(
      mods.recovery && { strength: mods.recovery.factor, until: mods.recovery.until },
      { strength: recovery.factor, seconds: recovery.seconds },
      tick,
    )
  )
    return null;
  const missing = staminaCapacity(mods, tick) - state.stamina;
  return refill !== undefined && missing > staminaGap ? null : 'not-hungry';
}

/** Une scène se raconte, ou demande un geste à ce joueur là où il est: la touche d'action est à elle. */
function sceneHasKey(look: Look, player: PlayerIndex): boolean {
  const run = look.world.common.story?.scene;
  if (run === null || run === undefined) return false;
  const beat = look.content.places[run.place]?.scenes[run.id]?.beats[run.beat];
  if (beat === undefined) return false;
  return beat.do !== 'await' || gestureInReach(look, player);
}

/** Gardé pour l'histoire: la touche d'action ne le mange pas, le sac si. */
export function keptMeal(look: Look, player: PlayerIndex, item: string): boolean {
  return look.content.items[item]?.story === true || awaitedByQuest(look, player, item);
}

/**
 * Le plat que la touche d'action ferait manger à ce joueur quand elle n'a pas de cible (à
 * l'appelant de l'avoir vérifié), avec la raison d'un refus; `null`: rien à manger en main, ou le
 * joueur est occupé (assis, à bord, en geste, en conversation, au service, dans une scène). Un plat
 * d'histoire, ou qu'une étape en cours attend, ne se mange que depuis le sac.
 */
export function heldMeal(
  look: Look,
  player: PlayerIndex,
): { readonly from: SlotRef; readonly item: string; readonly refusal: string | null } | null {
  const { world, content } = look;
  if (world.common.phase !== 'day' && world.common.phase !== 'boarding') return null;
  const actor = world.players[player];
  if (actor.selected === null || actor.gesture !== null || actor.talk !== null) return null;
  const stack = actor.toolbar[actor.selected] ?? null;
  if (stack === null || (content.items[stack.item]?.food ?? null) === null) return null;
  const place = world.places[world.common.place];
  if (place === undefined || world.common.travel?.boarded[player] === true) return null;
  if (postureOf(place, player) !== null || isAboard(place, player)) return null;
  if (postOf(look, player) !== null || sceneHasKey(look, player)) return null;
  // Le ventre plein d'abord: le sac refuserait aussi, inutile d'y renvoyer.
  const full = eatRefusal(look, player, stack.item);
  return {
    from: { area: 'toolbar', index: actor.selected },
    item: stack.item,
    refusal: full ?? (keptMeal(look, player, stack.item) ? 'quest-meal' : null),
  };
}

/** Mange un exemplaire de cette case, ou dit pourquoi non sans rien consommer. */
export function eatFrom(sim: SimContext, player: PlayerIndex, from: SlotRef): void {
  const state = sim.world.players[player];
  const stack = stackAt(state, from);
  const food = stack === null ? null : (sim.content.items[stack.item]?.food ?? null);
  const refusal = eatRefusal(sim, player, stack?.item ?? null);
  if (stack === null || food === null || refusal !== null) {
    sim.emit({ type: 'refused', player, reason: refusal ?? 'not-edible', target: null });
    return;
  }
  const { item } = stack;
  takeOne(state, from);
  relieveNeed(sim, player, 'hunger', food.hunger);
  if (food.stamina !== undefined) applyFoodStamina(sim, player, food.stamina);
  sim.touch('players');
  sim.emit({ type: 'ate', player, item });
}
