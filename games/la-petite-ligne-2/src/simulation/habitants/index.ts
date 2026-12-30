/**
 * Système « habitants »: chaque habitant qui a une vie (`life` de sa fiche) suit son planning,
 * marche d'un poste à l'autre, s'assoit sur une vraie place, discute, salue, réagit, reçoit des
 * cadeaux, arrive et repart par le train. Le moteur ne nomme aucun habitant: tout vient des fiches.
 *
 * Économe: loin des deux joueurs, un habitant ne vit qu'un pas sur `farEveryTicks` (avec un pas de
 * temps d'autant plus long), et le planning ne se relit que tous les `planEveryTicks`. Les chemins
 * et les minuteries ne sont pas dans l'état: à la reprise (sauvegarde, retour dans le lieu),
 * chacun est posé là où son planning le veut.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { VillagerDef } from '../../donnees/schemas/habitant';
import type { VillagerLife } from '../../donnees/schemas/vie-habitant';
import type { VillagerLifeState } from '../../etat/habitants';
import type { PlaceState, VillagerState } from '../../etat/lieu';
import type { WorldState } from '../../etat/monde';
import type { Intent } from '../noyau/entrees';
import type { GameSystem, SimContext } from '../noyau/systemes';
import { evaluateAll } from '../regles/conditions';
import { bump, recall, remember } from '../regles/memoire';
import { bodyCollides } from '../noyau/grille';
import { stairFactor } from '../noyau/marches';
import { placeBlockers } from '../noyau/obstacles';
import { type AvoidSegment, findRoute, type Route } from './chemins';
import { closedDoorSet, closedLockSet } from '../lieux/chemins';
import { endTalk } from '../dialogues/conversation';
import {
  clockJumped,
  departuresKey,
  isLeaving,
  mustLeave,
  sayFarewell,
  watchClock,
} from './depart';
import { listeningTo } from './ecoute';
import { currentEntry, goalOf, type Goal } from './planning';
import { attend, giveGift, showEmote, turnToward } from './presence';
import { goInside, indoorsOf, stepOut } from './rentrer';
import { VILLAGERS } from './reglages';
import { markToRejoin, sceneHold } from '../scenes/distribution';
import { SCENE_STAGING } from '../scenes/reglages';
import { arrivalFrame } from '../voyage/arrivee';
import { inTrainWay, segmentAcrossStoppedTrain, trainsPresent } from '../monde/trains';
import { footboardNear, trainFor } from '../monde/marchepied';
import { crossesClosedBarrier } from '../monde/barrieres';

/** Ce qui ne se sauvegarde pas: le trajet en cours et les minuteries. */
interface Runtime {
  route: Route | null;
  /** Prochain point du trajet. */
  next: number;
  goal: Goal | null;
  /** Secondes passées à attendre quelqu'un devant soi. */
  waited: number;
  /** Secondes passées au bord de la voie à attendre qu'un train la libère. */
  trainWait: number;
  /** Il marche vers une rame à quai: si elle part sans lui, il change de but. */
  boarding: boolean;
  /** Joueurs à qui il doit son congé: une scène se jouait quand il est parti. */
  readonly owed: Set<PlayerIndex>;
  readonly lastReact: Map<string, number>;
}

interface Runtimes {
  place: string;
  readonly byVillager: Map<string, Runtime>;
}

const runtimes = new WeakMap<WorldState, Runtimes>();

function runtimesOf(world: WorldState): Map<string, Runtime> {
  let r = runtimes.get(world);
  if (r?.place !== world.common.place) {
    r = { place: world.common.place, byVillager: new Map() };
    runtimes.set(world, r);
  }
  return r.byVillager;
}

function newLifeState(): VillagerLifeState {
  return {
    presence: 'here',
    entry: -1,
    activity: null,
    pose: 'stand',
    gesture: null,
    seat: null,
    emote: null,
    emoteUntil: 0,
    gaze: null,
  };
}

/** Un joueur tient cette place du meuble: assis (brique `sit`) ou couché (brique `sleep`). */
function heldByPlayer(place: PlaceState, object: string, index: number): boolean {
  const states = place.objects[object];
  return (states?.sit?.[index] ?? null) !== null || (states?.sleep?.[index] ?? null) !== null;
}

/** Une place est prise par un joueur (briques `sit`, `sleep`) ou par un autre habitant. */
function seatTakenIn(place: PlaceState, self: string): (object: string, index: number) => boolean {
  return (object, index) => {
    if (heldByPlayer(place, object, index)) return true;
    for (const [id, other] of Object.entries(place.villagers)) {
      if (id === self) continue;
      const seat = other.life?.seat;
      if (seat?.[0] === object && seat[1] === index) return true;
    }
    return false;
  };
}

