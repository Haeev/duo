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
  ServiceLines,
  ServiceSessionDef,
} from '../../donnees/schemas/service';
import type { DeepReadonly, ReadonlyWorld } from '../../etat/monde';
import type { ServiceClient, ServiceState, ServiceTicket } from '../../etat/service';
import { SIM_HZ } from '../noyau/constantes';
import { evaluateAll } from '../regles/conditions';
import { calendarOf } from '../monde/calendrier';
import { recall } from '../regles/memoire';
import {
  boardHint,
  cookSeconds,
  copyText,
  dishStation,
  hintText,
  ticketText,
  type DishStation,
} from './plats';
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

/** Clé d'un compteur propre à un créneau: `faits` pour celui de la fiche, `faits-soir` le soir. */
export function slotKey(service: string, key: string, session: string | null): string {
  return serviceKey(service, session === null ? key : `${key}-${session}`);
}

/** Clé des meilleurs pourboires à ce niveau: une étoile plus chère n'efface pas les autres. */
export function recordKey(stars: number): string {
  return `${SERVICE.memory.record}${String(stars)}`;
}

/** Services menés à leur terme, tous créneaux ensemble. */
export function servicesPlayed(world: ReadonlyWorld, def: ServiceDef): number {
  const slots = [null, ...(def.sessions ?? []).map((s) => s.id)];
  return slots.reduce((sum: number, slot) => {
    const done = recall(world, slotKey(def.id, SERVICE.memory.done, slot))?.v;
    return sum + (typeof done === 'number' ? done : 0);
  }, 0);
}

/** Le niveau du jour: le dernier de la fiche dont les conditions sont vraies, le premier sinon. */
export function levelOf(look: ServiceLook, def: ServiceDef): ServiceLevelDef {
  let level = def.levels[0];
  for (const candidate of def.levels)
    if (evaluateAll({ world: look.world, content: look.content, actor: null }, candidate.when))
      level = candidate;
  if (level === undefined) throw new Error(`service ${def.id} sans niveau`);
  return level;
}

function count(world: ReadonlyWorld, def: ServiceDef, key: string): number | null {
  const found = recall(world, serviceKey(def.id, key))?.v;
  return typeof found === 'number' ? found : null;
}

/**
 * Les étoiles que le patron propose: une de plus que le dernier service réussi, parmi celles qui sont
 * ouvertes (elles ne se perdent jamais); une de moins que le dernier joué après deux ratés de suite,
 * et il s'y tient tant que le duo n'y a pas réussi `riseAfter` services de suite.
 */
export function proposedStars(
  look: ServiceLook,
  def: ServiceDef,
): { stars: number; eased: boolean } {
  const m = SERVICE.memory;
  const open = levelOf(look, def).stars;
  const played = count(look.world, def, m.played);
  const lowered = count(look.world, def, m.lowered) ?? 0;
  if (played !== null && (count(look.world, def, m.failed) ?? 0) >= SERVICE.easeAfter) {
    const stars = Math.max(1, Math.min(open, lowered > 0 ? lowered : played - 1));
    return { stars, eased: stars < played };
  }
  if (lowered > 0) return { stars: Math.min(open, lowered), eased: false };
  const won = count(look.world, def, m.won);
  return { stars: won === null ? open : Math.min(open, won + 1), eased: false };
}

/** L'étoile suivante et les services réussis qui y manquent, `null`: tout est ouvert. */
export function nextStar(
  look: ServiceLook,
  def: ServiceDef,
): { readonly stars: number; readonly wins: number } | null {
  const open = levelOf(look, def).stars;
  const next = def.levels.find((l) => l.stars > open);
  const key = serviceKey(def.id, SERVICE.memory.success);
  const wanted = next?.when.find((c) => c.type === 'fact_at_least' && c.key === key);
  if (next === undefined || wanted?.type !== 'fact_at_least') return null;
  const won = count(look.world, def, SERVICE.memory.success) ?? 0;
  return { stars: next.stars, wins: Math.max(0, wanted.value - won) };
}

