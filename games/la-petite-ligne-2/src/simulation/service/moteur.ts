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
import type {
  Post,
  ServiceDef,
  ServiceLevelDef,
  ServiceLines,
  ServiceSessionDef,
} from '../../donnees/schemas/service';
import type { PlaceState } from '../../etat/lieu';
import type { ServiceClient, ServiceState, ServiceTicket, ServiceWork } from '../../etat/service';
import { ASSIST, assistFactor } from '../aide/index';
import { playerInterior } from '../lieux/portes';
import { SIM_DT, SIM_HZ } from '../noyau/constantes';
import { DARK_WAIT_SECONDS, holdInTheDark } from '../voyage/noir';
import type { Intent } from '../noyau/entrees';
import { startGesture } from '../noyau/gestes';
import type { GameSystem, SimContext } from '../noyau/systemes';
import { evaluateAll } from '../regles/conditions';
import { applyEffects } from '../regles/effets';
import { bump, forget, recall, remember } from '../regles/memoire';
import { earn } from '../sac/argent';
import {
  admittedTypes,
  closedReason,
  halfTick,
  currentSlot,
  levelOf,
  laterToday,
  linesOf,
  moodOf,
  chosenOf,
  nextStar,
  patienceLeft,
  platesToTake,
  proposedStars,
  ticketsToStart,
  quirksOf,
  recordKey,
  serviceKey,
  servicesPlayed,
  serviceTick,
  slotKey,
  tableObject,
} from './lecture';
import { approach } from './approche';
import { arrivalPlan, neededAt } from './arrivees';
import { offerAt, type Offer } from './offres';
import { stepSeconds } from '../cuisine/recettes';
import { dishSeconds, dishStation, cookSeconds, gestureAim, knownDishes, MISE } from './plats';
import type { Feat } from './evenements';
import { SERVICE } from './reglages';
import { serviceAim } from './visee';

export { arrivalPlan } from './arrivees';
export { validateServices } from './valider';

const PLAYERS = [0, 1] as const;
/** Entrés, ni servis ni partis: ceux qu'on n'a pas encore vus n'attendent rien. */
const STILL_WAITING: ReadonlySet<ServiceClient['state']> = new Set([
  'door',
  'reading',
  'calling',
  'waiting',
]);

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

function shout(
  sim: SimContext,
  run: Pick<Running, 'state' | 'def'>,
  moment: Exclude<keyof ServiceLines, 'hello'>,
): void {
  const { state, def } = run;
  const lines = linesOf(def, state.stars, state.session)[moment];
  if (lines === undefined) return;
  const line = typeof lines === 'string' ? 0 : sim.random.int(0, lines.length);
  sim.emit({
    type: 'service_shout',
    service: def.id,
    moment,
    line,
    stars: state.stars,
    session: state.session,
  });
}

function sessionOf(run: Pick<Running, 'state' | 'def'>): ServiceSessionDef | null {
  return run.def.sessions?.find((s) => s.id === run.state.session) ?? null;
}

// ---------- Ouverture

/** Prend le tablier de ce poste, ou le rend; à deux tabliers, le service commence. */
export function takeApron(sim: SimContext, player: PlayerIndex, service: string, post: Post): void {
  const place = sim.world.places[sim.world.common.place];
  const def = sim.content.places[sim.world.common.place]?.services[service];
  if (place === undefined || def === undefined) return;
  const current = place.service;
  // Un autre service attend déjà ses deux tabliers: les deux ne se mélangent pas.
  if (current?.phase === 'open' || (current !== undefined && current.id !== service)) return;
  if (current !== undefined && current.posts[player] !== null) {
    current.posts[player] = null;
    if (current.posts[0] === null && current.posts[1] === null) delete place.service;
    sim.touch('place');
    sim.emit({ type: 'service_apron', service, player, post: null });
    return;
  }
  const state = current ?? emptyState(def, currentSlot(sim, def).session?.id ?? null);
  if (current === undefined) {
    const { stars, eased } = proposedStars(sim, def);
    state.stars = stars;
    if (eased) shout(sim, { state, def }, 'smaller');
  }
  state.posts[player] = post;
  place.service = state;
  sim.touch('place');
  sim.emit({ type: 'service_apron', service, player, post });
  if (state.posts[0] !== null && state.posts[1] !== null) open(sim, state, def);
}

function noFeats(): ServiceState['tally']['by'][number] {
  return { orders: 0, served: 0, smiles: 0, dishes: 0, perfect: 0, washed: 0 };
}

function emptyState(def: ServiceDef, session: string | null): ServiceState {
  return {
    id: def.id,
    session,
    phase: 'gathering',
    posts: [null, null],
    stars: 1,
    ranked: true,
    start: 0,
    end: 0,
    halfTold: false,
    closing: false,
    tidied: 0,
    toasted: false,
    menu: [],
    imposed: null,
    tables: [],
    clients: [],
    tickets: [],
    nextTicket: 1,
    deck: [],
    pick: [null, null],
    plates: { ...SERVICE.plates },
    garnishes: SERVICE.garnish.start,
    napkins: 0,
    carry: [null, null],
    work: [null, null],
    swap: null,
    outSince: [null, null],
    tally: { served: 0, lost: 0, calm: 0, tips: 0, swaps: 0, by: [noFeats(), noFeats()] },
    bell: null,
    help: { tables: 0, dishes: 0, garnishes: 0, orders: 0 },
    review: null,
    patience: 1,
  };
}

