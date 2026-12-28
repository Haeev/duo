/**
 * Système « service »: le coup de feu d'un restaurant, à deux postes reliés par un passe-plat
 * (hautefonte/02-gameplay-exclusif.md, section 3). L'hôte fait foi; tout l'état est dans le lieu
 * (`etat/service.ts`) et sur l'horloge des pas: la pause le suspend, la sauvegarde le reprend.
 *
 * Le geste de cuisine se joue sur la machine du cuisinier (`cuisine/minijeu.ts`, comme à Aubrune):
 * seule sa note part à l'hôte, qui la borne. Tout le reste passe par la touche d'action
 * (`offres.ts`), jamais par une position envoyée.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Post, ServiceDef, ServiceLevelDef } from '../../donnees/schemas/service';
import type { PlaceState } from '../../etat/lieu';
import type { ServiceClient, ServiceState, ServiceTicket, ServiceWork } from '../../etat/service';
import { assistFactor } from '../aide/index';
import { playerInterior } from '../lieux/portes';
import { SIM_DT, SIM_HZ } from '../noyau/constantes';
import type { Intent } from '../noyau/entrees';
import { startGesture } from '../noyau/gestes';
import type { GameSystem, SimContext } from '../noyau/systemes';
import { evaluateAll } from '../regles/conditions';
import { applyEffects } from '../regles/effets';
import { bump, recall, remember } from '../regles/memoire';
import { earn } from '../sac/argent';
import { admittedTypes, closedReason, moodOf, patienceLeft, serviceKey } from './lecture';
import { offerAt, type Offer } from './offres';
import { stepSeconds } from '../cuisine/recettes';
import { dishSeconds, dishStation, knownDishes, MISE } from './plats';
import { SERVICE } from './reglages';

const PLAYERS = [0, 1] as const;

interface Running {
  readonly place: PlaceState;
  readonly state: ServiceState;
  readonly def: ServiceDef;
}

function ticks(seconds: number): number {
  return Math.round(seconds * SIM_HZ);
}

/** Le service en cours, modifiable. Une fiche disparue (contenu changé) l'efface sans un mot. */
function running(sim: SimContext): Running | null {
  const placeId = sim.world.common.place;
  const place = sim.world.places[placeId];
  const state = place?.service;
  if (place === undefined || state === undefined) return null;
  const def = sim.content.places[placeId]?.services[state.id];
  if (def === undefined) {
    delete place.service;
    sim.touch('place');
    return null;
  }
  return { place, state, def };
}

function refuse(sim: SimContext, player: PlayerIndex, reason: string, target: string | null): void {
  sim.emit({ type: 'refused', player, reason, target });
}

function shout(sim: SimContext, def: ServiceDef, moment: keyof ServiceDef['lines']): void {
  const lines = def.lines[moment];
  const line = typeof lines === 'string' ? 0 : sim.random.int(0, lines.length);
  sim.emit({ type: 'service_shout', service: def.id, moment, line });
}

// ---------- Ouverture

/** Le niveau du jour: le dernier de la fiche dont les conditions sont vraies, le premier sinon. */
export function levelOf(
  sim: Pick<SimContext, 'world' | 'content'>,
  def: ServiceDef,
): ServiceLevelDef {
  let level = def.levels[0];
  for (const candidate of def.levels)
    if (evaluateAll({ world: sim.world, content: sim.content, actor: null }, candidate.when))
      level = candidate;
  if (level === undefined) throw new Error(`service ${def.id} sans niveau`);
  return level;
}

