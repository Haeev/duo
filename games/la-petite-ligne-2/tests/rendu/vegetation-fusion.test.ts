// Végétation semée d'une tuile (revue de code du rendu, 2026-12-05): chemin fusionné (I2), modèles
// aux attributs différents (I3), effacement du houppier, arbre abattu et libération (I5).
import {
  BatchedMesh,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Texture,
  Vector3,
} from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { loadContent } from '../../src/donnees/charger';
import { FUSED_TURN } from '../../src/rendu/encre/matiere';
import { SHADOW_ONLY } from '../../src/rendu/encre/ombres';
import type { DecorManifest } from '../../src/rendu/lieu/decors-manifeste';
import {
  HARVEST_LOOK,
  setVegetationPath,
  type VegetationPath,
  vegetationPath,
  vegetationRevision,
} from '../../src/rendu/lieu/reglages-recoltes';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { groundField, tileDecor } from '../../src/rendu/lieu/terrain-rendu';
import { buildTile, plantForm, type TileKit, type TileView } from '../../src/rendu/lieu/tuile';
import { gameDataFiles } from '../aides';
import { type AubruneTiles, buildAubrune } from './tuiles-aubrune';

const content = loadContent(gameDataFiles());
const place = content.places.aubrune;
if (place === undefined) throw new Error('aubrune absente');
const map = place.map;
const field = groundField(map);
/** Tuile 0: au coeur du bois hors jeu (des dizaines d'arbres). */
const TILE = 0;

const sheet = { file: 'f.glb', family: 'arbre', triangles: 1000, size: { w: 4, d: 4, h: 5 } };
const manifest: DecorManifest = {
  format: 'duo-decors/1',
  models: {
    'fake-tree': { ...sheet, states: { far: 'fake-tree-far' } },
    'fake-tree-far': { ...sheet, triangles: 400 },
    'fake-bush': sheet,
  },
};

/** Un arbre dans la disposition des modèles livrés (positions, normales, couleurs, encre, index). */
function deliveredTree(): BufferGeometry {
  const box = new BoxGeometry(1, 2, 1).translate(0, 1, 0);
  const count = box.getAttribute('position').count;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', box.getAttribute('position'));
  geometry.setAttribute('normal', box.getAttribute('normal'));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 3).fill(0.5), 3));
  const ink = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) ink.set([1, 70, 3, 1], i * 4);
  geometry.setAttribute('aInk', new BufferAttribute(ink, 4));
  geometry.setIndex(box.getIndex());
  return geometry;
}

/** Un arbre exporté autrement: UV, couleurs en quatre octets normalisés, sans index. */
function oddTree(): BufferGeometry {
  const box = new BoxGeometry(1, 2, 1).translate(0, 1, 0).toNonIndexed();
  const count = box.getAttribute('position').count;
  box.setAttribute('color', new BufferAttribute(new Uint8Array(count * 4).fill(200), 4, true));
  return box;
}

function kitWith(
  shapes: Record<string, BufferGeometry>,
  path: VegetationPath,
  material: Material = new MeshStandardMaterial(),
): TileKit {
  const box = new BoxGeometry(1, 1, 1);
  return {
    map,
    field,
    settings: TILE_SETTINGS,
    buildings: new Map(),
    materials: { ground: material, water: material, instanced: material, glass: material },
    shapes: { box, trunk: box, blob: box },
    plants: { geometryOf: (model) => shapes[model] ?? null },
    manifest,
    look: {
      ...HARVEST_LOOK,
      semis: {
        ...HARVEST_LOOK.semis,
        trees: ['fake-tree'],
        bushes: ['fake-bush'],
        path,
        light: {
          state: 'far',
          beyond: 5,
          shadow: true,
          shadowShrink: 0.96,
          shadowChunk: 16,
          deepShadow: null,
          variants: false,
        },
      },
    },
  };
}

