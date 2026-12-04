/**
 * Le modèle d'une boule (conception, paragraphe 6): déterministe, sans moteur physique, en
 * double précision et avec les seules opérations + - x / et racine carrée. Le cosinus et le sinus
 * de l'angle visé viennent d'une table (une valeur par dixième de degré), calculée une fois par
 * une série entière: aucune fonction trigonométrique de la machine, donc le même résultat chez
 * l'hôte, chez l'invité et dans Node. L'hôte calcule, son résultat fait foi; l'invité calcule le
 * même pour l'affichage (boule qui roule, trace du guetteur).
 *
 * Repère de la planche: `u` le long de la piste (0 à la ligne de lancer), `v` à droite du lanceur.
 */
import type { CafeGameDef } from '../../donnees/schemas/jeu-de-cafe';
import { SKITTLES } from './reglages';

/** Le lancer tel qu'il voyage: entiers seulement (dixièmes de degré, crans d'effet, millièmes). */
export interface SkittlesThrow {
  readonly aimTenths: number;
  readonly spin: number;
  readonly forceMilli: number;
}

/** Comment finit une boule. `out`: sortie de la planche après avoir touché (les quilles restent). */
export type RollOutcome = 'stopped' | 'soft' | 'butt' | 'gutter' | 'jump' | 'out';

/** Ce que le modèle tire d'une fiche de jeu, une fois. */
export interface LaneModel {
  readonly length: number;
  readonly halfWidth: number;
  readonly joint: number;
  readonly friction: number;
  readonly dt: number;
  readonly maxSteps: number;
  readonly slopeStep: number;
  readonly ballRadius: number;
  readonly speedMin: number;
  readonly speedSpan: number;
  readonly jumpAboveMilli: number;
  readonly aimMaxTenths: number;
  readonly stopSpeed: number;
  readonly hitNormalLoss: number;
  readonly hitKeep: number;
  readonly spinLevels: number;
  readonly spinGain: number;
  readonly spinRef: number;
  readonly spinFloor: number;
  readonly pinRadius: number;
  readonly fallEnergy: number;
  readonly chainKeep: number;
  readonly reach: number;
  readonly coneMinDeg: number;
  readonly coneGainDeg: number;
  readonly coneRef: number;
  readonly pinU: Float64Array;
  readonly pinV: Float64Array;
  /** Index de la quille qui vaut gros touchée en premier, -1: aucune. */
  readonly chief: number;
  /** Cosinus et sinus de l'angle visé, index `aimTenths + aimMaxTenths`. */
  readonly cos: Float64Array;
  readonly sin: Float64Array;
}

/**
 * Résultat d'une boule, dans des tableaux réutilisables (`createRoll`): la trace du guetteur se
 * recalcule à chaque image sans rien allouer.
 */
export interface Roll {
  outcome: RollOutcome;
  /** Bit `i`: la quille d'index `i` est tombée. */
  fallenMask: number;
  /** Bit `i`: la boule a touché la quille `i` (une touchée debout branle). */
  touchedMask: number;
  /** Première quille touchée par la boule (index), -1: aucune. */
  first: number;
  /** Pas joués; la position de la boule après le pas `k` est `path[2k]`, `path[2k+1]` (u, v). */
  steps: number;
  readonly path: Float64Array;
  /** Par quille: pas de sa chute (-1 debout), rang dans la chaîne, direction de chute (u, v). */
  readonly fallStep: Int32Array;
  readonly fallDepth: Int32Array;
  /** Par quille: pas où la boule l'a touchée (-1: jamais). */
  readonly touchStep: Int32Array;
  readonly fallU: Float64Array;
  readonly fallV: Float64Array;
}

const DEG = 3.141592653589793 / 180;

/** Cosinus par sa série entière (|x| < 1,8 rad ici): termes jusqu'à ce qu'ils s'effacent. */
export function seriesCos(x: number): number {
  const x2 = x * x;
  let term = 1;
  let sum = 1;
  for (let k = 1; k < 30; k++) {
    term = (-term * x2) / ((2 * k - 1) * (2 * k));
    sum += term;
  }
  return sum;
}

export function seriesSin(x: number): number {
  const x2 = x * x;
  let term = x;
  let sum = x;
  for (let k = 1; k < 30; k++) {
    term = (-term * x2) / (2 * k * (2 * k + 1));
    sum += term;
  }
  return sum;
}

