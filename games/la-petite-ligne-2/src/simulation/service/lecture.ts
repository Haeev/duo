/**
 * Lecture d'un service, sans rien modifier: ouverture, et surtout ce que CHAQUE POSTE a le droit
 * de voir. L'état partagé est le même sur les deux machines (l'hôte fait foi, la sauvegarde le
 * garde entier), mais l'interface et le rendu ne lisent que `serviceView`: la salle n'y trouve
 * jamais le texte d'un ticket, la cuisine jamais une table ni un client.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type {
  ClientTypeDef,
  Post,
  ServiceDef,
  ServiceLevelDef,
} from '../../donnees/schemas/service';
import type { DeepReadonly, ReadonlyWorld } from '../../etat/monde';
import type { ServiceClient, ServiceState, ServiceTicket } from '../../etat/service';
import { SIM_HZ } from '../noyau/constantes';
import { evaluateAll } from '../regles/conditions';
import { recall } from '../regles/memoire';
import { dishStation, hintText, ticketText, type DishStation } from './plats';
import { SERVICE } from './reglages';

export interface ServiceLook {
  readonly content: Content;
  readonly world: ReadonlyWorld;
}

export type ReadonlyService = DeepReadonly<ServiceState>;

export function serviceKey(service: string, key: string): string {
  return `${SERVICE.memory.head}.${service}.${key}`;
}

/** Le service en cours dans le lieu où l'on joue et sa fiche, `null` hors service. */
export function serviceOf(
  look: ServiceLook,
): { readonly state: ReadonlyService; readonly def: ServiceDef } | null {
  const place = look.world.common.place;
  const state = look.world.places[place]?.service;
  if (state === undefined) return null;
  const def = look.content.places[place]?.services[state.id];
  return def === undefined ? null : { state, def };
}

/** Pourquoi on ne peut pas prendre son tablier maintenant (clé de texte), `null`: on peut. */
export function closedReason(look: ServiceLook, def: ServiceDef): string | null {
  const { world, content } = look;
  if (!evaluateAll({ world, content, actor: null }, def.when)) return 'service-locked';
  if (recall(world, serviceKey(def.id, SERVICE.memory.day))?.v === world.common.day)
    return 'service-done-today';
  if (world.minutes < def.from || world.minutes >= def.to) return 'service-hours';
  if (world.minutes > def.lastStart) return 'service-too-late';
  return null;
}

/** Types de clients admis à ce niveau, par identifiant. */
export function admittedTypes(
  clients: Readonly<Record<string, ClientTypeDef>>,
  level: Pick<ServiceLevelDef, 'minPatience'>,
): string[] {
  return Object.keys(clients)
    .filter((id) => (clients[id]?.patience ?? 0) >= level.minPatience)
    .sort();
}

/** Numéros des tables ouvertes à ce niveau, dans l'ordre de la fiche. */
export function tableObject(def: ServiceDef, table: number): string | null {
  return def.room.tables[table - 1]?.table ?? null;
}

export function tableOfObject(def: ServiceDef, object: string): number | null {
  const index = def.room.tables.findIndex((t) => t.table === object);
  return index < 0 ? null : index + 1;
}

/** Humeur d'un client qui attend, d'après ce qui lui reste de patience. */
export type Mood = 'calm' | 'uneasy' | 'angry';

/** Part de patience restante d'un client qui attend (1: il vient d'appeler, 0: il se lève). */
export function patienceLeft(client: DeepReadonly<ServiceClient>, tick: number): number {
  const span = client.until - client.since;
  return span <= 0 ? 0 : Math.max(0, Math.min(1, (client.until - tick) / span));
}

export function moodOf(client: DeepReadonly<ServiceClient>, tick: number): Mood {
  if (client.state !== 'calling' && client.state !== 'waiting') return 'calm';
  const left = patienceLeft(client, tick);
  const { calm, uneasy } = SERVICE.client.mood;
  return left > calm ? 'calm' : left > uneasy ? 'uneasy' : 'angry';
}