/** L'ardoise du jour: les plats de la maison, puis des plats connus du duo, tirés au sort. */
function drawMenu(sim: SimContext, def: ServiceDef, level: ServiceLevelDef): string[] {
  const house = def.house.slice(0, Math.max(0, level.dishes - 1));
  const known = sim.random.shuffle(knownDishes(sim.content, sim.world, def.house).map((r) => r.id));
  return [...house, ...known.slice(0, level.dishes - house.length)];
}

/** Le plat imposé du jour: un plat du patron qui n'est pas déjà à l'ardoise, connu du duo ou non. */
function drawImposed(
  sim: SimContext,
  def: ServiceDef,
  level: ServiceLevelDef,
  menu: readonly string[],
): string | null {
  const free = (def.impose ?? []).filter((id) => !menu.includes(id));
  return level.imposed === true && free.length > 0 ? sim.random.pick(free) : null;
}

/** L'assiette oubliée d'un service passé, quand son tour est venu de ressortir. */
function wakeBell(sim: SimContext, def: ServiceDef): ServiceState['bell'] {
  const m = SERVICE.memory;
  const dish = recall(sim.world, serviceKey(def.id, m.bell))?.v;
  const at = recall(sim.world, serviceKey(def.id, m.bellAt))?.v;
  if (typeof dish !== 'string' || typeof at !== 'number') return null;
  if (sim.content.recipes[dish] === undefined) return null;
  return servicesPlayed(sim.world, def) + 1 >= at + SERVICE.bell.after
    ? { dish, state: 'hidden' }
    : null;
}

/** L'aide partagée: le plus haut réglage des deux joueurs. */
function sharedHelp(world: SimContext['world']): number {
  return Math.max(assistFactor(world, 0), assistFactor(world, 1));
}

function open(sim: SimContext, state: ServiceState, def: ServiceDef): void {
  const { world, content } = sim;
  const level = def.levels.find((l) => l.stars === state.stars) ?? levelOf(sim, def);
  const secondsPerMinute = content.settings.clock.secondsPerHour / 60;
  const session = sessionOf({ state, def });
  const seconds = Math.max(0, ((session ?? def).to - world.minutes) * secondsPerMinute);
  state.phase = 'open';
  state.stars = level.stars;
  state.ranked = level.stars >= levelOf(sim, def).stars;
  state.start = world.tick;
  state.end = world.tick + ticks(seconds);
  state.patience = sharedHelp(world);
  state.menu = drawMenu(sim, def, level);
  state.imposed = drawImposed(sim, def, level, state.menu);
  if (state.imposed !== null) state.menu.push(state.imposed);
  if (level.plates !== undefined) state.plates = { ...level.plates };
  state.bell = wakeBell(sim, def);
  state.tables = def.room.tables
    .slice(0, level.covers)
    .map((_, index) => ({ id: index + 1, state: 'bare' as const }));
  const { from, to } = SERVICE.tickets;
  const numbers = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  state.deck = sim.random.shuffle(numbers.filter((n) => !state.tables.some((t) => t.id === n)));
  state.nextTicket = state.deck.pop() ?? from;
  state.clients = drawClients(sim, state, level, session, seconds);
  sim.touch('place');
  sim.emit({ type: 'service_opened', service: def.id });
  shout(sim, { state, def }, 'start');
}

