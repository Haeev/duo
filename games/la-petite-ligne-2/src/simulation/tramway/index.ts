/**
 * Système « tramway »: monter, payer, voyager, descendre, et les rendez-vous. Les rames roulent
 * toutes seules (`rames.ts`, fonction de l'heure); ici, ce que font les joueurs. L'hôte fait foi.
 *
 * Une seule horloge: un trajet dure les minutes de l'horaire. Quand personne n'a plus rien à
 * faire d'autre (les deux à bord, ou l'un à bord et l'autre assis à attendre un passage) et que
 * les voyageurs le demandent, l'heure file, comme aux abris (`rue/`): la scène raccourcit, l'heure
 * d'arrivée ne change pas.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { freshTramState, type TramRide } from '../../etat/tramway';
import { heldToolKind } from '../collections/visee';
import { MINUTES_PER_DAY } from '../noyau/constantes';
import { bodyCollides, nearestFreeCell } from '../noyau/grille';
import { addMinutes } from '../noyau/horloge';
import { currentBlockers } from '../noyau/obstacles';
import type { GameSystem, SimContext } from '../noyau/systemes';
import { ramesNow } from '../monde/trains';
import { playerFactKey, recall, remember } from '../regles/memoire';
import { minutesUntil } from '../rue/lecture';
import { earn, pay } from '../sac/argent';
import { sceneHolds } from '../scenes/tenue';
import { addItem, removeItem } from '../sac/inventaire';
import { boardStop, fareOf, parseRameAim, rameAt, refuseRame } from './cible';
import type { RameMoment } from './evenements';
import {
  absoluteMinutes,
  networkOf,
  rideView,
  shelterPassage,
  sightKey,
  sightsOf,
  stopOpen,
  type RideView,
} from './lecture';
import { rideOf } from './places';
import {
  eachDoor,
  secondsPerMinute,
  rameOfTrip,
  visibleAround,
  pauseRuns,
  rameAhead,
  type DoorSpot,
  type RamePose,
} from './rames';
import type { Visit } from './horaires';
import type { TramLineDef } from '../../donnees/schemas/tramway';
import { sightWindow } from './parcours';
import { stretchOf } from './paroles';
import { TRAMWAY } from './reglages';
import { stepMeetings } from './rendez-vous';

const PLAYERS: readonly PlayerIndex[] = [0, 1];

function here(sim: SimContext): PlaceContent | undefined {
  return sim.content.places[sim.world.common.place];
}

/** La rame en vue qui fait cette course, `null` si elle est entre deux quartiers. */
function rameOf(sim: SimContext, place: PlaceContent, ride: TramRide): RamePose | null {
  return rameOfTrip(ramesNow(sim, place), ride);
}

// ---- L'appui qui compte

/**
 * Dernier pas où la situation de chaque joueur a changé (montée, départ, arrêt, descente), et cette
 * situation. Hors de l'état: ni transmis ni sauvegardé.
 */
interface Turn {
  readonly at: [number, number];
  readonly where: [string, string];
}
const turns = new WeakMap<object, Turn>();

function turnOf(world: object): Turn {
  let turn = turns.get(world);
  if (turn === undefined) {
    turn = { at: [-Infinity, -Infinity], where: ['', ''] };
    turns.set(world, turn);
  }
  return turn;
}

/** Note un changement de situation: `where` nomme la nouvelle ('': à pied). */
function noteTurn(sim: SimContext, player: PlayerIndex, where: string): void {
  const turn = turnOf(sim.world);
  if (turn.where[player] === where) return;
  // Le premier relevé d'une partie reprise à bord n'est pas un changement.
  const first = turn.where[player] === '' && turn.at[player] === -Infinity;
  turn.where[player] = where;
  if (!first || where === 'waiting') turn.at[player] = sim.world.tick;
}

/** Dernière portière visée par chaque joueur, et quand. Hors de l'état, comme `turns`. */
interface LastAim {
  readonly id: [string, string];
  readonly at: [number, number];
}
const lastAims = new WeakMap<object, LastAim>();

function noteAims(sim: SimContext): void {
  for (const player of PLAYERS) {
    const { aim } = sim.world.players[player];
    if (aim === null || parseRameAim(sim, aim) === null) continue;
    let last = lastAims.get(sim.world);
    if (last === undefined) {
      last = { id: ['', ''], at: [-Infinity, -Infinity] };
      lastAims.set(sim.world, last);
    }
    last.id[player] = aim;
    last.at[player] = sim.world.tick;
  }
}