/** Prend le tablier de ce poste, ou le rend; à deux tabliers, le service commence. */
export function takeApron(sim: SimContext, player: PlayerIndex, service: string, post: Post): void {
  const place = sim.world.places[sim.world.common.place];
  const def = sim.content.places[sim.world.common.place]?.services[service];
  if (place === undefined || def === undefined) return;
  const current = place.service;
  if (current?.phase === 'open') return;
  if (current !== undefined && current.posts[player] !== null) {
    current.posts[player] = null;
    if (current.posts[0] === null && current.posts[1] === null) delete place.service;
    sim.touch('place');
    sim.emit({ type: 'service_apron', service, player, post: null });
    return;
  }
  const state = current ?? emptyState(def);
  state.posts[player] = post;
  place.service = state;
  sim.touch('place');
  sim.emit({ type: 'service_apron', service, player, post });
  if (state.posts[0] !== null && state.posts[1] !== null) open(sim, state, def);
}

function emptyState(def: ServiceDef): ServiceState {
  return {
    id: def.id,
    phase: 'gathering',
    posts: [null, null],
    stars: 1,
    start: 0,
    end: 0,
    halfTold: false,
    menu: [],
    tables: [],
    clients: [],
    tickets: [],
    nextTicket: 1,
    plates: { ...SERVICE.plates },
    garnishes: SERVICE.garnish.start,
    carry: [null, null],
    work: [null, null],
    swap: null,
    outSince: [null, null],
    tally: { served: 0, lost: 0, calm: 0, tips: 0, swaps: 0 },
    patience: 1,
  };
}

/** L'ardoise du jour: les plats de la maison, puis des plats connus du duo, tirés au sort. */
function drawMenu(sim: SimContext, def: ServiceDef, level: ServiceLevelDef): string[] {
  const house = def.house.slice(0, Math.max(0, level.dishes - 1));
  const known = sim.random.shuffle(knownDishes(sim.content, sim.world, def.house).map((r) => r.id));
  return [...house, ...known.slice(0, level.dishes - house.length)];
}

/** Combien de clients tiennent dans ce qui reste du créneau, et l'écart entre deux (s). */
export function arrivalPlan(
  clients: number,
  seconds: number,
): { readonly count: number; readonly every: number } {
  const { first, every, atLeast, tail } = SERVICE.arrivals;
  const span = Math.max(0, seconds - first - tail);
  let count = clients;
  while (count > 1 && span / (count - 1) < atLeast) count -= 1;
  return { count, every: count <= 1 ? every : Math.min(every, span / (count - 1)) };
}

function open(sim: SimContext, state: ServiceState, def: ServiceDef): void {
  const { world, content } = sim;
  const level = levelOf(sim, def);
  const secondsPerMinute = content.settings.clock.secondsPerHour / 60;
  const seconds = Math.max(0, (def.to - world.minutes) * secondsPerMinute);
  state.phase = 'open';
  state.stars = level.stars;
  state.start = world.tick;
  state.end = world.tick + ticks(seconds);
  state.patience = Math.max(assistFactor(world, 0), assistFactor(world, 1));
  state.menu = drawMenu(sim, def, level);
  state.tables = def.room.tables
    .slice(0, level.covers)
    .map((_, index) => ({ id: index + 1, state: 'bare' as const }));
  state.nextTicket = sim.random.int(SERVICE.firstTicket.from, SERVICE.firstTicket.to + 1);
  state.clients = drawClients(sim, state, level, seconds);
  sim.touch('place');
  sim.emit({ type: 'service_opened', service: def.id });
  shout(sim, def, 'start');
}

/** Les clients du service: leur type, leur commande, leur heure. Deux voisins ne se ressemblent pas. */
function drawClients(
  sim: SimContext,
  state: ServiceState,
  level: ServiceLevelDef,
  seconds: number,
): ServiceClient[] {
  const { content, world, random } = sim;
  const types = content.places[world.common.place]?.clients ?? {};
  // Le même tour de types tout le service: « le gourmand » désigne un seul client à la fois.
  const cast = random.shuffle(admittedTypes(types, level));
  const plan = arrivalPlan(level.clients, seconds);
  const out: ServiceClient[] = [];
  for (let i = 0; i < plan.count; i++) {
    const type = cast[i % Math.max(1, cast.length)];
    const def = type === undefined ? undefined : types[type];
    if (type === undefined || def === undefined) continue;
    const edible = state.menu.filter((dish) => !def.dislikes.includes(dish));
    // Un plat aimé compte double dans le tirage.
    const wishes = [...edible, ...edible.filter((dish) => def.likes.includes(dish))];
    const dish = random.pick(wishes.length === 0 ? state.menu : wishes);
    const { first, pull } = SERVICE.arrivals;
    const at = world.tick + ticks(first + i * plan.every - (i % 2 === 1 ? pull : 0));
    out.push({
      id: i + 1,
      type,
      dish,
      plain: random.chance(SERVICE.client.plainShare),
      state: 'expected',
      table: null,
      since: world.tick,
      until: at,
      bread: false,
    });
  }
  return out;
}

