/**
 * Système « logement »: restauration des pièces par étapes (matériaux, argent, travail, histoire),
 * inventaire de meubles et mode déco à deux (verrou par meuble tenu), confort et bonus de sommeil.
 * Le moteur ne nomme aucun logement: tout vient de `donnees/lieux/<lieu>/logements/`.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { HousingDef, RoomDef } from '../../donnees/schemas/logement';
import { initialBrickStates } from '../../etat/briques';
import type { PlayerState } from '../../etat/joueur';
import type { HousingState } from '../../etat/logement';
import { PLACED_MAX, type PlaceState } from '../../etat/lieu';
import { relieveNeed } from '../besoins/soins';
import { postureOf } from '../briques/postures';
import { SIM_HZ } from '../noyau/constantes';
import type { Intent } from '../noyau/entrees';
import { endGestureOf, startGesture } from '../noyau/gestes';
import { bodyCollides } from '../noyau/grille';
import { currentBlockers, findProp } from '../noyau/obstacles';
import type { GameSystem, Interruption, SimContext } from '../noyau/systemes';
import { recall, remember, signFact } from '../regles/memoire';
import type { SlotRef } from '../sac/cases';
import { areaSlots, countItem, removeItem, setStack, stackAt } from '../sac/inventaire';
import {
  currentStage,
  inFrontOf,
  nearRoom,
  stageReady,
  stageRefusal as stageRefusalOf,
  standFree,
  workStand,
  type WorkStand,
} from './chantier';
import { comfortLevel, comfortOf, ensureHousings, housingAt } from './etat';
import { comfortFactDetail, housingFactKey, RESTORED, paidFactDetail } from './faits';
import { autoFacing, placementRefusal, propsOnTop, snapCandidate } from './pose';
import { HOUSING_TUNING } from './reglages';

interface Ctx {
  readonly place: PlaceContent;
  readonly pstate: PlaceState;
  readonly def: HousingDef;
  readonly state: HousingState;
}

function refuse(
  sim: SimContext,
  player: PlayerIndex,
  reason: string,
  target: string | null = null,
): void {
  sim.emit({ type: 'refused', player, reason, target });
}

function contextOf(sim: SimContext, housing: string): Ctx | null {
  const id = sim.world.common.place;
  const place = sim.content.places[id];
  const pstate = sim.world.places[id];
  const def = place?.housings[housing];
  if (place === undefined || pstate === undefined || def === undefined) return null;
  if (ensureHousings(sim.content, sim.world.players, place, pstate, sim.world.common.day))
    sim.touch('place');
  const state = pstate.housing?.[housing];
  return state === undefined ? null : { place, pstate, def, state };
}

function near(sim: SimContext, player: PlayerIndex, ctx: Ctx, room: RoomDef): boolean {
  const { x, y } = sim.world.players[player].body;
  return nearRoom(sim, ctx.place, room, x, y);
}

/** Refus pour commencer ou poursuivre l'étape en cours d'une pièce, `null`: on peut. */
function stageRefusal(
  sim: SimContext,
  player: PlayerIndex,
  ctx: Ctx,
  room: RoomDef,
): string | null {
  return stageRefusalOf(sim, player, ctx.place, ctx.state, room);
}

function factKey(sim: SimContext, def: HousingDef, detail: string): string {
  return housingFactKey(sim.world.common.place, def.id, detail);
}

function refreshComfort(sim: SimContext, ctx: Ctx): void {
  const comfort = comfortOf(sim.content, ctx.place, ctx.pstate, ctx.def);
  const level = comfortLevel(comfort);
  if (comfort === ctx.state.comfort && level === ctx.state.level) return;
  const before = ctx.state.level;
  ctx.state.comfort = comfort;
  ctx.state.level = level;
  sim.touch('place');
  if (level !== before) sim.emit({ type: 'comfort_changed', housing: ctx.def.id, level });
  // Faits pour les quêtes: un palier atteint reste acquis (indicateur doux, jamais punitif).
  for (let n = 1; n <= level; n++) {
    const key = factKey(sim, ctx.def, comfortFactDetail(n));
    if (sim.world.progress.memory[key] === undefined) remember(sim, key, true, 'duo');
  }
}

