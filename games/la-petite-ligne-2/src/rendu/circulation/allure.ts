/**
 * L'allure d'un véhicule attelé, sans toucher à son modèle: les roues tournent et les jambes du
 * cheval trottent selon la route parcourue. Les morceaux se reconnaissent à leur place dans le
 * modèle (`Gait`), une fois; la pose est une fonction pure de la distance. Repère du modèle: +z
 * vers l'avant, y vers le haut (m).
 */

export interface GaitWheel {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
}

export interface GaitLeg {
  readonly x: number;
  readonly z: number;
  /** Décalage dans la foulée (0 à 1): au trot, les jambes vont par paires en diagonale. */
  readonly phase: number;
}

export interface Gait {
  readonly wheels: readonly GaitWheel[];
  readonly legs: readonly GaitLeg[];
  /** Hauteurs de la hanche et du genou. */
  readonly hip: number;
  readonly knee: number;
  /** Route parcourue par une foulée entière (m); le pied posé ne glisse donc pas. */
  readonly stride: number;
  /** Pli du genou en l'air (radians). */
  readonly fold: number;
}

/** Le fiacre (`hackney-cab`): cotes de `assets-src/decors/mobilier-ville/ville.py`, `fiacre`. */
export const CAB_GAIT: Gait = {
  wheels: [
    { x: -0.74, y: 0.56, z: -1.85, radius: 0.56 },
    { x: 0.74, y: 0.56, z: -1.85, radius: 0.56 },
    { x: -0.7, y: 0.42, z: -0.42, radius: 0.42 },
    { x: 0.7, y: 0.42, z: -0.42, radius: 0.42 },
  ],
  legs: [
    { x: -0.15, z: 1.45, phase: 0 },
    { x: 0.15, z: 1.45, phase: 0.5 },
    { x: -0.15, z: 0.42, phase: 0.5 },
    { x: 0.15, z: 0.42, phase: 0 },
  ],
  hip: 1.15,
  knee: 0.62,
  stride: 1.9,
  fold: 0.9,
};

/** Demi-épaisseur d'une roue, et largeur d'une jambe en haut puis sous le genou (m). */
const WHEEL_HALF = 0.09;
const LEG_REACH = { side: 0.12, top: 0.115, low: 0.16 };

/** Morceau de chaque sommet: 0 fixe, puis les roues, puis les jambes. */
export function gaitParts(positions: Float32Array, gait: Gait): Uint8Array {
  const parts = new Uint8Array(positions.length / 3);
  for (let i = 0; i < parts.length; i++) {
    const x = positions[i * 3] ?? 0;
    const y = positions[i * 3 + 1] ?? 0;
    const z = positions[i * 3 + 2] ?? 0;
    const wheel = gait.wheels.findIndex(
      (w) => Math.abs(x - w.x) < WHEEL_HALF && Math.hypot(y - w.y, z - w.z) < w.radius + 0.03,
    );
    if (wheel >= 0) {
      parts[i] = 1 + wheel;
      continue;
    }
    const reach = y > gait.knee + 0.2 ? LEG_REACH.top : LEG_REACH.low;
    const leg =
      y > gait.hip + 0.03
        ? -1
        : gait.legs.findIndex(
            (l) => Math.abs(x - l.x) < LEG_REACH.side && Math.abs(z - l.z) < reach,
          );
    if (leg >= 0) parts[i] = 1 + gait.wheels.length + leg;
  }
  return parts;
}

/** Angle de la hanche et pli du genou d'une jambe, au moment `u` (0 à 1) de sa foulée. */
export function legPose(gait: Gait, u: number): { readonly hip: number; readonly knee: number } {
  const half = gait.stride / 4;
  if (u < 0.5) {
    // Au sol: le pied recule exactement de ce que le véhicule avance.
    return { hip: Math.atan2(half * (1 - 4 * u), gait.hip), knee: 0 };
  }
  // En l'air: la jambe revient devant, le genou plié.
  const t = (u - 0.5) * 2;
  const back = Math.atan2(half, gait.hip);
  const ease = t * t * (3 - 2 * t);
  return { hip: back * (2 * ease - 1), knee: gait.fold * Math.sin(Math.PI * t) };
}

/**
 * Écrit `out` (positions, puis `outNormals`) pour `distance` mètres parcourus. `trot` de 0
 * (arrêté, jambes droites) à 1 (allure établie).
 */
export function writeGait(
  rest: { readonly positions: Float32Array; readonly normals: Float32Array },
  parts: Uint8Array,
  gait: Gait,
  distance: number,
  trot: number,
  out: Float32Array,
  outNormals: Float32Array,
): void {
  const poses = gait.legs.map((leg) => {
    const u = distance / gait.stride + leg.phase;
    const pose = legPose(gait, u - Math.floor(u));
    return { hip: pose.hip * trot, knee: pose.knee * trot };
  });
  for (let i = 0; i < parts.length; i++) {
    const at = i * 3;
    const part = parts[i] ?? 0;
    if (part === 0) continue;
    const y = rest.positions[at + 1] ?? 0;
    const z = rest.positions[at + 2] ?? 0;
    const ny = rest.normals[at + 1] ?? 0;
    const nz = rest.normals[at + 2] ?? 0;
    const wheel = gait.wheels[part - 1];
    if (wheel !== undefined) {
      const a = distance / wheel.radius;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      out[at + 1] = wheel.y + (y - wheel.y) * c - (z - wheel.z) * s;
      out[at + 2] = wheel.z + (y - wheel.y) * s + (z - wheel.z) * c;
      outNormals[at + 1] = ny * c - nz * s;
      outNormals[at + 2] = ny * s + nz * c;
      continue;
    }
    const index = part - 1 - gait.wheels.length;
    const leg = gait.legs[index];
    const pose = poses[index];
    if (leg === undefined || pose === undefined) continue;
    // Le bas de la jambe se plie vers l'arrière autour du genou, puis toute la jambe balance.
    let py = y;
    let pz = z;
    let turn = 0;
    if (y < gait.knee) {
      turn = -pose.knee;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      py = gait.knee + (y - gait.knee) * c + (z - leg.z) * s;
      pz = leg.z - (y - gait.knee) * s + (z - leg.z) * c;
    }
    const [c, s] = [Math.cos(pose.hip), Math.sin(pose.hip)];
    out[at + 1] = gait.hip + (py - gait.hip) * c + (pz - leg.z) * s;
    out[at + 2] = leg.z - (py - gait.hip) * s + (pz - leg.z) * c;
    const [tc, ts] = [Math.cos(pose.hip + turn), Math.sin(pose.hip + turn)];
    outNormals[at + 1] = ny * tc + nz * ts;
    outNormals[at + 2] = -ny * ts + nz * tc;
  }
}
