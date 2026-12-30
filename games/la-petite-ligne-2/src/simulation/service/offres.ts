/**
 * Ce que la touche d'action offre à un poste devant chaque meuble du service. Pur: l'hôte s'en
 * sert pour agir, l'invité pour montrer la même bulle. Un poste ne vise que ses meubles: la
 * cuisine ne se voit jamais offrir une table, la salle jamais un feu.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ServiceDef } from '../../donnees/schemas/service';
import type { ReadonlyWorld } from '../../etat/monde';
import type { GestureSpec } from '../briques/types';
import {
  chosenOf,
  isWanted,
  moodOf,
  platesToTake,
  serviceOf,
  tableOfObject,
  ticketsToStart,
  type ReadonlyService,
} from './lecture';
import { SERVICE } from './reglages';

export type OfferAct =
  | 'swap'
  | 'take-order'
  | 'serve'
  | 'bread'
  | 'rush'
  | 'clear'
  | 'set'
  | 'fold'
  | 'pick-plate'
  | 'toss'
  | 'put-back'
  | 'pick-bell'
  | 'serve-bell'
  | 'drop-dirty'
  | 'start-dish'
  | 'plate-dish'
  | 'garnish'
  | 'mise'
  | 'put-plate'
  | 'wash';

export interface Offer {
  readonly act: OfferAct;
  readonly object: string;
  readonly verb: string;
  /** Clé de texte de ce qui manque, `null`: l'appui agit. */
  readonly refusal: string | null;
  readonly table?: number;
  readonly ticket?: number;
  /** Un second ticket du même plat, cuit du même geste (niveaux `batch`). */
  readonly also?: number;
}

interface Look {
  readonly content: Content;
  readonly world: ReadonlyWorld;
}

/** Les meubles que ce poste peut viser, dans l'ordre de la fiche. */
export function postObjects(def: ServiceDef, post: 'salle' | 'cuisine'): readonly string[] {
  const { room } = def;
  return post === 'salle'
    ? [...room.tables.map((t) => t.table), room.pass, room.hooks.salle]
    : [...room.cook, ...room.prep, room.sink, room.pass, room.hooks.cuisine];
}

/** Le ticket à faire du même plat, qui part avec celui-ci, `null`: aucun, ou pas à ce niveau. */
function twinOf(state: ReadonlyService, def: ServiceDef, id: number): number | null {
  if (def.levels.find((l) => l.stars === state.stars)?.batch !== true) return null;
  const dish = state.tickets.find((t) => t.id === id)?.dish;
  const twin = state.tickets.find((t) => t.id !== id && t.state === 'todo' && t.dish === dish);
  return twin?.id ?? null;
}

function hookOffer(state: ReadonlyService, player: PlayerIndex, object: string): Offer {
  const mine = state.swap?.by === player;
  return {
    act: 'swap',
    object,
    verb: mine ? 'Garder ma casquette' : 'Passer ma casquette',
    refusal: state.carry[player] === null ? null : 'service-hands-full',
  };
}