function build(kit: TileKit): TileView {
  const work = buildTile(kit, TILE);
  for (;;) {
    const step = work.next();
    if (step.done === true) return step.value;
  }
}

function standardShapes(): Record<string, BufferGeometry> {
  return {
    'fake-tree': deliveredTree(),
    'fake-tree-far': deliveredTree(),
    'fake-bush': deliveredTree(),
  };
}

const named = (view: TileView, name: string): Mesh | undefined =>
  view.group.children.find((o): o is Mesh => o instanceof Mesh && o.name === name);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('végétation fusionnée d’une tuile', () => {
  const trees = tileDecor(field, map, TILE).trees.filter((t) => t.stump !== true);

  it('montre toute la végétation en un appel réel au pilote, ses ombres en un autre', () => {
    const view = build(kitWith(standardShapes(), 'fusion'));
    expect(view.path).toBe('fusion');
    const shown = named(view, 'vegetation');
    const shadow = named(view, 'vegetation-ombre');
    expect(shown?.userData.fused).toBe(true);
    expect(shown?.userData.shadowTwin).toBe(true);
    expect(shadow?.userData[SHADOW_ONLY]).toBe(true);
    expect(view.group.children.some((o) => o instanceof BatchedMesh)).toBe(false);
    // Rien d'autre que le sol, l'eau, le décor et ces deux maillages: un appel chacun.
    const calls = view.driverCalls();
    expect(calls.main).toBe(view.calls);
    expect(calls.shadow).toBe(1);
    expect(trees.length).toBeGreaterThan(20);
    expect(Object.keys(view.crownSlots)).toHaveLength(trees.length);
  });

  it('pose chaque exemplaire comme l’instance le poserait, pose et échelle sur chaque sommet', () => {
    const view = build(kitWith(standardShapes(), 'fusion'));
    const shown = named(view, 'vegetation');
    if (shown === undefined) throw new Error('végétation absente');
    const positions = shown.geometry.getAttribute('position');
    const poses = shown.geometry.getAttribute('aPose');
    const scales = shown.geometry.getAttribute('aPoseScale');
    const crown = view.crownSlots[3];
    if (crown === undefined) throw new Error('houppier absent');
    const slot = crown.slot as unknown as { start: number; count: number };
    const local = new Vector3();
    const expected = new Vector3();
    const origin = new Vector3().setFromMatrixPosition(crown.pose);
    const size = new Vector3().setFromMatrixScale(crown.pose);
    for (let i = 0; i < slot.count; i++) {
      local.fromBufferAttribute(crown.geometry.getAttribute('position'), i);
      expected.copy(local).applyMatrix4(crown.pose);
      const v = slot.start + i;
      expect(positions.getX(v)).toBeCloseTo(expected.x, 4);
      expect(positions.getY(v)).toBeCloseTo(expected.y, 4);
      expect(positions.getZ(v)).toBeCloseTo(expected.z, 4);
      expect(poses.getX(v)).toBeCloseTo(origin.x, 4);
      expect(poses.getZ(v)).toBeCloseTo(origin.z, 4);
      expect(poses.getW(v)).toBeGreaterThanOrEqual(FUSED_TURN);
      expect(poses.getW(v)).toBeLessThan(FUSED_TURN + Math.PI * 2);
      expect(scales.getX(v)).toBeCloseTo(size.x, 5);
    }
    // Le nuanceur retrouve le sommet du modèle (vent, contour) en défaisant cap et échelle.
    const yaw = poses.getW(slot.start) - FUSED_TURN;
    const s = scales.getX(slot.start);
    const dx = (positions.getX(slot.start) - poses.getX(slot.start)) / s;
    const dz = (positions.getZ(slot.start) - poses.getZ(slot.start)) / s;
    local.fromBufferAttribute(crown.geometry.getAttribute('position'), 0);
    expect(dx * Math.cos(yaw) - dz * Math.sin(yaw)).toBeCloseTo(local.x, 4);
    expect(dx * Math.sin(yaw) + dz * Math.cos(yaw)).toBeCloseTo(local.z, 4);
  });

  it('efface un houppier puis le rend, en ne renvoyant que sa plage de sommets', () => {
    const view = build(kitWith(standardShapes(), 'fusion'));
    const flags = named(view, 'vegetation')?.geometry.getAttribute('aPoseScale');
    const crown = view.crownSlots[5];
    if (flags === undefined || crown === undefined) throw new Error('végétation absente');
    const slot = crown.slot as unknown as { start: number; count: number };
    const before = Array.from(flags.array as Float32Array);
    (flags as BufferAttribute).clearUpdateRanges();
    crown.slot.show(false);
    expect(crown.slot.shown).toBe(false);
    for (let i = 0; i < before.length; i++) {
      const inside = i >= slot.start && i < slot.start + slot.count;
      expect(flags.getX(i)).toBe(inside ? -(before[i] ?? 0) : before[i]);
    }
    expect((flags as BufferAttribute).updateRanges).toEqual([
      { start: slot.start, count: slot.count },
    ]);
    crown.slot.show(true);
    expect(Array.from(flags.array as Float32Array)).toEqual(before);
  });

  it('retire un arbre abattu et son ombre pour de bon', () => {
    const view = build(kitWith(standardShapes(), 'fusion'));
    const crown = view.crownSlots[2];
    const shadow = view.shadowSlots[2];
    if (crown === undefined || shadow === undefined) throw new Error('arbre absent');
    expect(view.crownBoxes[2]).toBeDefined();
    expect(view.removeTree(2)).toBe(true);
    expect(crown.slot.shown).toBe(false);
    expect(shadow.shown).toBe(false);
    expect(view.crownBoxes[2]).toBeUndefined();
    // Le fondu qui finit ne le remonte pas, et on ne l'abat pas deux fois.
    crown.slot.show(true);
    expect(crown.slot.shown).toBe(false);
    expect(view.removeTree(2)).toBe(false);
    // Ses voisins restent.
    expect(view.crownSlots[3]?.slot.shown).toBe(true);
    expect(view.shadowSlots[3]?.shown).toBe(true);
  });

  it('libère ses deux géométries fusionnées au déchargement, jamais les modèles du lieu', () => {
    const shapes = standardShapes();
    const view = build(kitWith(shapes, 'fusion'));
    const fused = [named(view, 'vegetation'), named(view, 'vegetation-ombre')].map(
      (mesh) => mesh?.geometry,
    );
    const freed = new Set<unknown>();
    for (const geometry of [...fused, ...Object.values(shapes)])
      geometry?.addEventListener('dispose', () => freed.add(geometry));
    view.dispose();
    for (const geometry of fused) expect(freed.has(geometry)).toBe(true);
    for (const geometry of Object.values(shapes)) expect(freed.has(geometry)).toBe(false);
  });
});