/** Il voyait encore cette portière quand il a appuyé, et la rame vient de partir: laquelle ? */
function missedRame(
  sim: SimContext,
  place: PlaceContent,
  player: PlayerIndex,
  tick: number | undefined,
): string | null {
  const last = lastAims.get(sim.world);
  if (last === undefined || rameAt(sim, place, last.id[player]) !== null) return null;
  const pressed = (tick ?? sim.world.tick) - TRAMWAY.pressGuard / sim.dt;
  return last.at[player] >= pressed ? last.id[player] : null;
}

/** Cet appui répond-il à une situation déjà passée (double appui, ou retard du réseau) ? */
function stalePress(sim: SimContext, player: PlayerIndex, tick: number | undefined): boolean {
  const at = turnOf(sim.world).at[player];
  return sim.world.tick - at < TRAMWAY.pressGuard / sim.dt || (tick !== undefined && tick < at);
}

// ---- Monter, descendre

/** La touche d'action sur une cible du tramway (portière ou panneau). */
export function useTram(sim: SimContext, player: PlayerIndex, id: string): void {
  const line = parseRameAim(sim, id);
  if (line === null) {
    const stop = boardStop(sim, id);
    if (stop !== null) sim.emit({ type: 'tram_board_read', player, stop });
    return;
  }
  const place = here(sim);
  const state = sim.world.places[sim.world.common.place];
  const rame = place === undefined ? null : rameAt(sim, place, id);
  const refusal = rame === null ? 'gone' : refuseRame(sim, player, line, rame);
  const paid = fareOf(sim, player, line);
  const call = rame?.visit.leaving ?? null;
  if (refusal !== null || rame === null || call === null || paid === null || state === undefined) {
    sim.emit({ type: 'refused', player, reason: refusal ?? 'gone', target: id });
    return;
  }
  const { cents, ticket } = line.fare;
  if (paid === 'cash' && cents > 0 && pay(sim, player, cents) !== null) return;
  if (paid === 'ticket' && ticket !== null) {
    removeItem(sim.world.players[player], ticket, 1);
    sim.touch('players');
  }
  // Une rame du petit matin attend avant l'aube un départ qui est déjà celui du lendemain.
  const { day } = sim.world.common;
  const now = absoluteMinutes(sim.content, day, sim.world.minutes);
  const today = absoluteMinutes(sim.content, day, rame.visit.depart) >= now;
  const tram = (state.tramway ??= freshTramState());
  tram.rides[player] = {
    line: line.id,
    service: call.service.id,
    departure: call.departure,
    day: today ? day : day + 1,
    from: call.rank,
    paid,
    hurry: false,
  };
  sim.touch('place');
  noteTurn(sim, player, 'waiting');
  retimeWaits(sim);
  sim.emit({ type: 'tram_boarded', player, line: line.id, stop: rame.stop });
  sim.emit({ type: 'tram_punched', player, paid });
}

/** Qui attend sous l'abri d'un arrêt attend la rame de l'autre: elle change quand il monte ou descend. */
function retimeWaits(sim: SimContext): void {
  const objects = sim.world.places[sim.world.common.place]?.objects ?? {};
  for (const id in objects) {
    const wait = objects[id]?.wait;
    if (wait === undefined || wait.every((at) => at === null)) continue;
    const at = shelterPassage(sim, id);
    if (at === null) continue;
    for (const player of PLAYERS) if (wait[player] !== null) wait[player] = at;
    sim.touch('place');
  }
}

/** Rend le prix d'un trajet qui n'a pas commencé. */
function refund(sim: SimContext, player: PlayerIndex, ride: TramRide): void {
  const fare = networkOf(sim)?.lines[ride.line]?.fare;
  if (fare === undefined || ride.paid === 'badge') return;
  if (ride.paid === 'ticket' && fare.ticket !== null) {
    if (addItem(sim.content, sim.world.players[player], fare.ticket, 1) === 0) {
      sim.touch('players');
      return;
    }
  }
  earn(sim, player, fare.cents);
}

