/**
 * Visée de la touche d'action: une seule cible à la fois, toujours un objet visible (meuble,
 * objet au sol, habitant, véhicule de voie), montrée avant l'appui avec son verbe. Fonction pure de l'état transmis
 * (ADR 0020): l'hôte s'en sert pour agir, l'invité et l'interface pour montrer la cible.
 *
 * Choix: parmi ce qui est à portée et dans le cône devant le personnage, d'abord ce qui sert
 * l'outil en main, puis ce qui peut servir, enfin ce qui est refusé (la bulle dit ce qui manque);
 * à rang égal, ce qui est dans le regard (`aimLookHalfAngleDeg`) avant ce qui n'est que plus
 * proche, puis le plus proche de l'axe du regard. Exception: un objet au sol qu'on regarde et qu'on
 * peut ramasser passe devant une porte ouverte (on la franchit aussi en marchant); poches pleines, il
 * est refusé et la porte redevient la cible. Ce que le joueur a posé là lui-même (`by`) passe au
 * contraire après ce qu'il regarde et qui l'emmène ou le couche (`LEAVES`: porte, poteau du quai,
 * véhicule, rame, lit): il s'en est défait, il veut partir. La contrepartie est voulue (KC03): sa pile
 * posée sur un seuil ne se reprend pas de face, la touche dit « Sortir »; on la prend de côté.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { Brick, BrickId } from '../../donnees/schemas/briques';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { isPosed } from '../../donnees/poses';
import type { PropDef } from '../../donnees/schemas/meuble';
import { sillObjectId, type Sill } from '../../donnees/seuils';
import { exhaustedActionRefusal } from '../besoins/blocage';
import { doorOfObject, sillsOf } from '../lieux/portes';
import { isObjectPresent } from '../lieux/presents';
import { isWallCell, type Blockers } from '../noyau/grille';
import {
  currentBlockers,
  findProp,
  footprintOf,
  harvestedAway,
  type PropInstance,
  type ReadPlace,
} from '../noyau/obstacles';
import { CORE_TUNING } from '../noyau/reglages-noyau';
import { seatOf } from '../rapprochements/lecture';
import { eachArchiveDesk } from '../rapprochements/visee';
import { serviceAim } from '../service/visee';
import { eachVehicleAim } from '../vehicules/cible';
import { tram } from '../tramway/porte';
import { isAboard } from '../tramway/places';
import { postureOf } from './postures';
import { groundAimId } from './ramasser';
import { alarmIsSet } from '../scenes/reveil';
import { alarmBehaviour, sleepVerb } from './reveil';
import { BRICK_BEHAVIOURS, ENTITY_BEHAVIOURS } from './registre';
import type {
  ActionId,
  Aim,
  AimKind,
  BrickBehaviour,
  BrickRegistry,
  BrickView,
  Look,
  Near,
} from './types';

/** Le comportement d'une brique; les méthodes acceptent la brique large (elles relisent `params`). */
export function behaviourOf(registry: BrickRegistry, brick: BrickId): BrickBehaviour | undefined {
  return registry[brick];
}

/** Ce que voit une brique de son meuble (lecture seule). */
export function brickView(place: ReadPlace, prop: PropInstance, params: Brick): BrickView {
  const { id, type, x, y, rotation } = prop;
  return { id, type, x, y, rotation, params, states: place.objects[id] ?? {} };
}

/** Sorte d'outil tenue en main, `null` mains libres ou objet qui n'est pas un outil. */
function heldTool(look: Look, player: PlayerIndex): string | null {
  const actor = look.world.players[player];
  const stack = actor.selected === null ? null : (actor.toolbar[actor.selected] ?? null);
  return stack === null ? null : (look.content.items[stack.item]?.tool?.kind ?? null);
}

/** La brique demande-t-elle l'outil tenu ? */
function wantsTool(brick: Brick, tool: string | null): boolean {
  if (tool === null) return false;
  if ('tool' in brick) return brick.tool === tool;
  if ('tools' in brick) return brick.tools.some((kind) => kind === tool);
  return false;
}

