// Liseré de visée (JH01): une partie de l'objet enfouie sous la pente n'a pas de liseré. Avancé
// vers l'œil pour paraître au ras du sol, il ressortait en traits orphelins, loin de ce qu'on vise.
import type { BufferGeometry } from 'three';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { describe, expect, it, vi } from 'vitest';
import { TargetHighlight } from '../../src/rendu/cible';
import type { InkKit } from '../../src/rendu/encre/index';
import { RENDER_SETTINGS } from '../../src/rendu/reglages';
import { disposeParts, partsAboveGround } from '../../src/rendu/parties-visibles';

/** Trois tessons de 10 cm, le long de x, le dessus à ces hauteurs. */
function shards(...tops: readonly number[]): Mesh {
  return pieces(0.1, tops);
}

/** Des morceaux de cette épaisseur. */
function pieces(thick: number, tops: readonly number[]): Mesh {
  const parts = tops.map((top, i) =>
    new BoxGeometry(0.1, thick, 0.1).translate(i, top - thick / 2, 0),
  );
  return new Mesh(mergeGeometries(parts), new MeshBasicMaterial());
}

const xs = (geometry: BufferGeometry): number[] => {
  const seen = new Set<number>();
  const position = geometry.getAttribute('position');
  const { index } = geometry;
  for (let i = 0; i < (index?.count ?? 0); i++)
    seen.add(Math.round(position.getX(index?.getX(i) ?? 0)));
  return [...seen].sort();
};

describe('les parties d’un objet au-dessus du sol', () => {
  it('laisse de côté les morceaux enfouis, garde les autres entiers', () => {
    const mesh = shards(0.05, -0.02, 0.03);
    const kept = partsAboveGround(mesh, () => 0);
    expect(xs(kept)).toEqual([0, 2]);
    expect(kept.index?.count).toBe(2 * 36);
    // Les sommets sont partagés, pas recopiés.
    expect(kept.getAttribute('position')).toBe(mesh.geometry.getAttribute('position'));
  });

  it('suit la pente, et la place de l’objet dans le lieu', () => {
    const mesh = shards(0.05, 0.05, 0.05);
    mesh.position.set(10, 1, 0);
    mesh.updateMatrixWorld(true);
    // Le sol monte de 5 cm par mètre vers l'est: le troisième morceau est dessous.
    expect(xs(partsAboveGround(mesh, (x) => 1 + (x - 10) * 0.05))).toEqual([0]);
  });

  it('tout dehors: la géométrie même; tout enfoui: elle aussi, l’objet visé garde un liseré', () => {
    const out = shards(0.05, 0.05);
    expect(partsAboveGround(out, () => 0)).toBe(out.geometry);
    const under = shards(-0.1, -0.1);
    expect(partsAboveGround(under, () => 0)).toBe(under.geometry);
  });

  it('se libère sans emporter les sommets de l’objet', () => {
    const mesh = shards(0.05, -0.02);
    const kept = partsAboveGround(mesh, () => 0);
    let left = -1;
    kept.addEventListener('dispose', () => {
      left = Object.keys(kept.attributes).length;
    });
    disposeParts(kept);
    expect(left).toBe(0);
    expect(Object.keys(mesh.geometry.attributes)).toContain('position');
  });
});

describe('la visée, telle que le moteur la construit', () => {
  const ink = { flatMaterial: () => new MeshBasicMaterial() } as unknown as InkKit;
  /** Vise un objet posé sur ce sol; rend les morceaux que son liseré entoure. */
  function rimOf(object: Mesh, groundAt: (x: number, y: number) => number): number[] {
    const highlight = new TargetHighlight(false, RENDER_SETTINGS.target, { kit: ink, groundAt });
    const root = new Group();
    root.add(object);
    highlight.update(0, 'tessons', () => ({ object: root, setGlow: () => undefined }));
    const [mask, rim] = object.children as Mesh[];
    if (mask === undefined || rim === undefined) throw new Error('visée sans liseré');
    // Le pochoir, lui, recopie l'objet entier.
    expect(mask.geometry).toBe(object.geometry);
    const seen = xs(rim.geometry);
    highlight.release();
    expect(object.children).toHaveLength(0);
    return seen;
  }

  it('n’entoure que ce qui sort de terre (JH01)', () => {
    expect(rimOf(shards(0.05, -0.02, 0.03), () => 0)).toEqual([0, 2]);
    expect(rimOf(shards(0.05, 0.05, 0.05), (x) => x * 0.04)).toEqual([0, 1]);
  });

  it('garde ce qui est posé à plat: les franges d’un tapis (JI02)', () => {
    expect(rimOf(pieces(0.004, [0.02, 0.004, 0]), () => 0)).toEqual([0, 1, 2]);
  });

  it('ne redécoupe pas un objet déjà visé (JI03)', () => {
    const object = shards(0.05, -0.02);
    rimOf(object, () => 0);
    const position = object.geometry.getAttribute('position');
    const reads = vi.spyOn(position, 'getY');
    expect(rimOf(object, () => 0)).toEqual([0]);
    // Les hauteurs se relisent (le sol ou l'objet ont pu bouger), plus les coins de chaque triangle.
    expect(reads.mock.calls.length).toBeLessThanOrEqual(position.count);
  });
});