function leaveSeat(sim: SimContext, state: VillagerLifeState): void {
  if (state.seat === null) return;
  state.seat = null;
  state.pose = 'stand';
  sim.touch('place');
}

/** Arrivé à son poste: activité, geste, posture, cap; il s'assoit si la place est libre. */
function settle(
  sim: SimContext,
  place: PlaceState,
  id: string,
  life: VillagerLife,
  villager: VillagerState,
  state: VillagerLifeState,
  rt: Runtime,
): void {
  const entry = life.schedule[state.entry];
  const goal = rt.goal;
  if (entry === undefined || goal === null) return;
  const body = villager.body;
  body.speed = 0;
  state.pose = 'stand';
  if (goal.seat !== null && !seatTakenIn(place, id)(goal.seat.object, goal.seat.index)) {
    body.x = goal.seat.x;
    body.y = goal.seat.y;
    body.facing = goal.seat.facing;
    state.seat = [goal.seat.object, goal.seat.index];
    state.pose = goal.seat.pose;
  } else if (goal.facing !== null) body.facing = goal.facing;
  state.activity = entry.activity;
  state.gesture = entry.gesture;
  // Poste `indoors`: arrivé sur le pas de sa porte, il rentre chez lui.
  if ('indoors' in entry.at) goInside(villager, state);
  sim.touch('place');
}

/** Places autour d'un point déjà tenu par un autre habitant: une couronne de six (m). */
const SPREAD_RADIUS = 0.75;
const SPREAD_COUNT = 6;

/**
 * Plusieurs habitants au même point (la cheffe au guichet, un client, deux plannings sur la même
 * place): deux personnages ne s'arrêtent jamais au même endroit. Une place est tenue par qui s'y
 * tient déjà, et aussi par qui y va: le but choisi par un autre la réserve, même s'il marche
 * encore (deux départs à la même heure, ou l'heure avancée d'un coup). Le second prend la
 * première place libre de la couronne autour, jamais l'un dans l'autre ni dans un mur.
 */
function spread(
  sim: SimContext,
  content: PlaceContent,
  place: PlaceState,
  self: string,
  goal: Goal,
): void {
  const near = (x: number, y: number, ox: number, oy: number): boolean =>
    Math.hypot(ox - x, oy - y) < VILLAGERS.radius * 2;
  const goals = runtimesOf(sim.world);
  const taken = (x: number, y: number): boolean => {
    for (const id in place.villagers) {
      const other = place.villagers[id];
      if (id === self || other === undefined || other.life?.presence === 'away') continue;
      const reserved = goals.get(id)?.goal ?? null;
      if (reserved !== null && near(x, y, reserved.x, reserved.y)) return true;
      // Un habitant en marche ne tient que la place où il va (ci-dessus), pas celle où il passe.
      if (other.life?.pose === 'walk') continue;
      if (near(x, y, other.body.x, other.body.y)) return true;
    }
    return false;
  };
  if (!taken(goal.x, goal.y)) return;
  const blockers = placeBlockers(sim.content, content, place, sim.world);
  for (let k = 0; k < SPREAD_COUNT; k++) {
    const a = (2 * Math.PI * k) / SPREAD_COUNT + Math.PI / 2;
    const x = goal.x + Math.cos(a) * SPREAD_RADIUS;
    const y = goal.y + Math.sin(a) * SPREAD_RADIUS;
    if (taken(x, y) || bodyCollides(blockers, x, y, VILLAGERS.radius)) continue;
    goal.x = x;
    goal.y = y;
    return;
  }
}

/**
 * Le point où descendent les joueurs reste dégagé: un poste à moins de `arrivalClearance` est
 * repoussé sur ce cercle, d'abord dans son propre sens; s'il est au point même, derrière les
 * joueurs (ils descendent face au lieu, `placeAtArrival`), hors de leur regard et de leur chemin.
 */
function clearArrival(sim: SimContext, content: PlaceContent, place: PlaceState, goal: Goal): void {
  const arrival = arrivalFrame(content);
  if (arrival === null) return;
  const { arrivalClearance: radius, arrivalClearanceSteps: steps } = VILLAGERS;
  const dx = goal.x - arrival.x;
  const dy = goal.y - arrival.y;
  const distance = Math.hypot(dx, dy);
  if (distance >= radius) return;
  // Au point même: derrière les joueurs, à l'opposé de leur regard.
  const first = distance > 1e-3 ? Math.atan2(dy, dx) : arrival.facing + Math.PI;
  const blockers = placeBlockers(sim.content, content, place, sim.world);
  for (let k = 0; k < steps; k++) {
    // 0, +1, -1, +2, -2...: au plus près du premier sens.
    const turn = (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2);
    const a = first + (2 * Math.PI * turn) / steps;
    const x = arrival.x + Math.cos(a) * radius;
    const y = arrival.y + Math.sin(a) * radius;
    if (bodyCollides(blockers, x, y, VILLAGERS.radius)) continue;
    goal.x = x;
    goal.y = y;
    return;
  }
}