// ---------- Clients

function setTable(run: Running, id: number, state: ServiceState['tables'][number]['state']): void {
  const table = run.state.tables.find((t) => t.id === id);
  if (table !== undefined) table.state = state;
}

function patienceTicks(sim: SimContext, run: Running, client: ServiceClient): number {
  const type = sim.content.places[sim.world.common.place]?.clients[client.type];
  return ticks((type?.patience ?? 45) * run.state.patience);
}

function enter(
  client: ServiceClient,
  state: ServiceClient['state'],
  tick: number,
  span: number,
): void {
  client.state = state;
  client.since = tick;
  client.until = tick + span;
}

/** Le joueur qui tient ce poste (le premier, si le poste est momentanément libre). */
function holder(run: Running, post: 'salle' | 'cuisine'): PlayerIndex {
  return run.state.posts[1] === post ? 1 : 0;
}

function clientEvent(
  sim: SimContext,
  run: Running,
  what: 'seated' | 'calls' | 'fidgets' | 'lost' | 'leaves',
  client: ServiceClient,
): void {
  if (client.table === null) return;
  sim.emit({
    type: 'service_client',
    what,
    client: client.id,
    kind: client.type,
    table: client.table,
    to: holder(run, 'salle'),
  });
}

/** Il se lève sans avoir mangé: rien n'est puni, son ticket ne sert plus à personne. */
function lose(sim: SimContext, run: Running, client: ServiceClient): void {
  const { state } = run;
  clientEvent(sim, run, 'lost', client);
  // Il n'a rien sali: la table reste dressée.
  if (client.table !== null) setTable(run, client.table, 'set');
  client.state = 'gone';
  state.tally.lost += 1;
  const ticket = state.tickets.find((t) => t.client === client.id);
  if (ticket === undefined) return;
  // Pas encore commencé: la cuisine raie le ticket. Sinon l'assiette finit, orpheline.
  if (ticket.state === 'todo') state.tickets = state.tickets.filter((t) => t !== ticket);
  else ticket.orphan = true;
}

function stepClients(sim: SimContext, run: Running): boolean {
  const { state } = run;
  const { tick } = sim.world;
  let changed = false;
  for (const client of state.clients) {
    if (client.state === 'gone') continue;
    if (client.state === 'door') {
      const table = state.tables.find((t) => t.state === 'set');
      if (table === undefined || tick < client.until) continue;
      table.state = 'taken';
      client.table = table.id;
      enter(client, 'reading', tick, ticks(SERVICE.client.read));
      clientEvent(sim, run, 'seated', client);
      changed = true;
      continue;
    }
    if (tick < client.until) {
      // Annoncé au pas où il passe sous le seuil, une fois: rien à garder dans l'état.
      if (moodOf(client, tick) === 'angry' && moodOf(client, tick - 1) !== 'angry')
        clientEvent(sim, run, 'fidgets', client);
      continue;
    }
    changed = true;
    if (client.state === 'expected') enter(client, 'door', tick, ticks(SERVICE.client.door));
    else if (client.state === 'reading') {
      enter(client, 'calling', tick, patienceTicks(sim, run, client));
      clientEvent(sim, run, 'calls', client);
    } else if (client.state === 'eating') {
      clientEvent(sim, run, 'leaves', client);
      if (client.table !== null) setTable(run, client.table, 'dirty');
      client.state = 'gone';
    } else lose(sim, run, client);
  }
  return changed;
}

