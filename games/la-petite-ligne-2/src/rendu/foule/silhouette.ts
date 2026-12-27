/**
 * Silhouette de prototype des passants (ADR 0026, lot de prototype: pas d'art final): tronc en
 * manteau, deux jambes, deux bras, une tête, un chapeau masquable, en volumes simples. Une seule
 * géométrie pour toute la foule; chaque sommet porte son morceau et son pivot (`aCrowdPart`),
 * que le nuanceur balance selon la phase de marche. Origine aux pieds, l'avant vers +z.
 */
import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CROWD_PART } from './nuanceur';
import { CROWD_LOOK, type CrowdLook } from './reglages';

function tagged(geometry: BufferGeometry, part: number, pivot: number): BufferGeometry {
  const plain = geometry.index === null ? geometry : geometry.toNonIndexed();
  if (plain !== geometry) geometry.dispose();
  plain.deleteAttribute('uv');
  const count = plain.getAttribute('position').count;
  const parts = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    parts[i * 2] = part;
    parts[i * 2 + 1] = pivot;
  }
  plain.setAttribute('aCrowdPart', new Float32BufferAttribute(parts, 2));
  return plain;
}

function box(
  width: number,
  height: number,
  depth: number,
  x: number,
  bottom: number,
  part: number,
  pivot: number,
): BufferGeometry {
  const geometry = new BoxGeometry(width, height, depth);
  geometry.translate(x, bottom + height / 2, 0);
  return tagged(geometry, part, pivot);
}

/** La géométrie commune des passants (à libérer par qui la crée). */
export function crowdSilhouette(look: CrowdLook = CROWD_LOOK): BufferGeometry {
  const b = look.body;
  const legX = b.leg.gap / 2 + b.leg.width / 2;
  const armX = b.torso.width / 2 + b.arm.width / 2;
  const head = new IcosahedronGeometry(b.head.radius, 1);
  head.translate(0, b.head.center, 0);
  const brim = new CylinderGeometry(b.hat.brim, b.hat.brim, 0.025, 10);
  brim.translate(0, b.hat.base + 0.0125, 0);
  const crown = new CylinderGeometry(b.hat.crown * 0.92, b.hat.crown, b.hat.height, 10);
  crown.translate(0, b.hat.base + b.hat.height / 2, 0);
  const pieces = [
    // Tronc: du pan du manteau aux épaules (il couvre le haut des jambes, comme un manteau).
    box(b.torso.width, b.torso.top - b.coatHem, b.torso.depth, 0, b.coatHem, CROWD_PART.torso, 0),
    // Cuisses puis tibias: droits l'un sous l'autre en marche, pliés au genou sur une chaise.
    box(b.leg.width, b.hip - b.knee, b.leg.depth, legX, b.knee, CROWD_PART.leftLeg, b.hip),
    box(b.leg.width, b.hip - b.knee, b.leg.depth, -legX, b.knee, CROWD_PART.rightLeg, b.hip),
    box(b.leg.width, b.knee, b.leg.depth, legX, 0, CROWD_PART.leftShin, b.hip),
    box(b.leg.width, b.knee, b.leg.depth, -legX, 0, CROWD_PART.rightShin, b.hip),
    box(
      b.arm.width,
      b.arm.length,
      b.arm.depth,
      armX,
      b.shoulder - b.arm.length,
      CROWD_PART.leftArm,
      b.shoulder,
    ),
    box(
      b.arm.width,
      b.arm.length,
      b.arm.depth,
      -armX,
      b.shoulder - b.arm.length,
      CROWD_PART.rightArm,
      b.shoulder,
    ),
    tagged(head, CROWD_PART.head, 0),
    tagged(brim, CROWD_PART.hat, b.hat.base),
    tagged(crown, CROWD_PART.hat, b.hat.base),
  ];
  const merged = mergeGeometries(pieces, false);
  for (const piece of pieces) piece.dispose();
  // Couleur de sommet blanche: les teintes viennent de l'instance (`aCrowdLook`).
  const count = merged.getAttribute('position').count;
  merged.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  merged.computeBoundingSphere();
  return merged;
}
