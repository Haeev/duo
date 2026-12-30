// Relief en étages (ADR 0028), image: le sol se lève sur l'altitude, les marches et les murs se
// construisent, et sans étage rien ne change.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';
import { type BufferGeometry, Color, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { calculerEtages, EtagesSchema } from '../../outils/lieu/etages';
import { dossierPlan } from '../../outils/lieu/source';
import { AltitudeField } from '../../src/donnees/schemas/altitude-champ';
import { FOCUS_RISE, FocusRise } from '../../src/rendu/hauteur-visee';
import {
  liftGround,
  raiseBuilding,
  stairGeometry,
  storeyGeometry,
} from '../../src/rendu/lieu/etages';
import { GeometryBuilder } from '../../src/rendu/lieu/geometrie';
import { STOREY_LOOK } from '../../src/rendu/lieu/reglages-etages';
import { buildingShape } from '../../src/rendu/lieu/terrain-rendu';

const size = { width: 160, height: 224 };
const source = v.parse(
  EtagesSchema,
  JSON.parse(
    readFileSync(path.join(dossierPlan('combe-veilleuse'), 'dehors', 'etages.json'), 'utf8'),
  ),
);
const relief = calculerEtages(source, size.width, size.height);
const field = new AltitudeField(relief.altitude, size);

/** Triangles d'une géométrie: ses trois sommets, et la normale de son premier. */
function triangles(geometry: BufferGeometry): { points: Vector3[]; normal: Vector3 }[] {
  const at = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const index = geometry.index?.array ?? [];
  const out: { points: Vector3[]; normal: Vector3 }[] = [];
  for (let i = 0; i < index.length; i += 3)
    out.push({
      points: [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(at, index[i + k] ?? 0)),
      normal: new Vector3().fromBufferAttribute(normals, index[i] ?? 0),
    });
  return out;
}

describe('sol levé', () => {
  const plate = (): BufferGeometry => {
    const builder = new GeometryBuilder();
    builder.box({ x: 97, z: 153, base: 0, w: 1, h: 0.02, d: 1, yaw: 0, color: '#ffffff' });
    const geometry = builder.build();
    if (geometry === null) throw new Error('dalle vide');
    return geometry;
  };

  it('chaque sommet monte de l’altitude sous lui, et la normale suit la pente de la rue', () => {
    const flat = plate();
    const before = [...flat.getAttribute('position').array];
    const up = liftGround(flat, field).getAttribute('position');
    for (let i = 0; i < up.count; i++)
      expect(up.getY(i) - (before[i * 3 + 1] ?? 0)).toBeCloseTo(
        field.groundAt(up.getX(i), up.getZ(i)),
        5,
      );
    const n = new Vector3().fromBufferAttribute(flat.getAttribute('normal'), 0);
    expect(n.length()).toBeCloseTo(1, 5);
    expect(-n.x / n.y).toBeCloseTo(6.4 / 94, 2);
  });

  it('à l’altitude 0 partout, la géométrie reste identique au bit près', () => {
    const zero = new AltitudeField({ runs: [0, size.width * size.height] }, size);
    const [flat, lifted] = [plate(), liftGround(plate(), zero)];
    for (const name of ['position', 'normal'])
      expect(lifted.getAttribute(name).array).toEqual(flat.getAttribute(name).array);
    expect(
      storeyGeometry(new GeometryBuilder(), new Color(), zero, { x0: 0, y0: 0, x1: 160, y1: 224 }),
    ).toBeNull();
    const door = { x: 83, y: 149 };
    const shape = buildingShape('auberge', { rect: { x: 75, y: 139, w: 17, h: 10 }, door });
    expect(raiseBuilding(shape, door, zero)).toBe(shape);
  });
});

describe('escalier A en volume', () => {
  const stair = relief.altitude.stairs?.[0];
  if (stair === undefined) throw new Error('escalier absent');
  const builder = new GeometryBuilder();
  stairGeometry(builder, new Color(), { ...stair, rails: false }, field);
  const geometry = builder.build();
  if (geometry === null) throw new Error('escalier vide');
  const faces = triangles(geometry);

  it('47 contremarches de 17 cm à 0,5 cm près, deux paliers', () => {
    // Dessus des marches: les faces horizontales qui prennent toute la largeur.
    const wide = faces.filter(
      (f) =>
        f.normal.y > 0.999 &&
        Math.max(...f.points.map((p) => p.x)) - Math.min(...f.points.map((p) => p.x)) > 1.9,
    );
    const levels = [...new Set(wide.map((f) => Math.round((f.points[0]?.y ?? 0) * 1e4) / 1e4))];
    levels.sort((a, b) => a - b);
    expect(levels).toHaveLength(47);
    levels.forEach((y, k) => {
      expect(Math.abs(y - (levels[k - 1] ?? 0) - 0.17)).toBeLessThan(0.005);
    });
    const deep = wide.filter((f) => {
      const z = f.points.map((p) => p.z);
      return Math.max(...z) - Math.min(...z) > 1.2;
    });
    expect(new Set(deep.map((f) => f.points[0]?.y)).size).toBe(2);
  });

  it('chaque face tourne sa normale vers le dehors', () => {
    for (const { points, normal } of faces) {
      const [a, b, c] = points;
      if (a === undefined || b === undefined || c === undefined) continue;
      const turned = b.clone().sub(a).cross(c.clone().sub(a));
      expect(turned.dot(normal)).toBeGreaterThanOrEqual(0);
    }
    expect(faces.some((f) => f.normal.y < -0.5)).toBe(false);
  });
});

describe('murs de soutènement', () => {
  it('leur couronnement affleure l’étage, leur pied passe sous le sol d’en bas', () => {
    const geometry = storeyGeometry(new GeometryBuilder(), new Color(), field, {
      x0: 96,
      y0: 160,
      x1: 128,
      y1: 192,
    });
    if (geometry === null) throw new Error('mur absent');
    const at = geometry.getAttribute('position');
    let checked = 0;
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      if (z > 165.4) continue;
      const street = field.groundAt(x, 165);
      expect(y).toBeLessThan(street + STOREY_LOOK.wall.coping + 0.02);
      if (y > street) checked++;
    }
    expect(checked).toBeGreaterThan(30);
    geometry.computeBoundingBox();
    expect(geometry.boundingBox?.min.y).toBeLessThan(2);
  });

  it('une maison monte à l’altitude de sa porte; sa rue en pente lui laisse un soubassement', () => {
    const door = { x: 83, y: 149 };
    const shape = buildingShape('auberge', { rect: { x: 75, y: 139, w: 17, h: 10 }, door });
    const up = raiseBuilding(shape, door, field);
    const base = field.groundAt(83, 149);
    expect(up.wallHeight - shape.wallHeight).toBeCloseTo(base, 6);
    expect(up.walls).toHaveLength(shape.walls.length + 1);
    // La rue monte de 1,2 m d'un bout à l'autre de l'auberge: le pied suit le bout le plus bas.
    expect(up.walls.at(-1)?.base).toBeLessThan(field.groundAt(75, 149));
    // Porte à l'aval, au plus bas de sa rue: la maison pose sur le mur, sans soubassement.
    const low = { x: 105, y: 161 };
    const house = buildingShape('g8e', { rect: { x: 105, y: 157, w: 7, h: 8 }, door: low });
    expect(raiseBuilding(house, low, field).walls).toHaveLength(house.walls.length);
  });
});