/** Un client attend encore ce plat-là, à la garniture près: l'assiette sert à quelqu'un. */
export function isWanted(state: ReadonlyService, ticket: DeepReadonly<ServiceTicket>): boolean {
  if (!ticket.orphan) return true;
  return state.clients.some(
    (c) => c.state === 'waiting' && c.dish === ticket.dish && c.plain === ticket.plain,
  );
}

/** Ce créneau a-t-il lieu aujourd'hui (niveau atteint, jour, conditions) ? */
function isHeld(look: ServiceLook, def: ServiceDef, session: ServiceSessionDef): boolean {
  const { content, world } = look;
  if (levelOf(look, def).stars < session.stars) return false;
  const { dayOfSeason } = calendarOf(content, world.common.day);
  if (session.seasonDays?.includes(dayOfSeason) === false) return false;
  return evaluateAll({ world, content, actor: null }, session.when);
}

/**
 * Le créneau de cette heure (`session`: `null`, celui de la fiche) et pourquoi on ne peut pas y
 * prendre son tablier (clé de texte), `null`: on peut.
 */
export function currentSlot(
  look: ServiceLook,
  def: ServiceDef,
): { readonly session: ServiceSessionDef | null; readonly reason: string | null } {
  const { world, content } = look;
  if (!evaluateAll({ world, content, actor: null }, def.when))
    return { session: null, reason: 'service-locked' };
  const { minutes } = world;
  const at = (slot: { from: number; to: number }): boolean =>
    minutes >= slot.from && minutes < slot.to;
  const doneToday = (session: string | null): boolean =>
    recall(world, slotKey(def.id, SERVICE.memory.day, session))?.v === world.common.day;
  const session = def.sessions?.find((s) => at(s) && isHeld(look, def, s)) ?? null;
  const slot = session ?? def;
  const reason = doneToday(session?.id ?? null)
    ? 'service-done-today'
    : !at(slot)
      ? 'service-hours'
      : // « Avant une heure » dure tant que l'horloge montre 13 h 00.
        Math.floor(minutes) > slot.lastStart
        ? 'service-too-late'
        : null;
  return { session, reason };
}

/** Pourquoi on ne peut pas prendre son tablier maintenant (clé de texte), `null`: on peut. */
export function closedReason(look: ServiceLook, def: ServiceDef): string | null {
  return currentSlot(look, def).reason;
}

/** L'heure du prochain service tenu aujourd'hui et pas encore fait (minutes), `null`: demain. */
export function laterToday(look: ServiceLook, def: ServiceDef): number | null {
  const { minutes, common } = look.world;
  const slots = [
    { id: null, from: def.from },
    ...(def.sessions ?? []).filter((s) => isHeld(look, def, s)),
  ].filter(
    ({ id, from }) =>
      from > minutes &&
      recall(look.world, slotKey(def.id, SERVICE.memory.day, id))?.v !== common.day,
  );
  return slots.length === 0 ? null : Math.min(...slots.map((s) => s.from));
}

/**
 * Ce que crie le patron à ce niveau et à ce créneau: le créneau, puis la fiche. À l'ouverture, le mot
 * du créneau puis celui du niveau: le soir aussi, on sait ce qui change.
 */
export function linesOf(def: ServiceDef, stars: number, session: string | null): ServiceLines {
  const level = def.levels.find((l) => l.stars === stars)?.start;
  const slot = def.sessions?.find((s) => s.id === session)?.lines;
  const hello = slot?.start ?? def.lines.hello;
  return {
    ...def.lines,
    ...slot,
    ...(level === undefined ? {} : { start: hello === undefined ? level : `${hello} ${level}` }),
  };
}

/** Types de clients admis à ce niveau, par identifiant; `guests`: ceux du créneau, en plus. */
export function admittedTypes(
  clients: Readonly<Record<string, ClientTypeDef>>,
  level: Pick<ServiceLevelDef, 'minPatience' | 'stars'>,
  guests: readonly string[] = [],
): string[] {
  return Object.keys(clients)
    .filter((id) => {
      const type = clients[id];
      if (type === undefined) return false;
      if (guests.includes(id)) return true;
      const { from, to } = type.stars ?? { from: 1, to: 5 };
      return type.patience >= level.minPatience && level.stars >= from && level.stars <= to;
    })
    .sort();
}