describe('végétation en lot (chemin gardé pour la mesure)', () => {
  it('compte un appel au pilote par exemplaire montré', () => {
    const view = build(kitWith(standardShapes(), 'lot'));
    const lot = view.group.children.find(
      (o): o is BatchedMesh => o instanceof BatchedMesh && o.name === 'vegetation',
    );
    if (lot === undefined) throw new Error('lot absent');
    const others = view.calls - 1;
    expect(view.driverCalls().main).toBe(others + lot.instanceCount);
    view.crownSlots[0]?.slot.show(false);
    expect(view.driverCalls().main).toBe(others + lot.instanceCount - 1);
  });

  it('retire un arbre abattu des deux lots et libère tout au déchargement', () => {
    const material = new MeshStandardMaterial();
    const batched = new MeshStandardMaterial();
    const kit = kitWith(standardShapes(), 'lot', material);
    const view = build({ ...kit, materials: { ...kit.materials, batched } });
    const lots = view.group.children.filter((o): o is BatchedMesh => o instanceof BatchedMesh);
    expect(lots).toHaveLength(2);
    // Le lot a son propre matériau: le programme instancié ne bascule pas d'un maillage à l'autre.
    for (const lot of lots) expect(lot.material).toBe(batched);
    expect(view.removeTree(1)).toBe(true);
    expect(view.crownSlots[1]?.slot.shown).toBe(false);
    expect(view.shadowSlots[1]?.shown).toBe(false);
    const freed = new Set<unknown>();
    for (const lot of lots) {
      const textures = lot as unknown as { _matricesTexture: Texture; _indirectTexture: Texture };
      for (const resource of [lot.geometry, textures._matricesTexture, textures._indirectTexture])
        resource.addEventListener('dispose', () => freed.add(resource));
    }
    view.dispose();
    expect(freed.size).toBe(6);
  });
});

