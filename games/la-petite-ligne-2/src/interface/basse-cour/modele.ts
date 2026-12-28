/**
 * Modèle de vue de l'écran de la basse-cour (interface.md 5.5), pur: trois zones de gauche à
 * droite (la mangeoire, les bêtes, le nid), puis la place libre de la rangée de cartes, le focus,
 * et le geste que dit la bulle. L'achat et le renommage y sont aussi: l'écran ne fait que les jouer.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Look } from '../../simulation/briques/types';
import type { Intent } from '../../simulation/noyau/entrees';
import type { GameEvent } from '../../simulation/noyau/evenements';
import {
  fillRefusal,
  petRefusal,
  renameRefusal,
  shelterView,
  type ShelterView,
} from '../../simulation/elevage/abri';
import { cleanAnimalName } from '../../simulation/elevage/intentions';

/** Un arrêt du focus: la mangeoire, une bête (son numéro), le nid, la place libre (« + »). */
export type CoopFocus =
  | { readonly kind: 'feeder' }
  | { readonly kind: 'animal'; readonly animal: number }
  | { readonly kind: 'nest' }
  | { readonly kind: 'free' };

export type CoopGesture = 'fill' | 'pet' | 'collect' | 'buy';

export interface CoopModel {
  readonly view: ShelterView;
  readonly focus: CoopFocus;
  /** Rang du focus dans `stops`. */
  readonly index: number;
  /** Les zones de la scène, de gauche à droite. */
  readonly zones: readonly CoopFocus[];
  /**
   * Ce que Q et D parcourent: les zones, puis une seule place libre. Elle reste quand l'abri est
   * plein, pour que l'écran dise « Plus de place » avant l'appui.
   */
  readonly stops: readonly CoopFocus[];
  readonly gesture: CoopGesture;
  /** Clé de refus du geste (`no-feed`, `already-petted`...), `null`: l'appui agit. */
  readonly refusal: string | null;
  /** Prix d'une bête (centimes). */
  readonly price: number;
}

export function zonesOf(view: ShelterView): CoopFocus[] {
  return [
    { kind: 'feeder' },
    ...view.animals.map((animal): CoopFocus => ({ kind: 'animal', animal: animal.id })),
    { kind: 'nest' },
  ];
}

export function stopsOf(view: ShelterView): CoopFocus[] {
  return [...zonesOf(view), { kind: 'free' }];
}

/** Rang de ce focus dans l'abri tel qu'il est maintenant (une bête arrivée ne le déplace pas). */
export function stopIndex(view: ShelterView, focus: CoopFocus): number {
  const at = stopsOf(view).findIndex(
    (stop) =>
      stop.kind === focus.kind &&
      (stop.kind !== 'animal' || (focus.kind === 'animal' && stop.animal === focus.animal)),
  );
  return Math.max(0, at);
}

export function coopModel(
  look: Look,
  player: PlayerIndex,
  target: string,
  index: number,
): CoopModel | null {
  const view = shelterView(look, target);
  if (view === null) return null;
  const zones = zonesOf(view);
  const stops = stopsOf(view);
  const price = look.content.species[view.species]?.price ?? 0;
  const at = Math.max(0, Math.min(stops.length - 1, index));
  const focus = stops[at] ?? { kind: 'feeder' };
  let gesture: CoopGesture;
  let refusal: string | null;
  if (focus.kind === 'feeder') {
    gesture = 'fill';
    refusal = fillRefusal(look, player, target);
  } else if (focus.kind === 'animal') {
    gesture = 'pet';
    refusal = petRefusal(look, player, target, focus.animal);
  } else if (focus.kind === 'nest') {
    gesture = 'collect';
    refusal = view.nest.count === 0 ? 'nest-empty' : null;
  } else {
    gesture = 'buy';
    refusal =
      view.animals.length >= view.places
        ? 'shelter-full'
        : look.world.players[player].money < price
          ? 'not-enough-money'
          : null;
  }
  return { view, focus, index: at, zones, stops, gesture, refusal, price };
}

/** L'achat en cours de cette machine: un appui, une poule, même si l'hôte tarde à répondre. */
export interface Purchase {
  /** Appui sur « + »: l'intention à envoyer, `null` si refusé ou si la réponse est attendue. */
  press(model: CoopModel, target: string, now: number): Intent | null;
  onEvent(event: GameEvent, me: PlayerIndex, target: string): void;
  /** La bête achetée vient de paraître dans l'abri: le focus à prendre (une seule fois). */
  arrival(view: ShelterView): CoopFocus | null;
  waiting(now: number): boolean;
  reset(): void;
}

export function createPurchase(waitMs: number): Purchase {
  let askedAt: number | null = null;
  /** Numéro de la bête annoncée; l'état qui la montre peut arriver après l'événement. */
  let arrived: number | null = null;
  const waiting = (now: number): boolean => askedAt !== null && now - askedAt < waitMs;
  const reset = (): void => {
    askedAt = null;
    arrived = null;
  };
  return {
    waiting,
    reset,
    press(model, target, now) {
      if (model.focus.kind !== 'free' || model.refusal !== null || waiting(now)) return null;
      askedAt = now;
      arrived = null;
      return { type: 'animal_buy', target };
    },
    onEvent(event, me, target) {
      if (askedAt === null || !('target' in event) || event.target !== target) return;
      if (event.type === 'animal_arrived' && event.by === me) arrived = event.animal;
      else if (event.type === 'refused' && event.player === me) reset();
    },
    arrival(view) {
      const animal = arrived;
      if (animal === null || !view.animals.some((one) => one.id === animal)) return null;
      reset();
      return { kind: 'animal', animal };
    },
  };
}

/** Ce que devient un nom validé: rien à changer, un refus à dire, ou l'intention à envoyer. */
export type RenameDraft =
  | { readonly kind: 'same' }
  | { readonly kind: 'refused'; readonly reason: string }
  | { readonly kind: 'send'; readonly intent: Intent };

export function renameDraft(look: Look, target: string, animal: number, raw: string): RenameDraft {
  const name = cleanAnimalName(raw);
  const reason = renameRefusal(look, target, animal, raw);
  if (reason !== null || name === null) return { kind: 'refused', reason: reason ?? 'name-empty' };
  const current = shelterView(look, target)?.animals.find((one) => one.id === animal)?.name;
  if (current === name) return { kind: 'same' };
  return { kind: 'send', intent: { type: 'animal_rename', target, animal, name } };
}