/**
 * Arêtes du graphe à contourner tant qu'une rame est à quai (elle y reste des heures: on passe
 * par un autre passage); `null` sans train. Une rame qui passe, on l'attend au bord.
 */
function trainAvoid(sim: SimContext, content: PlaceContent): AvoidSegment | null {
  if (!trainsPresent(sim, content)) return null;
  return (ax, ay, bx, by) => segmentAcrossStoppedTrain(sim, content, ax, ay, bx, by, 0);
}

/**
 * Un pas de (x, y) vers (nx, ny) entrerait-il sur le chemin d'un train, ou passerait-il une
 * barrière baissée depuis la route ? (en sortir est permis)
 */
function stepsOnTrain(
  sim: SimContext,
  content: PlaceContent,
  x: number,
  y: number,
  nx: number,
  ny: number,
): boolean {
  // Le centre du corps hors de la caisse: on attend au bord du quai (à 1,5 m de l'axe), comme
  // les joueurs, sans jamais être au-dessus des rails.
  if (inTrainWay(sim, content, nx, ny, 0) && !inTrainWay(sim, content, x, y, 0)) return true;
  // Une barrière de passage à niveau baissée: il attend devant, venu de la route (sorti de la
  // voie, il passe).
  return crossesClosedBarrier(sim, content, x, y, nx, ny, VILLAGERS.radius);
}

const NO_DOORS: ReadonlySet<string> = new Set();

/** Choisit le but de la ligne en cours et le trajet pour y aller (ou l'y pose: `snap`). */
function head(
  sim: SimContext,
  content: PlaceContent,
  place: PlaceState,
  id: string,
  life: VillagerLife,
  villager: VillagerState,
  state: VillagerLifeState,
  rt: Runtime,
  snap: boolean,
): void {
  const entry = life.schedule[state.entry];
  leaveSeat(sim, state);
  state.activity = null;
  state.gesture = null;
  sim.touch('place');
  rt.goal =
    entry === undefined ? null : goalOf(sim.content, content, entry.at, seatTakenIn(place, id));
  // Le pas d'une porte où il rentre n'est tenu qu'un instant: ni écarté du point d'arrivée des
  // joueurs, ni réservé contre les autres (deux habitants de la même maison y passent l'un après l'autre).
  if (
    rt.goal !== null &&
    rt.goal.seat === null &&
    entry !== undefined &&
    !('indoors' in entry.at)
  ) {
    clearArrival(sim, content, place, rt.goal);
    spread(sim, content, place, id, rt.goal);
  }
  rt.route = null;
  rt.next = 0;
  rt.waited = 0;
  rt.trainWait = 0;
  if (rt.goal === null) return;
  const body = villager.body;
  if (snap) {
    body.x = rt.goal.x;
    body.y = rt.goal.y;
    settle(sim, place, id, life, villager, state, rt);
    return;
  }
  rt.route = findRoute(
    sim.content,
    content,
    place,
    body.x,
    body.y,
    rt.goal.x,
    rt.goal.y,
    closedLockSet(sim),
    closedDoorSet(sim, content, id),
    trainAvoid(sim, content),
  );
  if (rt.route === null) {
    // Seule une porte fermée y mène: il reste où il est, sans but (pas de retour au poste).
    rt.goal = null;
    body.speed = 0;
    state.pose = 'stand';
    return;
  }
  state.pose = 'walk';
}

/** Largeur du quai (m): en deçà, rien ne sépare un habitant du marchepied de son train. */
const BOARDING_REACH = 6;