/** Le modèle d'une fiche de jeu (à garder: il ne change jamais pendant la partie). */
export function laneModel(game: CafeGameDef): LaneModel {
  const aimMaxTenths = Math.round(game.ball.aimMaxDeg * 10);
  const size = aimMaxTenths * 2 + 1;
  const cos = new Float64Array(size);
  const sin = new Float64Array(size);
  for (let i = 0; i < size; i++) {
    const angle = ((i - aimMaxTenths) / 10) * DEG;
    cos[i] = seriesCos(angle);
    sin[i] = seriesSin(angle);
  }
  const layout = game.pins.layout;
  return {
    length: game.lane.length,
    halfWidth: game.lane.halfWidth,
    joint: game.lane.joint ?? game.lane.length * SKITTLES.model.defaultJointShare,
    friction: game.lane.friction,
    dt: game.lane.stepSeconds,
    maxSteps: SKITTLES.model.maxSteps,
    slopeStep: game.slope.stepPerNotch,
    ballRadius: game.ball.radius,
    speedMin: game.ball.speedMin,
    speedSpan: game.ball.speedSpan,
    jumpAboveMilli: Math.round(game.ball.jumpAbove * 1000),
    aimMaxTenths,
    stopSpeed: game.ball.stopSpeed ?? SKITTLES.model.stopSpeed,
    hitNormalLoss: game.ball.hitNormalLoss ?? SKITTLES.model.hitNormalLoss,
    hitKeep: game.ball.hitKeep ?? SKITTLES.model.hitKeep,
    spinLevels: game.spin.levels,
    spinGain: game.spin.gain,
    spinRef: game.spin.ref,
    spinFloor: game.spin.floor,
    pinRadius: game.pins.radius,
    fallEnergy: game.pins.fallEnergy,
    chainKeep: game.pins.chainKeep,
    reach: game.pins.reach,
    coneMinDeg: game.pins.cone.minDeg,
    coneGainDeg: game.pins.cone.gainDeg,
    coneRef: game.pins.cone.energyRef,
    pinU: Float64Array.from(layout.map((pin) => pin.u)),
    pinV: Float64Array.from(layout.map((pin) => pin.v)),
    chief: layout.findIndex((pin) => pin.role === 'chief'),
    cos,
    sin,
  };
}

export function createRoll(model: LaneModel): Roll {
  const pins = model.pinU.length;
  return {
    outcome: 'stopped',
    fallenMask: 0,
    touchedMask: 0,
    first: -1,
    steps: 0,
    path: new Float64Array((model.maxSteps + 1) * 2),
    fallStep: new Int32Array(pins),
    fallDepth: new Int32Array(pins),
    touchStep: new Int32Array(pins),
    fallU: new Float64Array(pins),
    fallV: new Float64Array(pins),
  };
}

/** Bornes d'un lancer reçu: angle, effet et force ramenés au domaine de la fiche. */
export function clampThrow(model: LaneModel, t: SkittlesThrow): SkittlesThrow {
  const bound = (value: number, low: number, high: number): number =>
    Math.max(low, Math.min(high, Math.round(value)));
  return {
    aimTenths: bound(t.aimTenths, -model.aimMaxTenths, model.aimMaxTenths),
    spin: bound(t.spin, -model.spinLevels, model.spinLevels),
    forceMilli: bound(t.forceMilli, 0, 1000),
  };
}

/** Une quille tombe dans (du, dv) avec l'énergie `energy`, et renverse celles de son cône. */
function topple(
  model: LaneModel,
  roll: Roll,
  pin: number,
  du: number,
  dv: number,
  energy: number,
  step: number,
  depth: number,
): void {
  if ((roll.fallenMask & (1 << pin)) !== 0) return;
  roll.fallenMask |= 1 << pin;
  roll.fallStep[pin] = step;
  roll.fallDepth[pin] = depth;
  roll.fallU[pin] = du;
  roll.fallV[pin] = dv;
  const ratio = energy / model.coneRef;
  const half = (model.coneMinDeg + model.coneGainDeg * (ratio < 1 ? ratio : 1)) * DEG;
  const cosHalf = seriesCos(half);
  const pu = model.pinU[pin] ?? 0;
  const pv = model.pinV[pin] ?? 0;
  const count = model.pinU.length;
  // Candidats: debout, à portée, dans le cône; des plus proches aux plus lointaines.
  const order: { d: number; m: number; nu: number; nv: number }[] = [];
  for (let m = 0; m < count; m++) {
    if ((roll.fallenMask & (1 << m)) !== 0) continue;
    const qu = (model.pinU[m] ?? 0) - pu;
    const qv = (model.pinV[m] ?? 0) - pv;
    const d = Math.sqrt(qu * qu + qv * qv);
    if (d > model.reach || d < 1e-9) continue;
    const nu = qu / d;
    const nv = qv / d;
    if (nu * du + nv * dv >= cosHalf) order.push({ d, m, nu, nv });
  }
  order.sort((a, b) => a.d - b.d || a.m - b.m);
  const next = energy * model.chainKeep;
  if (next < model.fallEnergy) return;
  for (const c of order) {
    if ((roll.fallenMask & (1 << c.m)) !== 0) continue;
    let fu = SKITTLES.model.chainHeading * du + SKITTLES.model.chainRadial * c.nu;
    let fv = SKITTLES.model.chainHeading * dv + SKITTLES.model.chainRadial * c.nv;
    const n = Math.sqrt(fu * fu + fv * fv);
    if (n > 1e-9) {
      fu /= n;
      fv /= n;
    }
    topple(model, roll, c.m, fu, fv, next, step, depth + 1);
  }
}

