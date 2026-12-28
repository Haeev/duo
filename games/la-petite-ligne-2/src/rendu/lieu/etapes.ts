/**
 * Travaux longs découpés en étapes (`yield`): une tuile se fabrique pendant que le jeu tourne, dans
 * la limite de temps d'une image (`TILE_SETTINGS.ring.buildMsPerFrame`). Le moteur ne relit
 * l'horloge qu'entre deux étapes: aucune ne doit donc dépasser cette limite à elle seule.
 */
import { Box3, BufferAttribute, type BufferGeometry, Sphere, Vector3 } from 'three';

/** Nombres recopiés, et sommets parcourus, entre deux pauses (bien moins d'une milliseconde ici). */
const NUMBERS_PER_STEP = 30_000;
const VERTICES_PER_STEP = 8_000;

const point = new Vector3();

/** Mène un travail à son terme d'un bloc (outils, tests, petits objets). */
export function drain<T>(work: Generator<void, T>): T {
  for (;;) {
    const step = work.next();
    if (step.done === true) return step.value;
  }
}

/** Recopie une liste de nombres dans un tableau typé. */
export function* copySteps<T extends Float32Array | Uint32Array>(
  from: ArrayLike<number>,
  to: T,
): Generator<void, T> {
  for (let i = 0; i < from.length; i++) {
    to[i] = from[i] ?? 0;
    if (i % NUMBERS_PER_STEP === NUMBERS_PER_STEP - 1) yield;
  }
  return to;
}

/** Boîte et sphère englobantes, les mêmes que celles de Three.js; `box`: la boîte déjà connue. */
export function* boundsSteps(geometry: BufferGeometry, box?: Box3): Generator<void, void> {
  const at = geometry.getAttribute('position');
  let bounds = box;
  if (bounds === undefined) {
    bounds = new Box3();
    for (let i = 0; i < at.count; i++) {
      bounds.expandByPoint(point.fromBufferAttribute(at, i));
      if (i % VERTICES_PER_STEP === VERTICES_PER_STEP - 1) yield;
    }
  }
  yield;
  const center = bounds.getCenter(new Vector3());
  let far = 0;
  for (let i = 0; i < at.count; i++) {
    far = Math.max(far, center.distanceToSquared(point.fromBufferAttribute(at, i)));
    if (i % VERTICES_PER_STEP === VERTICES_PER_STEP - 1) yield;
  }
  geometry.boundingBox = bounds;
  geometry.boundingSphere = new Sphere(center, Math.sqrt(far));
}

/** Réunit des géométries indexées aux mêmes attributs flottants, comme `mergeGeometries`, et les libère. */
export function* joinSteps(
  parts: readonly BufferGeometry[],
  into: BufferGeometry,
): Generator<void, void> {
  const first = parts[0];
  if (first === undefined) return;
  const vertices = parts.reduce((sum, part) => sum + part.getAttribute('position').count, 0);
  const faces = parts.reduce((sum, part) => sum + (part.index?.count ?? 0), 0);
  const names = Object.keys(first.attributes);
  const joined = names.map((name) => {
    const { itemSize } = first.getAttribute(name);
    return { name, itemSize, array: new Float32Array(vertices * itemSize) };
  });
  const index = vertices > 65_535 ? new Uint32Array(faces) : new Uint16Array(faces);
  let vertex = 0;
  let face = 0;
  let since = 0;
  for (const part of parts) {
    for (const { name, itemSize, array } of joined)
      array.set(part.getAttribute(name).array, vertex * itemSize);
    const own = part.index;
    for (let i = 0; own !== null && i < own.count; i++) index[face + i] = own.getX(i) + vertex;
    face += own?.count ?? 0;
    const { count } = part.getAttribute('position');
    vertex += count;
    since += count;
    part.dispose();
    if (since > VERTICES_PER_STEP) {
      since = 0;
      yield;
    }
  }
  for (const { name, itemSize, array } of joined)
    into.setAttribute(name, new BufferAttribute(array, itemSize));
  into.setIndex(new BufferAttribute(index, 1));
  yield* boundsSteps(into);
}
