/**
 * La ville qui défile pendant un tronçon, en pur calcul: sa longueur, le mouvement de la rame, et
 * quel décor est où. Une seule source pour la scène du voyage (`rendu/tramway/voyage-sequence.ts`)
 * et pour les paroles (`paroles.ts`): on n'annonce que ce qui est à l'image. La ville est une suite
 * de morceaux; les deux arrêts occupent les bouts, au décor de leur quartier.
 */
import type { Scenery } from '../../donnees/schemas/tramway';
import { TRAMWAY } from './reglages';

export type RideWay = typeof TRAMWAY.ride;

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function smooth(value: number): number {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
}

/** Durée d'une rampe (s): celle voulue, bornée à une part d'un tronçon très court. */
function ramp(wanted: number, seconds: number, way: RideWay): number {
  return Math.min(wanted, seconds * way.maxRampShare);
}

/** Longueur du tronçon (m): la croisière visée, arrondie au pas qui raccorde deux tronçons. */
export function legDistance(seconds: number, way: RideWay = TRAMWAY.ride): number {
  const start = ramp(way.startSeconds, seconds, way);
  const brake = ramp(way.brakeSeconds, seconds, way);
  const wanted = way.cruise * (seconds - (start + brake) / 2);
  return Math.max(2, Math.round(wanted / way.distanceStep)) * way.distanceStep;
}

/** Surface sous une rampe douce de durée 1, de 0 à `u`: la distance d'un démarrage. */
function rampArea(u: number): number {
  return u * u * u - (u * u * u * u) / 2;
}

/** Mouvement à un instant: distance parcourue (m) et vitesse (m/s). */
export interface RideMotion {
  distance: number;
  speed: number;
}

/** Démarrage doux, croisière, freinage doux: position et vitesse à `progress`, sans allocation. */
export function rideMotion(
  progress: number,
  seconds: number,
  out: RideMotion,
  way: RideWay = TRAMWAY.ride,
): RideMotion {
  const total = Math.max(1, seconds);
  const length = legDistance(total, way);
  const start = ramp(way.startSeconds, total, way);
  const brake = ramp(way.brakeSeconds, total, way);
  const top = length / (total - (start + brake) / 2);
  const t = clamp01(progress) * total;
  const left = total - t;
  if (t < start) {
    out.distance = top * start * rampArea(t / start);
    out.speed = top * smooth(t / start);
  } else if (left < brake) {
    out.distance = length - top * brake * rampArea(left / brake);
    out.speed = top * smooth(left / brake);
  } else {
    out.distance = top * (t - start / 2);
    out.speed = top;
  }
  return out;
}

/** Ce qu'il faut savoir d'un tronçon: sa durée (s), ses décors, et ceux des deux arrêts. */
export interface Stretch {
  readonly seconds: number;
  readonly scenery: readonly Scenery[];
  /** Décor de l'arrêt quitté, puis de l'arrêt atteint; absent: une rue. */
  readonly ends?: readonly [Scenery, Scenery];
}

const STREET: readonly [Scenery, Scenery] = ['rue', 'rue'];

/** Le décor de chaque morceau, de l'arrêt quitté (rang 0) à l'arrêt atteint (dernier rang). */
export function sceneryRow(leg: Stretch, way: RideWay = TRAMWAY.ride): readonly Scenery[] {
  const last = Math.round(legDistance(leg.seconds, way) / way.chunk);
  const [from, to] = leg.ends ?? STREET;
  const scenery = leg.scenery.length === 0 ? (['rue'] as const) : leg.scenery;
  // Entre les deux zones d'arrêt (un morceau et demi chacune), les décors se partagent la route.
  const free = Math.max(1, last - 3);
  return Array.from({ length: last + 1 }, (_, i) => {
    if (i <= 1) return from;
    if (i >= last - 1) return to;
    const rank = Math.min(scenery.length - 1, Math.floor(((i - 2) * scenery.length) / free));
    return scenery[rank] ?? 'rue';
  });
}

const motion: RideMotion = { distance: 0, speed: 0 };

/** Ce décor est-il à l'image à cet instant du tronçon, sur `glimpse` mètres au moins ? */
export function sceneryShows(
  leg: Stretch,
  name: Scenery,
  progress: number,
  way: RideWay = TRAMWAY.ride,
): boolean {
  const row = sceneryRow(leg, way);
  const at = rideMotion(progress, leg.seconds, motion, way).distance;
  const [west, east] = [at - way.halfView, at + way.halfView];
  let seen = 0;
  // Les abords des deux arrêts se poursuivent hors du tronçon.
  for (let i = -2; i <= row.length + 1; i++) {
    if ((row[Math.min(row.length - 1, Math.max(0, i))] ?? 'rue') !== name) continue;
    const center = i * way.chunk;
    const from = Math.max(west, center - way.chunk / 2);
    seen += Math.max(0, Math.min(east, center + way.chunk / 2) - from);
  }
  return seen >= way.glimpse;
}

/** Le morceau du milieu de la première traversée d'un décor: celui qui porte son détail à voir. */
export function middleOf(row: readonly Scenery[], name: Scenery): number | null {
  // Les zones d'arrêt (deux morceaux à chaque bout) n'en portent pas.
  const inTown = row.map((one, i) => one === name && i > 1 && i < row.length - 2);
  const first = inTown.indexOf(true);
  if (first < 0) return null;
  const after = inTown.indexOf(false, first);
  return Math.floor((first + (after < 0 ? inTown.length : after) - 1) / 2);
}

/** Quand un voyageur montre le détail de ce décor: de `from` à `to` (parts du tronçon). */
export function sightWindow(
  leg: Stretch,
  name: Scenery,
  way: RideWay & { readonly pointAt: number } = TRAMWAY.ride,
): { readonly from: number; readonly to: number } | null {
  const middle = middleOf(sceneryRow(leg, way), name);
  if (middle === null) return null;
  const at = middle * way.chunk;
  let [from, to] = [1, 0];
  for (let p = 0; p <= 1; p += 0.005) {
    if (Math.abs(rideMotion(p, leg.seconds, motion, way).distance - at) > way.pointAt) continue;
    from = Math.min(from, p);
    to = Math.max(to, p);
  }
  return to > from ? { from, to } : null;
}