/**
 * La brique d'un meuble que ferait la touche d'action: la première utilisable dans l'ordre de ses
 * données (celle de l'outil en main d'abord), sinon la première refusée. `null`: meuble inerte.
 */
export function chooseBrick(
  look: Look,
  player: PlayerIndex,
  place: ReadPlace,
  prop: PropInstance,
  def: PropDef,
  registry: BrickRegistry,
): { brick: Brick; behaviour: BrickBehaviour; refusal: string | null; tool: boolean } | null {
  const tool = heldTool(look, player);
  let fallback: ReturnType<typeof chooseBrick> = null;
  let usable: ReturnType<typeof chooseBrick> = null;
  for (const brick of def.bricks) {
    const behaviour = behaviourOf(registry, brick.brick);
    if (behaviour === undefined) continue;
    if (behaviour.inert?.(look, player, brickView(place, prop, brick)) === true) continue;
    const refusal =
      exhaustedActionRefusal(look, player, brick.brick) ??
      behaviour.refuse(look, player, brickView(place, prop, brick));
    const withTool = wantsTool(brick, tool);
    const found = { brick, behaviour, refusal, tool: withTool };
    if (refusal !== null) fallback ??= found;
    else if (withTool) return found;
    else usable ??= found;
  }
  return usable ?? fallback;
}

function wrap(angle: number): number {
  let a = angle % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Un mur entre le personnage et le point visé ? (les meubles ne cachent pas une cible) */
function behindWall(b: Blockers, fromX: number, fromY: number, x: number, y: number): boolean {
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    if (isWallCell(b, Math.floor(fromX + (x - fromX) * t), Math.floor(fromY + (y - fromY) * t)))
      return true;
  }
  return false;
}

/** Couché, on ne vise que son lit, et seulement pour son réveil (brique `alarm`). */
function lyingAim(look: Look, player: PlayerIndex, place: ReadPlace, bed: string): Aim | null {
  const placeContent = look.content.places[look.world.common.place];
  const prop = placeContent === undefined ? null : findProp(placeContent, place, bed);
  if (prop === null) return null;
  for (const brick of look.content.props[prop.type]?.bricks ?? []) {
    if (brick.brick !== 'alarm') continue;
    const view = { ...brickView(place, prop, brick), params: brick };
    if (alarmBehaviour.inert?.(look, player, view) === true) return null;
    const verb = alarmBehaviour.verbOf?.(look, player, view) ?? brick.verb;
    const second = sleepVerb(look, brick);
    return {
      kind: 'prop',
      id: prop.id,
      action: 'alarm',
      verb,
      ...(second === null ? {} : { second }),
      ...(alarmIsSet(look) ? { byConfirm: true as const } : {}),
      refusal: null,
      x: prop.x,
      y: prop.y,
    };
  }
  return null;
}

/**
 * Le seuil, au mur, de la porte que montre ce meuble nommé par la carte (la bouche d'un tunnel); `null`
 * pour une porte posée d'office. Debout sur un tel meuble, on ne le vise que tourné vers la sortie:
 * sinon qui vient d'entrer se verrait proposer de ressortir.
 */
function namedDoorSill(place: PlaceContent, object: string): Sill | null {
  const found = doorOfObject(place, object);
  if (found === null || object === sillObjectId(found.id)) return null;
  const sill = sillsOf(place)[found.id];
  return sill?.kind === 'wall' ? sill : null;
}

/** Le point du seuil le plus proche de (x, y), sur la largeur du passage. */
function alongSill(sill: Sill, x: number, y: number): { readonly x: number; readonly y: number } {
  const across = (x - sill.x) * -sill.ny + (y - sill.y) * sill.nx;
  const t = Math.max(-sill.halfWidth, Math.min(sill.halfWidth, across));
  return { x: sill.x - sill.ny * t, y: sill.y + sill.nx * t };
}

/** Actions devant lesquelles passe après coup ce que le joueur a posé lui-même. */
const LEAVES: ReadonlySet<ActionId> = new Set(['passage', 'travel', 'vehicle', 'tram', 'sleep']);