/** Finit l'étape si tout y est (matériaux, argent, travail); la pièce est restaurée après la dernière. */
function tryAdvance(sim: SimContext, player: PlayerIndex, ctx: Ctx, room: RoomDef): void {
  const progress = ctx.state.rooms[room.id];
  const stage = progress === undefined ? undefined : room.stages[progress.stage];
  if (progress === undefined || stage === undefined) return;
  const supplied = stage.materials.every((m) => (progress.delivered[m.item] ?? 0) >= m.count);
  if (!supplied || progress.paid < stage.cost || progress.work < stage.work) return;
  const finished = progress.stage;
  progress.delivered = {};
  progress.paid = 0;
  progress.work = 0;
  const done = finished + 1 >= room.stages.length;
  if (done) {
    progress.state = 'restored';
    ctx.state.working = [
      ctx.state.working[0] === room.id ? null : ctx.state.working[0],
      ctx.state.working[1] === room.id ? null : ctx.state.working[1],
    ];
    const restored = factKey(sim, ctx.def, room.id);
    remember(sim, restored, RESTORED, 'duo');
    // Au marteau, chaque coup compte; sans marteau (matériaux, argent), à qui a mis le dernier.
    const hands = progress.hands ?? [player];
    signFact(sim, restored, hands.length === 2 ? 'duo' : (hands[0] ?? player));
    delete progress.hands;
  } else progress.stage = finished + 1;
  sim.touch('place');
  sim.emit({ type: 'room_progress', housing: ctx.def.id, room: room.id, stage: finished, done });
  if (done) refreshComfort(sim, ctx);
}

function begin(ctx: Ctx, room: RoomDef): void {
  const progress = ctx.state.rooms[room.id];
  if (progress !== undefined && (progress.state === 'ruin' || progress.state === 'absent'))
    progress.state = 'works';
}

function supply(sim: SimContext, player: PlayerIndex, ctx: Ctx, room: RoomDef): void {
  const refusal = stageRefusal(sim, player, ctx, room);
  if (refusal !== null) {
    refuse(sim, player, refusal, room.id);
    return;
  }
  const progress = ctx.state.rooms[room.id];
  const stage = progress === undefined ? undefined : room.stages[progress.stage];
  if (progress === undefined || stage === undefined) return;
  const holder = sim.world.players[player];
  let given = 0;
  for (const m of stage.materials) {
    const want = m.count - (progress.delivered[m.item] ?? 0);
    const n = Math.min(want, countItem(holder, m.item));
    if (n <= 0 || !removeItem(holder, m.item, n)) continue;
    progress.delivered[m.item] = (progress.delivered[m.item] ?? 0) + n;
    given += n;
    sim.emit({ type: 'room_supplied', player, room: room.id, item: m.item, count: n });
  }
  if (given === 0) {
    refuse(sim, player, 'room-nothing-to-give', room.id);
    return;
  }
  begin(ctx, room);
  sim.touch('players');
  sim.touch('place');
  tryAdvance(sim, player, ctx, room);
}

/** Paie le reste de l'étape: le coffre commun d'abord, la bourse de qui paie pour compléter. */
function payStage(sim: SimContext, player: PlayerIndex, ctx: Ctx, room: RoomDef): void {
  const refusal = stageRefusal(sim, player, ctx, room);
  if (refusal !== null) {
    refuse(sim, player, refusal, room.id);
    return;
  }
  const progress = ctx.state.rooms[room.id];
  const stage = progress === undefined ? undefined : room.stages[progress.stage];
  if (progress === undefined || stage === undefined) return;
  const due = stage.cost - progress.paid;
  if (due <= 0) {
    refuse(sim, player, 'room-already-paid', room.id);
    return;
  }
  const common = sim.world.common;
  const purse = sim.world.players[player];
  const fromChest = Math.min(common.chest, due);
  const fromPurse = due - fromChest;
  if (purse.money < fromPurse) {
    refuse(sim, player, 'not-enough-money', room.id);
    return;
  }
  if (fromChest > 0) {
    common.chest -= fromChest;
    sim.touch('common');
    sim.emit({ type: 'money_changed', who: 'chest', delta: -fromChest });
  }
  if (fromPurse > 0) {
    purse.money -= fromPurse;
    sim.touch('players');
    sim.emit({ type: 'money_changed', who: player, delta: -fromPurse });
  }
  progress.paid += due;
  if (progress.stage === room.stages.length - 1)
    remember(sim, factKey(sim, ctx.def, paidFactDetail(room.id)), true, 'duo');
  begin(ctx, room);
  sim.touch('place');
  tryAdvance(sim, player, ctx, room);
}

