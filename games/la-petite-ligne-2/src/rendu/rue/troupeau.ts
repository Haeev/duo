/**
 * Mouvement d'un groupe d'oiseaux nourri (brique `feed`, événement `fed`): ils arrivent en vol de
 * loin, se posent autour des miettes, picorent en flânant, puis s'envolent. Fonction pure de l'âge
 * du groupe et d'une graine tirée de l'événement: l'hôte et l'invité voient le même vol, sans rien
 * transmettre. Sans Three.js, testée dans Node (`tests/briques-rue.test.ts`).
 *
 * Repère de la carte: (x, y) au sol, `lift` en hauteur au-dessus du sol, `yaw` l'angle du regard
 * dans le plan de la carte (0: vers +x, comme `body.facing`).
 */
import type { FlockLook } from './reglages';

export interface BirdPose {
  x: number;
  y: number;
  lift: number;
  yaw: number;
  /** Bascule du corps vers l'avant (rad): le coup de bec. */
  pitch: number;
  /** Ailes: -1 basses, 1 hautes; 0 au sol (repliées). */
  flap: number;
  flying: boolean;
  /** Échelle d'apparition (0 à 1): grandit au loin à l'arrivée, rapetisse au loin au départ. */
  scale: number;
  visible: boolean;
}

export interface FlockPoint {
  readonly x: number;
  readonly y: number;
}

/** Oiseaux du groupe: plus nombreux quand les deux joueurs ont nourri ensemble. */
export function flockCount(look: FlockLook, together: boolean): number {
  return together ? look.countTogether : look.count;
}