// ---------- Travaux et actions

function work(
  sim: SimContext,
  run: Running,
  player: PlayerIndex,
  kind: Exclude<ServiceWork['kind'], 'gesture'>,
  offer: Offer,
): void {
  const { seconds, clip, long } = SERVICE.work[kind];
  const until = sim.world.tick + ticks(seconds);
  run.state.work[player] = {
    kind,
    target: offer.object,
    since: sim.world.tick,
    until,
    ticket: offer.ticket ?? null,
    seed: 0,
  };
  startGesture(sim, player, { clip, target: offer.object, until, long });
}

/** Le mini-jeu du cuisinier: le geste d'un plat, ou des garnitures coupées d'avance (sans ticket). */
function startGame(sim: SimContext, run: Running, player: PlayerIndex, offer: Offer): void {
  const ticket = run.state.tickets.find((t) => t.id === offer.ticket);
  if (offer.ticket !== undefined && ticket === undefined) return;
  if (ticket !== undefined) {
    ticket.state = 'gesture';
    ticket.station = offer.object;
  }
  const until = sim.world.tick + ticks(SERVICE.gesture.giveUp);
  run.state.work[player] = {
    kind: 'gesture',
    target: offer.object,
    since: sim.world.tick,
    until,
    ticket: ticket?.id ?? null,
    seed: sim.random.int(0, 0x7fffffff),
  };
  startGesture(sim, player, {
    clip: SERVICE.gesture.clip,
    target: offer.object,
    until: until + 1,
    long: false,
  });
}

/** Lève le geste du joueur et oublie son travail. */
function release(sim: SimContext, run: Running, player: PlayerIndex): void {
  run.state.work[player] = null;
  if (sim.world.players[player].gesture !== null) {
    sim.world.players[player].gesture = null;
    sim.touch('players');
  }
  sim.touch('place');
}

/** Le geste s'arrête sans finir (abandon, reprise d'une sauvegarde): le ticket est à refaire. */
function abandonWork(sim: SimContext, run: Running, player: PlayerIndex): void {
  const current = run.state.work[player];
  if (current?.kind === 'gesture') {
    const ticket = run.state.tickets.find((t) => t.id === current.ticket);
    if (ticket !== undefined) {
      if (ticket.orphan) run.state.tickets = run.state.tickets.filter((t) => t !== ticket);
      else {
        ticket.state = 'todo';
        ticket.station = null;
      }
    }
  }
  release(sim, run, player);
}

function finishGesture(sim: SimContext, run: Running, player: PlayerIndex, grade: number): void {
  const current = run.state.work[player];
  if (current?.kind !== 'gesture') return;
  const { state } = run;
  const ticket = state.tickets.find((t) => t.id === current.ticket);
  const recipe = ticket === undefined ? undefined : sim.content.recipes[ticket.dish];
  const elapsed = (sim.world.tick - current.since) * SIM_DT;
  // Une note rendue plus vite que le geste ne peut l'être: refusée, le ticket reste à faire.
  const wanted = recipe === undefined ? stepSeconds(MISE) : dishSeconds(recipe);
  if (elapsed < wanted * SERVICE.gesture.minFraction) {
    abandonWork(sim, run, player);
    refuse(sim, player, 'too-fast', current.target);
    return;
  }
  if (ticket !== undefined && recipe !== undefined) {
    ticket.grade = Math.max(1, Math.min(3, Math.round(grade)));
    if (dishStation(recipe) === 'cook') {
      ticket.state = 'cooking';
      ticket.until = sim.world.tick + ticks(SERVICE.dish.cook);
    } else plate(sim, run, player, ticket);
  } else if (current.ticket === null)
    state.garnishes = Math.min(SERVICE.garnish.max, state.garnishes + SERVICE.garnish.batch);
  release(sim, run, player);
  sim.emit({ type: 'gesture_done', player, clip: SERVICE.gesture.clip, target: current.target });
}