function work(sim: SimContext, player: PlayerIndex, ctx: Ctx, room: RoomDef, on: boolean): void {
  if (!on) {
    if (ctx.state.working[player] === null) return;
    ctx.state.working[player] = null;
    sim.touch('place');
    return;
  }
  const refusal = stageRefusal(sim, player, ctx, room);
  if (refusal !== null) {
    refuse(sim, player, refusal, room.id);
    return;
  }
  const progress = ctx.state.rooms[room.id];
  const stage = progress === undefined ? undefined : room.stages[progress.stage];
  if (progress === undefined || stage === undefined) return;
  if (stage.materials.some((m) => (progress.delivered[m.item] ?? 0) < m.count)) {
    refuse(sim, player, 'room-missing-materials', room.id);
    return;
  }
  if (progress.paid < stage.cost) {
    refuse(sim, player, 'room-not-paid', room.id);
    return;
  }
  ctx.state.working[player] = room.id;
  begin(ctx, room);
  sim.touch('place');
  startGesture(sim, player, {
    clip: HOUSING_TUNING.workClip,
    target: null,
    until: sim.world.tick + Math.round(HOUSING_TUNING.workGestureSeconds * SIM_HZ),
    long: true,
  });
  tryAdvance(sim, player, ctx, room);
}

/** L'étape en cours a-t-elle reçu ses matériaux et son argent ? Sinon, rien à faire au marteau. */
function readyToWork(ctx: Ctx, room: RoomDef): boolean {
  const current = currentStage(room, ctx.state);
  return current !== null && stageReady(current.stage, current.progress);
}

const stand: WorkStand = {
  x: 0,
  y: 0,
  facing: 0,
  approachX: 0,
  approachY: 0,
  frontX: 0,
  frontY: 0,
  siteX: 0,
  siteY: 0,
  halfAcross: 0,
  halfAlong: 0,
};

/** Le trajet droit d'un point à un autre passe-t-il sans mur ni meuble (pas de `pathStep`) ? */
function clearPath(sim: SimContext, x0: number, y0: number, x1: number, y1: number): boolean {
  const b = currentBlockers(sim.content, sim.world);
  if (b === null) return false;
  const radius = sim.content.settings.movement.radius;
  if (bodyCollides(b, x1, y1, radius)) return false;
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / HOUSING_TUNING.pathStep);
  // Le corps peut frôler un meuble au départ: on contrôle un disque réduit le long du trajet.
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (bodyCollides(b, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, radius / 2)) return false;
  }
  return true;
}

/**
 * Qui travaille se tient devant l'ouvrage, tourné vers lui (`workStand`): il y glisse au pas, par
 * le point d'abord s'il arrive de côté, jamais à travers un mur ou un meuble (sinon il reste où il
 * est, tourné vers le chantier). Hôte seul; la position part comme toute autre par l'état.
 */
