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
  /** Part de la foulée où chaque pied reste au sol: la moitié au trot, les trois quarts au pas. */
  readonly ground: number;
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
  ground: 0.5,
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

/**
 * De quoi poser l'allure sans rien créer à chaque image: les sommets qui bougent (les autres ne
 * sont jamais relus) et la place de la pose des jambes. Un exemplaire par modèle suffit.
 */
export interface GaitRig {
  readonly gait: Gait;
  readonly parts: Uint8Array;
  readonly moving: Uint32Array;
  /** Par jambe: cosinus et sinus de la hanche, du genou, puis des deux ensemble. */
  readonly legs: Float64Array;
  /** Par roue: cosinus et sinus. */
  readonly wheels: Float64Array;
}

export function gaitRig(positions: Float32Array, gait: Gait): GaitRig {
  const parts = gaitParts(positions, gait);
  const moving: number[] = [];
  parts.forEach((part, i) => {
    if (part > 0) moving.push(i);
  });
  return {
    gait,
    parts,
    moving: Uint32Array.from(moving),
    legs: new Float64Array(gait.legs.length * 6),
    wheels: new Float64Array(gait.wheels.length * 2),
  };
}

/**
 * Pose des roues et des jambes pour `distance` mètres parcourus, écrite dans `rig`. Les angles se
 * calculent ici même: un nombre à virgule rendu par une fonction serait un objet créé.
 */
export function poseGait(rig: GaitRig, distance: number, trot: number): void {
  const { gait, legs, wheels } = rig;
  let at = 0;
  for (const wheel of gait.wheels) {
    wheels[at++] = Math.cos(distance / wheel.radius);
    wheels[at++] = Math.sin(distance / wheel.radius);
  }
  const half = (gait.stride * gait.ground) / 2;
  at = 0;
  for (const leg of gait.legs) {
    const turns = distance / gait.stride + leg.phase;
    const u = turns - Math.floor(turns);
    let hip: number;
    let knee = 0;
    // Au sol: le pied recule exactement de ce que le véhicule avance.
    if (u < gait.ground) hip = Math.atan2(half * (1 - (2 * u) / gait.ground), gait.hip) * trot;
    else {
      // En l'air: la jambe revient devant, le genou plié.
      const t = (u - gait.ground) / (1 - gait.ground);
      hip = Math.atan2(half, gait.hip) * (2 * t * t * (3 - 2 * t) - 1) * trot;
      knee = -gait.fold * Math.sin(Math.PI * t) * trot;
    }
    legs[at++] = Math.cos(hip);
    legs[at++] = Math.sin(hip);
    legs[at++] = Math.cos(knee);
    legs[at++] = Math.sin(knee);
    legs[at++] = Math.cos(hip + knee);
    legs[at++] = Math.sin(hip + knee);
  }
}

/**
 * Écrit `out` (positions, puis `outNormals`) pour `distance` mètres parcourus. `trot` de 0
 * (arrêté, jambes droites) à 1 (allure établie). Appelé à chaque image: rien n'y est créé.
 */
export function writeGait(
  rest: { readonly positions: Float32Array; readonly normals: Float32Array },
  rig: GaitRig,
  distance: number,
  trot: number,
  out: Float32Array,
  outNormals: Float32Array,
): void {
  poseGait(rig, distance, trot);
  const { gait, parts, moving, legs, wheels } = rig;
  const { positions, normals } = rest;
  for (const i of moving) {
    const at = i * 3;
    const part = (parts[i] ?? 1) - 1;
    const y = positions[at + 1] ?? 0;
    const z = positions[at + 2] ?? 0;
    const ny = normals[at + 1] ?? 0;
    const nz = normals[at + 2] ?? 0;
    const wheel = gait.wheels[part];
    if (wheel !== undefined) {
      const c = wheels[part * 2] ?? 1;
      const s = wheels[part * 2 + 1] ?? 0;
      out[at + 1] = wheel.y + (y - wheel.y) * c - (z - wheel.z) * s;
      out[at + 2] = wheel.z + (y - wheel.y) * s + (z - wheel.z) * c;
      outNormals[at + 1] = ny * c - nz * s;
      outNormals[at + 2] = ny * s + nz * c;
      continue;
    }
    const index = part - gait.wheels.length;
    const leg = gait.legs[index];
    if (leg === undefined) continue;
    const o = index * 6;
    // Le bas de la jambe se plie vers l'arrière autour du genou, puis toute la jambe balance.
    const low = y < gait.knee;
    let py = y;
    let pz = z;
    if (low) {
      const kc = legs[o + 2] ?? 1;
      const ks = legs[o + 3] ?? 0;
      py = gait.knee + (y - gait.knee) * kc + (z - leg.z) * ks;
      pz = leg.z - (y - gait.knee) * ks + (z - leg.z) * kc;
    }
    const c = legs[o] ?? 1;
    const s = legs[o + 1] ?? 0;
    out[at + 1] = gait.hip + (py - gait.hip) * c + (pz - leg.z) * s;
    out[at + 2] = leg.z - (py - gait.hip) * s + (pz - leg.z) * c;
    const nc = legs[low ? o + 4 : o] ?? 1;
    const ns = legs[low ? o + 5 : o + 1] ?? 0;
    outNormals[at + 1] = ny * nc + nz * ns;
    outNormals[at + 2] = -ny * ns + nz * nc;
  }
}
