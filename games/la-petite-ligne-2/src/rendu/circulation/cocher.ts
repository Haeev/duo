/**
 * Le cocher sur son siège: la silhouette des passants (`foule/silhouette.ts`), assise une fois pour
 * toutes, rênes en main, et fondue dans la géométrie du fiacre: aucun appel de dessin de plus. Au
 * repos, le fiacre garde sa géométrie d'origine, siège vide. Repère du modèle: +z vers l'avant (m).
 */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color } from 'three';
import { CROWD_PART } from '../foule/nuanceur';
import { CROWD_LOOK } from '../foule/reglages';
import { crowdSilhouette } from '../foule/silhouette';

/** Cotes lues dans `assets-src/decors/mobilier-ville/ville.py`, `fiacre`: coussin, coffre, mors. */
export const COACHMAN = {
  /** Hanche: une demi-cuisse au-dessus du coussin (1,65 m), au milieu de sa profondeur. */
  hip: { y: 1.73, z: -0.61 },
  /** La cuisse s'avance sur le coussin, le genou un peu plus bas (radians depuis la verticale). */
  thigh: 1.34,
  /**
   * Planche de pieds, fixée au coffre du siège: le marchepied du modèle est à 1 m sous le coussin,
   * plus bas que ses jambes. Son dessus est sous la semelle, calculé; elle s'arrête avant la croupe.
   */
  board: { half: 0.44, back: -0.45, front: -0.05, thick: 0.05, color: '#3b2f2a' },
  /** Bras tendus vers les rênes, depuis la verticale (radians). */
  arms: 1.05,
  reins: { width: 0.018, bit: { x: 0.09, y: 1.62, z: 2.3 }, color: '#3a2c22' },
  coat: '#4f5d58',
  legs: '#52575f',
  hat: '#56534e',
  skin: '#c69a7c',
} as const;

const isLeg = (part: number): boolean =>
  part === CROWD_PART.leftLeg ||
  part === CROWD_PART.rightLeg ||
  part === CROWD_PART.leftShin ||
  part === CROWD_PART.rightShin;

function tint(part: number): string {
  if (isLeg(part)) return COACHMAN.legs;
  if (part === CROWD_PART.hat) return COACHMAN.hat;
  return part === CROWD_PART.head ? COACHMAN.skin : COACHMAN.coat;
}

/** Positions, normales et teintes du cocher et de ses rênes, dans le repère du fiacre. */
export function coachman(): { positions: number[]; normals: number[]; colors: number[] } {
  const body = CROWD_LOOK.body;
  const source = crowdSilhouette();
  const position = source.getAttribute('position');
  const normal = source.getAttribute('normal');
  const parts = source.getAttribute('aCrowdPart');
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const color = new Color();
  const drop = COACHMAN.hip.y - body.hip;
  const kneeY = COACHMAN.hip.y - (body.hip - body.knee) * Math.cos(COACHMAN.thigh);
  const kneeZ = COACHMAN.hip.z + (body.hip - body.knee) * Math.sin(COACHMAN.thigh);
  const turned = (y: number, z: number, angle: number): [number, number] => [
    y * Math.cos(angle) + z * Math.sin(angle),
    -y * Math.sin(angle) + z * Math.cos(angle),
  ];
  for (let i = 0; i < position.count; i++) {
    const part = Math.round(parts.getX(i));
    let y = position.getY(i);
    let z = position.getZ(i);
    let ny = normal.getY(i);
    let nz = normal.getZ(i);
    if (part === CROWD_PART.leftShin || part === CROWD_PART.rightShin) {
      // Le tibia pend droit du genou, à sa longueur.
      y += kneeY - body.knee;
      z += kneeZ;
    } else {
      let pivot: number = body.hip;
      let angle = 0;
      if (isLeg(part)) angle = COACHMAN.thigh;
      else if (part === CROWD_PART.leftArm || part === CROWD_PART.rightArm) {
        pivot = body.shoulder;
        angle = COACHMAN.arms;
      } else if (part === CROWD_PART.torso) y = Math.max(y, body.hip - 0.06);
      // `turned` avance ce qui pend sous le pivot.
      [y, z] = turned(y - pivot, z, angle);
      [ny, nz] = turned(ny, nz, angle);
      y += pivot + drop;
      z += COACHMAN.hip.z;
    }
    positions.push(position.getX(i), y, z);
    normals.push(normal.getX(i), ny, nz);
    color.set(tint(part));
    colors.push(color.r, color.g, color.b);
  }
  source.dispose();
  footboard(kneeY - body.knee, positions, normals, colors);
  reins(positions, normals, colors);
  return { positions, normals, colors };
}