function settleWorker(
  sim: SimContext,
  ctx: Ctx,
  p: PlayerIndex,
  room: RoomDef,
  side: -1 | 0 | 1,
): void {
  const radius = sim.content.settings.movement.radius;
  const b = currentBlockers(sim.content, sim.world);
  if (b === null) return;
  // Son côté s'il est libre, sinon le milieu (un lit ou un mur contre l'ardoise); rien de libre:
  // il reste où il est, tourné vers l'ouvrage.
  let found = false;
  for (const candidate of side === 0 ? [0 as const] : [side, 0 as const]) {
    if (!workStand(sim, ctx.place, room, candidate, radius, stand)) return;
    if (standFree(b, stand, radius)) {
      found = true;
      break;
    }
  }
  const body = sim.world.players[p].body;
  body.facing = stand.facing;
  if (!found) return;
  const tuning = HOUSING_TUNING.workStand;
  let tx = stand.x;
  let ty = stand.y;
  if (Math.hypot(body.x - tx, body.y - ty) <= tuning.tolerance) {
    body.x = tx;
    body.y = ty;
    return;
  }
  // Devant l'ouvrage, droit vers la place; de côté, d'abord le point d'abord. Au-delà du point
  // d'abord, le trajet jusqu'à lui doit être libre (une table entre deux, un mur).
  const alongOf = (x: number, y: number): number =>
    (x - stand.siteX) * stand.frontX + (y - stand.siteY) * stand.frontY;
  const ahead = inFrontOf(stand, body.x, body.y, alongOf(tx, ty) - tuning.tolerance);
  const beyond =
    alongOf(body.x, body.y) > alongOf(stand.approachX, stand.approachY) + tuning.tolerance;
  if (!ahead) {
    tx = stand.approachX;
    ty = stand.approachY;
  }
  if ((beyond || !ahead) && !clearPath(sim, body.x, body.y, stand.approachX, stand.approachY))
    return;
  const dx = tx - body.x;
  const dy = ty - body.y;
  const distance = Math.hypot(dx, dy);
  const step = Math.min(distance, tuning.approachSpeed * sim.dt);
  body.x += (dx / distance) * step;
  body.y += (dy / distance) * step;
}

/** Pièce déjà payée dans une partie d'avant le fait « payée »: il s'écrit au premier pas. */
function healPaid(sim: SimContext, ctx: Ctx): void {
  for (const room of ctx.def.rooms) {
    const progress = ctx.state.rooms[room.id];
    const cost = room.stages.at(-1)?.cost ?? 0;
    if (progress === undefined || cost === 0 || progress.paid < cost) continue;
    if (progress.stage !== room.stages.length - 1) continue;
    const key = factKey(sim, ctx.def, paidFactDetail(room.id));
    if (recall(sim.world, key) === null) remember(sim, key, true, 'duo');
  }
}

function stepWork(sim: SimContext, ctx: Ctx): void {
  healPaid(sim, ctx);
  const working = ctx.state.working;
  for (const p of [0, 1] as const) {
    const roomId = working[p];
    if (roomId === null) {
      // Le geste suit le travail: levé dès que le travail cesse (arrêt voulu, départ, pièce finie).
      if (Object.values(ctx.pstate.housing ?? {}).every((h) => h.working[p] === null))
        endGestureOf(sim, p, HOUSING_TUNING.workClip);
      continue;
    }
    const room = ctx.def.rooms.find((r) => r.id === roomId);
    const player = sim.world.players[p];
    if (
      room === undefined ||
      player.body.speed > HOUSING_TUNING.workStopSpeed ||
      player.talk !== null ||
      !near(sim, p, ctx, room) ||
      !readyToWork(ctx, room)
    ) {
      working[p] = null;
      sim.touch('place');
    }
  }
  for (const p of [0, 1] as const) {
    const room = ctx.def.rooms.find((r) => r.id === working[p]);
    if (room === undefined) continue;
    // À deux au même chantier, chacun de son côté; seul, au milieu.
    const side = working[0] === working[1] ? (p === 0 ? -1 : 1) : 0;
    settleWorker(sim, ctx, p, room, side);
  }
  const rooms = new Set([working[0], working[1]]);
  for (const roomId of rooms) {
    if (roomId === null) continue;
    const room = ctx.def.rooms.find((r) => r.id === roomId);
    const progress = ctx.state.rooms[roomId];
    if (room === undefined || progress === undefined) continue;
    const together = working[0] === roomId && working[1] === roomId;
    const hands = ([0, 1] as const).filter(
      (p) => working[p] === roomId || progress.hands?.includes(p) === true,
    );
    if (hands.length !== (progress.hands?.length ?? 0)) {
      progress.hands = hands;
      sim.touch('place');
    }
    progress.work += sim.dt * (together ? HOUSING_TUNING.duoWorkRate : 1);
    tryAdvance(sim, working[0] === roomId ? 0 : 1, ctx, room);
  }
}

