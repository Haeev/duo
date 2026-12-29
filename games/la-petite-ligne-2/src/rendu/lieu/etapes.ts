/**
 * Travaux longs découpés en étapes (`yield`): une tuile se fabrique pendant que le jeu tourne, dans
 * la limite de temps d'une image (`TILE_SETTINGS.ring.buildMsPerFrame`). Le moteur ne relit
 * l'horloge qu'entre deux étapes: aucune ne doit donc dépasser cette limite à elle seule.
 */
import { Box3, BufferAttribute, type BufferGeometry, Sphere, Vector3 } from 'three';
import type { FusedPiece } from './tri-exemplaires';

/** Blocs de nombres recopiés, et sommets parcourus, entre deux pauses (moins d'une milliseconde ici). */
const BLOCKS_PER_STEP = 8;
const VERTICES_PER_STEP = 8_000;
const SPANS_PER_STEP = 24;

const point = new Vector3();

/** Mène un travail à son terme d'un bloc (outils, tests, petits objets). */
export function drain<T>(work: Generator<void, T>): T {
  for (;;) {
    const step = work.next();
    if (step.done === true) return step.value;
  }
}

const BLOCK = 8192;
/** Premier bloc: un mur ou une grille d'une case tient dedans, ou presque. */
const FIRST_BLOCK = 256;

/**
 * Liste de nombres qui grandit par blocs: un tableau ordinaire se recopie en entier chaque fois
 * qu'il déborde, d'un coup, et les listes d'un maillage débordent toutes à la même étape.
 */
export class Numbers {
  private readonly blocks: Float64Array[] = [];
  length = 0;

  push(...values: readonly number[]): void {
    for (const value of values) {
      const at = this.length % BLOCK;
      if (at === 0) this.blocks.push(new Float64Array(this.length === 0 ? FIRST_BLOCK : BLOCK));
      const block = this.blocks[this.blocks.length - 1];
      if (block !== undefined && at < block.length) block[at] = value;
      else this.widen(at, value);
      this.length += 1;
    }
  }

  /** Le premier bloc double jusqu'à la taille des suivants: une petite liste reste petite. */
  private widen(at: number, value: number): void {
    const wider = new Float64Array(Math.min(BLOCK, at * 2));
    wider.set(this.blocks[0] ?? []);
    wider[at] = value;
    this.blocks[0] = wider;
  }

  /** Mémoire réservée (contrôle). */
  get bytes(): number {
    return this.blocks.reduce((sum, block) => sum + block.byteLength, 0);
  }

  at(i: number): number {
    return this.blocks[Math.floor(i / BLOCK)]?.[i % BLOCK] ?? 0;
  }

  set(i: number, value: number): void {
    const block = this.blocks[Math.floor(i / BLOCK)];
    if (block !== undefined) block[i % BLOCK] = value;
  }

  /** Recopie tout dans un tableau typé, quelques blocs à la fois. */
  *copyTo<T extends Float32Array | Uint32Array>(to: T): Generator<void, T> {
    for (const [k, block] of this.blocks.entries()) {
      const from = k * BLOCK;
      to.set(
        from + block.length > this.length ? block.subarray(0, this.length - from) : block,
        from,
      );
      if (k % BLOCKS_PER_STEP === BLOCKS_PER_STEP - 1) yield;
    }
    return to;
  }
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

/** Triangles d'un morceau de sol: moins d’une dizaine de pavés, ou quelques mètres de ballast. */
const TRIANGLES_PER_SPAN = 96;

/**
 * Coupe un maillage déjà fait en morceaux de triangles voisins dans son index, avec la boîte de
 * chacun: de quoi n'en dessiner que ce que la vue montre (`trimFused`), en un seul appel.
 */
export function* spanSteps(geometry: BufferGeometry): Generator<void, FusedPiece[]> {
  const { index } = geometry;
  if (index === null) return [];
  const at = geometry.getAttribute('position');
  const pieces: FusedPiece[] = [];
  const step = TRIANGLES_PER_SPAN * 3;
  for (let start = 0; start < index.count; start += step) {
    const count = Math.min(step, index.count - start);
    const box = new Box3();
    for (let i = start; i < start + count; i++)
      box.expandByPoint(point.fromBufferAttribute(at, index.getX(i)));
    pieces.push({ start, count, box });
    if (pieces.length % SPANS_PER_STEP === 0) yield;
  }
  return pieces;
}

/** `spanSteps` d'une traite: un bâtiment dont l'histoire vient de changer l'état. */
export function spansOf(geometry: BufferGeometry): FusedPiece[] {
  const work = spanSteps(geometry);
  for (;;) {
    const step = work.next();
    if (step.done === true) return step.value;
  }
}