/** Le plat passe dans une assiette propre, en main; il commence à refroidir. */
function plate(sim: SimContext, run: Running, player: PlayerIndex, ticket: ServiceTicket): void {
  run.state.plates.clean = Math.max(0, run.state.plates.clean - 1);
  ticket.state = 'plated';
  ticket.station = null;
  ticket.until = sim.world.tick + ticks(SERVICE.dish.cold);
  run.state.carry[player] = { what: 'plate', ticket: ticket.id };
}

function finishWork(sim: SimContext, run: Running, player: PlayerIndex): void {
  const { state, def } = run;
  const current = state.work[player];
  if (current === null) return;
  if (current.kind === 'gesture') {
    // Trop long (joueur parti, machine figée): la plus petite note, le service continue.
    finishGesture(sim, run, player, 1);
    return;
  }
  const table = def.room.tables.findIndex((t) => t.table === current.target) + 1;
  switch (current.kind) {
    case 'order': {
      const client = state.clients.find((c) => c.table === table && c.state === 'calling');
      if (client !== undefined) takeOrder(sim, run, client);
      break;
    }
    case 'bread': {
      const client = state.clients.find((c) => c.table === table && c.state === 'waiting');
      if (client !== undefined) {
        client.bread = true;
        client.until += ticks(SERVICE.client.bread);
      }
      break;
    }
    case 'clear':
      setTable(run, table, 'bare');
      state.carry[player] = { what: 'dirty', table };
      break;
    case 'set':
      setTable(run, table, 'set');
      break;
    case 'garnish': {
      const ticket = state.tickets.find((t) => t.id === current.ticket);
      if (ticket !== undefined && state.garnishes > 0) {
        ticket.garnished = true;
        state.garnishes -= 1;
      }
      break;
    }
    case 'wash':
      if (state.plates.dirty > 0) {
        state.plates.dirty -= 1;
        state.plates.clean += 1;
      }
      break;
  }
  const clip = SERVICE.work[current.kind].clip;
  release(sim, run, player);
  sim.emit({ type: 'gesture_done', player, clip, target: current.target });
}

/**
 * Un autre client attend déjà la même chose: celui-ci prend, parmi ce qui reste à l'ardoise et ce
 * qu'il accepte de manger, une commande que personne n'attend. Rien de libre: il garde la sienne.
 */
function makeDistinct(sim: SimContext, run: Running, client: ServiceClient): void {
  if (!SERVICE.client.distinctOrders) return;
  const { state } = run;
  const open = state.clients.filter((c) => c !== client && c.state === 'waiting');
  const taken = (dish: string, plain: boolean): boolean =>
    open.some((c) => c.dish === dish && c.plain === plain);
  if (!taken(client.dish, client.plain)) return;
  const type = sim.content.places[sim.world.common.place]?.clients[client.type];
  const free = state.menu
    .filter((dish) => type?.dislikes.includes(dish) !== true)
    .flatMap((dish) => [false, true].map((plain) => ({ dish, plain })))
    .filter((o) => !taken(o.dish, o.plain));
  if (free.length > 0) Object.assign(client, sim.random.pick(free));
}

/** La commande part en cuisine sous un numéro qui n'est jamais celui de la table. */
function takeOrder(sim: SimContext, run: Running, client: ServiceClient): void {
  const { state } = run;
  makeDistinct(sim, run, client);
  if (state.nextTicket === client.table) state.nextTicket += 1;
  const id = state.nextTicket;
  state.nextTicket += 1;
  state.tickets.push({
    id,
    client: client.id,
    dish: client.dish,
    plain: client.plain,
    state: 'todo',
    station: null,
    grade: 0,
    garnished: false,
    until: sim.world.tick,
    orphan: false,
  });
  enter(client, 'waiting', sim.world.tick, patienceTicks(sim, run, client));
  sim.emit({ type: 'service_ticket', ticket: id, to: holder(run, 'cuisine') });
  shout(sim, run.def, 'order');
}