function salleOffer(
  state: ReadonlyService,
  tick: number,
  def: ServiceDef,
  player: PlayerIndex,
  object: string,
): Offer | null {
  const carry = state.carry[player];
  if (object === def.room.pass) {
    if (carry?.what === 'dirty')
      return { act: 'drop-dirty', object, verb: 'Rendre la vaisselle', refusal: null };
    // Reposer ce qu'on a pris par erreur: X, qui jette, n'est jamais la seule issue.
    if (carry !== null)
      return {
        act: 'put-back',
        object,
        verb: carry.what === 'plate' ? `Reposer le ${String(carry.ticket)}` : 'Reposer la cloche',
        refusal: null,
        ...(carry.what === 'plate' ? { ticket: carry.ticket } : {}),
      };
    const take = chosenOf(platesToTake(state), state.pick[player]);
    const first = state.tickets.find((t) => t.id === take);
    const wanted = first !== undefined && isWanted(state, first);
    const bell = state.bell?.state === 'pass';
    // Personne ne l'attend plus: elle se retire, mais ne passe devant rien (sauf si on la choisit).
    if (first !== undefined && !wanted && (!bell || state.pick[player] === first.id))
      return {
        act: 'toss',
        object,
        verb: `Retirer le ${String(first.id)}: client parti`,
        refusal: null,
        ticket: first.id,
      };
    if (first === undefined || !wanted)
      // L'assiette oubliée passe après toutes les autres: personne ne l'attend.
      return bell
        ? {
            act: 'pick-bell',
            object,
            verb: 'Soulever la cloche',
            refusal: null,
          }
        : state.napkins < SERVICE.napkin.max
          ? { act: 'fold', object, verb: 'Plier une serviette', refusal: null }
          : null;
    return {
      act: 'pick-plate',
      object,
      verb: `Prendre le ${String(first.id)}`,
      refusal: null,
      ticket: first.id,
    };
  }
  const table = tableOfObject(def, object);
  if (table === null) return null;
  const current = state.tables.find((t) => t.id === table);
  if (current === undefined) return null;
  const free = carry === null ? null : 'service-hands-full';
  if (current.state === 'bare')
    return { act: 'set', object, verb: 'Dresser la table', refusal: free, table };
  if (current.state === 'dirty')
    return { act: 'clear', object, verb: 'Débarrasser', refusal: free, table };
  const client = state.clients.find((c) => c.table === table && c.state !== 'gone');
  if (client === undefined) return null;
  if (carry?.what === 'bell')
    return client.state === 'reading' || client.state === 'calling'
      ? { act: 'serve-bell', object, verb: 'Servir la cloche', refusal: null, table }
      : null;
  if (client.state === 'calling')
    return { act: 'take-order', object, verb: 'Prendre la commande', refusal: free, table };
  if (client.state === 'waiting' && carry?.what === 'plate')
    return { act: 'serve', object, verb: 'Servir', refusal: null, table, ticket: carry.ticket };
  // Il s'impatiente et son plat n'est pas commencé: presser la cuisine passe avant le pain.
  const ticket = state.tickets.find((t) => t.client === client.id);
  if (
    client.state === 'waiting' &&
    moodOf(client, tick) !== 'calm' &&
    carry === null &&
    ticket?.state === 'todo' &&
    !ticket.rushed &&
    def.levels.find((l) => l.stars === state.stars)?.rush === true
  )
    return {
      act: 'rush',
      object,
      verb: 'Relancer la cuisine',
      refusal: null,
      table,
      ticket: ticket.id,
    };
  if (client.state === 'waiting' && carry === null && !client.bread)
    return { act: 'bread', object, verb: 'Poser du pain', refusal: null, table };
  return null;
}

function cuisineOffer(
  content: Content,
  world: ReadonlyWorld,
  state: ReadonlyService,
  def: ServiceDef,
  player: PlayerIndex,
  object: string,
): Offer | null {
  const carry = state.carry[player];
  const plate = carry?.what === 'plate' ? carry.ticket : null;
  const { room } = def;
  const held = state.tickets.find((t) => t.id === plate);
  // L'assiette d'un client parti se vide à la plonge, ou se retire du feu: elle n'occupe plus rien.
  const gone = (t: { readonly id: number }): Offer => ({
    act: 'toss',
    object,
    verb: `Retirer le ${String(t.id)}: client parti`,
    refusal: null,
    ticket: t.id,
  });
  if (object === room.sink && held !== undefined && !isWanted(state, held)) return gone(held);
  if (object === room.pass) {
    if (plate === null) return null;
    const waiting = state.tickets.filter((t) => t.state === 'pass' && isWanted(state, t)).length;
    return {
      act: 'put-plate',
      object,
      verb: 'Poser au passe-plat',
      refusal: waiting >= SERVICE.passCapacity ? 'service-pass-full' : null,
      ticket: plate,
    };
  }
  if (object === room.sink) {
    if (state.plates.dirty === 0) return null;
    return {
      act: 'wash',
      object,
      verb: 'Laver une assiette',
      refusal: carry === null ? null : 'service-hands-full',
    };
  }
  const noPlate = state.plates.clean === 0 ? 'service-no-plate' : null;
  if (room.cook.includes(object)) {
    const on = state.tickets.find((t) => t.station === object && t.state === 'cooking');
    if (on !== undefined && carry === null && !isWanted(state, on)) return gone(on);
    if (on !== undefined)
      return {
        act: 'plate-dish',
        object,
        verb: `Dresser le ${String(on.id)}`,
        refusal:
          carry !== null
            ? 'service-hands-full'
            : world.tick < on.until
              ? 'service-cooking'
              : noPlate,
        ticket: on.id,
      };
    const next = chosenOf(ticketsToStart(content, state, 'cook'), state.pick[player]);
    if (next === null) return null;
    const twin = twinOf(state, def, next);
    return {
      act: 'start-dish',
      object,
      verb: `Cuire le ${String(next)}${twin === null ? '' : ` et le ${String(twin)}`}`,
      refusal: carry === null ? null : 'service-hands-full',
      ticket: next,
      ...(twin === null ? {} : { also: twin }),
    };
  }
  if (!room.prep.includes(object)) return null;
  if (plate !== null) {
    const ticket = state.tickets.find((t) => t.id === plate);
    const recipe = ticket === undefined ? undefined : content.recipes[ticket.dish];
    if (ticket === undefined || ticket.garnished) return null;
    // « Sans beurre »: il n'y a rien à ajouter. Plus de garniture: on en coupe, l'assiette à côté.
    if (ticket.plain) return null;
    if (state.garnishes === 0)
      return { act: 'mise', object, verb: 'Couper des garnitures', refusal: null };
    return {
      act: 'garnish',
      object,
      verb: `Ajouter: ${recipe?.service?.garnish ?? ''}`,
      refusal: null,
      ticket: plate,
    };
  }
  const next = chosenOf(ticketsToStart(content, state, 'prep'), state.pick[player]);
  if (next === null)
    return state.garnishes >= SERVICE.garnish.max
      ? null
      : { act: 'mise', object, verb: 'Couper des garnitures', refusal: null };
  return {
    act: 'start-dish',
    object,
    verb: `Préparer le ${String(next)}`,
    refusal: noPlate,
    ticket: next,
  };
}