/**
 * Confort de la maison: une sieste dans un lit du logement repose plus vite, selon le palier. Le
 * réveil d'une nuit sautée est déjà plein (cahier 4.4), un bonus à l'aube ne donnerait rien. Les
 * jauges partent sur le canal rapide: aucun `touch`.
 */
function stepSleep(sim: SimContext, ctx: Ctx): void {
  const perMinute = ctx.state.level * HOUSING_TUNING.comfort.napBonusPerLevel;
  if (perMinute <= 0) return;
  for (const p of [0, 1] as const) {
    const posture = postureOf(ctx.pstate, p);
    if (posture?.kind !== 'sleep') continue;
    const bed = findProp(ctx.place, ctx.pstate, posture.object);
    if (bed === null || housingAt(ctx.place, ctx.pstate, bed.x, bed.y)?.id !== ctx.def.id) continue;
    relieveNeed(sim, p, 'sleep', (perMinute / 60) * sim.dt);
  }
}

// --- Meubles du sac vers l'inventaire de la maison ---

/**
 * Range dans l'inventaire du logement le meuble d'une case (objet à champ `prop`, fiche posable).
 * Rend la clé du refus, ou `null`: la pile a quitté le sac.
 */
function stowSlot(
  sim: SimContext,
  player: PlayerIndex,
  ctx: Ctx,
  holder: PlayerState,
  ref: SlotRef,
): string | null {
  const stack = stackAt(holder, ref);
  if (stack === null) return 'empty-slot';
  const prop = sim.content.items[stack.item]?.prop;
  if (prop === undefined || sim.content.props[prop]?.placeable !== true) return 'not-furniture';
  setStack(holder, ref, null);
  ctx.state.stock[prop] = (ctx.state.stock[prop] ?? 0) + stack.count;
  sim.touch('players');
  sim.touch('place');
  sim.emit({
    type: 'furniture_stowed',
    player,
    housing: ctx.def.id,
    item: stack.item,
    prop,
    count: stack.count,
  });
  return null;
}

function atHome(sim: SimContext, player: PlayerIndex, ctx: Ctx): boolean {
  const { x, y } = sim.world.players[player].body;
  return housingAt(ctx.place, ctx.pstate, x, y)?.id === ctx.def.id;
}

/** « Ranger à la maison » depuis le sac: il faut être chez soi. */
function stow(sim: SimContext, player: PlayerIndex, ctx: Ctx, ref: SlotRef): void {
  const refusal = atHome(sim, player, ctx)
    ? stowSlot(sim, player, ctx, sim.world.players[player], ref)
    : 'deco-not-home';
  if (refusal !== null) refuse(sim, player, refusal);
}

/** À l'ouverture du mode déco: tous les meubles du sac et de la barre rejoignent l'inventaire. */
function stowAll(sim: SimContext, player: PlayerIndex, ctx: Ctx): void {
  const holder = sim.world.players[player];
  for (const area of ['toolbar', 'bag'] as const) {
    const count = areaSlots(holder, area)?.length ?? 0;
    for (let index = 0; index < count; index++) stowSlot(sim, player, ctx, holder, { area, index });
  }
}

// --- Mode déco ---

function heldBy(ctx: Ctx, prop: string): PlayerIndex | null {
  if (ctx.state.held[0]?.prop === prop) return 0;
  if (ctx.state.held[1]?.prop === prop) return 1;
  return null;
}

function inUse(ctx: Ctx, prop: string): boolean {
  const states = ctx.pstate.objects[prop];
  if (states === undefined) return false;
  const seats = [...(states.sit ?? []), ...(states.sleep ?? [])];
  return seats.some((s) => s !== null);
}

function placedProp(ctx: Ctx, id: string): PlaceState['placed'][number] | null {
  return ctx.pstate.placed.find((p) => p.id === id) ?? null;
}