/** Pose ce joueur sur le quai, devant la portière la plus libre; sinon au point de l'arrêt. */
function setDown(sim: SimContext, player: PlayerIndex, ride: TramRide, stopId: string): void {
  const place = here(sim);
  const state = sim.world.places[sim.world.common.place];
  const network = networkOf(sim);
  if (place === undefined || state?.tramway === undefined) return;
  const rame = rameOf(sim, place, ride);
  state.tramway.rides[player] = null;
  noteTurn(sim, player, '');
  retimeWaits(sim);
  sim.touch('place');
  sim.emit({ type: 'tram_alighted', player, stop: stopId });
  const blockers = currentBlockers(sim.content, sim.world);
  const { body } = sim.world.players[player];
  body.speed = 0;
  if (blockers === null) return;
  const radius = sim.content.settings.movement.radius;
  const line = network?.lines[ride.line];
  const doors: DoorSpot[] = [];
  if (rame?.phase === 'stopped' && line !== undefined)
    eachDoor(line, rame, TRAMWAY.exitSide, (door, index) => {
      // Chacun sa portière: on ne descend pas l'un dans l'autre.
      if (index % 2 === player && !bodyCollides(blockers, door.x, door.y, radius)) doors.push(door);
    });
  const [door] = doors;
  if (door !== undefined) {
    body.x = door.x;
    body.y = door.y;
    body.facing = Math.atan2(door.ny, door.nx);
    return;
  }
  const stop = network?.stops[stopId];
  const open = stopOpen(stop)
    ? stop
    : Object.values(network?.stops ?? {}).find((candidate) => stopOpen(candidate));
  const point = place.map.points[open?.platform?.point ?? ''];
  const spot = { x: 0, y: 0 };
  // Chacun sa place: l'un au point de l'arrêt, l'autre deux pas plus loin.
  if (point === undefined || !nearestFreeCell(blockers, point.x, point.y + player * 2, spot))
    return;
  body.x = spot.x;
  body.y = spot.y;
}

/** Touche d'action à bord: descendre si l'on est à un arrêt ouvert, sinon laisser filer l'heure. */
function actAboard(sim: SimContext, player: PlayerIndex, ride: TramRide, view: RideView): void {
  if (view.phase === 'rolling') {
    ride.hurry = !ride.hurry;
    // Un second appui parti avant d'avoir vu la réponse ne défait pas le premier.
    turnOf(sim.world).at[player] = sim.world.tick;
    sim.touch('place');
    sim.emit({ type: 'tram_hurry', player, on: ride.hurry });
    return;
  }
  if (!stopOpen(view.stop)) {
    sim.emit({ type: 'refused', player, reason: 'tram-stop-closed', target: view.stop.id });
    return;
  }
  const place = here(sim);
  const rame = place === undefined ? null : rameOf(sim, place, ride);
  if (rame !== null && rame.open <= 0) {
    sim.emit({ type: 'refused', player, reason: 'tram-doors', target: view.stop.id });
    return;
  }
  if (view.phase === 'waiting') refund(sim, player, ride);
  setDown(sim, player, ride, view.stop.id);
}

// ---- À chaque pas

/** Installe le voyageur dans la rame en vue; entre deux quartiers, il reste où on l'a perdue de vue. */
function seat(sim: SimContext, place: PlaceContent, player: PlayerIndex, ride: TramRide): void {
  const rame = rameOf(sim, place, ride);
  const car = rame?.vehicles[0];
  const line = networkOf(sim)?.lines[ride.line];
  if (rame === null || car === undefined || line === undefined) return;
  const { body } = sim.world.players[player];
  const area = place.map.outdoor ?? { x: 0, y: 0, w: place.map.width, h: place.map.height };
  eachDoor(line, rame, TRAMWAY.seat.side, (door, index) => {
    if (index !== 0) return;
    const along = (player === 0 ? 1 : -1) * TRAMWAY.seat.spread;
    const x = door.x + Math.sin(car.yaw) * along;
    const y = door.y + Math.cos(car.yaw) * along;
    // Jamais hors du dehors de la carte: au-delà, la grille est celle des intérieurs.
    const { edge } = TRAMWAY;
    body.x = Math.min(area.x + area.w - edge, Math.max(area.x + edge, x));
    body.y = Math.min(area.y + area.h - edge, Math.max(area.y + edge, y));
    body.facing = Math.atan2(door.ny, door.nx);
    body.speed = 0;
  });
}