/** Les clients du service: leur type, leur commande, leur heure. Deux voisins ne se ressemblent pas. */
function drawClients(
  sim: SimContext,
  state: ServiceState,
  level: ServiceLevelDef,
  session: ServiceSessionDef | null,
  seconds: number,
): ServiceClient[] {
  const { content, world, random } = sim;
  const types = content.places[world.common.place]?.clients ?? {};
  // Le même tour de types tout le service: « le gourmand » désigne un seul client à la fois.
  const cast = random.shuffle(admittedTypes(types, level, session?.guests));
  // Qui écrit sur le service ne vient qu'une fois: un seul avis, celui qui s'imprime.
  const others = cast.filter((id) => types[id]?.review === undefined);
  const plan = arrivalPlan(level.clients, seconds, level.pace);
  const out: ServiceClient[] = [];
  for (let i = 0; i < plan.count; i++) {
    const type =
      i < cast.length || others.length === 0
        ? cast[i % Math.max(1, cast.length)]
        : others[(i - cast.length) % others.length];
    const def = type === undefined ? undefined : types[type];
    if (type === undefined || def === undefined) continue;
    const edible = state.menu.filter((dish) => !def.dislikes.includes(dish));
    // Un plat aimé compte double dans le tirage, le plat imposé aussi.
    const wishes = [
      ...edible,
      ...edible.filter((dish) => def.likes.includes(dish) || dish === state.imposed),
    ];
    const dish = random.pick(wishes.length === 0 ? state.menu : wishes);
    const { first, pull: most, pullShare, waveGap } = SERVICE.arrivals;
    const pull = Math.min(most, plan.every * pullShare);
    const early = Math.min(i, (level.pace?.wave ?? 1) - 1);
    const after = i - early;
    const at =
      world.tick +
      ticks(first + early * waveGap + after * plan.every - (after % 2 === 1 ? pull : 0));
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
      copies: null,
      refused: [],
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
  return ticks((type?.patience ?? run.def.patience) * run.state.patience);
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
  what: 'seated' | 'fidgets' | 'lost',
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
  // Parti sans manger, il écrit quand même.
  const type = sim.content.places[sim.world.common.place]?.clients[client.type];
  if (type?.review !== undefined) state.review = { type: type.id, good: false };
  for (const other of state.clients)
    if (other !== client && (other.state === 'calling' || other.state === 'waiting'))
      other.until += ticks(SERVICE.client.solace);
  shout(sim, run, 'lost');
  const ticket = state.tickets.find((t) => t.client === client.id);
  if (ticket === undefined) return;
  const started = ticket.state !== 'todo';
  sim.emit({ type: 'service_orphan', ticket: ticket.id, started });
  // Pas encore commencé: la cuisine raie le ticket. Sinon l'assiette finit, orpheline.
  if (!started) state.tickets = state.tickets.filter((t) => t !== ticket);
  else ticket.orphan = true;
}

/** Il change d'avis sur la garniture, une fois, tant que son plat n'est pas dans une assiette. */
function whim(sim: SimContext, run: Running, client: ServiceClient): boolean {
  if (client.state !== 'waiting' || client.table === null) return false;
  const after = quirksOf(sim, client.type).whim;
  if (after === undefined || sim.world.tick < client.since + ticks(after)) return false;
  const ticket = run.state.tickets.find((t) => t.client === client.id);
  if (ticket === undefined || ticket.changed) return false;
  if (ticket.state === 'plated' || ticket.state === 'pass') return false;
  if (isOrdered(run, client, client.dish, !client.plain)) return false;
  client.plain = !client.plain;
  ticket.plain = client.plain;
  ticket.changed = true;
  sim.emit({
    type: 'service_changed',
    ticket: ticket.id,
    table: client.table,
    kind: client.type,
    dish: client.dish,
    plain: client.plain,
    to: holder(run, 'cuisine'),
  });
  return true;
}

function stepClients(sim: SimContext, run: Running): boolean {
  const { state } = run;
  const { tick } = sim.world;
  let changed = false;
  for (const client of state.clients) {
    if (client.state === 'gone') continue;
    if (client.state === 'door') {
      const table = state.tables.find(
        (t) =>
          t.state === 'set' && !state.clients.some((c) => c.table === t.id && c.state !== 'gone'),
      );
      if (table === undefined || tick < client.until) continue;
      // Jamais deux « gourmands » à table: la vignette ne désignerait plus personne.
      if (
        state.clients.some((c) => c.type === client.type && c.table !== null && c.state !== 'gone')
      )
        continue;
      table.state = 'taken';
      client.table = table.id;
      enter(client, 'reading', tick, ticks(quirksOf(sim, client.type).read ?? SERVICE.client.read));
      clientEvent(sim, run, 'seated', client);
      changed = true;
      continue;
    }
    if (tick < client.until) {
      if (whim(sim, run, client)) changed = true;
      // Annoncé au pas où il passe sous le seuil, une fois: rien à garder dans l'état.
      if (moodOf(client, tick) === 'angry' && moodOf(client, tick - 1) !== 'angry')
        clientEvent(sim, run, 'fidgets', client);
      continue;
    }
    // On est en train de prendre sa commande, ou de lui poser du pain: il ne se lève pas au nez du serveur.
    const tended = state.work.find(
      (w) =>
        (w?.kind === 'order' || w?.kind === 'bread') &&
        client.table !== null &&
        w.target === tableObject(run.def, client.table),
    );
    if (tended && (client.state === 'calling' || client.state === 'waiting')) {
      client.until = Math.max(tick, tended.until) + 1;
      continue;
    }
    changed = true;
    if (client.state === 'expected') enter(client, 'door', tick, ticks(SERVICE.client.door));
    else if (client.state === 'reading') {
      enter(client, 'calling', tick, patienceTicks(sim, run, client));
    } else if (client.state === 'eating') {
      if (client.table !== null) setTable(run, client.table, 'dirty');
      client.state = 'gone';
    } else lose(sim, run, client);
  }
  return changed;
}

// ---------- Travaux et actions

/** Une serviette pliée d'avance, et la table se dresse plus vite. */
function workSeconds(state: ServiceState, kind: Exclude<ServiceWork['kind'], 'gesture'>): number {
  return kind === 'set' && state.napkins > 0 ? SERVICE.napkin.set : SERVICE.work[kind].seconds;
}

/** Ce qu'on range dans la dernière demi-minute compte. */
function tidy(state: ServiceState): void {
  if (state.closing) state.tidied = Math.min(SERVICE.closing.max, state.tidied + 1);
}

function work(
  sim: SimContext,
  run: Running,
  player: PlayerIndex,
  kind: Exclude<ServiceWork['kind'], 'gesture'>,
  offer: Offer,
): void {
  const { clip, long } = SERVICE.work[kind];
  const seconds = workSeconds(run.state, kind);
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
  for (const t of run.state.tickets)
    if (t.id === offer.ticket || t.id === offer.also) {
      t.state = 'gesture';
      t.station = offer.object;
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
    const under = run.state.tickets.filter(
      (t) => t.state === 'gesture' && t.station === current.target,
    );
    for (const ticket of under) {
      ticket.state = 'todo';
      ticket.station = null;
    }
    run.state.tickets = run.state.tickets.filter((t) => !(t.orphan && under.includes(t)));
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
  const wanted =
    recipe === undefined
      ? stepSeconds(MISE)
      : dishSeconds(recipe, gestureAim(run.def, state.stars));
  if (elapsed < wanted * SERVICE.gesture.minFraction) {
    abandonWork(sim, run, player);
    refuse(sim, player, 'too-fast', current.target);
    return;
  }
  if (ticket !== undefined && recipe !== undefined) {
    const note = Math.max(1, Math.min(3, Math.round(grade)));
    ticket.grade = note;
    if (note === 3) state.tally.by[player].perfect += 1;
    if (dishStation(recipe) === 'cook') {
      // Deux tickets du même plat partis ensemble: la même note, le même feu.
      for (const t of state.tickets)
        if (t.state === 'gesture' && t.station === current.target)
          Object.assign(t, {
            state: 'cooking',
            grade: note,
            // Note rendue pendant le noir: il cuit quand le service reprend.
            until: serviceTick(state, sim.world.tick) + ticks(cookSeconds(run.def, state.stars)),
          } satisfies Partial<ServiceTicket>);
    } else plate(sim, run, player, ticket);
  } else if (current.ticket === null)
    state.garnishes = Math.min(SERVICE.garnish.max, state.garnishes + SERVICE.garnish.batch);
  release(sim, run, player);
}

/** Le plat passe dans une assiette propre, en main; il commence à refroidir. */
function plate(sim: SimContext, run: Running, player: PlayerIndex, ticket: ServiceTicket): void {
  run.state.plates.clean = Math.max(0, run.state.plates.clean - 1);
  ticket.state = 'plated';
  ticket.station = null;
  ticket.until = serviceTick(run.state, sim.world.tick) + ticks(SERVICE.dish.cold);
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
      if (client !== undefined) {
        takeOrder(sim, run, client);
        state.tally.by[player].orders += 1;
      }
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
      tidy(state);
      setTable(run, table, 'set');
      break;
    case 'fold':
      state.napkins = Math.min(SERVICE.napkin.max, state.napkins + 1);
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
        state.tally.by[player].washed += 1;
        tidy(state);
      }
      break;
  }
  release(sim, run, player);
}