/**
 * Une boule: `slopeNotch` le cran du pli (-3 à +3), `slopeFactor` l'aide de la planche du
 * dimanche (1, ou 0,5). `limitSteps`: ne jouer que ce nombre de pas (trace partielle).
 */
export function rollBall(
  model: LaneModel,
  t: SkittlesThrow,
  slopeNotch: number,
  slopeFactor: number,
  roll: Roll = createRoll(model),
  limitSteps: number = model.maxSteps,
): Roll {
  roll.outcome = 'stopped';
  roll.fallenMask = 0;
  roll.touchedMask = 0;
  roll.first = -1;
  roll.fallStep.fill(-1);
  roll.fallDepth.fill(0);
  roll.touchStep.fill(-1);
  const index = Math.max(0, Math.min(model.cos.length - 1, t.aimTenths + model.aimMaxTenths));
  const speed0 = model.speedMin + model.speedSpan * (t.forceMilli / 1000);
  let vu = speed0 * (model.cos[index] ?? 1);
  let vv = speed0 * (model.sin[index] ?? 0);
  let u = 0;
  let v = 0;
  const slope = slopeNotch * model.slopeStep * slopeFactor;
  const spinPush = model.spinGain * t.spin * model.spinRef;
  const contact = model.ballRadius + model.pinRadius;
  const jumps = t.forceMilli > model.jumpAboveMilli;
  const dt = model.dt;
  const count = model.pinU.length;
  const path = roll.path;
  path[0] = 0;
  path[1] = 0;
  let step = 0;
  const last = Math.min(limitSteps, model.maxSteps);
  for (; step < last; step++) {
    const s = Math.sqrt(vu * vu + vv * vv);
    if (s < model.stopSpeed) break;
    if (u > model.length) {
      roll.outcome = 'butt';
      break;
    }
    const lateral = slope + spinPush / (s > model.spinFloor ? s : model.spinFloor);
    vu += ((-model.friction * vu) / s) * dt;
    vv += ((-model.friction * vv) / s + lateral) * dt;
    u += vu * dt;
    v += vv * dt;
    path[(step + 1) * 2] = u;
    path[(step + 1) * 2 + 1] = v;
    if (jumps && u >= model.joint) {
      roll.outcome = 'jump';
      step += 1;
      break;
    }
    if (v > model.halfWidth || v < -model.halfWidth) {
      roll.outcome = roll.touchedMask === 0 ? 'gutter' : 'out';
      step += 1;
      break;
    }
    for (let k = 0; k < count; k++) {
      if ((roll.touchedMask & (1 << k)) !== 0) continue;
      const du = (model.pinU[k] ?? 0) - u;
      const dv = (model.pinV[k] ?? 0) - v;
      const d = Math.sqrt(du * du + dv * dv);
      if (d >= contact) continue;
      roll.touchedMask |= 1 << k;
      roll.touchStep[k] = step + 1;
      if (roll.first < 0) roll.first = k;
      const nu = d > 1e-9 ? du / d : 0;
      const nv = d > 1e-9 ? dv / d : 0;
      const sp = Math.sqrt(vu * vu + vv * vv);
      const hu = vu / sp;
      const hv = vv / sp;
      const along = nu * hu + nv * hv;
      const energy =
        sp *
        (SKITTLES.model.hitEnergyBase + SKITTLES.model.hitEnergyAlong * (along > 0 ? along : 0));
      if (energy >= model.fallEnergy) {
        let fu = SKITTLES.model.hitRadial * nu + SKITTLES.model.hitHeading * hu;
        let fv = SKITTLES.model.hitRadial * nv + SKITTLES.model.hitHeading * hv;
        const n = Math.sqrt(fu * fu + fv * fv);
        if (n > 1e-9) {
          fu /= n;
          fv /= n;
        }
        topple(model, roll, k, fu, fv, energy, step + 1, 0);
      }
      const dot = vu * nu + vv * nv;
      vu -= model.hitNormalLoss * dot * nu;
      vv -= model.hitNormalLoss * dot * nv;
      vu *= model.hitKeep;
      vv *= model.hitKeep;
    }
  }
  roll.steps = step;
  if (roll.outcome === 'jump' || roll.outcome === 'gutter') {
    roll.fallenMask = 0;
    roll.fallStep.fill(-1);
  }
  if (roll.outcome === 'stopped' && roll.touchedMask === 0) roll.outcome = 'soft';
  return roll;
}

/** Nombre de bits à 1 (quilles d'un masque). */
export function pinCount(mask: number): number {
  let n = 0;
  for (let m = mask; m !== 0; m &= m - 1) n += 1;
  return n;
}