/** Minutes que l'heure peut encore sauter pour ce joueur; `null`: il ne le veut pas. */
function hurryRoom(sim: SimContext, player: PlayerIndex): number | null {
  const state = sim.world.places[sim.world.common.place];
  const ride = rideOf(state, player);
  if (ride !== null) {
    const view = rideView(sim, ride);
    if (view === null || !ride.hurry) return null;
    // Jusqu'au prochain arrêt, ouvert ou non: là, le vœu se redemande.
    const { calls } = view.service;
    const { rank } = view;
    const network = networkOf(sim);
    const quay = network?.stops[calls[rank]?.stop ?? '']?.platform?.quays.find(
      (q) => q.line === ride.line,
    );
    const legs = calls.slice(0, rank + 1).reduce((sum, call) => sum + (call.leg?.minutes ?? 0), 0);
    const start = absoluteMinutes(sim.content, ride.day, ride.departure);
    const now = absoluteMinutes(sim.content, sim.world.common.day, sim.world.minutes);
    // On garde l'entrée en gare: la rame arrive à l'écran, comme pour qui est à quai.
    const seen =
      quay === undefined
        ? 0
        : visibleAround(
            view.line,
            quay,
            { arrive: 0, depart: 0, arriving: null, leaving: null, from: 'line', to: 'line' },
            secondsPerMinute(sim.content),
          ).before;
    const dwell = rank === calls.length - 1 ? 0 : view.line.dwell;
    return start + legs - dwell - seen - TRAMWAY.hurryStop - now;
  }
  for (const target in state?.objects) {
    const at = state.objects[target]?.wait?.[player];
    if (at !== null && at !== undefined) return minutesUntil(sim.world.minutes, at);
  }
  return null;
}

/** L'heure file quand les deux n'attendent plus que le tram, l'un au moins à bord. Rend: file-t-elle ? */
function hurryClock(sim: SimContext): boolean {
  const state = sim.world.places[sim.world.common.place];
  if (rideOf(state, 0)?.hurry !== true && rideOf(state, 1)?.hurry !== true) return false;
  // Une scène se joue: l'heure ne file pas par-dessus. Le souhait reste, il reprend après.
  if (sceneHolds(sim)) return false;
  const rooms = PLAYERS.map((p) => hurryRoom(sim, p));
  const room = Math.min(...rooms.map((r) => r ?? 0));
  if (room > 0) {
    const rate = (sim.dt * 60) / sim.content.settings.clock.secondsPerHour;
    addMinutes(sim, Math.min(rate * (TRAMWAY.hurry - 1), room));
    return true;
  }
  // Arrivé en vue: le souhait est épuisé, il se redemande au tronçon suivant.
  PLAYERS.forEach((p, i) => {
    const ride = state?.tramway?.rides[p];
    const left = rooms[i];
    if (ride?.hurry !== true || left === null || left === undefined || left > 0) return;
    ride.hurry = false;
    sim.touch('place');
  });
  return false;
}

/** Un détail se note quand il vient de passer, par qui était à bord et ne l'avait pas encore vu. */
function noteSight(sim: SimContext, player: PlayerIndex, view: RideView): void {
  const sight = view.service.calls[view.rank]?.leg?.sight;
  if (view.phase !== 'rolling' || sight === undefined) return;
  const seconds = view.minutes * secondsPerMinute(sim.content);
  const leg = stretchOf(networkOf(sim), view.service, view.rank, seconds);
  const passed = view.progress - (sightWindow(leg, sight.scenery)?.to ?? 1);
  if (passed < 0 || passed > TRAMWAY.sightLate) return;
  const key = sightKey(view.stop.id, player);
  if (recall(sim.world, key) !== null) return;
  remember(sim, key, TRAMWAY.memory.done, player);
  sim.emit({ type: 'tram_sight', player, line: view.line.id, stop: view.stop.id });
  giveForSights(sim, player, view.line);
}

/** Tous les détails de la ligne vus: ses tickets; sans place dans le sac, leur prix. */
function giveForSights(sim: SimContext, player: PlayerIndex, line: TramLineDef): void {
  const { gift, fare } = line;
  const key = playerFactKey(`${TRAMWAY.memory.gift}.${line.id}`, player);
  if (gift === undefined || recall(sim.world, key) !== null) return;
  if (sightsOf(sim).some((s) => s.line === line.id && !s.seen[player])) return;
  remember(sim, key, TRAMWAY.memory.done, player);
  const left =
    fare.ticket === null
      ? gift.tickets
      : addItem(sim.content, sim.world.players[player], fare.ticket, gift.tickets);
  sim.touch('players');
  const cents = left * fare.cents;
  if (left > 0) earn(sim, player, cents);
  sim.emit({ type: 'tram_gift', player, line: line.id, tickets: gift.tickets - left, cents });
}