/** Lieu plein, en comptant les meubles sortis de l'inventaire et encore en main. */
function houseFull(ctx: Ctx): boolean {
  let count = ctx.pstate.placed.length;
  for (const housing of Object.values(ctx.pstate.housing ?? {}))
    count += housing.held.filter((held) => held !== null && held.prop === null).length;
  return count >= PLACED_MAX;
}

function release(sim: SimContext, player: PlayerIndex, ctx: Ctx): void {
  const held = ctx.state.held[player];
  if (held === null) return;
  if (held.prop === null) ctx.state.stock[held.type] = (ctx.state.stock[held.type] ?? 0) + 1;
  ctx.state.held[player] = null;
  sim.touch('place');
  sim.emit({ type: 'deco_changed', player, action: 'cancel', prop: held.prop, item: held.type });
}

/** Déplace un meuble et emporte ce qui est posé dessus (rotation comprise). */
function moveWithTop(
  sim: SimContext,
  ctx: Ctx,
  prop: PlaceState['placed'][number],
  x: number,
  y: number,
  rotation: 0 | 1 | 2 | 3,
): void {
  const carried = propsOnTop(sim.content, ctx.pstate, prop);
  const turns = (rotation - prop.rotation + 4) % 4;
  for (const item of carried) {
    let dx = item.x - prop.x;
    let dy = item.y - prop.y;
    for (let i = 0; i < turns; i++) [dx, dy] = [-dy, dx];
    const moved = placedProp(ctx, item.id);
    if (moved === null) continue;
    moved.x = x + dx;
    moved.y = y + dy;
    moved.rotation = ((moved.rotation + turns) % 4) as 0 | 1 | 2 | 3;
  }
  prop.x = x;
  prop.y = y;
  prop.rotation = rotation;
}