/** Présence: absent jusqu'à son arrivée par le train, reparti quand l'histoire le veut. */
function updatePresence(
  sim: SimContext,
  content: PlaceContent,
  place: PlaceState,
  def: VillagerDef,
  life: VillagerLife,
  villager: VillagerState,
  state: VillagerLifeState,
  rt: Runtime,
  snap: boolean,
): boolean {
  const ctx = { world: sim.world, content: sim.content, actor: null };
  const gone = mustLeave(sim, def);
  const came = life.arrives === null || evaluateAll(ctx, life.arrives);
  const body = villager.body;
  // Rentré chez lui et rappelé par le train: il ressort d'abord sur le pas de sa porte.
  if (state.presence === 'inside' && (gone || !came)) {
    stepOut(content, life, villager, state);
    sim.touch('place');
  }
  // Son train l'appelle: il prend congé, sinon la conversation le tiendrait à quai.
  const train = gone && state.presence !== 'away' ? trainFor(sim, content) : null;
  // Sa rame est partie sans qu'on l'ait vu monter (l'heure a sauté, ou personne n'est là): il est
  // dedans. Sous les yeux des joueurs, il s'en va à pied.
  const aboard = train === 'gone' && (clockJumped(sim) || !nearPlayers(sim, body.x, body.y));
  const how = train === 'here' || aboard ? 'train' : 'foot';
  // Un départ de plus: ses mots changent d'une fois à l'autre.
  if (train !== null && !snap && state.presence !== 'leaving')
    bump(sim, departuresKey(def.id), 'duo');
  // Une scène se joue: sa phrase tomberait par-dessus une réplique. Il la dira à la fin.
  const playing = (sim.world.common.story?.scene ?? null) !== null;
  if (train !== null && !snap)
    for (const p of [0, 1] as const) {
      if (sim.world.players[p].talk?.villager === def.id) {
        endTalk(sim, p, how);
        rt.owed.delete(p);
        continue;
      }
      if (state.presence !== 'leaving') rt.owed.add(p);
      if (playing || !rt.owed.delete(p) || aboard) continue;
      const { x, y } = sim.world.players[p].body;
      if (Math.hypot(x - body.x, y - body.y) <= VILLAGERS.farewellRadius)
        sayFarewell(sim, p, def.id, how);
    }
  // Reprise: qui était là y reste jusqu'à son départ, même si sa rame est repartie (soir de fête).
  const stayed =
    snap && state.presence !== 'away' && recall(sim.world, `habitants.${def.id}.arrive`) !== null;
  if (state.presence === 'away' || aboard || (snap && ((!came && !stayed) || gone))) {
    if (!came || gone) {
      if (state.presence !== 'away' || body.x !== VILLAGERS.offstage.x) {
        state.presence = 'away';
        state.entry = -1;
        leaveSeat(sim, state);
        body.x = VILLAGERS.offstage.x;
        body.y = VILLAGERS.offstage.y;
        body.speed = 0;
        if (aboard) {
          remember(sim, `habitants.${def.id}.parti`, true, 'duo');
          sim.emit({ type: 'villager_left', villager: def.id });
        }
        sim.touch('place');
      }
      return false;
    }
    // Il descend du train: sur le quai, puis à pied jusqu'à son poste. Qui va et vient
    // en train, sa rame déjà repartie (levés tard un jour de fête): arrivé sans nous, il est à son poste.
    const missed = life.leaves !== null && trainFor(sim, content) === 'gone';
    const arrival = missed ? null : arrivalFrame(content);
    if (arrival !== null && !snap) {
      body.x = arrival.x;
      body.y = arrival.y;
      body.facing = arrival.facing;
      state.presence = 'arriving';
      remember(sim, `habitants.${def.id}.arrive`, true, 'duo');
      sim.emit({ type: 'villager_arrived', villager: def.id });
    } else {
      state.presence = 'here';
      if (!snap) remember(sim, `habitants.${def.id}.arrive`, true, 'duo');
    }
    state.entry = -1;
    sim.touch('place');
    return true;
  }
  const stranded = rt.boarding && train === 'gone';
  if (gone && (state.presence !== 'leaving' || stranded)) {
    rt.boarding = train === 'here';
    // Son train est à quai: il y remonte; sinon il s'en va par le quai.
    const footboard = footboardNear(sim, content, body.x, body.y);
    const home =
      train === 'here' || life.leavesOnFoot === undefined
        ? null
        : goalOf(sim.content, content, life.leavesOnFoot.at, () => false);
    const platform = footboard ?? home ?? content.map.points[content.def.station.platform];
    // Déjà sur le quai: droit au marchepied, sans repasser par le chemin du graphe.
    const straight =
      footboard !== null &&
      Math.hypot(footboard.x - body.x, footboard.y - body.y) <= BOARDING_REACH;
    state.presence = 'leaving';
    state.entry = -1;
    leaveSeat(sim, state);
    state.activity = null;
    state.gesture = null;
    state.pose = 'walk';
    rt.goal =
      platform === undefined ? null : { x: platform.x, y: platform.y, facing: null, seat: null };
    rt.route =
      platform === undefined
        ? null
        : straight
          ? { points: [{ x: platform.x, y: platform.y }], doors: [] }
          : findRoute(
              sim.content,
              content,
              place,
              body.x,
              body.y,
              platform.x,
              platform.y,
              closedLockSet(sim),
              NO_DOORS,
              trainAvoid(sim, content),
            );
    // Aucun chemin: il s'en va d'où il est, plutôt que de rester planté.
    rt.route ??= { points: [{ x: body.x, y: body.y }], doors: [] };
    rt.next = 0;
    rt.trainWait = 0;
    sim.touch('place');
  }
  return state.presence !== 'leaving';
}

