/**
 * Lecture des petites demandes d'après l'état transmis (faits de la mémoire) et les données: pure,
 * la même chez l'hôte et chez l'invité. Le rendu et l'interface y lisent la demande du jour.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { RequestDef } from '../../donnees/schemas/demande';
import type { SceneDef } from '../../donnees/schemas/scene';
import type { ReadonlyWorld } from '../../etat/monde';
import { isOffstage } from '../../etat/habitants';
import { evaluate } from '../regles/conditions';
import { recall } from '../regles/memoire';
import { REQUESTS, requestKey } from './reglages';

/** Une demande ouverte aujourd'hui: qui la fait, ce qu'elle attend. */
export interface OpenRequest {
  readonly request: RequestDef;
  readonly villager: string;
}

function textFact(world: ReadonlyWorld, key: string): string | null {
  const v = recall(world, key)?.v;
  return typeof v === 'string' ? v : null;
}

/** La demande du jour du lieu courant et son état, `null` s'il n'y en a pas aujourd'hui. */
export function todaysRequest(
  content: Content,
  world: ReadonlyWorld,
): { readonly request: RequestDef; readonly state: string } | null {
  const place = world.common.place;
  const requests = content.places[place]?.requests;
  if (requests === null || requests === undefined) return null;
  if (recall(world, requestKey(place, REQUESTS.facts.day))?.v !== world.common.day) return null;
  const id = textFact(world, requestKey(place, REQUESTS.facts.today));
  const state = textFact(world, requestKey(place, REQUESTS.facts.state));
  const request = requests.list.find((r) => r.id === id);
  return request === undefined || state === null ? null : { request, state };
}

/**
 * La demande à annoncer en bulle au-dessus de son habitant: ouverte (ni honorée, ni suspendue par
 * une scène) et l'habitant est là. Un habitant hors champ (chez lui, pas encore arrivé) n'en porte pas.
 */
export function openRequest(content: Content, world: ReadonlyWorld): OpenRequest | null {
  const today = todaysRequest(content, world);
  if (today?.state !== REQUESTS.states.open) return null;
  const villager = world.places[world.common.place]?.villagers[today.request.villager];
  if (villager === undefined || isOffstage(villager.life?.presence)) return null;
  return { request: today.request, villager: today.request.villager };
}

/** La demande ouverte de cet habitant, `null` s'il ne demande rien. */
export function requestOf(
  look: { readonly content: Content; readonly world: ReadonlyWorld },
  villager: string,
): RequestDef | null {
  const today = todaysRequest(look.content, look.world);
  return today?.state === REQUESTS.states.open && today.request.villager === villager
    ? today.request
    : null;
}

/** La demande ouverte de cet habitant, si ce joueur a de quoi la remettre; sinon `null`. */
export function requestToHandOver(
  look: { readonly content: Content; readonly world: ReadonlyWorld },
  player: PlayerIndex,
  villager: string,
): RequestDef | null {
  const request = requestOf(look, villager);
  if (request === null) return null;
  const { item, count } = request;
  const has = evaluate({ ...look, actor: player }, { type: 'item_in_bag', item, count });
  return has ? request : null;
}

/** Habitants qui parlent ou bougent dans une scène (un habitant du lieu, jamais un rôle ni le récit). */
export function sceneCast(scene: SceneDef): Set<string> {
  const cast = new Set<string>();
  for (const beat of scene.beats) {
    if (beat.do === 'say' || beat.do === 'walk' || beat.do === 'emote') cast.add(beat.who);
    else if (beat.do === 'camera' && 'villager' in beat.focus) cast.add(beat.focus.villager);
  }
  return cast;
}
