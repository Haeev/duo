/**
 * Le cocher sur son siège: la silhouette des passants (`foule/silhouette.ts`), assise une fois pour
 * toutes, rênes en main, et fondue dans la géométrie du fiacre: aucun appel de dessin de plus. Au
 * repos, le fiacre garde sa géométrie d'origine, siège vide. Repère du modèle: +z vers l'avant (m).
 */
import { BufferAttribute, BufferGeometry, Color } from 'three';
import { CROWD_PART } from '../foule/nuanceur';
import { CROWD_LOOK } from '../foule/reglages';
import { crowdSilhouette } from '../foule/silhouette';

/** Cotes lues dans `assets-src/decors/mobilier-ville/ville.py`, `fiacre`: coussin, repose-pieds, mors. */
export const COACHMAN = {
  /** Hanche: au-dessus du coussin (1,65 m), près de son bord avant. */
  hip: { y: 1.72, z: -0.46 },
  /** Un siège haut: la cuisse descend plus qu'elle ne s'avance (radians depuis la verticale). */
  thigh: 0.55,
  /** Dessus du repose-pieds. */
  board: 0.69,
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
      y = COACHMAN.board + (y / body.knee) * (kneeY - COACHMAN.board);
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
  reins(positions, normals, colors);
  return { positions, normals, colors };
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