/** Ce que propose une cible, une fois examinée. */
interface Picked {
  readonly action: ActionId;
  readonly verb: string;
  readonly key?: string;
  readonly refusal: string | null;
  readonly tool: boolean;
}

/** La meilleure cible d'une famille, et son rang. */
interface Best {
  aim: Aim | null;
  rank: number;
}

/**
 * La cible de la touche d'action de ce joueur, `null` s'il n'y en a pas. `only`: ne juge que cet
 * objet, comme s'il était seul (l'appui de l'invité nomme ce que montrait son écran); `near`:
 * dit alors à quelle distance il est.
 */
export function aimOf(
  look: Look,
  player: PlayerIndex,
  registry: BrickRegistry = BRICK_BEHAVIOURS,
  only?: string,
  near?: Near,
): Aim | null {
  const { content, world } = look;
  const { phase, travel } = world.common;
  if (phase !== 'day' && phase !== 'boarding') return null;
  const actor = world.players[player];
  if (actor.gesture !== null || actor.talk !== null) return null;
  // À bord, seul ce qui fait voyager reste une cible: le poteau du quai, pour redescendre.
  const boarded = travel?.boarded[player] === true;
  const placeContent = content.places[world.common.place];
  const place = world.places[world.common.place];
  const blockers = currentBlockers(content, world);
  if (placeContent === undefined || place === undefined || blockers === null) return null;
  const posture = postureOf(place, player);
  if (posture?.kind === 'sleep') return lyingAim(look, player, place, posture.object);
  if (posture !== null || isAboard(place, player)) return null;

  // En service, seuls les meubles de son poste se visent.
  const serving = serviceAim(look, player, only, near);
  if (serving !== undefined) return serving;
  // Installé à un pupitre d'archives: c'est son écran qui lit les touches.
  if (seatOf(look, player) !== null) return null;

  if (near !== undefined) near.distance = Number.POSITIVE_INFINITY;
  const { x: px, y: py, facing } = actor.body;
  const reach = content.settings.reach.action;
  const halfAngle = (content.settings.reach.aimHalfAngleDeg * Math.PI) / 180;
  const lookDeg =
    content.settings.reach.aimLookHalfAngleDeg ?? content.settings.reach.aimHalfAngleDeg;
  const lookHalfAngle = (lookDeg * Math.PI) / 180;
  /** Le meilleur passage ouvert et le meilleur du reste, à part: l'ordre d'examen ne décide pas. */
  const passage: Best = { aim: null, rank: Number.POSITIVE_INFINITY };
  const other: Best = { aim: null, rank: Number.POSITIVE_INFINITY };
  /** Ce que ce joueur a posé lui-même: à part, ce qui l'emmène, dans le regard, passe devant. */
  const own: Best = { aim: null, rank: Number.POSITIVE_INFINITY };
  let leaveAhead = false;
  /** Un objet au sol dans le regard se ramasse: aucune porte ouverte ne passe devant. */
  let groundAhead = false;
  const chosen = (): Aim | null => {
    const rest = !leaveAhead && own.rank < other.rank ? own : other;
    return passage.aim === null || (groundAhead && rest.aim !== null) || rest.rank < passage.rank
      ? rest.aim
      : passage.aim;
  };

  const consider = (
    kind: AimKind,
    id: string,
    x: number,
    y: number,
    pick: () => Picked | null,
    mine = false,
  ): void => {
    if (only !== undefined && id !== only) return;
    const distance = Math.hypot(x - px, y - py);
    if (near !== undefined) near.distance = Math.min(near.distance ?? distance, distance);
    if (distance > reach) return;
    const angle = distance < 1e-6 ? 0 : Math.abs(wrap(Math.atan2(y - py, x - px) - facing));
    if (angle > halfAngle || behindWall(blockers, px, py, x, y)) return;
    const picked = pick();
    if (picked === null) return;
    const tier = picked.tool && picked.refusal === null ? 0 : picked.refusal === null ? 1 : 2;
    // Hors du regard: après tout ce qui est dans le regard, même plus loin (écart et distance < 2).
    const unseen = angle > lookHalfAngle ? 2 : 0;
    const rank =
      tier * 10 + unseen + angle / halfAngle + (CORE_TUNING.aimDistanceWeight * distance) / reach;
    const open = picked.action === 'passage' && tier === 1;
    if (kind === 'ground' && !mine && tier === 1 && unseen === 0) groundAhead = true;
    if (LEAVES.has(picked.action) && tier === 1 && unseen === 0) leaveAhead = true;
    const best = open ? passage : mine ? own : other;
    if (rank >= best.rank) return;
    best.rank = rank;
    best.aim = {
      kind,
      id,
      action: picked.action,
      verb: picked.verb,
      ...(picked.key === undefined ? {} : { key: picked.key }),
      refusal: picked.refusal,
      x,
      y,
    };
  };

  const trams = tram.now();
  const considerProp = (prop: PropInstance): void => {
    const def = content.props[prop.type];
    if (def === undefined) return;
    const board = trams !== null && trams.boardStop(look, prop.id) !== null;
    if (def.bricks.length === 0 && !board) return;
    // Parti avec sa ressource (ronces arrachées): plus dessiné, plus visé.
    if (harvestedAway(content, def, place, prop.id, world.common.day)) return;
    // Point de l'emprise le plus proche du personnage: un banc large se vise par n'importe quel bout.
    const size = footprintOf(def, prop.rotation);
    const x = Math.max(prop.x - size.w / 2, Math.min(px, prop.x + size.w / 2));
    const y = Math.max(prop.y - size.h / 2, Math.min(py, prop.y + size.h / 2));
    const sill = x === px && y === py ? namedDoorSill(placeContent, prop.id) : null;
    const at = sill === null ? { x, y } : alongSill(sill, px, py);
    consider('prop', prop.id, at.x, at.y, () => {
      if (board && !boarded)
        return { action: 'tram', verb: trams.TRAM_VERBS.read, refusal: null, tool: false };
      const found = chooseBrick(look, player, place, prop, def, registry);
      if (found === null) return null;
      const { brick, behaviour, refusal, tool } = found;
      if (boarded && brick.brick !== 'travel') return null;
      const view = brickView(place, prop, brick);
      const verb =
        behaviour.verbOf?.(look, player, view) ?? ('verb' in brick ? brick.verb : behaviour.verb);
      const key = behaviour.keyOf?.(look, player, view);
      return { action: brick.brick, verb, ...(key === undefined ? {} : { key }), refusal, tool };
    });
  };
  // Avant les briques du même meuble: une table nommée par un dossier ouvert est un pupitre.
  if (!boarded)
    eachArchiveDesk(look, player, (id, x, y, offer) => {
      consider('prop', id, x, y, () => ({ action: 'archive', ...offer(), tool: false }));
    });
  for (const object of placeContent.map.objects)
    if (!isPosed(object) && isObjectPresent(look, object)) considerProp(object);
  for (const placed of place.placed) considerProp(placed);

  if (boarded) return chosen();
  eachVehicleAim(look, placeContent, px, py, (id, x, y, offer) => {
    consider('vehicle', id, x, y, () => {
      const offered = offer();
      return offered === null ? null : { action: 'vehicle', ...offered, tool: false };
    });
  });
  trams?.eachRameAim(look, placeContent, player, (id, x, y, offer) => {
    consider('vehicle', id, x, y, () => ({ action: 'tram', ...offer(), tool: false }));
  });
  const { pickup, talk } = ENTITY_BEHAVIOURS;
  for (const item of place.ground) {
    const id = groundAimId(item.id);
    consider(
      'ground',
      id,
      item.x,
      item.y,
      () => ({
        action: 'pickup',
        verb: pickup.verb,
        refusal: exhaustedActionRefusal(look, player, 'pickup') ?? pickup.refuse(look, player, id),
        tool: false,
      }),
      item.by === player,
    );
  }
  for (const id in place.villagers) {
    const body = place.villagers[id]?.body;
    if (body === undefined) continue;
    consider('villager', id, body.x, body.y, () => ({
      action: 'talk',
      verb: talk.verb,
      refusal: exhaustedActionRefusal(look, player, 'talk') ?? talk.refuse(look, player, id),
      tool: false,
    }));
  }
  return chosen();
}