/** Pourboire d'une table (centimes): patience, soin, goût; réduit s'il est froid ou mal garni. */
export function tipFor(
  def: Pick<ServiceDef, 'tip'>,
  served: {
    readonly patience: number;
    readonly grade: number;
    readonly liked: boolean;
    readonly garnishOk: boolean;
    readonly cold: boolean;
  },
): number {
  const t = SERVICE.tip;
  const share =
    t.patience * Math.max(0, Math.min(1, served.patience)) +
    (t.grade * (Math.max(1, Math.min(3, served.grade)) - 1)) / 2 +
    (served.liked ? t.liked : 0);
  let cents = def.tip.min + (def.tip.max - def.tip.min) * share;
  if (!served.garnishOk) cents *= t.wrongGarnish;
  if (served.cold) cents *= t.cold;
  return Math.max(def.tip.min, Math.min(def.tip.max, Math.round(cents / t.round) * t.round));
}

function serve(sim: SimContext, run: Running, player: PlayerIndex, offer: Offer): void {
  const { state, def } = run;
  const { tick } = sim.world;
  const client = state.clients.find((c) => c.table === offer.table && c.state === 'waiting');
  const ticket = state.tickets.find((t) => t.id === offer.ticket);
  if (client === undefined || ticket === undefined || client.table === null) return;
  if (ticket.client !== client.id) {
    if (ticket.dish !== client.dish || ticket.plain !== client.plain) {
      client.until -= ticks(SERVICE.client.wrongPlate);
      sim.emit({ type: 'service_wrong', ticket: ticket.id, table: client.table });
      return;
    }
    // Deux commandes identiques: peu importe laquelle arrive, les tickets s'échangent.
    const own = state.tickets.find((t) => t.client === client.id);
    if (own !== undefined) {
      own.client = ticket.client;
      own.orphan = ticket.orphan;
      if (own.orphan && own.state === 'todo')
        state.tickets = state.tickets.filter((t) => t !== own);
    }
  }
  const garnishOk = ticket.garnished === !ticket.plain;
  const cold = tick > ticket.until;
  const patience = patienceLeft(client, tick);
  const type = sim.content.places[sim.world.common.place]?.clients[client.type];
  const tip = tipFor(def, {
    patience,
    grade: ticket.grade,
    liked: type?.likes.includes(client.dish) ?? false,
    garnishOk,
    cold,
  });
  state.tickets = state.tickets.filter((t) => t !== ticket);
  state.carry[player] = null;
  state.tally.served += 1;
  state.tally.tips += tip;
  if (patience >= SERVICE.client.mood.calm) state.tally.calm += 1;
  enter(client, 'eating', tick, ticks(SERVICE.client.eat));
  sim.emit({
    type: 'service_served',
    ticket: ticket.id,
    table: client.table,
    tip,
    verdict: garnishOk ? (cold ? 'cold' : 'good') : 'garnish',
    to: player,
  });
}

function plateFromFire(sim: SimContext, run: Running, player: PlayerIndex, offer: Offer): void {
  const ticket = run.state.tickets.find((t) => t.id === offer.ticket);
  if (ticket === undefined) return;
  if (sim.world.tick > ticket.until + ticks(SERVICE.dish.over))
    ticket.grade = Math.max(1, ticket.grade - 1);
  plate(sim, run, player, ticket);
}