function decoIntent(sim: SimContext, player: PlayerIndex, ctx: Ctx, intent: Intent): void {
  const held = ctx.state.held[player];
  const decorating = ctx.state.decorating[player];
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- seules les intentions du mode déco
  switch (intent.type) {
    case 'deco_mode': {
      if (intent.on) {
        if (!atHome(sim, player, ctx)) {
          refuse(sim, player, 'deco-not-home');
          return;
        }
        ctx.state.decorating[player] = true;
        stowAll(sim, player, ctx);
      } else {
        release(sim, player, ctx);
        ctx.state.decorating[player] = false;
      }
      sim.touch('place');
      return;
    }
    default:
      break;
  }
  if (!decorating) {
    refuse(sim, player, 'deco-not-decorating');
    return;
  }
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- seules les intentions du mode déco
  switch (intent.type) {
    case 'deco_grab': {
      if (held !== null) {
        refuse(sim, player, 'deco-hands-full');
        return;
      }
      const prop = placedProp(ctx, intent.prop);
      if (prop === null || housingAt(ctx.place, ctx.pstate, prop.x, prop.y)?.id !== ctx.def.id) {
        refuse(sim, player, 'gone', intent.prop);
        return;
      }
      if (heldBy(ctx, prop.id) !== null) {
        refuse(sim, player, 'deco-held-by-other', prop.id);
        return;
      }
      if (inUse(ctx, prop.id)) {
        refuse(sim, player, 'deco-in-use', prop.id);
        return;
      }
      ctx.state.held[player] = {
        prop: prop.id,
        type: prop.type,
        x: prop.x,
        y: prop.y,
        rotation: prop.rotation,
      };
      sim.touch('place');
      sim.emit({ type: 'deco_changed', player, action: 'grab', prop: prop.id, item: prop.type });
      return;
    }
    case 'deco_take': {
      if (held !== null) {
        refuse(sim, player, 'deco-hands-full');
        return;
      }
      const count = ctx.state.stock[intent.prop] ?? 0;
      if (count <= 0 || sim.content.props[intent.prop]?.placeable !== true) {
        refuse(sim, player, 'deco-not-in-stock');
        return;
      }
      if (houseFull(ctx)) {
        refuse(sim, player, 'deco-house-full');
        return;
      }
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- inventaire indexé par type: un type épuisé disparaît
      if (count === 1) delete ctx.state.stock[intent.prop];
      else ctx.state.stock[intent.prop] = count - 1;
      const at = snapCandidate(sim.content, {
        type: intent.prop,
        x: intent.x,
        y: intent.y,
        rotation: intent.rotation,
      });
      ctx.state.held[player] = {
        prop: null,
        type: intent.prop,
        x: at.x,
        y: at.y,
        rotation: at.rotation,
      };
      sim.touch('place');
      sim.emit({ type: 'deco_changed', player, action: 'take', prop: null, item: intent.prop });
      return;
    }
    case 'deco_move': {
      if (held === null) return;
      const at = snapCandidate(sim.content, {
        type: held.type,
        x: intent.x,
        y: intent.y,
        rotation: intent.rotation,
      });
      if (at.x === held.x && at.y === held.y && at.rotation === held.rotation) return;
      held.x = at.x;
      held.y = at.y;
      const turned = at.rotation !== held.rotation;
      if (turned) held.turned = true;
      held.rotation = at.rotation;
      sim.touch('place');
      if (turned)
        sim.emit({
          type: 'deco_changed',
          player,
          action: 'rotate',
          prop: held.prop,
          item: held.type,
        });
      return;
    }
    case 'deco_drop': {
      if (held === null) {
        refuse(sim, player, 'deco-empty-hands');
        return;
      }
      const exclude = new Set<string>();
      const existing = held.prop === null ? null : placedProp(ctx, held.prop);
      if (existing === null && ctx.pstate.placed.length >= PLACED_MAX) {
        refuse(sim, player, 'deco-house-full');
        return;
      }
      if (existing !== null) {
        exclude.add(existing.id);
        for (const top of propsOnTop(sim.content, ctx.pstate, existing)) exclude.add(top.id);
        // Quelqu'un a pu s'y installer depuis la prise: le meuble ne part pas sous lui.
        if ([...exclude].some((id) => inUse(ctx, id))) {
          refuse(sim, player, 'deco-in-use', existing.id);
          return;
        }
      }
      const query = {
        content: sim.content,
        place: ctx.place,
        state: ctx.pstate,
        world: sim.world,
        housing: ctx.def,
        exclude,
      };
      // Sauf si le joueur l'a tourné lui-même, un siège se tourne vers la table qu'il touche.
      if (held.turned !== true) {
        const faced = autoFacing({ ...query, candidate: held });
        held.x = faced.x;
        held.y = faced.y;
        held.rotation = faced.rotation;
      }
      const refusal = placementRefusal({ ...query, candidate: held });
      if (refusal !== null) {
        refuse(sim, player, `deco-${refusal}`, held.prop);
        return;
      }
      let id: string;
      if (existing !== null) {
        moveWithTop(sim, ctx, existing, held.x, held.y, held.rotation);
        id = existing.id;
      } else {
        const def = sim.content.props[held.type];
        if (def === undefined) return;
        id = `pose-${String(ctx.pstate.nextPlacedId)}`;
        ctx.pstate.nextPlacedId += 1;
        ctx.pstate.placed.push({
          id,
          type: held.type,
          x: held.x,
          y: held.y,
          rotation: held.rotation,
        });
        ctx.pstate.objects[id] = initialBrickStates(def.bricks);
      }
      ctx.state.held[player] = null;
      sim.touch('place');
      sim.emit({ type: 'deco_changed', player, action: 'drop', prop: id, item: held.type });
      refreshComfort(sim, ctx);
      return;
    }
    case 'deco_cancel':
      release(sim, player, ctx);
      return;
    case 'deco_store': {
      const id = intent.prop ?? held?.prop ?? null;
      if (id === null) {
        // Sorti de l'inventaire et pas encore posé: il y retourne.
        release(sim, player, ctx);
        return;
      }
      const prop = placedProp(ctx, id);
      if (prop === null) {
        refuse(sim, player, 'gone', id);
        return;
      }
      const holder = heldBy(ctx, id);
      if (holder !== null && holder !== player) {
        refuse(sim, player, 'deco-held-by-other', id);
        return;
      }
      if (inUse(ctx, id)) {
        refuse(sim, player, 'deco-in-use', id);
        return;
      }
      if ((ctx.pstate.objects[id]?.store ?? []).some((s) => s !== null)) {
        refuse(sim, player, 'deco-not-empty', id);
        return;
      }
      if (propsOnTop(sim.content, ctx.pstate, prop).length > 0) {
        refuse(sim, player, 'deco-surface-busy', id);
        return;
      }
      ctx.pstate.placed.splice(ctx.pstate.placed.indexOf(prop), 1);
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete -- état des briques indexé par instance: le meuble rangé n'en a plus
      delete ctx.pstate.objects[id];
      ctx.state.stock[prop.type] = (ctx.state.stock[prop.type] ?? 0) + 1;
      if (holder === player) ctx.state.held[player] = null;
      sim.touch('place');
      sim.emit({ type: 'deco_changed', player, action: 'store', prop: id, item: prop.type });
      refreshComfort(sim, ctx);
      return;
    }
    default:
      return;
  }
}