function stepRides(sim: SimContext, place: PlaceContent): void {
  const state = sim.world.places[sim.world.common.place];
  if (state?.tramway === undefined) return;
  const hurried = hurryClock(sim);
  for (const player of PLAYERS) {
    const ride = state.tramway.rides[player];
    if (ride === null) continue;
    const view = rideView(sim, ride);
    if (view === null) {
      // La fiche a changé depuis la sauvegarde: on se retrouve à un arrêt ouvert.
      setDown(
        sim,
        player,
        ride,
        networkOf(sim)?.lines[ride.line]?.services[0]?.calls[0]?.stop ?? ride.line,
      );
      continue;
    }
    noteTurn(
      sim,
      player,
      view.phase === 'waiting' ? 'waiting' : `${view.phase} ${String(view.rank)}`,
    );
    if (view.phase === 'terminus' && view.over >= TRAMWAY.terminusMinutes) {
      setDown(sim, player, ride, view.stop.id);
      continue;
    }
    if (view.phase === 'stopped' && ride.hurry) {
      ride.hurry = false;
      sim.touch('place');
    }
    if (!hurried) noteSight(sim, player, view);
    seat(sim, place, player, ride);
  }
}

/** L'heure au pas précédent, et celle de chaque rame: un bruit part quand elle franchit son moment. */
const heard = new WeakMap<
  object,
  { readonly minutes: number; readonly times: ReadonlyMap<Visit, number> }
>();

/** Moments d'un séjour, dans l'ordre (minutes du jour). */
function momentsOf(rame: RamePose, before: number): [RameMoment, number][] {
  const { visit } = rame;
  const { openAfter, closeBefore, moveMinutes } = TRAMWAY.doors;
  const out: [RameMoment, number][] = [
    ['approach', visit.arrive - Math.min(before, TRAMWAY.brakeBefore)],
    ['stopped', visit.arrive],
    ['doors-open', visit.arrive + openAfter],
    ['bell', visit.depart - TRAMWAY.bellBefore],
    ['doors-close', visit.depart - closeBefore - moveMinutes],
    ['leaves', visit.depart],
  ];
  return out;
}

/** Freins, portes, sonnette, départ, courbe du dépôt: un événement chacun, chez les deux joueurs. */
function announce(sim: SimContext, place: PlaceContent): void {
  const last = heard.get(sim.world);
  const times = new Map<Visit, number>();
  heard.set(sim.world, { minutes: sim.world.minutes, times });
  const network = networkOf(sim);
  const spm = secondsPerMinute(sim.content);
  for (const rame of ramesNow(sim, place)) {
    // Chacune à son heure: pendant une scène, l'horloge figée, on entend encore celle qui arrive.
    const minutes = rame.time;
    times.set(rame.visit, minutes);
    const previous = last?.times.get(rame.visit) ?? last?.minutes;
    // Reprise, nuit sautée ou minuit: rien à rattraper.
    if (previous === undefined || minutes <= previous || minutes - previous > TRAMWAY.quietJump)
      continue;
    const line = network?.lines[rame.line];
    const stop = network?.stops[rame.stop];
    if (line === undefined || stop === undefined) continue;
    const target = stop.platform?.shelter?.object ?? stop.platform?.boards[0] ?? null;
    const emit = (what: RameMoment): void => {
      sim.emit({ type: 'tram_moved', what, line: line.id, stop: stop.id, target });
    };
    const { before } = visibleAround(line, rame.quay, rame.visit, spm);
    for (const [what, at] of momentsOf(rame, before))
      if (at > previous && at <= minutes) emit(what);
    // La caisse entre dans l'aiguille du dépôt: les bandages grincent.
    if (rame.visit.to === 'depot' && rame.phase === 'leaving') {
      const past = rame.run - rame.speed * (minutes - previous) * spm;
      if (past <= TRAMWAY.curveAt && rame.run > TRAMWAY.curveAt) emit('curve');
    }
  }
}

/** Deux heures à moins de cela (minutes) sont la même: l'horloge n'a pas bougé d'un pas à l'autre. */
const SAME_MINUTE = 1e-6;

const clocks = new WeakMap<object, { minutes: number; waited: number }>();

/**
 * L'horloge s'est-elle figée depuis le pas précédent (une scène d'histoire) ? Les rames finissent leur
 * mouvement; l'heure les rattrape, et l'on oublie les pauses quand plus aucune n'est en avance.
 */