/** Ce que ce joueur ferait devant ce meuble du service, `null`: rien. */
export function offerAt(look: Look, player: PlayerIndex, object: string): Offer | null {
  const offer = openOffer(look, player, object);
  // L'image de l'autre est encore au noir: le service l'attend.
  const held = serviceOf(look)?.state.heldAt !== undefined;
  return offer !== null && held ? { ...offer, refusal: 'service-held' } : offer;
}

function openOffer(look: Look, player: PlayerIndex, object: string): Offer | null {
  const found = serviceOf(look);
  if (found?.state.phase !== 'open') return null;
  const { state, def } = found;
  const post = state.posts[player];
  if (post === null || state.work[player] !== null) return null;
  if (object === def.room.hooks[post]) return hookOffer(state, player, object);
  return post === 'salle'
    ? salleOffer(state, look.world.tick, def, player, object)
    : cuisineOffer(look.content, look.world, state, def, player, object);
}

const WORK_OF: Readonly<Partial<Record<OfferAct, keyof typeof SERVICE.work>>> = {
  'take-order': 'order',
  bread: 'bread',
  clear: 'clear',
  set: 'set',
  fold: 'fold',
  garnish: 'garnish',
  wash: 'wash',
};

/** Le geste que lancerait l'appui, pour la prédiction de l'invité; `null`: aucun, ou un mini-jeu. */
export function serviceGesture(
  look: Look,
  player: PlayerIndex,
  object: string,
): GestureSpec | null {
  const act = offerAt(look, player, object)?.act;
  const kind = act === undefined ? undefined : WORK_OF[act];
  if (kind === undefined) return null;
  const spec = SERVICE.work[kind];
  const napkins = serviceOf(look)?.state.napkins ?? 0;
  return kind === 'set' && napkins > 0 ? { ...spec, seconds: SERVICE.napkin.set } : spec;
}

/** Permis, mais rien n'oblige à le faire: ne compte pas comme du travail en attente. */
const OPTIONAL: ReadonlySet<OfferAct> = new Set(['swap', 'rush', 'put-back']);

/**
 * Ce qui attend ce poste en ce moment, où que soit le joueur: ce qui peut se faire tout de suite
 * (le crochet, la relance et ce qu'on repose à part). Vide: il n'a rien à faire. Lu par la mesure du rythme et par les robots.
 */
export function pendingOffers(look: Look, player: PlayerIndex): Offer[] {
  const found = serviceOf(look);
  const post = found?.state.posts[player] ?? null;
  if (found === null || post === null) return [];
  const out: Offer[] = [];
  for (const object of postObjects(found.def, post)) {
    const offer = offerAt(look, player, object);
    if (offer !== null && offer.refusal === null && !OPTIONAL.has(offer.act)) out.push(offer);
  }
  return out;
}