describe('modèle semé aux attributs différents (gabarit)', () => {
  it('ramène le modèle à la disposition commune', () => {
    const form = plantForm(oddTree(), 'arbre-bizarre');
    expect(Object.keys(form.attributes).sort()).toEqual(['aInk', 'color', 'normal', 'position']);
    expect(form.index?.count).toBe(36);
    expect(form.getAttribute('color').itemSize).toBe(3);
    expect(form.getAttribute('color').getX(0)).toBeCloseTo(200 / 255, 5);
    const delivered = deliveredTree();
    expect(plantForm(delivered, 'arbre')).toBe(delivered);
  });

  for (const path of ['fusion', 'lot'] as const)
    it(`construit la tuile avec un arbre exporté autrement (${path})`, () => {
      const normal = build(kitWith(standardShapes(), path));
      const odd = build(kitWith({ ...standardShapes(), 'fake-tree': oddTree() }, path));
      expect(odd.plantError).toBeNull();
      expect(odd.triangles).toBe(normal.triangles);
      expect(odd.crownSlots.length).toBe(normal.crownSlots.length);
    });

  it('montre la tuile sans sa végétation quand un modèle est illisible, avec un message clair', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = new BufferGeometry();
    broken.setAttribute('normal', new BufferAttribute(new Float32Array(9), 3));
    const view = build(kitWith({ ...standardShapes(), 'fake-tree-far': broken }, 'fusion'));
    expect(view.plantError).toContain('fake-tree-far');
    expect(errors).toHaveBeenCalledTimes(1);
    expect(String(errors.mock.calls[0]?.[0])).toContain(`Tuile ${String(TILE)}`);
    expect(named(view, 'vegetation')).toBeUndefined();
    expect(view.crownSlots).toHaveLength(0);
    // Le sol et le reste du décor sont là.
    expect(view.group.children.some((o) => o.name === 'sol')).toBe(true);
    expect(view.calls).toBe(view.driverCalls().main);
  });
});

describe('bascule du chemin à l’exécution (outil de mesure)', () => {
  it('change le chemin et la révision vue par les grands lieux', () => {
    const revision = vegetationRevision();
    setVegetationPath('lot');
    expect(vegetationPath(HARVEST_LOOK)).toBe('lot');
    expect(vegetationRevision()).toBe(revision + 1);
    setVegetationPath(null);
    expect(vegetationPath(HARVEST_LOOK)).toBe(HARVEST_LOOK.semis.path);
  });
});