/**
 * Avance le long du trajet; `true` une fois au bout. Il s'écarte et attend devant quelqu'un; il
 * s'arrête au bord de la voie quand un train y est ou y vient (`trainWait`), sans y entrer.
 */
function walk(
  sim: SimContext,
  content: PlaceContent,
  place: PlaceState,
  id: string,
  villager: VillagerState,
  rt: Runtime,
  dt: number,
  near: boolean,
): boolean {
  const route = rt.route;
  const body = villager.body;
  if (route === null) return true;
  // Dans des marches, il ralentit comme un joueur (ADR 0028).
  const pace = VILLAGERS.walkSpeed * stairFactor(content.map, body.x, body.y);
  let budget = pace * dt;
  while (budget > 0) {
    const target = route.points[rt.next];
    if (target === undefined) {
      body.speed = 0;
      return true;
    }
    const dx = target.x - body.x;
    const dy = target.y - body.y;
    // Une porte se franchit d'un coup: il arrive devant l'autre porte de la paire.
    const d = target.jump === true ? 0 : Math.hypot(dx, dy);
    if (d > 0) {
      const t = Math.min(1, budget / d);
      if (stepsOnTrain(sim, content, body.x, body.y, body.x + dx * t, body.y + dy * t)) {
        rt.trainWait += dt;
        body.speed = 0;
        return false;
      }
    }
    rt.trainWait = 0;
    if (d <= budget) {
      body.x = target.x;
      body.y = target.y;
      budget -= d;
      for (const door of route.doors)
        if (door.at === rt.next) sim.emit({ type: 'villager_door', villager: id, door: door.id });
      rt.next += 1;
      rt.waited = 0;
      continue;
    }
    let ux = dx / d;
    let uy = dy / d;
    // Évitement simple, de près et hors du dernier pas: quelqu'un devant, on s'écarte de côté;
    // collé devant, on attend un peu, puis on passe (on ne reste jamais coincé).
    const last = rt.next === route.points.length - 1 && d < VILLAGERS.avoidRadius;
    if (near && !last && rt.waited < VILLAGERS.maxWaitSeconds) {
      const wait = avoid(sim, place, id, body, ux, uy, steer);
      if (wait) {
        rt.waited += dt;
        body.speed = 0;
        return false;
      }
      ux = steer.x;
      uy = steer.y;
    }
    body.x += ux * budget;
    body.y += uy * budget;
    body.facing = Math.atan2(uy, ux);
    body.speed = pace;
    return false;
  }
  body.speed = pace;
  return false;
}

const steer = { x: 0, y: 0 };

/**
 * Direction corrigée par les corps devant soi (joueurs et habitants présents), écrite dans `out`;
 * `true` si l'un d'eux est collé devant (attendre). Sans allocation: appelée à chaque pas de près.
 */
function avoid(
  sim: SimContext,
  place: PlaceState,
  self: string,
  body: { x: number; y: number },
  ux: number,
  uy: number,
  out: { x: number; y: number },
): boolean {
  let sx = 0;
  let sy = 0;
  let blocked = false;
  const consider = (ox: number, oy: number): void => {
    const dx = ox - body.x;
    const dy = oy - body.y;
    const d = Math.hypot(dx, dy);
    if (d > VILLAGERS.avoidRadius || dx * ux + dy * uy <= 0) return;
    if (d < VILLAGERS.radius * 2) blocked = true;
    // L'autre est à gauche de la marche: on s'écarte à droite, et inversement.
    const side = dx * -uy + dy * ux > 0 ? -1 : 1;
    sx += -uy * side;
    sy += ux * side;
  };
  consider(sim.world.players[0].body.x, sim.world.players[0].body.y);
  consider(sim.world.players[1].body.x, sim.world.players[1].body.y);
  for (const id in place.villagers) {
    const other = place.villagers[id];
    if (id === self || other === undefined || other.life?.presence === 'away') continue;
    consider(other.body.x, other.body.y);
  }
  const k = VILLAGERS.sidestep / VILLAGERS.walkSpeed;
  const x = ux + sx * k;
  const y = uy + sy * k;
  const n = Math.hypot(x, y) || 1;
  out.x = x / n;
  out.y = y / n;
  return blocked;
}