/** Nombre pseudo-aléatoire stable dans [0, 1) pour (graine, oiseau, tirage). */
export function birdRandom(seed: number, bird: number, draw: number): number {
  let h = (seed ^ Math.imul(bird + 1, 0x9e3779b1) ^ Math.imul(draw + 1, 0x85ebca77)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (t: number): number => Math.min(1, Math.max(0, t));
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** Les temps d'un oiseau: départ du vol d'arrivée, posé, envol, disparu (s depuis le geste). */
function timeline(
  look: FlockLook,
  seed: number,
  i: number,
): { start: number; land: number; leave: number; gone: number } {
  const start = birdRandom(seed, i, 0) * look.arrive.stagger;
  const land = start + lerp(look.arrive.seconds[0], look.arrive.seconds[1], birdRandom(seed, i, 1));
  const leave = land + lerp(look.stay[0], look.stay[1], birdRandom(seed, i, 2));
  return { start, land, leave, gone: leave + look.leave.seconds };
}

/** Durée de vie du groupe (s): le dernier oiseau est hors de vue. */
export function flockSeconds(look: FlockLook, seed: number, count: number): number {
  let end = 0;
  for (let i = 0; i < count; i++) end = Math.max(end, timeline(look, seed, i).gone);
  return end;
}

/** Où un oiseau ne se pose pas: dans les pieds des joueurs, sur le meuble solide visé. */
export interface FlockGround {
  /** Les joueurs affichés (aucun oiseau à moins de `clear` m). */
  readonly feet: readonly FlockPoint[];
  /** Emprise du meuble solide visé (m, repère de la carte), `null` s'il ne gêne pas. */
  readonly box: {
    readonly minX: number;
    readonly minY: number;
    readonly maxX: number;
    readonly maxY: number;
  } | null;
}

/** Marge gardée au bord du meuble solide (m): le corps de l'oiseau. */
const BOX_MARGIN = 0.25;

/**
 * Place de l'oiseau `i` posé: une spirale de tournesol dans le disque `spread`, tournée par la
 * graine. Deux voisins y sont toujours à `gap` m au moins (réglage vérifié par le test). Aucun ne
 * se pose sur le meuble visé ni dans les pieds d'un joueur: la place est repoussée au bord.
 */
export function landingSpot(
  look: FlockLook,
  seed: number,
  i: number,
  count: number,
  origin: FlockPoint,
  ground: FlockGround,
  out: { x: number; y: number },
): { x: number; y: number } {
  const turn = birdRandom(seed, 0, 9) * Math.PI * 2;
  const r = look.spread * Math.sqrt((i + 0.5) / Math.max(1, count));
  const a = turn + i * GOLDEN;
  out.x = origin.x + Math.cos(a) * r;
  out.y = origin.y + Math.sin(a) * r;
  const box = ground.box;
  if (box !== null) {
    const x0 = box.minX - BOX_MARGIN;
    const x1 = box.maxX + BOX_MARGIN;
    const y0 = box.minY - BOX_MARGIN;
    const y1 = box.maxY + BOX_MARGIN;
    if (out.x > x0 && out.x < x1 && out.y > y0 && out.y < y1) {
      // Vers le bord le plus proche.
      const left = out.x - x0;
      const right = x1 - out.x;
      const top = out.y - y0;
      const bottom = y1 - out.y;
      const least = Math.min(left, right, top, bottom);
      if (least === left) out.x = x0;
      else if (least === right) out.x = x1;
      else if (least === top) out.y = y0;
      else out.y = y1;
    }
  }
  for (const foot of ground.feet) {
    const dx = out.x - foot.x;
    const dy = out.y - foot.y;
    const d = Math.hypot(dx, dy);
    if (d >= look.clear) continue;
    // Repoussée à l'écart, dans le prolongement de la place (ou vers les miettes, pile dessus).
    let ux = d > 1e-6 ? dx : origin.x - foot.x;
    let uy = d > 1e-6 ? dy : origin.y - foot.y;
    const u = Math.hypot(ux, uy);
    ux = u > 1e-6 ? ux / u : 1;
    uy = u > 1e-6 ? uy / u : 0;
    out.x = foot.x + ux * look.clear;
    out.y = foot.y + uy * look.clear;
  }
  return out;
}

const spot = { x: 0, y: 0 };

/** Pose de l'oiseau `i` à `age` s après le geste. `out` est réutilisé: aucune allocation. */
export function birdAt(
  look: FlockLook,
  seed: number,
  i: number,
  count: number,
  age: number,
  origin: FlockPoint,
  ground: FlockGround,
  out: BirdPose,
): BirdPose {
  const t = timeline(look, seed, i);
  landingSpot(look, seed, i, count, origin, ground, spot);
  const phase = birdRandom(seed, i, 3) * Math.PI * 2;
  out.pitch = 0;
  out.scale = 1;
  out.visible = age >= t.start && age < t.gone;
  if (!out.visible) {
    out.flying = false;
    out.flap = 0;
    out.x = spot.x;
    out.y = spot.y;
    out.lift = 0;
    out.yaw = 0;
    out.scale = 0;
    return out;
  }
  // D'où il vient: du côté de sa place, un peu de biais, loin et haut.
  const away = Math.atan2(spot.y - origin.y, spot.x - origin.x) + (birdRandom(seed, i, 4) - 0.5);
  if (age < t.land) {
    const u = (age - t.start) / (t.land - t.start);
    const from = lerp(look.arrive.from[0], look.arrive.from[1], birdRandom(seed, i, 5));
    const height = lerp(look.arrive.height[0], look.arrive.height[1], birdRandom(seed, i, 6));
    const sx = origin.x + Math.cos(away) * from;
    const sy = origin.y + Math.sin(away) * from;
    // Plané qui ralentit à l'approche, puis l'arrondi juste avant de toucher le sol.
    const e = 1 - (1 - u) ** 3;
    out.x = lerp(sx, spot.x, e);
    out.y = lerp(sy, spot.y, e);
    out.lift = height * (1 - u) ** 2;
    out.yaw = Math.atan2(spot.y - sy, spot.x - sx);
    out.pitch = -0.35 * u;
    out.flying = true;
    out.flap = Math.sin(age * look.flap * Math.PI * 2 + phase);
    out.scale = clamp01((age - t.start) / look.pop);
    return out;
  }
  if (age < t.leave) {
    const g = age - t.land;
    // Petits pas autour de sa place, tête vers les miettes, et des coups de bec par salves.
    const wander = look.shuffle * Math.sin(g * 0.45 + phase);
    out.x = spot.x + Math.cos(phase + g * 0.3) * wander;
    out.y = spot.y + Math.sin(phase + g * 0.3) * wander;
    out.lift = 0;
    out.yaw = away + Math.PI + 0.7 * Math.sin(g * 0.6 + phase);
    const burst = Math.sin(g * 0.8 + phase) > -0.4 ? 1 : 0;
    const peck = Math.max(0, Math.sin((g / look.peck.period) * Math.PI * 2 + phase)) ** 3;
    out.pitch = look.peck.tilt * peck * burst;
    out.flying = false;
    out.flap = 0;
    return out;
  }
  // Envol: il repart à l'opposé des miettes en montant, de plus en plus vite.
  const u = (age - t.leave) / look.leave.seconds;
  const e = u * u;
  out.x = spot.x + Math.cos(away) * look.leave.distance * e;
  out.y = spot.y + Math.sin(away) * look.leave.distance * e;
  out.lift = look.leave.height * e;
  out.yaw = away;
  out.pitch = -0.3;
  out.flying = true;
  out.flap = Math.sin(age * look.flap * Math.PI * 2 + phase);
  out.scale = clamp01((t.gone - age) / look.pop);
  return out;
}