/** Un autre client attend déjà ce plat, avec ou sans sa garniture. */
function isOrdered(run: Running, but: ServiceClient, dish: string, plain: boolean): boolean {
  return run.state.clients.some(
    (c) => c !== but && c.state === 'waiting' && c.dish === dish && c.plain === plain,
  );
}

/**
 * « La même chose que la dame, mais sans la dame »: s'il a un modèle à table, il prend son plat, à
 * la garniture près (deux commandes ouvertes diffèrent toujours).
 */
function copyNeighbour(sim: SimContext, run: Running, client: ServiceClient): boolean {
  const { copies } = quirksOf(sim, client.type);
  if (copies === undefined) return false;
  const model = run.state.clients.find(
    (c) => c.type === copies && (c.state === 'waiting' || c.state === 'eating'),
  );
  const type = sim.content.places[sim.world.common.place]?.clients[client.type];
  if (model === undefined || type?.dislikes.includes(model.dish) === true) return false;
  if (isOrdered(run, client, model.dish, !model.plain)) return false;
  Object.assign(client, { dish: model.dish, plain: !model.plain, copies: model.id });
  return true;
}

/**
 * Un autre client attend déjà la même chose: celui-ci prend, parmi ce qui reste à l'ardoise et ce
 * qu'il accepte de manger, une commande que personne n'attend. Rien de libre: il garde la sienne.
 */
function makeDistinct(sim: SimContext, run: Running, client: ServiceClient): void {
  if (!SERVICE.client.distinctOrders) return;
  const { state } = run;
  const taken = (dish: string, plain: boolean): boolean => isOrdered(run, client, dish, plain);
  if (!taken(client.dish, client.plain)) return;
  const type = sim.content.places[sim.world.common.place]?.clients[client.type];
  const free = state.menu
    .filter((dish) => type?.dislikes.includes(dish) !== true)
    .flatMap((dish) => [false, true].map((plain) => ({ dish, plain })))
    .filter((o) => !taken(o.dish, o.plain));
  if (free.length > 0) Object.assign(client, sim.random.pick(free));
}

/** La commande part en cuisine sous un numéro tiré au paquet, jamais celui d'une table. */
function takeOrder(sim: SimContext, run: Running, client: ServiceClient): void {
  const { state } = run;
  if (!copyNeighbour(sim, run, client)) makeDistinct(sim, run, client);
  const id = state.nextTicket;
  state.nextTicket = state.deck.pop() ?? id + 1;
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
    changed: false,
    rushed: quirksOf(sim, client.type).loud === true,
  });
  enter(client, 'waiting', sim.world.tick, patienceTicks(sim, run, client));
  if (state.napkins > 0) {
    state.napkins -= 1;
    client.until += ticks(SERVICE.napkin.patience);
  }
  sim.emit({ type: 'service_ticket', ticket: id, to: holder(run, 'cuisine') });
  shout(sim, run, 'order');
}

/** Rien à redire: chaud, bien garni, cuit au mieux, servi avant qu'on se fâche. */
function isPerfect(served: {
  readonly patience: number;
  readonly grade: number;
  readonly garnishOk: boolean;
  readonly cold: boolean;
}): boolean {
  return (
    served.garnishOk &&
    !served.cold &&
    served.grade >= 3 &&
    served.patience > SERVICE.client.mood.uneasy
  );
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
    /** Tout ou rien (manie `strict`). */
    readonly strict?: boolean;
  },
): number {
  const t = SERVICE.tip;
  if (served.strict === true) return isPerfect(served) ? def.tip.max : def.tip.min;
  const share =
    t.patience * Math.max(0, Math.min(1, served.patience)) +
    (t.grade * (Math.max(1, Math.min(3, served.grade)) - 1)) / 2 +
    (served.liked ? t.liked : 0);
  let cents = def.tip.min + (def.tip.max - def.tip.min) * share ** t.curve;
  if (!served.garnishOk) cents *= t.wrongGarnish;
  if (served.cold) cents *= t.cold;
  return Math.max(def.tip.min, Math.min(def.tip.max, Math.round(cents / t.round) * t.round));
}

function eat(sim: SimContext, client: ServiceClient): void {
  const seconds = quirksOf(sim, client.type).eat ?? SERVICE.client.eat;
  enter(client, 'eating', sim.world.tick, ticks(seconds));
}