/** La planche où il pose les pieds, son dessus à la hauteur `top`. */
function footboard(top: number, positions: number[], normals: number[], colors: number[]): void {
  const { half, back, front, thick, color } = COACHMAN.board;
  const plank = new BoxGeometry(half * 2, thick, front - back).toNonIndexed();
  plank.translate(0, top - thick / 2, (front + back) / 2);
  const tone = new Color(color);
  positions.push(...plank.getAttribute('position').array);
  normals.push(...plank.getAttribute('normal').array);
  for (let i = 0; i < plank.getAttribute('position').count; i++)
    colors.push(tone.r, tone.g, tone.b);
  plank.dispose();
}

/** Deux rênes, des mains au mors: un ruban plat chacune, vu des deux côtés. */
function reins(positions: number[], normals: number[], colors: number[]): void {
  const body = CROWD_LOOK.body;
  const { width, bit } = COACHMAN.reins;
  const color = new Color(COACHMAN.reins.color);
  const handY =
    COACHMAN.hip.y + body.shoulder - body.hip - body.arm.length * Math.cos(COACHMAN.arms);
  const handZ = COACHMAN.hip.z + body.arm.length * Math.sin(COACHMAN.arms);
  const handX = body.torso.width / 2 + body.arm.width / 2;
  for (const side of [-1, 1]) {
    const a: [number, number, number] = [side * handX, handY, handZ];
    const b: [number, number, number] = [side * bit.x, bit.y, bit.z];
    const lift = (p: readonly [number, number, number]): [number, number, number] => [
      p[0],
      p[1] + width,
      p[2],
    ];
    const quad = [a, b, lift(b), a, lift(b), lift(a)];
    for (const [points, nx] of [
      [quad, side],
      [[...quad].reverse(), -side],
    ] as const)
      for (const p of points) {
        positions.push(...p);
        normals.push(nx, 0, 0);
        colors.push(color.r, color.g, color.b);
      }
  }
}

/** Le fiacre et son cocher en une géométrie; celle du modèle n'est pas touchée. */
export function withCoachman(cab: BufferGeometry): BufferGeometry {
  const plain = cab.index === null ? cab.clone() : cab.toNonIndexed();
  const man = coachman();
  const count = plain.getAttribute('position').count;
  const added = man.positions.length / 3;
  const out = new BufferGeometry();
  for (const name of Object.keys(plain.attributes)) {
    const attribute = plain.getAttribute(name);
    const size = attribute.itemSize;
    const values = new Float32Array((count + added) * size);
    for (let i = 0; i < count; i++)
      for (let k = 0; k < size; k++) values[i * size + k] = attribute.getComponent(i, k);
    for (let i = 0; i < added; i++)
      for (let k = 0; k < size; k++) {
        const from =
          name === 'position' ? man.positions : name === 'normal' ? man.normals : man.colors;
        // Les autres attributs (matière) prennent la valeur du premier sommet du modèle.
        values[(count + i) * size + k] =
          name === 'position' || name === 'normal' || name === 'color'
            ? k < 3
              ? (from[i * 3 + k] ?? 0)
              : 1
            : attribute.getComponent(0, k);
      }
    out.setAttribute(name, new BufferAttribute(values, size));
  }
  plain.dispose();
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}