describe('façade peinte', () => {
  it('monte avec sa maison, du pied à la corniche', () => {
    const door = { x: 83, y: 149 };
    const shape = buildingShape('auberge', { rect: { x: 75, y: 139, w: 17, h: 10 }, door });
    const face = {
      ...{ x0: 75, z0: 149, x1: 92, z1: 149, top: 9, nx: 0, nz: 1, variant: 0, ground: 4 },
      ...{ floor: 3, bay: 2, door: -1, seed: 0.5, color: '#ffffff' },
    };
    const up = raiseBuilding({ ...shape, facades: [face] }, door, field).facades?.[0];
    const base = field.groundAt(83, 149);
    expect(up?.top).toBeCloseTo(9 + base, 6);
    expect(up?.bottom).toBeCloseTo(base, 6);
  });
});

describe('hauteur visée', () => {
  it('monte sans saut, se pose d’un coup à l’arrivée, reste à 0 sans étage', () => {
    const rise = new FocusRise();
    expect(rise.update(1 / 60, 8)).toBe(8);
    let last = 8;
    for (let k = 0; k < 600; k++) {
      // La montée de l'escalier, au pas des marches: 0,56 m par seconde.
      const h = rise.update(1 / 60, 8 + (k / 60) * 0.56);
      expect(Math.abs(h - last)).toBeLessThan(0.1);
      last = h;
    }
    expect(8 + 10 * 0.56 - last).toBeLessThan(0.3);
    expect(rise.update(1 / 60, last + FOCUS_RISE.snap + 1)).toBe(last + FOCUS_RISE.snap + 1);
    const flat = new FocusRise();
    for (let k = 0; k < 100; k++) expect(flat.update(1 / 60, 0)).toBe(0);
  });
});