function stepPause(sim: SimContext, place: PlaceContent): void {
  const { minutes } = sim.world;
  const state = sim.world.places[place.def.id];
  const clock = clocks.get(sim.world) ?? { minutes: Number.NaN, waited: 0 };
  clocks.set(sim.world, clock);
  const stands = Math.abs(clock.minutes - minutes) < SAME_MINUTE;
  clock.minutes = minutes;
  if (state === undefined) return;
  const pauses = state.tramway?.pauses ?? [];
  const last = pauses.at(-1);
  const current = last !== undefined && Math.abs(last.at - minutes) < SAME_MINUTE ? last : null;
  if (stands) {
    clock.waited += sim.dt;
    // Tout de suite au premier pas, pour que la rame ne marque pas l'arrêt; puis de temps en temps.
    if (current !== null && clock.waited + 1e-9 < TRAMWAY.pause.stepSeconds) return;
  }
  const ran = clock.waited / secondsPerMinute(sim.content);
  clock.waited = 0;
  if (stands) {
    const pause = current ?? { at: minutes, ran: 0 };
    const others = pauses.filter((p) => p !== pause);
    if (!pauseRuns(sim.content, place.def.id, [...others, pause])) return;
    const tram = (state.tramway ??= freshTramState());
    tram.pauses = [...others, { at: pause.at, ran: pause.ran + ran }].slice(-TRAMWAY.pause.most);
    sim.touch('place');
    return;
  }
  if (state.tramway === undefined || last === undefined) return;
  // L'affichage suit l'heure d'un rien en retard: la pause s'oublie quand lui aussi est rattrapé.
  const shown = Math.max(last.at, minutes - TRAMWAY.pause.late);
  if (minutes < last.at || !rameAhead(sim.content, place.def.id, shown, pauses))
    Reflect.deleteProperty(state.tramway, 'pauses');
  // Les derniers pas de la scène, pas encore écrits.
  else if (ran > 0)
    state.tramway.pauses = [...pauses.slice(0, -1), { at: last.at, ran: last.ran + ran }];
  else return;
  sim.touch('place');
}

/** Les rames roulent aussi pendant que l'autre joueur attend sur le marchepied du train. */
function running(sim: SimContext): boolean {
  const { phase } = sim.world.common;
  return phase === 'day' || phase === 'boarding';
}

export const tramSystem: GameSystem = {
  id: 'tramway',
  intent(sim, player, intent) {
    if (intent.type !== 'act' || !running(sim)) return false;
    const ride = sim.world.places[sim.world.common.place]?.tramway?.rides[player] ?? null;
    const stale = stalePress(sim, player, intent.tick);
    if (ride === null) {
      if (stale) return true;
      // Trop tard: l'appui était pour la rame, il ne sert à rien d'autre (ni au plat en main).
      const place = here(sim);
      // L'écran nomme ce qu'il montrait: autre chose qu'une portière n'a pas manqué la rame. Rien
      // (`null`): la portière vient peut-être de s'effacer sous le doigt, la date en décide.
      // Appareil ou filet en main, l'appui sans bulle est pour lui: la rame qui part se photographie.
      const held = heldToolKind(sim.content, sim.world.players[player]);
      const other =
        typeof intent.target === 'string'
          ? parseRameAim(sim, intent.target) === null
          : intent.target === null && (held === 'camera' || held === 'net');
      const missed =
        place === undefined || other ? null : missedRame(sim, place, player, intent.tick);
      if (missed === null) return false;
      sim.emit({ type: 'refused', player, reason: 'tram-gone', target: missed });
      return true;
    }
    const view = rideView(sim, ride);
    if (view !== null && !stale) actAboard(sim, player, ride, view);
    // À bord, la touche d'action est au tram: jamais au plat, au filet ni à l'appareil en main.
    return true;
  },
  leave(sim, place) {
    // Un départ d'histoire peut surprendre un voyageur: son trajet ne l'attend pas au retour.
    if (place.tramway !== undefined) {
      place.tramway.rides = [null, null];
      Reflect.deleteProperty(place.tramway, 'pauses');
    }
    for (const player of PLAYERS) noteTurn(sim, player, '');
  },
  step(sim) {
    const place = here(sim);
    if (place === undefined || networkOf(sim) === null) return;
    if (!running(sim)) return;
    noteAims(sim);
    stepPause(sim, place);
    announce(sim, place);
    stepRides(sim, place);
    stepMeetings(sim);
  },
};

/** Minutes d'une journée (bornes des tests et des contrôles). */
export { MINUTES_PER_DAY };