function nearPlayers(sim: SimContext, x: number, y: number): boolean {
  return sim.world.players.some(
    (p) => Math.hypot(p.body.x - x, p.body.y - y) < VILLAGERS.nearRadius,
  );
}

/** Partenaire de discussion à son poste, s'il discute bien avec lui en retour. */
function partnerOf(
  content: PlaceContent,
  place: PlaceState,
  id: string,
  life: VillagerLife,
  state: VillagerLifeState,
): { x: number; y: number; id: string } | null {
  const withId = life.schedule[state.entry]?.with;
  if (withId === undefined || state.activity === null) return null;
  const other = place.villagers[withId];
  const otherDef = content.villagers.find((v) => v.id === withId);
  const otherEntry = otherDef?.life?.schedule[other?.life?.entry ?? -1];
  if (other === undefined || otherEntry?.with !== id || other.life?.activity === null) return null;
  return { x: other.body.x, y: other.body.y, id: withId };
}

/**
 * À son poste mais plus à sa place: une scène l'a mené ailleurs, ou on l'a poussé (une scène qui
 * se joue retient les siens avant d'arriver ici). Pas en conversation, ni assis.
 */
function strayed(villager: VillagerState, state: VillagerLifeState, rt: Runtime): boolean {
  if (state.presence !== 'here' || state.seat !== null || villager.talkingWith !== null)
    return false;
  if (rt.route !== null || rt.goal === null) return false;
  const { x, y } = villager.body;
  return Math.hypot(rt.goal.x - x, rt.goal.y - y) > VILLAGERS.returnDistance;
}

/** Il retourne à pied au but de sa ligne en cours (activité suspendue le temps du trajet). */
function backToPost(
  sim: SimContext,
  content: PlaceContent,
  place: PlaceState,
  id: string,
  state: VillagerLifeState,
  rt: Runtime,
  body: { readonly x: number; readonly y: number },
): void {
  const goal = rt.goal;
  if (goal === null) return;
  rt.route = findRoute(
    sim.content,
    content,
    place,
    body.x,
    body.y,
    goal.x,
    goal.y,
    closedLockSet(sim),
    closedDoorSet(sim, content, id),
    trainAvoid(sim, content),
  );
  if (rt.route === null) {
    rt.goal = null;
    return;
  }
  rt.next = 0;
  rt.waited = 0;
  rt.trainWait = 0;
  state.activity = null;
  state.gesture = null;
  state.pose = 'walk';
  sim.touch('place');
}

/**
 * Sa scène reprend et l'attend: il revient à la place qu'il y tenait. Parti loin, il ne ferait que
 * parler de loin: hors de la vue des joueurs, il est repris juste au bord du cadre, sur son chemin.
 */
function rejoin(
  sim: SimContext,
  content: PlaceContent,
  place: PlaceState,
  id: string,
  life: VillagerLife,
  villager: VillagerState,
  state: VillagerLifeState,
  rt: Runtime,
  mark: { readonly x: number; readonly y: number },
): void {
  if (rt.goal?.x === mark.x && rt.goal.y === mark.y && rt.route !== null) return;
  const { body } = villager;
  const hidden = state.presence === 'inside' || playerGap(sim, body.x, body.y) > REJOIN_SIGHT;
  stepOut(content, life, villager, state);
  leaveSeat(sim, state);
  // Son planning le reprendra à la fin de la scène, d'où qu'il soit.
  state.entry = -1;
  rt.goal = { x: mark.x, y: mark.y, facing: null, seat: null };
  backToPost(sim, content, place, id, state, rt, body);
  if (rt.route === null || !hidden) return;
  // Du bout du chemin vers son début, le dernier endroit que personne ne voit.
  const { points } = rt.route;
  for (let i = points.length - 1; i >= 0; i--) {
    const to = points[i];
    const from = points[i - 1] ?? body;
    if (to === undefined) continue;
    const length = to.jump === true ? 0 : Math.hypot(to.x - from.x, to.y - from.y);
    for (let left = 0; left <= length; left += 1) {
      const t = length === 0 ? 0 : left / length;
      const x = to.x + (from.x - to.x) * t;
      const y = to.y + (from.y - to.y) * t;
      if (playerGap(sim, x, y) <= REJOIN_SIGHT) continue;
      body.x = x;
      body.y = y;
      rt.next = i;
      return;
    }
  }
}

/** Au bord du cadre, avec de la marge (m): plus loin, personne ne voit un habitant reparaître. */
const REJOIN_SIGHT = SCENE_STAGING.sight * 1.5;