describe('houppiers d’Aubrune sur le chemin fusionné', () => {
  let aubrune: AubruneTiles;
  beforeAll(async () => {
    aubrune = await buildAubrune();
  }, 30_000);

  /** Une tuile construite et un de ses arbres (pied au milieu de sa boîte). */
  function someTree(): { view: TileView; index: number; feet: Vector3 } {
    for (const tile of aubrune.place.loadedTiles()) {
      const view = aubrune.place.tileView(tile);
      const index = view?.crownBoxes.findIndex((box) => box !== undefined) ?? -1;
      const box = view?.crownBoxes[index];
      if (view === undefined || box === undefined) continue;
      return {
        view,
        index,
        feet: new Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2),
      };
    }
    throw new Error('aucun arbre semé');
  }

  const step = (dt: number, feet: readonly Vector3[]): void => {
    const reach = Math.hypot(map.width, map.height);
    aubrune.place.update(dt, map.width / 2, map.height / 2, reach, 0, feet, { x: 0, y: 1, z: 0 });
  };
  const ghosts = (view: TileView): Mesh[] =>
    view.group.children.filter((o): o is Mesh => o instanceof Mesh && o.name === 'houppier-fondu');

  it('efface le houppier devant le joueur puis le rend, sa copie à la même pose', () => {
    const { view, index, feet } = someTree();
    const crown = view.crownSlots[index];
    if (crown === undefined) throw new Error('houppier absent');
    expect(view.path).toBe('fusion');
    step(0.016, [feet]);
    expect(crown.slot.shown).toBe(false);
    const copy = ghosts(view).find((mesh) => mesh.geometry === crown.geometry);
    expect(copy).toBeDefined();
    copy?.updateMatrix();
    expect(copy?.matrix.equals(crown.pose) ?? false).toBe(true);
    for (let i = 0; i < 10; i++) step(1, []);
    expect(crown.slot.shown).toBe(true);
    expect(ghosts(view)).toHaveLength(0);
    expect(aubrune.place.stats().fading).toBe(0);
  });

  it('le garde effacé devant le joueur quand une scène regarde à côté, sans refaire sa copie', () => {
    const { view, index, feet } = someTree();
    const crown = view.crownSlots[index];
    if (crown === undefined) throw new Error('houppier absent');
    // À moins de 10 m, mais que cet arbre ne cache pas.
    const beside = feet.clone().add(new Vector3(8, 0, 0));
    for (const subjects of [
      [feet, beside],
      [beside, feet],
    ]) {
      step(0.016, subjects);
      const copy = ghosts(view).find((mesh) => mesh.geometry === crown.geometry);
      expect(copy).toBeDefined();
      for (let i = 0; i < 40; i++) step(0.05, subjects);
      expect(crown.slot.shown).toBe(false);
      expect(ghosts(view)).toContain(copy);
      expect((copy?.material as Material).opacity).toBeLessThan(0.5);
      for (let i = 0; i < 10; i++) step(1, []);
      expect(crown.slot.shown).toBe(true);
    }
  });

  it('retire un arbre abattu en plein fondu: la copie part, il ne revient pas', () => {
    const { view, index, feet } = someTree();
    step(0.016, [feet]);
    expect(ghosts(view).length).toBeGreaterThan(0);
    expect(view.removeTree(index)).toBe(true);
    step(0.016, []);
    for (let i = 0; i < 10; i++) step(1, []);
    expect(view.crownSlots[index]?.slot.shown).toBe(false);
    expect(view.shadowSlots[index]?.shown ?? false).toBe(false);
    expect(ghosts(view)).toHaveLength(0);
  });

  it('libère les géométries fusionnées des tuiles à la sortie du lieu', () => {
    const fused: BufferGeometry[] = [];
    aubrune.place.root.traverse((object) => {
      if (object instanceof Mesh && object.userData.fused === true)
        fused.push(object.geometry as BufferGeometry);
    });
    expect(fused.length).toBeGreaterThan(50);
    const sources = ['oak-tree', 'oak-tree-far', 'birch-tree-shade'].map((model) =>
      aubrune.models.geometryOf(model),
    );
    const freed = new Set<BufferGeometry>();
    for (const geometry of [...fused, ...sources])
      geometry?.addEventListener('dispose', () => freed.add(geometry));
    const before = aubrune.place.stats().geometries;
    expect(before).toBeGreaterThan(0);
    aubrune.place.dispose();
    for (const geometry of fused) expect(freed.has(geometry)).toBe(true);
    for (const geometry of sources) if (geometry !== null) expect(freed.has(geometry)).toBe(false);
    expect(aubrune.place.stats().geometries).toBe(0);
  });
});