// ---------- Ce que voit la salle

export interface SalleClient {
  /** Numéro d'ordre, pour suivre le même client d'une image à l'autre (jamais affiché). */
  readonly key: number;
  readonly name: string;
  readonly state: 'reading' | 'calling' | 'waiting' | 'eating';
  readonly mood: Mood;
  /** Ce qu'il dit en ce moment. */
  readonly says: string | null;
  /** La vignette, une fois la commande prise. */
  readonly order: string | null;
}

export interface SalleTable {
  readonly number: number;
  readonly object: string;
  readonly state: 'bare' | 'set' | 'taken' | 'dirty';
  readonly client: SalleClient | null;
}

interface CommonView {
  readonly service: string;
  readonly stars: number;
  /** Avancement du service, de 0 à 1, et secondes réelles qui restent. */
  readonly progress: number;
  readonly secondsLeft: number;
  readonly partner: PlayerIndex;
  /** Échange demandé: par soi (`mine`) ou par l'autre, et les secondes qui restent. */
  readonly swap: { readonly mine: boolean; readonly seconds: number } | null;
  /** Mi-service passée sans échange: le crochet appelle. */
  readonly swapDue: boolean;
}

export interface SalleView extends CommonView {
  readonly post: 'salle';
  readonly tables: readonly SalleTable[];
  /** Clients debout à l'entrée, faute de table dressée. */
  readonly door: number;
  /** Les assiettes du passe-plat: leur numéro, rien d'autre. */
  readonly pass: readonly number[];
  readonly carry:
    { readonly what: 'plate'; readonly ticket: number } | { readonly what: 'dirty' } | null;
  readonly served: number;
  readonly tips: number;
}

// ---------- Ce que voit la cuisine

export interface CuisineTicket {
  readonly number: number;
  /** Le texte exact: « Sandre meunière, sans citron ». */
  readonly text: string;
  readonly at: DishStation;
  readonly state: ServiceTicket['state'];
  /** Meuble où il se fait. */
  readonly station: string | null;
  /** Cuisson, de 0 à 1 (1: à dresser); au-delà il est trop cuit (`over`). */
  readonly cooked: number;
  readonly over: boolean;
  /** Garniture du plat, et si l'assiette l'a reçue. */
  readonly garnish: string;
  readonly garnished: boolean;
}

export interface CuisineView extends CommonView {
  readonly post: 'cuisine';
  readonly tickets: readonly CuisineTicket[];
  readonly plates: { readonly clean: number; readonly dirty: number };
  /** Garnitures prêtes à poser. */
  readonly garnishes: number;
  /** Ses assiettes posées au passe-plat, pas encore prises. */
  readonly pass: readonly number[];
  readonly carry: { readonly what: 'plate'; readonly ticket: number } | null;
}

export type ServiceView = SalleView | CuisineView;

function clientSays(
  content: Content,
  place: string,
  client: DeepReadonly<ServiceClient>,
  tick: number,
): string | null {
  const type = content.places[place]?.clients[client.type];
  if (type === undefined) return null;
  if (client.state === 'reading') return type.arrival;
  if (client.state === 'waiting' && moodOf(client, tick) !== 'calm') return type.tic;
  return null;
}