/** L'assiette oubliée, à qui n'a encore rien commandé: il la mange, et laisse trois sous. */
function serveBell(sim: SimContext, run: Running, player: PlayerIndex, offer: Offer): void {
  const { state, def } = run;
  const guest = state.clients.find(
    (c) => c.table === offer.table && (c.state === 'reading' || c.state === 'calling'),
  );
  if (guest === undefined || guest.table === null || state.bell === null) return;
  guest.dish = state.bell.dish;
  state.bell.state = 'eaten';
  state.carry[player] = null;
  state.tally.served += 1;
  state.tally.tips += def.tip.min;
  eat(sim, guest);
  forget(sim, serviceKey(def.id, SERVICE.memory.bell));
  forget(sim, serviceKey(def.id, SERVICE.memory.bellAt));
  sim.emit({
    type: 'service_bell',
    what: 'eaten',
    table: guest.table,
    tip: def.tip.min,
    to: player,
  });
}

function serve(sim: SimContext, run: Running, player: PlayerIndex, offer: Offer): void {
  const { state, def } = run;
  const { tick } = sim.world;
  const client = state.clients.find((c) => c.table === offer.table && c.state === 'waiting');
  const ticket = state.tickets.find((t) => t.id === offer.ticket);
  if (client === undefined || ticket === undefined || client.table === null) return;
  if (ticket.client !== client.id) {
    if (ticket.dish !== client.dish || ticket.plain !== client.plain) {
      // Insister avec la même assiette ne le fâche pas davantage.
      if (!client.refused.includes(ticket.id)) {
        client.refused.push(ticket.id);
        client.until -= ticks(SERVICE.client.wrongPlate);
      }
      sim.emit({ type: 'service_wrong', ticket: ticket.id, table: client.table, to: player });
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
  const verdict = { patience, grade: ticket.grade, garnishOk, cold };
  const tip = tipFor(def, {
    ...verdict,
    liked: client.dish === state.imposed || (type?.likes.includes(client.dish) ?? false),
    strict: type?.quirks?.strict === true,
  });
  if (type?.review !== undefined) state.review = { type: type.id, good: isPerfect(verdict) };
  state.tickets = state.tickets.filter((t) => t !== ticket);
  state.carry[player] = null;
  state.tally.served += 1;
  state.tally.tips += tip;
  state.tally.by[player].served += 1;
  if (patience >= SERVICE.client.mood.calm) {
    state.tally.calm += 1;
    state.tally.by[player].smiles += 1;
  }
  eat(sim, client);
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
  state.pick = [null, null];
  state.swap = null;
  state.tally.swaps += 1;
  // Nouvelle équipe: ceux qui attendent se laissent faire.
  for (const client of state.clients)
    if (client.state === 'calling' || client.state === 'waiting')
      client.until += ticks(SERVICE.swap.fresh);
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
    case 'fold':
    case 'garnish':
    case 'wash':
      work(sim, run, player, offer.act, offer);
      break;
    case 'rush': {
      const ticket = state.tickets.find((t) => t.id === offer.ticket);
      if (ticket === undefined) break;
      ticket.rushed = true;
      sim.emit({
        type: 'service_rushed',
        ticket: ticket.id,
        table: offer.table ?? 1,
        to: holder(run, 'cuisine'),
      });
      break;
    }
    case 'serve':
      serve(sim, run, player, offer);
      break;
    case 'pick-plate':
      setTicket(state, offer.ticket, 'plated');
      state.carry[player] = { what: 'plate', ticket: offer.ticket ?? 1 };
      break;
    case 'toss':
      state.tickets = state.tickets.filter((t) => t.id !== offer.ticket);
      if (state.carry[player]?.what === 'plate') state.carry[player] = null;
      // Sur le feu, rien n'est encore dans une assiette.
      if (object === run.def.room.pass || object === run.def.room.sink) state.plates.dirty += 1;
      break;
    case 'put-back':
      if (state.carry[player]?.what === 'bell' && state.bell !== null) state.bell.state = 'pass';
      setTicket(state, offer.ticket, 'pass');
      state.carry[player] = null;
      break;
    case 'pick-bell':
      if (state.bell !== null) state.bell.state = 'carried';
      state.carry[player] = { what: 'bell' };
      break;
    case 'serve-bell':
      serveBell(sim, run, player, offer);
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
      state.tally.by[player].dishes += 1;
      state.carry[player] = null;
      if (offer.ticket !== undefined) sim.emit({ type: 'service_ready', ticket: offer.ticket });
      shout(sim, run, 'ready');
      break;
  }
  sim.touch('place');
}

/** Les flèches: avant l'ouverture, l'étoile à jouer; ensuite, le ticket à cuire ou l'assiette à prendre. */
function pick(sim: SimContext, run: Running, player: PlayerIndex, by: -1 | 1): void {
  const { state, def } = run;
  if (state.phase === 'gathering') {
    if (playerInterior(sim, player) !== def.interior) return;
    const open = levelOf(sim, def).stars;
    const stars = Math.max(1, Math.min(open, state.stars + by));
    if (stars === state.stars) return;
    state.stars = stars;
    sim.touch('place');
    return;
  }
  const ids = choices(sim, run, player);
  if (ids.length < 2) return;
  const at = ids.indexOf(chosenOf(ids, state.pick[player]) ?? 0);
  state.pick[player] = ids[(at + by + ids.length) % ids.length] ?? null;
  sim.touch('place');
}

/** Ce que ce joueur peut choisir là où il est: devant un feu, ce qui cuit; ailleurs, tout ce qui attend. */
function choices(sim: SimContext, run: Running, player: PlayerIndex): number[] {
  const { state, def } = run;
  if (state.posts[player] === 'salle') return platesToTake(state);
  const aimed = serviceAim(sim, player)?.id ?? '';
  const cook = ticketsToStart(sim.content, state, 'cook');
  const prep = ticketsToStart(sim.content, state, 'prep');
  if (def.room.cook.includes(aimed)) return cook;
  if (def.room.prep.includes(aimed)) return prep;
  return state.tickets.map((t) => t.id).filter((id) => cook.includes(id) || prep.includes(id));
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
  if (carry.what === 'bell') {
    // Elle a attendu deux services, elle attendra bien encore un peu.
    if (state.bell !== null) state.bell.state = 'pass';
  } else if (carry.what === 'dirty') {
    // Redressée ou occupée entre-temps, la table ne se resalit pas: la vaisselle part à la plonge.
    if (state.tables.find((t) => t.id === carry.table)?.state === 'bare')
      setTable(run, carry.table, 'dirty');
    else state.plates.dirty += 1;
  } else {
    const ticket = state.tickets.find((t) => t.id === carry.ticket);
    state.plates.dirty += 1;
    if (ticket !== undefined) {
      if (ticket.orphan) state.tickets = state.tickets.filter((t) => t !== ticket);
      else {
        ticket.state = 'todo';
        ticket.station = null;
        ticket.garnished = false;
        ticket.grade = 0;
        sim.emit({ type: 'service_dropped', ticket: ticket.id });
      }
    }
  }
  sim.touch('place');
}

// ---------- Fermeture

/** Ce que chacun a le mieux fait: jamais un classement, et jamais deux fois la même ligne si possible. */
function featsOf(state: ServiceState): [Feat, Feat] {
  const best = (player: PlayerIndex, but: Feat['what'] | null): Feat => {
    const by = state.tally.by[player];
    const ranked = (Object.keys(SERVICE.feats) as (keyof typeof SERVICE.feats)[])
      .filter((what) => what !== but && by[what] > 0)
      .sort((a, b) => by[b] * SERVICE.feats[b] - by[a] * SERVICE.feats[a]);
    const what = ranked[0];
    return what === undefined ? { what: 'steady', n: 0 } : { what, n: by[what] };
  };
  const first = best(0, null);
  return [first, best(1, first.what)];
}

/** Réussi: la proposition abaissée remonte après assez de réussites de suite, ou si l'on a fait mieux. */
function climb(sim: SimContext, def: ServiceDef, stars: number): void {
  const m = SERVICE.memory;
  const read = (name: string): number => {
    const v = recall(sim.world, serviceKey(def.id, name))?.v;
    return typeof v === 'number' ? v : 0;
  };
  const lowered = read(m.lowered);
  if (lowered === 0 || stars < lowered) return;
  const streak = read(m.streak) + 1;
  const back = stars > lowered || streak >= SERVICE.riseAfter;
  remember(sim, serviceKey(def.id, m.streak), back ? 0 : streak, 'duo');
  if (back) remember(sim, serviceKey(def.id, m.lowered), 0, 'duo');
}

function close(
  sim: SimContext,
  run: Running,
  finished: boolean,
  leaver: PlayerIndex | null = null,
): void {
  const { state, def, place } = run;
  const { world } = sim;
  for (const p of PLAYERS) if (state.work[p] !== null) release(sim, run, p);
  const level = def.levels.find((l) => l.stars === state.stars);
  const needed = neededAt(level ?? { clients: state.clients.length });
  // Pris trop tard, il ne pouvait pas réussir: un entraînement, ni réussi ni raté.
  const training = state.clients.length < needed;
  const success = finished && state.tally.served >= needed;
  const before = levelOf(sim, def).stars;
  const calm = Math.floor(state.tally.calm / def.calm.every) * def.calm.cents;
  const tidyCents = state.tidied * SERVICE.closing.cents;
  const both = state.tally.by.every((b) => b.served > 0 && b.dishes > 0);
  const hands = both ? SERVICE.swap.hands : 0;
  const prime = success ? (level?.prime ?? 0) : 0;
  const bonus = calm + tidyCents + hands + prime;
  const tips = state.tally.tips + bonus;
  const half = Math.floor(tips / 2);
  const shares: [number, number] = [tips - half, half];
  for (const p of PLAYERS) if (shares[p] > 0) earn(sim, p, shares[p], 'service');
  const m = SERVICE.memory;
  const key = (name: string): string => serviceKey(def.id, name);
  const best = recall(world, key(recordKey(state.stars)))?.v;
  const fails = (): number => {
    const n = recall(world, key(m.failed))?.v;
    return typeof n === 'number' ? n : 0;
  };
  const record = tips > 0 && tips > (typeof best === 'number' ? best : 0);
  if (record) remember(sim, key(recordKey(state.stars)), tips, 'duo');
  if (finished) {
    bump(sim, slotKey(def.id, m.done, state.session), 'duo');
    remember(sim, slotKey(def.id, m.day, state.session), world.common.day, 'duo');
    remember(sim, key(m.served), state.tally.served, 'duo');
    if (!training) remember(sim, key(m.played), state.stars, 'duo');
    if (success) {
      // Une étoile se gagne à son niveau: rejouer plus bas entraîne, et ne débloque rien.
      if (state.ranked) bump(sim, key(m.success), 'duo');
      remember(sim, key(m.won), state.stars, 'duo');
      remember(sim, key(m.failed), 0, 'duo');
      climb(sim, def, state.stars);
    } else if (!training) {
      bump(sim, key(m.failed), 'duo');
      remember(sim, key(m.streak), 0, 'duo');
      if (fails() >= SERVICE.easeAfter) {
        // Raté plus haut, choisi aux flèches: la proposition ne remonte pas sur un échec.
        const held = recall(world, key(m.lowered))?.v;
        const most = typeof held === 'number' && held > 0 ? held : state.stars;
        remember(sim, key(m.lowered), Math.max(1, Math.min(most, state.stars - 1)), 'duo');
      }
    }
    const forgotten = state.tickets.find((t) => t.state === 'pass');
    if (forgotten !== undefined && recall(world, key(m.bell)) === null) {
      remember(sim, key(m.bell), forgotten.dish, 'duo');
      remember(sim, key(m.bellAt), servicesPlayed(world, def), 'duo');
    }
    const points = (def.bond?.finished ?? 0) + (success ? (def.bond?.success ?? 0) : 0);
    if (points > 0)
      applyEffects(sim, 0, [{ type: 'change_bond', villager: def.keeper, points, to: 'duo' }]);
  }
  for (const reward of def.rewards) {
    const once = key(`${m.reward}${reward.id}`);
    if (state.tally.served < reward.served || recall(world, once) !== null) continue;
    if (!evaluateAll({ world, content: sim.content, actor: null }, reward.when ?? [])) continue;
    remember(sim, once, true, 'duo');
    applyEffects(sim, 0, reward.effects);
  }
  // Interrompu à midi vingt, on ne crie pas « quatorze heures ».
  if (finished) shout(sim, run, 'end');
  const open = levelOf(sim, def).stars;
  sim.emit({
    type: 'service_ended',
    service: def.id,
    finished,
    served: state.tally.served,
    lost: state.tally.lost,
    expected: state.clients.length,
    tips,
    bonus,
    tidy: tidyCents,
    hands,
    prime,
    shares,
    record,
    stars: state.stars,
    rise: open > before ? open : null,
    review: state.review === null ? null : { ...state.review },
    success,
    needed,
    left: state.clients.filter((c) => STILL_WAITING.has(c.state)).length,
    next: nextStar(sim, def),
    feats: featsOf(state),
    leaver,
    again: closedReason(sim, def) === null,
    later: laterToday(sim, def),
    nudge:
      finished &&
      !success &&
      !training &&
      fails() >= SERVICE.easeAfter &&
      state.patience < ASSIST.factor.big,
  });
  delete place.service;
  sim.touch('place');
}

/** Sortir de la salle: un court retard est permis, puis le service s'arrête sur ce qui est gagné. */
function watchDoor(sim: SimContext, run: Running): PlayerIndex | null {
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
      return p;
  }
  return null;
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

/**
 * Un coup de main avance: l'horloge part quand il y a de quoi faire (0: il attend), sonne au bout de
 * `seconds`, et ne bouge pas entre les deux, donc rien ne part à l'invité à chaque pas.
 */
function helpDue(
  sim: SimContext,
  state: ServiceState,
  kind: keyof ServiceState['help'],
  seconds: number,
  busy: boolean,
): boolean {
  const at = state.help[kind];
  const due = busy && at !== 0 && sim.world.tick >= at;
  const next = !busy || due ? 0 : at === 0 ? sim.world.tick + ticks(seconds) : at;
  if (next !== at) {
    state.help[kind] = next;
    sim.touch('place');
  }
  return due;
}

/** Les serveurs de trop du patron, et lui: chacun à son allure, jamais là où un joueur s'active. */
function stepHelp(sim: SimContext, run: Running): void {
  const { state, def } = run;
  const pace = def.levels.find((l) => l.stars === state.stars)?.help;
  if (pace === undefined) return;
  const taken = (table: number | null): boolean =>
    table === null || state.work.some((w) => w?.target === tableObject(def, table));
  if (pace.tables !== undefined) {
    const table = state.tables.find(
      (t) => (t.state === 'dirty' || t.state === 'bare') && !taken(t.id),
    );
    if (helpDue(sim, state, 'tables', pace.tables, table !== undefined) && table !== undefined) {
      if (table.state === 'dirty') state.plates.dirty += 1;
      table.state = 'set';
    }
  }
  if (pace.dishes !== undefined) {
    // La dernière assiette est au joueur qui la tient dans l'eau.
    const free = state.plates.dirty - state.work.filter((w) => w?.kind === 'wash').length;
    if (helpDue(sim, state, 'dishes', pace.dishes, free > 0)) {
      state.plates.dirty -= 1;
      state.plates.clean += 1;
    }
  }
  if (
    pace.garnishes !== undefined &&
    helpDue(sim, state, 'garnishes', pace.garnishes, state.garnishes < SERVICE.garnish.helped)
  )
    state.garnishes += 1;
  if (pace.orders === undefined) return;
  const { tick } = sim.world;
  if (tick < state.help.orders) return;
  const patient = ticks(pace.orders);
  const late = state.clients.find(
    (c) =>
      c.state === 'calling' &&
      tick >= c.since + patient &&
      (pace.spare !== true || patienceLeft(c, tick) < SERVICE.notes.mood) &&
      !taken(c.table),
  );
  if (late === undefined) return;
  takeOrder(sim, run, late);
  if (pace.spare === true) state.help.orders = tick + ticks(SERVICE.notes.gap);
  sim.touch('place');
}

/** Ce qui arrive une fois par service: l'annonce du plat imposé, la cloche, le toast. */
function stepSurprises(sim: SimContext, run: Running): boolean {
  const { state } = run;
  const { tick } = sim.world;
  const span = state.end - state.start;
  if (state.imposed !== null && tick === state.start + ticks(SERVICE.imposedAt))
    shout(sim, run, 'imposed');
  if (state.bell?.state === 'hidden' && tick >= state.start + span * SERVICE.bell.at) {
    state.bell.state = 'pass';
    sim.emit({ type: 'service_bell', what: 'out' });
    shout(sim, run, 'bell');
    return true;
  }
  const toast = sessionOf(run)?.toast === true && !state.toasted;
  if (!toast || tick < state.start + span * SERVICE.toastAt) return false;
  state.toasted = true;
  for (const client of state.clients)
    if (client.state === 'calling' || client.state === 'waiting') {
      // Jamais moins que ce qu'il avait: le pain ou un verre offert peuvent valoir mieux.
      const left = client.until - tick;
      enter(client, client.state, tick, Math.max(left, patienceTicks(sim, run, client)));
    }
  shout(sim, run, 'toast');
  return true;
}

/** Celui qui voit garde son geste tant que le service attend: sinon il se lèverait, travail perdu. */
function keepWorking(sim: SimContext, state: ServiceState): void {
  const { tick } = sim.world;
  for (const p of PLAYERS) {
    const { gesture } = sim.world.players[p];
    if (state.work[p] === null || gesture === null || gesture.until > tick + SIM_HZ) continue;
    gesture.until = tick + ticks(DARK_WAIT_SECONDS);
    sim.touch('players');
  }
}

/**
 * Tant que l'image d'un joueur est au noir (une partie reprise), le service l'attend: personne ne
 * perd patience, rien ne cuit. La lumière revenue, ses échéances partent d'autant plus tard.
 */
function waitForLight(sim: SimContext, state: ServiceState): boolean {
  const before = state.heldAt;
  const { held, shift } = holdInTheDark(sim, state);
  if (state.heldAt !== before) sim.touch('place');
  if (held) keepWorking(sim, state);
  if (shift === 0) return held;
  state.held = (state.held ?? 0) + shift;
  state.start += shift;
  state.end += shift;
  for (const c of state.clients) {
    c.since += shift;
    c.until += shift;
  }
  for (const t of state.tickets) t.until += shift;
  for (const p of PLAYERS) {
    const w = state.work[p];
    if (w === null) continue;
    // Un mini-jeu se reconnaît à son début: déplacé, il repartirait de zéro à l'écran.
    if (w.kind !== 'gesture') w.since += shift;
    w.until += shift;
    const { gesture } = sim.world.players[p];
    if (gesture === null) continue;
    gesture.until = w.until + (w.kind === 'gesture' ? 1 : 0);
    sim.touch('players');
  }
  if (state.swap !== null) state.swap.until += shift;
  for (const p of PLAYERS) {
    const since = state.outSince[p];
    if (since !== null) state.outSince[p] = since + shift;
  }
  for (const kind of ['tables', 'dishes', 'garnishes', 'orders'] as const)
    if (state.help[kind] !== 0) state.help[kind] += shift;
  return held;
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
  if (waitForLight(sim, state)) return;
  const help = sharedHelp(sim.world);
  if (help !== state.patience) {
    state.patience = help;
    sim.touch('place');
  }
  const { tick, minutes } = sim.world;
  for (const p of PLAYERS) {
    const current = state.work[p];
    if (current === null) continue;
    if (tick >= current.until) finishWork(sim, run, p);
    // Geste levé sous ses pieds: il est parti en marchant, ou la partie vient d'être reprise.
    else if (sim.world.players[p].gesture === null) abandonWork(sim, run, p);
    else approach(sim, p, current.target);
  }
  if (stepClients(sim, run)) sim.touch('place');
  if (state.swap !== null && tick >= state.swap.until) {
    sim.emit({ type: 'service_swap', what: 'expired', by: state.swap.by });
    state.swap = null;
    sim.touch('place');
  }
  stepHelp(sim, run);
  if (stepSurprises(sim, run)) sim.touch('place');
  if (!state.closing && tick >= state.end - ticks(SERVICE.closing.seconds)) {
    state.closing = true;
    shout(sim, run, 'closing');
    sim.touch('place');
  }
  if (!state.halfTold && tick >= halfTick(state, def)) {
    state.halfTold = true;
    shout(sim, run, 'half');
    sim.touch('place');
  }
  const leaver = watchDoor(sim, run);
  if (leaver !== null) close(sim, run, false, leaver);
  else {
    const slot = sessionOf(run) ?? def;
    // L'heure du bourg court pendant le noir, pas le service.
    const late = ((state.held ?? 0) / SIM_HZ) * (60 / sim.content.settings.clock.secondsPerHour);
    if (tick >= state.end || minutes >= slot.to + late || minutes < slot.from)
      close(sim, run, true);
  }
}

function onIntent(sim: SimContext, player: PlayerIndex, intent: Intent): void {
  if (
    intent.type !== 'service_gesture' &&
    intent.type !== 'service_gesture_cancel' &&
    intent.type !== 'service_pick' &&
    intent.type !== 'service_drop'
  )
    return;
  const run = running(sim);
  if (run === null) return;
  if (intent.type === 'service_pick') pick(sim, run, player, intent.step);
  if (run.state.phase !== 'open' || intent.type === 'service_pick') return;
  if (intent.type === 'service_gesture') finishGesture(sim, run, player, intent.grade);
  else if (intent.type === 'service_drop') drop(sim, run, player);
  else if (run.state.work[player]?.kind === 'gesture') abandonWork(sim, run, player);
}

export const system: GameSystem = { id: 'service', step, intent: onIntent };
