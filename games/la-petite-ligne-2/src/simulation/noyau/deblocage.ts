/**
 * Personnages coincés (retour R01 de l'ancien jeu: pris sous un meuble posé). Trois garde-fous,
 * tous chez l'hôte: un personnage pris dans un obstacle qui pousse sans avancer est dégagé seul
 * (`deplacement.ts`); l'intention `unstick` replace le joueur sur la case la plus proche d'où l'on
 * rejoint le quai d'arrivée; au chargement et à l'arrivée d'un train, qui est pris est dégagé.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { WorldState } from '../../etat/monde';
import {
  bodyCollides,
  isBlockedCell,
  nearestFreeCell,
  reachableCells,
  type Blockers,
  type Vec2,
} from './grille';
import { closedDoorSet } from '../lieux/chemins';
import { interiorAt } from '../lieux/portes';
import { tram } from '../tramway/porte';
import { currentBlockers } from './obstacles';

const anchor: Vec2 = { x: 0, y: 0 };

/**
 * Les portes d'une carte (`map.doors`), qui relient les pièces d'un lieu sur la même grille, et les
 * quais que relie le tramway (`tramway/liaisons.ts`), sous la même forme.
 */
export type Doors = Readonly<
  Record<string, { readonly x: number; readonly y: number; readonly to: string }>
>;

const AROUND = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * Cases d'où l'on rejoint le point d'arrivée du lieu (le quai): de là, tout se joue. Une porte
 * atteinte relie la pièce de sa jumelle si l'on peut en RESSORTIR: qui est entré dans une maison
 * fermée à clé depuis n'y est pas coincé, il y reparaît donc à la reprise. `shut`: portes qui ne
 * s'ouvrent pas à qui se tient devant elles (la courette du tunnel, verrou tiré). Un quartier que
 * seul le tramway relie suit la même règle, de quai à quai, sans verrou.
 */
function connected(
  b: Blockers,
  arrivalX: number,
  arrivalY: number,
  doors?: Doors,
  shut?: ReadonlySet<string>,
): Set<number> {
  const blocked = isBlockedCell(b, Math.floor(arrivalX), Math.floor(arrivalY));
  if (blocked && !nearestFreeCell(b, arrivalX, arrivalY, anchor)) return new Set();
  const seen = blocked
    ? reachableCells(b, anchor.x, anchor.y)
    : reachableCells(b, arrivalX, arrivalY);
  if (doors === undefined) return seen;
  const pending = new Set(Object.keys(doors));
  for (let grew = true; grew;) {
    grew = false;
    for (const id of pending) {
      const door = doors[id];
      const twin = door === undefined ? undefined : doors[door.to];
      if (door === undefined || twin === undefined || shut?.has(door.to) === true) continue;
      const dx = Math.floor(door.x);
      const dy = Math.floor(door.y);
      if (!AROUND.some(([ox, oy]) => seen.has((dy + oy) * b.width + dx + ox))) continue;
      pending.delete(id);
      // La pièce de la jumelle: sa case, ou celles qui la touchent si la porte l'occupe.
      for (const [ox, oy] of AROUND) {
        const tx = Math.floor(twin.x) + ox;
        const ty = Math.floor(twin.y) + oy;
        if (isBlockedCell(b, tx, ty) || seen.has(ty * b.width + tx)) continue;
        for (const cell of reachableCells(b, tx, ty)) seen.add(cell);
        grew = true;
      }
    }
  }
  return seen;
}

/** Pris: dans un obstacle, ou sur une case d'où l'on ne rejoint pas le quai. */
export function isStuck(
  b: Blockers,
  x: number,
  y: number,
  radius: number,
  arrivalX: number,
  arrivalY: number,
  doors?: Doors,
  shut?: ReadonlySet<string>,
): boolean {
  if (bodyCollides(b, x, y, radius)) return true;
  return !connected(b, arrivalX, arrivalY, doors, shut).has(
    Math.floor(y) * b.width + Math.floor(x),
  );
}

/**
 * Où dégager un corps: le centre de la case reliée au quai la plus proche de lui (à distance
 * égale, la première dans l'ordre des cases). Faux si le lieu n'a aucune case libre.
 */
export function unstickSpot(
  b: Blockers,
  x: number,
  y: number,
  arrivalX: number,
  arrivalY: number,
  out: Vec2,
  doors?: Doors,
  shut?: ReadonlySet<string>,
): boolean {
  let best = Number.POSITIVE_INFINITY;
  let bestIndex = Number.POSITIVE_INFINITY;
  for (const i of connected(b, arrivalX, arrivalY, doors, shut)) {
    const cx = i % b.width;
    const cy = (i - cx) / b.width;
    const d = (cx + 0.5 - x) ** 2 + (cy + 0.5 - y) ** 2;
    if (d < best - 1e-9 || (Math.abs(d - best) <= 1e-9 && i < bestIndex)) {
      best = d;
      bestIndex = i;
      out.x = cx + 0.5;
      out.y = cy + 0.5;
    }
  }
  return best !== Number.POSITIVE_INFINITY;
}