/** Distance (m) au joueur le plus proche. */
function playerGap(sim: SimContext, x: number, y: number): number {
  return Math.min(...sim.world.players.map((p) => Math.hypot(p.body.x - x, p.body.y - y)));
}

/** Attendu dans la scène qui se joue, son trajet l'emmène-t-il trop loin des joueurs ? */
function leaving(
  sim: SimContext,
  body: { readonly x: number; readonly y: number },
  rt: Runtime,
): boolean {
  const target = rt.route?.points[rt.next];
  if (target === undefined) return false;
  const now = playerGap(sim, body.x, body.y);
  return now > SCENE_STAGING.leash && playerGap(sim, target.x, target.y) > now;
}

function liveOne(
  sim: SimContext,
  content: PlaceContent,
  place: PlaceState,
  def: VillagerDef,
  life: VillagerLife,
  index: number,
): void {
  const villager = place.villagers[def.id];
  if (villager === undefined) return;
  const all = runtimesOf(sim.world);
  let rt = all.get(def.id);
  const snap = rt === undefined;
  if (rt === undefined) {
    rt = {
      route: null,
      next: 0,
      goal: null,
      waited: 0,
      trainWait: 0,
      boarding: false,
      owed: new Set(),
      lastReact: new Map(),
    };
    all.set(def.id, rt);
  }
  if (villager.life === undefined) {
    villager.life = newLifeState();
    sim.touch('place');
  }
  const state = villager.life;
  const body = villager.body;
  // Reprise d'une sauvegarde faite en pleine marche: le trajet n'est pas sauvegardé. Celui qui
  // arrivait est là, et chacun reprend sa ligne d'emploi du temps depuis son poste, sinon il
  // resterait figé à mi-chemin, en posture de marche.
  if (snap && (state.presence === 'arriving' || state.presence === 'here')) {
    state.presence = 'here';
    state.entry = -1;
  }
  // Rentré chez lui à la sauvegarde: il ressort sur le pas de sa porte, puis le planning le replace
  // (rentré de nouveau si c'est encore l'heure).
  if (snap && stepOut(content, life, villager, state)) state.entry = -1;
  let near = state.presence !== 'away' && nearPlayers(sim, body.x, body.y);
  const tick = sim.world.tick;
  // Loin: un pas sur `farEveryTicks`, décalé d'un habitant à l'autre pour lisser la charge.
  if (!snap && !near && (tick + index) % VILLAGERS.farEveryTicks !== 0) return;
  let dt = near ? sim.dt : sim.dt * VILLAGERS.farEveryTicks;
  const wasInside = state.presence === 'inside';
  if (state.emote !== null && tick >= state.emoteUntil) {
    state.emote = null;
    sim.touch('place');
  }
  const plan =
    snap || (tick + index) % VILLAGERS.planEveryTicks < (near ? 1 : VILLAGERS.farEveryTicks);
  // Une scène le retient: son planning attend la fin; menée par elle, sa marche d'avant s'oublie.
  const onStage =
    state.presence === 'here' || state.presence === 'arriving' || state.presence === 'inside';
  // Partie rouverte en pleine scène: qui elle avait mené à sa place y reste.
  const cast = onStage ? sceneHold(sim, def.id) : 'free';
  const called = snap && cast !== 'placed' ? 'free' : cast;
  // Attendu mais encore loin (la scène part à la minute où son planning l'y envoie): qu'il vienne.
  const hold =
    called === 'cast' && playerGap(sim, body.x, body.y) > SCENE_STAGING.sight ? 'free' : called;
  const mark = snap ? null : markToRejoin(sim, def.id, called);
  if (mark !== null) rejoin(sim, content, place, def.id, life, villager, state, rt, mark);
  else if (hold === 'placed' && state.presence !== 'inside') {
    rt.route = null;
    state.presence = 'here';
  }
  if (plan) {
    const hidden = state.presence === 'away' && life.leaves !== null;
    const follows = updatePresence(sim, content, place, def, life, villager, state, rt, snap);
    if (follows && hold === 'free' && mark === null) {
      const entry = currentEntry(sim, life);
      const home = state.presence === 'inside' ? indoorsOf(life, state.entry) : null;
      if (entry !== state.entry && home !== null && indoorsOf(life, entry) === home) {
        // Encore chez lui (de « rentrer » à « dormir »): il ne ressort pas pour rentrer aussitôt.
        state.entry = entry;
        state.activity = life.schedule[entry]?.activity ?? null;
        sim.touch('place');
      } else if (entry !== state.entry) {
        if (stepOut(content, life, villager, state)) sim.touch('place');
        state.entry = entry;
        head(
          sim,
          content,
          place,
          def.id,
          life,
          villager,
          state,
          rt,
          (snap || hidden) && state.presence === 'here',
        );
      } else if (strayed(villager, state, rt))
        backToPost(sim, content, place, def.id, state, rt, villager.body);
    }
  }
  // Ressorti de chez lui à ce pas: sa distance aux joueurs se lit sur le pas de sa porte (rangé
  // hors de la carte, il comptait loin), sinon sa première foulée serait celle d'un pas lointain.
  if (wasInside && state.presence !== 'inside') {
    near = nearPlayers(sim, body.x, body.y);
    dt = sim.dt;
  }
  if (state.presence === 'away' || state.presence === 'inside') return;
  // Un joueur s'est assis (ou couché) à sa place: il se lève, surpris, et reste à côté.
  if (state.seat !== null && heldByPlayer(place, state.seat[0], state.seat[1])) {
    leaveSeat(sim, state);
    if (rt.goal !== null) {
      body.x = rt.goal.x;
      body.y = rt.goal.y;
    }
    showEmote(sim, state, 'surprise');
  }
  // En conversation, il s'arrête et écoute; le trajet en cours (planning changé pendant qu'on
  // lui parle) attend la fin de la conversation au lieu d'être tenu pour fini.
  // De même quand il écoute un joueur qui joue de la musique (`ecoute.ts`).
  const listening = state.presence === 'leaving' ? null : listeningTo(sim.world, def.id);
  const busy = villager.talkingWith !== null || listening !== null;
  const still = busy || (hold === 'cast' && leaving(sim, body, rt));
  if (rt.route !== null && state.pose !== (still ? 'stand' : 'walk')) {
    state.pose = still ? 'stand' : 'walk';
    sim.touch('place');
  }
  const arrived = !still && walk(sim, content, place, def.id, villager, rt, dt, near);
  // Arrêté au bord de la voie: au bout d'un moment, un autre chemin (un autre passage) s'il y en a.
  if (rt.trainWait > VILLAGERS.trainRetrySeconds && rt.route !== null) {
    rt.trainWait = 0;
    backToPost(sim, content, place, def.id, state, rt, body);
  }
  if (arrived && rt.route !== null) {
    rt.route = null;
    if (state.presence === 'leaving') {
      state.presence = 'away';
      body.x = VILLAGERS.offstage.x;
      body.y = VILLAGERS.offstage.y;
      remember(sim, `habitants.${def.id}.parti`, true, 'duo');
      sim.emit({ type: 'villager_left', villager: def.id });
      sim.touch('place');
      return;
    }
    if (state.presence === 'arriving') state.presence = 'here';
    settle(sim, place, def.id, life, villager, state, rt);
  }
  if (still) body.speed = 0;
  // Plus personne à regarder: il reprend le cap de son poste (la voie, son comptoir).
  const post = rt.goal?.facing ?? null;
  if (hold === 'free' && !busy && rt.route === null && state.pose === 'stand' && post !== null)
    if (state.gaze === null) body.facing = turnToward(body.facing, post, dt);
  if (near || state.gaze !== null || listening !== null) {
    const partner = partnerOf(content, place, def.id, life, state);
    attend(
      sim,
      def,
      life,
      villager,
      state,
      rt.route === null || listening !== null,
      partner,
      rt.lastReact,
      listening,
    );
  }
}

function step(sim: SimContext): void {
  if (sim.world.common.phase === 'travel') return;
  watchClock(sim);
  const content = sim.content.places[sim.world.common.place];
  const place = sim.world.places[sim.world.common.place];
  if (content === undefined || place === undefined) return;
  content.villagers.forEach((def, index) => {
    if (def.life !== undefined) liveOne(sim, content, place, def, def.life, index);
  });
}

function onIntent(sim: SimContext, player: PlayerIndex, intent: Intent): void {
  if (intent.type !== 'give_gift') return;
  const content = sim.content.places[sim.world.common.place];
  const place = sim.world.places[sim.world.common.place];
  const def = content?.villagers.find((v) => v.id === intent.villager);
  const villager = place?.villagers[intent.villager];
  if (def?.life === undefined || villager?.life === undefined) {
    sim.emit({ type: 'refused', player, reason: 'gone', target: intent.villager });
    return;
  }
  if (isLeaving(villager)) {
    sim.emit({ type: 'refused', player, reason: 'nothing-to-say', target: intent.villager });
    return;
  }
  giveGift(sim, player, def, def.life, villager, villager.life);
}

export const villagerSystem: GameSystem = { id: 'habitants', step, intent: onIntent };