/** L'échange de postes: les deux au crochet dans le délai, ou rien. */
function swap(sim: SimContext, run: Running, player: PlayerIndex, object: string): void {
  const { state } = run;
  const asked = state.swap;
  if (asked === null) {
    state.swap = { by: player, until: sim.world.tick + ticks(SERVICE.swapSeconds) };
    sim.emit({ type: 'service_swap', what: 'asked', by: player });
    return;
  }
  if (asked.by === player) {
    state.swap = null;
    sim.emit({ type: 'service_swap', what: 'cancelled', by: player });
    return;
  }
  if (state.carry[asked.by] !== null || state.work[asked.by] !== null) {
    refuse(sim, player, 'service-partner-busy', object);
    return;
  }
  state.posts = [state.posts[1], state.posts[0]];
  state.swap = null;
  state.tally.swaps += 1;
  sim.emit({ type: 'service_swap', what: 'done', by: player });
}

/** La touche d'action devant un meuble du service (appelée par le système des briques). */
export function useService(sim: SimContext, player: PlayerIndex, object: string): void {
  const run = running(sim);
  const offer = run === null ? null : offerAt(sim, player, object);
  if (run === null || offer === null) return;
  if (offer.refusal !== null) {
    refuse(sim, player, offer.refusal, object);
    return;
  }
  const { state } = run;
  switch (offer.act) {
    case 'swap':
      swap(sim, run, player, object);
      break;
    case 'take-order':
      work(sim, run, player, 'order', offer);
      break;
    case 'bread':
    case 'clear':
    case 'set':
    case 'garnish':
    case 'wash':
      work(sim, run, player, offer.act, offer);
      break;
    case 'serve':
      serve(sim, run, player, offer);
      break;
    case 'pick-plate':
      setTicket(state, offer.ticket, 'plated');
      state.carry[player] = { what: 'plate', ticket: offer.ticket ?? 1 };
      break;
    case 'drop-dirty':
      state.carry[player] = null;
      state.plates.dirty += 1;
      break;
    case 'start-dish':
    case 'mise':
      startGame(sim, run, player, offer);
      break;
    case 'plate-dish':
      plateFromFire(sim, run, player, offer);
      break;
    case 'put-plate':
      setTicket(state, offer.ticket, 'pass');
      state.carry[player] = null;
      if (offer.ticket !== undefined) sim.emit({ type: 'service_ready', ticket: offer.ticket });
      shout(sim, run.def, 'ready');
      break;
  }
  sim.touch('place');
}

function setTicket(
  state: ServiceState,
  id: number | undefined,
  next: ServiceTicket['state'],
): void {
  const ticket = state.tickets.find((t) => t.id === id);
  if (ticket !== undefined) ticket.state = next;
}

/** Lâcher ce qu'on porte: le plat est à refaire, l'assiette à laver; la vaisselle revient à sa table. */
function drop(sim: SimContext, run: Running, player: PlayerIndex): void {
  const { state } = run;
  const carry = state.carry[player];
  if (carry === null || state.work[player] !== null) return;
  state.carry[player] = null;
  if (carry.what === 'dirty') setTable(run, carry.table, 'dirty');
  else {
    const ticket = state.tickets.find((t) => t.id === carry.ticket);
    state.plates.dirty += 1;
    if (ticket !== undefined) {
      if (ticket.orphan) state.tickets = state.tickets.filter((t) => t !== ticket);
      else {
        ticket.state = 'todo';
        ticket.station = null;
        ticket.garnished = false;
        ticket.grade = 0;
      }
    }
  }
  sim.touch('place');
}

// ---------- Fermeture