const spot: Vec2 = { x: 0, y: 0 };

/** Ce qui relie deux morceaux du lieu: ses portes, et les quais d'un tramway. */
function waysOf(content: Content, place: PlaceContent): Doors | undefined {
  return tram.now()?.doorsAndTrams(content, place.def.id) ?? place.map.doors;
}

/**
 * Pris dans la roche au-dessus d'une galerie (`above` de la pièce): `spot` devient la case de la
 * pièce sous lui, aux mêmes proportions. Faux si aucune galerie, ou si l'on n'en sort pas à pied.
 */
function roomBelow(
  place: PlaceContent,
  at: Readonly<Vec2>,
  b: Blockers,
  arrival: Readonly<Vec2>,
  doors: Doors | undefined,
  shut: ReadonlySet<string>,
): boolean {
  for (const { id, above: r, at: corner, width, height } of place.interiors) {
    if (r === undefined || at.x < r.x || at.y < r.y || at.x >= r.x + r.w || at.y >= r.y + r.h)
      continue;
    const x = corner.x + ((at.x - r.x) / r.w) * width;
    const y = corner.y + ((at.y - r.y) / r.h) * height;
    return (
      unstickSpot(b, x, y, arrival.x, arrival.y, spot, doors, shut) &&
      interiorAt(place, spot.x, spot.y) === id
    );
  }
  return false;
}

/**
 * À la reprise: ce qui était posé au sol là où une galerie a remplacé le dehors (`above`) la suit,
 * par la même règle que les joueurs; dans la roche, personne ne pourrait plus le ramasser.
 */
export function freeGround(content: Content, world: WorldState): void {
  const place = content.places[world.common.place];
  const arrival = place?.map.points[place.def.station.arrival];
  const ground = world.places[world.common.place]?.ground ?? [];
  if (place === undefined || arrival === undefined || ground.length === 0) return;
  if (!place.interiors.some((room) => room.above !== undefined)) return;
  const b = currentBlockers(content, world);
  if (b === null) return;
  const doors = waysOf(content, place);
  const shut = closedDoorSet({ content, world }, place, '');
  const { radius } = content.settings.movement;
  for (const item of ground) {
    if (!isStuck(b, item.x, item.y, radius, arrival.x, arrival.y, doors, shut)) continue;
    if (!roomBelow(place, item, b, arrival, doors, shut)) continue;
    item.x = spot.x;
    item.y = spot.y;
  }
}

/** Dégage ce joueur s'il est pris. Renvoie vrai s'il a été replacé. */
export function freePlayer(content: Content, world: WorldState, player: PlayerIndex): boolean {
  const place = content.places[world.common.place];
  const arrival = place?.map.points[place.def.station.arrival];
  const b = currentBlockers(content, world);
  if (place === undefined || b === null || arrival === undefined) return false;
  const body = world.players[player].body;
  const radius = content.settings.movement.radius;
  const doors = waysOf(content, place);
  const shut = closedDoorSet({ content, world }, place, '');
  if (!isStuck(b, body.x, body.y, radius, arrival.x, arrival.y, doors, shut)) return false;
  if (!roomBelow(place, body, b, arrival, doors, shut))
    if (!unstickSpot(b, body.x, body.y, arrival.x, arrival.y, spot, doors, shut)) return false;
  body.x = spot.x;
  body.y = spot.y;
  body.speed = 0;
  return true;
}

/**
 * Pose ce joueur à la première de ces places où il tient et d'où il rejoint le quai d'arrivée. Faux
 * si aucune ne convient.
 */
export function movePlayerTo(
  content: Content,
  world: WorldState,
  player: PlayerIndex,
  spots: readonly Vec2[],
): boolean {
  if (spots.length === 0) return false;
  const place = content.places[world.common.place];
  const arrival = place?.map.points[place.def.station.arrival];
  const b = currentBlockers(content, world);
  if (b === null || place === undefined || arrival === undefined) return false;
  const radius = content.settings.movement.radius;
  const doors = waysOf(content, place);
  const shut = closedDoorSet({ content, world }, place, '');
  const reached = connected(b, arrival.x, arrival.y, doors, shut);
  const found = spots.find(
    ({ x, y }) =>
      !bodyCollides(b, x, y, radius) && reached.has(Math.floor(y) * b.width + Math.floor(x)),
  );
  if (found === undefined) return false;
  const { body } = world.players[player];
  body.x = found.x;
  body.y = found.y;
  body.speed = 0;
  return true;
}