/** Les manies de ce type de client (vide: aucune). */
export function quirksOf(look: ServiceLook, type: string): NonNullable<ClientTypeDef['quirks']> {
  return look.content.places[look.world.common.place]?.clients[type]?.quirks ?? {};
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

// ---------- Ce qui se choisit

/** Les tickets à commencer à ce genre de poste, le plus ancien d'abord. */
export function ticketsToStart(
  content: Content,
  state: ReadonlyService,
  station: DishStation,
): number[] {
  return state.tickets
    .filter((t) => {
      const recipe = content.recipes[t.dish];
      return t.state === 'todo' && recipe !== undefined && dishStation(recipe) === station;
    })
    .map((t) => t.id);
}

/** Les assiettes du passe-plat: celles qu'on attend, puis celles dont le client est parti. */
export function platesToTake(state: ReadonlyService): number[] {
  const out = state.tickets.filter((t) => t.state === 'pass');
  return [...out.filter((t) => isWanted(state, t)), ...out.filter((t) => !isWanted(state, t))].map(
    (t) => t.id,
  );
}

/** Ce que l'appui prendra: ce qu'on a choisi s'il est encore là, sinon le premier. */
export function chosenOf(ids: readonly number[], pick: number | null): number | null {
  return pick !== null && ids.includes(pick) ? pick : (ids[0] ?? null);
}

// ---------- Ce que voit la salle

export interface SalleClient {
  /** Numéro d'ordre, pour suivre le même client d'une image à l'autre (jamais affiché). */
  readonly key: number;
  readonly name: string;
  readonly state: 'reading' | 'calling' | 'waiting' | 'eating';
  readonly mood: Mood;
  /** Patience qui lui reste (1: toute), pour qui attend. */
  readonly left: number;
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

/** Une ligne de l'ardoise du jour, dite comme ce poste la connaît. */
export interface BoardLine {
  readonly text: string;
  /** Le plat imposé par le patron. */
  readonly imposed: boolean;
}

interface CommonView {
  readonly service: string;
  /** « Midi pile », ou le nom du créneau joué. */
  readonly name: string;
  readonly stars: number;
  /** Patience des clients allongée par l'aide partagée (%), 0: aucune aide. */
  readonly assist: number;
  readonly board: readonly BoardLine[];
  /** Ce que l'ardoise annonce à ce niveau (la carte du grand jour), `null`: rien. */
  readonly card: string | null;
  /** L'assiette oubliée attend au passe-plat, sous sa cloche. */
  readonly bell: boolean;
  /** Avancement du service, de 0 à 1, et secondes réelles qui restent. */
  readonly progress: number;
  readonly secondsLeft: number;
  readonly partner: PlayerIndex;
  /** Un joueur est sorti de la salle: qui (`mine`: soi), et les secondes avant que le service s'arrête. */
  readonly away: { readonly mine: boolean; readonly seconds: number } | null;
  /** Au passe-plat, les assiettes dont le client est parti. */
  readonly stale: readonly number[];
  /** Échange demandé: par soi (`mine`) ou par l'autre, et les secondes qui restent. */
  readonly swap: { readonly mine: boolean; readonly seconds: number } | null;
  /** Mi-service passée sans échange: le crochet appelle. */
  readonly swapDue: boolean;
  /** L'invitation vient d'être criée: elle se dit en grand, puis se fait petite au crochet. */
  readonly swapCall: boolean;
  /** La dernière demi-minute: on range. */
  readonly closing: boolean;
}

export interface SalleView extends CommonView {
  readonly post: 'salle';
  readonly tables: readonly SalleTable[];
  /** Clients debout à l'entrée, faute de table dressée. */
  readonly door: number;
  /** Les assiettes du passe-plat: leur numéro, rien d'autre. */
  readonly pass: readonly number[];
  /** Celle que l'appui prendra, parmi plusieurs (les flèches en changent), `null`: pas de choix. */
  readonly take: number | null;
  readonly carry:
    | { readonly what: 'plate'; readonly ticket: number }
    | { readonly what: 'dirty' }
    | { readonly what: 'bell' }
    | null;
  readonly served: number;
  readonly tips: number;
  /** Serviettes pliées d'avance. */
  readonly napkins: number;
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
  /** « Sans beurre »: il n'en veut pas. */
  readonly plain: boolean;
  /** Le client a changé d'avis: le papier n'est plus celui d'avant. */
  readonly changed: boolean;
  /** La salle l'a relancé: elle voudrait qu'il parte avant les autres. */
  readonly rushed: boolean;
  /** Le client est parti, et personne d'autre n'attend ce plat. */
  readonly orphan: boolean;
  /** C'est lui que l'appui lancera, parmi plusieurs (les flèches en changent). */
  readonly chosen: boolean;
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
  changed: boolean,
  tick: number,
): string | null {
  const type = content.places[place]?.clients[client.type];
  if (type === undefined) return null;
  if (client.state === 'reading') return type.arrival;
  if (client.state === 'waiting') {
    if (moodOf(client, tick) !== 'calm') return type.tic;
    return changed ? (type.whim ?? null) : null;
  }
  // À table: la première bouchée, puis le mot de la fin.
  if (client.state !== 'eating') return null;
  const half = (client.since + client.until) / 2;
  return tick < half ? (type.served ?? null) : type.departure;
}

/** Le pas où le patron annonce l'échange de postes. */
export function halfTick(state: ReadonlyService, def: ServiceDef): number {
  const half = def.levels.find((l) => l.stars === state.stars)?.half ?? SERVICE.half;
  return state.start + (state.end - state.start) * half;
}

/** Qui est dehors, et le temps qu'il lui reste pour revenir: le premier qui ferait tout arrêter. */
function awayOf(state: ReadonlyService, player: PlayerIndex, tick: number): CommonView['away'] {
  const out = ([0, 1] as const).flatMap((p) => {
    const since = state.outSince[p];
    return since === null ? [] : [{ p, since }];
  });
  const first = out.sort((a, b) => a.since - b.since)[0];
  if (first === undefined) return null;
  const seconds = SERVICE.leaveSeconds - (tick - first.since) / SIM_HZ;
  return { mine: first.p === player, seconds: Math.max(0, seconds) };
}

/** L'horloge du service: elle s'arrête tant que l'image d'un joueur est au noir. */
export function serviceTick(state: ReadonlyService, tick: number): number {
  return state.heldAt ?? tick;
}

/** Ce que ce joueur voit du service, d'après son poste; `null`: il n'y est pas. */
export function serviceView(look: ServiceLook, player: PlayerIndex): ServiceView | null {
  const found = serviceOf(look);
  if (found === null) return null;
  const { state, def } = found;
  const post = state.posts[player];
  if (state.phase !== 'open' || post === null) return null;
  const { world, content } = look;
  const tick = serviceTick(state, world.tick);
  const span = Math.max(1, state.end - state.start);
  const progress = Math.max(0, Math.min(1, (tick - state.start) / span));
  const board = state.menu.flatMap((id) => {
    const recipe = content.recipes[id];
    if (recipe === undefined) return [];
    const text = post === 'salle' ? boardHint(recipe) : recipe.name;
    return [{ text, imposed: id === state.imposed }];
  });
  const common: CommonView = {
    service: def.id,
    name: def.sessions?.find((s) => s.id === state.session)?.name ?? def.name,
    stars: state.stars,
    assist: Math.round((state.patience - 1) * 100),
    board,
    card: def.levels.find((l) => l.stars === state.stars)?.card ?? null,
    bell: state.bell?.state === 'pass',
    progress,
    secondsLeft: Math.max(0, (state.end - tick) / SIM_HZ),
    partner: player === 0 ? 1 : 0,
    away: awayOf(state, player, tick),
    stale: state.tickets.filter((t) => t.state === 'pass' && !isWanted(state, t)).map((t) => t.id),
    swap:
      state.swap === null
        ? null
        : {
            mine: state.swap.by === player,
            seconds: Math.max(0, (state.swap.until - tick) / SIM_HZ),
          },
    swapDue: state.halfTold && state.tally.swaps === 0,
    swapCall:
      state.halfTold &&
      state.tally.swaps === 0 &&
      tick < halfTick(state, def) + SERVICE.swap.call * SIM_HZ,
    closing: state.closing,
  };
  const onPass = state.tickets.filter((t) => t.state === 'pass').map((t) => t.id);
  const carry = state.carry[player];
  return post === 'salle'
    ? salleView(look, state, def, common, onPass, carry, state.pick[player])
    : cuisineView(
        content,
        state,
        def,
        common,
        onPass,
        carry,
        tick,
        state.carry[common.partner],
        state.pick[player],
      );
}

function salleView(
  { content, world }: ServiceLook,
  state: ReadonlyService,
  def: ServiceDef,
  common: CommonView,
  pass: readonly number[],
  carry: ReadonlyService['carry'][number],
  pick: number | null,
): SalleView {
  const place = world.common.place;
  const tick = serviceTick(state, world.tick);
  const types = content.places[place]?.clients ?? {};
  const seated = (table: number): SalleClient | null => {
    const client = state.clients.find((c) => c.table === table && c.state !== 'gone');
    if (client === undefined) return null;
    const at = client.state;
    if (at !== 'reading' && at !== 'calling' && at !== 'waiting' && at !== 'eating') return null;
    const name = types[client.type]?.name ?? client.type;
    const recipe = content.recipes[client.dish];
    const ordered = at === 'waiting' || at === 'eating';
    const changed = state.tickets.some((t) => t.client === client.id && t.changed);
    // Son modèle parti, la vignette redit le plat: personne n'a à s'en souvenir.
    const model = state.clients.find(
      (c) => c.id === client.copies && c.table !== null && c.state !== 'gone',
    );
    const order =
      recipe === undefined
        ? null
        : model === undefined
          ? hintText(recipe, client.plain, name)
          : copyText(recipe, client.plain, types[model.type]?.name ?? model.type, name);
    return {
      key: client.id,
      name,
      state: at,
      mood: moodOf(client, tick),
      left: at === 'calling' || at === 'waiting' ? patienceLeft(client, tick) : 1,
      says: clientSays(content, place, client, changed, tick),
      order: ordered ? order : null,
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
    take: pass.length > 1 ? chosenOf(platesToTake(state), pick) : null,
    carry:
      carry === null
        ? null
        : carry.what === 'plate'
          ? { what: 'plate', ticket: carry.ticket }
          : { what: carry.what },
    served: state.tally.served,
    tips: state.tally.tips,
    napkins: state.napkins,
  };
}

function cuisineView(
  content: Content,
  state: ReadonlyService,
  def: ServiceDef,
  common: CommonView,
  pass: readonly number[],
  carry: ReadonlyService['carry'][number],
  tick: number,
  taken: ReadonlyService['carry'][number],
  pick: number | null,
): CuisineView {
  const cookTicks = cookSeconds(def, state.stars) * SIM_HZ;
  const tickets: CuisineTicket[] = [];
  const starts = (['cook', 'prep'] as const).map((at) => ticketsToStart(content, state, at));
  const chosen = starts.flatMap((ids) => (ids.length > 1 ? [chosenOf(ids, pick)] : []));
  for (const t of state.tickets) {
    const recipe = content.recipes[t.dish];
    if (recipe === undefined || t.state === 'pass') continue;
    // La salle l'a emportée: pour la cuisine, ce ticket est fini.
    if (taken?.what === 'plate' && taken.ticket === t.id) continue;
    tickets.push({
      number: t.id,
      // Le papier corrigé dit aussi ce qu'il faut remettre.
      text:
        t.changed && !t.plain
          ? `${recipe.name}, avec ${recipe.service?.garnish ?? ''}`
          : ticketText(recipe, t.plain),
      at: dishStation(recipe),
      state: t.state,
      station: t.station,
      cooked:
        t.state === 'cooking' ? Math.max(0, Math.min(1, 1 - (t.until - tick) / cookTicks)) : 0,
      over: t.state === 'cooking' && tick > t.until + SERVICE.dish.over * SIM_HZ,
      garnish: recipe.service?.garnish ?? '',
      garnished: t.garnished,
      plain: t.plain,
      changed: t.changed,
      rushed: t.rushed,
      orphan: !isWanted(state, t),
      chosen: chosen.includes(t.id),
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