/** Ce que ce joueur voit du service, d'après son poste; `null`: il n'y est pas. */
export function serviceView(look: ServiceLook, player: PlayerIndex): ServiceView | null {
  const found = serviceOf(look);
  if (found === null) return null;
  const { state, def } = found;
  const post = state.posts[player];
  if (state.phase !== 'open' || post === null) return null;
  const { world, content } = look;
  const tick = world.tick;
  const span = Math.max(1, state.end - state.start);
  const progress = Math.max(0, Math.min(1, (tick - state.start) / span));
  const common: CommonView = {
    service: def.id,
    stars: state.stars,
    progress,
    secondsLeft: Math.max(0, (state.end - tick) / SIM_HZ),
    partner: player === 0 ? 1 : 0,
    swap:
      state.swap === null
        ? null
        : {
            mine: state.swap.by === player,
            seconds: Math.max(0, (state.swap.until - tick) / SIM_HZ),
          },
    swapDue: state.halfTold && state.tally.swaps === 0,
  };
  const onPass = state.tickets.filter((t) => t.state === 'pass').map((t) => t.id);
  const carry = state.carry[player];
  return post === 'salle'
    ? salleView(look, state, def, common, onPass, carry)
    : cuisineView(content, state, common, onPass, carry, tick, state.carry[common.partner]);
}

function salleView(
  { content, world }: ServiceLook,
  state: ReadonlyService,
  def: ServiceDef,
  common: CommonView,
  pass: readonly number[],
  carry: ReadonlyService['carry'][number],
): SalleView {
  const place = world.common.place;
  const types = content.places[place]?.clients ?? {};
  const seated = (table: number): SalleClient | null => {
    const client = state.clients.find((c) => c.table === table && c.state !== 'gone');
    if (client === undefined) return null;
    const at = client.state;
    if (at !== 'reading' && at !== 'calling' && at !== 'waiting' && at !== 'eating') return null;
    const name = types[client.type]?.name ?? client.type;
    const recipe = content.recipes[client.dish];
    const ordered = at === 'waiting' || at === 'eating';
    return {
      key: client.id,
      name,
      state: at,
      mood: moodOf(client, world.tick),
      says: clientSays(content, place, client, world.tick),
      order: ordered && recipe !== undefined ? hintText(recipe, client.plain, name) : null,
    };
  };
  return {
    ...common,
    post: 'salle',
    tables: state.tables.map((t) => ({
      number: t.id,
      object: tableObject(def, t.id) ?? '',
      state: t.state,
      client: seated(t.id),
    })),
    door: state.clients.filter((c) => c.state === 'door').length,
    pass,
    carry:
      carry === null
        ? null
        : carry.what === 'plate'
          ? { what: 'plate', ticket: carry.ticket }
          : { what: 'dirty' },
    served: state.tally.served,
    tips: state.tally.tips,
  };
}

function cuisineView(
  content: Content,
  state: ReadonlyService,
  common: CommonView,
  pass: readonly number[],
  carry: ReadonlyService['carry'][number],
  tick: number,
  taken: ReadonlyService['carry'][number],
): CuisineView {
  const cookTicks = SERVICE.dish.cook * SIM_HZ;
  const tickets: CuisineTicket[] = [];
  for (const t of state.tickets) {
    const recipe = content.recipes[t.dish];
    if (recipe === undefined || t.state === 'pass') continue;
    // La salle l'a emportée: pour la cuisine, ce ticket est fini.
    if (taken?.what === 'plate' && taken.ticket === t.id) continue;
    tickets.push({
      number: t.id,
      text: ticketText(recipe, t.plain),
      at: dishStation(recipe),
      state: t.state,
      station: t.station,
      cooked:
        t.state === 'cooking' ? Math.max(0, Math.min(1, 1 - (t.until - tick) / cookTicks)) : 0,
      over: t.state === 'cooking' && tick > t.until + SERVICE.dish.over * SIM_HZ,
      garnish: recipe.service?.garnish ?? '',
      garnished: t.garnished,
    });
  }
  return {
    ...common,
    post: 'cuisine',
    tickets,
    plates: { ...state.plates },
    garnishes: state.garnishes,
    pass,
    carry: carry?.what === 'plate' ? { what: 'plate', ticket: carry.ticket } : null,
  };
}

/** Le poste de ce joueur dans le service ouvert, `null` hors service. */
export function postOf(look: ServiceLook, player: PlayerIndex): Post | null {
  const found = serviceOf(look);
  return found?.state.phase === 'open' ? found.state.posts[player] : null;
}