function onIntent(sim: SimContext, player: PlayerIndex, intent: Intent): void {
  // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check -- chaque système ignore les intentions des autres
  switch (intent.type) {
    case 'housing_supply':
    case 'housing_pay':
    case 'housing_work': {
      const ctx = contextOf(sim, intent.housing);
      const room = ctx?.def.rooms.find((r) => r.id === intent.room);
      if (ctx === null || room === undefined) {
        refuse(sim, player, 'gone');
        return;
      }
      if (intent.type === 'housing_supply') supply(sim, player, ctx, room);
      else if (intent.type === 'housing_pay') payStage(sim, player, ctx, room);
      else work(sim, player, ctx, room, intent.on);
      return;
    }
    case 'furniture_stow': {
      const ctx = contextOf(sim, intent.housing);
      if (ctx === null) {
        refuse(sim, player, 'gone');
        return;
      }
      stow(sim, player, ctx, intent.from);
      return;
    }
    case 'deco_mode':
    case 'deco_grab':
    case 'deco_take':
    case 'deco_move':
    case 'deco_drop':
    case 'deco_cancel':
    case 'deco_store': {
      const ctx = contextOf(sim, intent.housing);
      if (ctx === null) {
        refuse(sim, player, 'gone');
        return;
      }
      decoIntent(sim, player, ctx, intent);
      return;
    }
    default:
      return;
  }
}

function onStep(sim: SimContext): void {
  if (sim.world.common.phase !== 'day') return;
  const id = sim.world.common.place;
  const place = sim.content.places[id];
  const pstate = sim.world.places[id];
  if (place === undefined || pstate === undefined) return;
  if (Object.keys(place.housings).length === 0) return;
  if (ensureHousings(sim.content, sim.world.players, place, pstate, sim.world.common.day))
    sim.touch('place');
  for (const def of Object.values(place.housings)) {
    const state = pstate.housing?.[def.id];
    if (state === undefined) continue;
    const ctx: Ctx = { place, pstate, def, state };
    stepWork(sim, ctx);
    stepSleep(sim, ctx);
  }
}

/**
 * Règle des coupures. En pause (Échap, liaison perdue, départ d'un joueur), le meuble tenu retourne
 * d'où il vient (sa place, ou l'inventaire) et son verrou tombe: l'autre joueur n'attend pas un
 * meuble que personne ne tient plus. Le mode déco, lui, reste ouvert. À la reprise d'une
 * sauvegarde, l'écran du mode déco n'est plus ouvert: il est quitté aussi.
 */
function onInterrupt(sim: SimContext, player: PlayerIndex, why: Interruption): void {
  const id = sim.world.common.place;
  const place = sim.content.places[id];
  const pstate = sim.world.places[id];
  if (place === undefined || pstate === undefined) return;
  for (const def of Object.values(place.housings)) {
    const state = pstate.housing?.[def.id];
    if (state === undefined) continue;
    release(sim, player, { place, pstate, def, state });
    if (why !== 'reload' || !state.decorating[player]) continue;
    state.decorating[player] = false;
    sim.touch('place');
  }
}

export const housingSystem: GameSystem = {
  id: 'logement',
  step: onStep,
  intent: onIntent,
  interrupt: onInterrupt,
};