function close(sim: SimContext, run: Running, finished: boolean): void {
  const { state, def, place } = run;
  const { world } = sim;
  for (const p of PLAYERS) if (state.work[p] !== null) release(sim, run, p);
  const bonus = Math.floor(state.tally.calm / def.calm.every) * def.calm.cents;
  const tips = state.tally.tips + bonus;
  const half = Math.floor(tips / 2);
  const shares: [number, number] = [tips - half, half];
  for (const p of PLAYERS) if (shares[p] > 0) earn(sim, p, shares[p]);
  const m = SERVICE.memory;
  const key = (name: string): string => serviceKey(def.id, name);
  const best = recall(world, key(m.record))?.v;
  const record = tips > 0 && tips > (typeof best === 'number' ? best : 0);
  if (record) remember(sim, key(m.record), tips, 'duo');
  if (finished) {
    bump(sim, key(m.done), 'duo');
    remember(sim, key(m.day), world.common.day, 'duo');
    remember(sim, key(m.served), state.tally.served, 'duo');
  }
  for (const reward of def.rewards) {
    const once = key(`${m.reward}${reward.id}`);
    if (state.tally.served < reward.served || recall(world, once) !== null) continue;
    remember(sim, once, true, 'duo');
    applyEffects(sim, 0, reward.effects);
  }
  shout(sim, def, 'end');
  sim.emit({
    type: 'service_ended',
    service: def.id,
    finished,
    served: state.tally.served,
    lost: state.tally.lost,
    expected: state.clients.length,
    tips,
    bonus,
    shares,
    record,
  });
  delete place.service;
  sim.touch('place');
}

/** Sortir de la salle: un court retard est permis, puis le service s'arrête sur ce qui est gagné. */
function watchDoor(sim: SimContext, run: Running): boolean {
  const { state, def } = run;
  for (const p of PLAYERS) {
    const inside = playerInterior(sim, p) === def.interior;
    const since = state.outSince[p];
    if (inside && since !== null) {
      state.outSince[p] = null;
      sim.touch('place');
    } else if (!inside && since === null) {
      state.outSince[p] = sim.world.tick;
      sim.touch('place');
    } else if (!inside && since !== null && sim.world.tick - since >= ticks(SERVICE.leaveSeconds))
      return true;
  }
  return false;
}

function gather(sim: SimContext, run: Running): void {
  const { state, def, place } = run;
  const late = closedReason(sim, def) !== null;
  for (const p of PLAYERS) {
    const post = state.posts[p];
    if (post === null || (!late && playerInterior(sim, p) === def.interior)) continue;
    state.posts[p] = null;
    sim.touch('place');
    sim.emit({ type: 'service_apron', service: def.id, player: p, post: null });
  }
  if (state.posts[0] === null && state.posts[1] === null) {
    delete place.service;
    sim.touch('place');
  }
}

function step(sim: SimContext): void {
  if (sim.world.common.phase !== 'day') return;
  const run = running(sim);
  if (run === null) return;
  const { state, def } = run;
  if (state.phase === 'gathering') {
    gather(sim, run);
    return;
  }
  const { tick, minutes } = sim.world;
  for (const p of PLAYERS) {
    const current = state.work[p];
    if (current === null) continue;
    if (tick >= current.until) finishWork(sim, run, p);
    // Geste levé sous ses pieds: il est parti en marchant, ou la partie vient d'être reprise.
    else if (sim.world.players[p].gesture === null) abandonWork(sim, run, p);
  }
  if (stepClients(sim, run)) sim.touch('place');
  if (state.swap !== null && tick >= state.swap.until) {
    sim.emit({ type: 'service_swap', what: 'cancelled', by: state.swap.by });
    state.swap = null;
    sim.touch('place');
  }
  if (!state.halfTold && tick >= (state.start + state.end) / 2) {
    state.halfTold = true;
    shout(sim, def, 'half');
    sim.touch('place');
  }
  if (watchDoor(sim, run)) close(sim, run, false);
  else if (tick >= state.end || minutes >= def.to || minutes < def.from) close(sim, run, true);
}

function onIntent(sim: SimContext, player: PlayerIndex, intent: Intent): void {
  if (
    intent.type !== 'service_gesture' &&
    intent.type !== 'service_gesture_cancel' &&
    intent.type !== 'service_drop'
  )
    return;
  const run = running(sim);
  if (run?.state.phase !== 'open') return;
  if (intent.type === 'service_gesture') finishGesture(sim, run, player, intent.grade);
  else if (intent.type === 'service_drop') drop(sim, run, player);
  else if (run.state.work[player]?.kind === 'gesture') abandonWork(sim, run, player);
}

export const serviceSystem: GameSystem = { id: 'service', intent: onIntent, step };
