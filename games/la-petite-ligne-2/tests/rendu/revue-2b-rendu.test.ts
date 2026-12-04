// Corrections de rendu de la revue visuelle n° 2 d'Aubrune (2026-12-04), second lot: l'aiguillage
// de la remise en branchement simple (N3), l'atelier vu par la baie de la forge (N6).
// Logique pure: aucun WebGL.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { tileGrid } from '../../src/donnees/carte';
import { MapSchema, type MapDef } from '../../src/donnees/schemas/lieu';
import { createInkUniforms, INK_HEARTH, InkMaterial } from '../../src/rendu/encre/matiere';
import { laidTracks, TrackPath } from '../../src/rendu/lieu/aiguillages';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import {
  type BoxItem,
  groundField,
  railPieces,
  tileDecor,
} from '../../src/rendu/lieu/terrain-rendu';
import { tileRect } from '../../src/rendu/lieu/tuiles';

const MAP = fileURLToPath(new URL('../../donnees/lieux/aubrune/carte.json', import.meta.url));
const map: MapDef = v.parse(MapSchema, JSON.parse(readFileSync(MAP, 'utf8')) as unknown);
const rail = TILE_SETTINGS.rail;
// L'aiguillage de la remise: la voie de la remise part de la ligne à (202, 97,5).
const ZONE = { x0: 190, x1: 224, y0: 88, y1: 101 };

function zoneTiles(): number[] {
  const { cols, rows } = tileGrid(map);
  const out: number[] = [];
  for (let tile = 0; tile < cols * rows; tile++) {
    const r = tileRect(map, tile);
    if (r.x1 > ZONE.x0 && r.x0 < ZONE.x1 && r.y1 > ZONE.y0 && r.y0 < ZONE.y1) out.push(tile);
  }
  return out;
}

const inZone = (b: BoxItem): boolean =>
  b.x >= ZONE.x0 && b.x < ZONE.x1 && b.z >= ZONE.y0 && b.z < ZONE.y1;

/** Bouts d'une boîte le long de sa longueur `w` (lacet: `atan2(-dy, dx)`). */
function ends(b: BoxItem): [number, number, number, number] {
  const hx = (Math.cos(b.yaw) * b.w) / 2;
  const hz = (-Math.sin(b.yaw) * b.w) / 2;
  return [b.x - hx, b.z - hz, b.x + hx, b.z + hz];
}

/** Deux rectangles posés (traverses: `w` en travers de la voie) se chevauchent-ils ? */
function overlap(a: BoxItem, b: BoxItem): boolean {
  const axes = (box: BoxItem): [number, number][] => [
    [Math.cos(box.yaw), -Math.sin(box.yaw)],
    [Math.sin(box.yaw), Math.cos(box.yaw)],
  ];
  const corners = (box: BoxItem): [number, number][] => {
    const [[ux, uy], [vx, vy]] = axes(box) as [[number, number], [number, number]];
    const out: [number, number][] = [];
    for (const su of [-1, 1])
      for (const sv of [-1, 1])
        out.push([
          box.x + (ux * su * box.w) / 2 + (vx * sv * box.d) / 2,
          box.z + (uy * su * box.w) / 2 + (vy * sv * box.d) / 2,
        ]);
    return out;
  };
  const ca = corners(a);
  const cb = corners(b);
  for (const [ax, ay] of [...axes(a), ...axes(b)]) {
    const pa = ca.map(([x, y]) => x * ax + y * ay);
    const pb = cb.map(([x, y]) => x * ax + y * ay);
    // Un centimètre de marge: deux traverses qui se touchent du bout ne se chevauchent pas.
    if (Math.max(...pa) < Math.min(...pb) + 0.01 || Math.max(...pb) < Math.min(...pa) + 0.01)
      return false;
  }
  return true;
}

describe('aiguillage de la remise (N3)', () => {
  const tracks = laidTracks(map);
  const remise = tracks.find((t) => t.id === 'remise');
  const planRemise = map.rails?.find((t) => t.id === 'remise');

  it('la voie de la remise quitte la ligne en tangente, au plus près du tracé du plan', () => {
    if (remise === undefined || planRemise === undefined)
      throw new Error('voie de la remise absente');
    const [a, b] = remise.points as [readonly [number, number], readonly [number, number]];
    // La pointe est sur la ligne, en amont du point de jonction du plan, et part dans son axe.
    expect(Math.abs(a[1] - 97.5)).toBeLessThan(0.01);
    expect(a[0]).toBeLessThan(202);
    expect(Math.abs(Math.atan2(b[1] - a[1], b[0] - a[0]))).toBeLessThan(0.03);
    // Le tracé posé ne s'écarte des points du plan que de quelques décimètres, et finit à la porte.
    const laid = new TrackPath(remise.points);
    for (const [x, y] of planRemise.points)
      expect(Math.abs(laid.project(x, y).lat), `${String(x)}, ${String(y)}`).toBeLessThan(0.35);
    expect(remise.points[remise.points.length - 1]).toEqual([220, 92.5]);
    // La simulation (draisine, trains) garde le tracé du plan, intact. Tracé changé le
    // 2026-12-04 (restes de la revue n° 2): la voie se redresse pour entrer dans l'axe de la remise.
    expect(planRemise.points).toEqual([
      [200, 97.5],
      [210, 95],
      [214, 93],
      [216, 92.5],
      [220, 92.5],
    ]);
  });

  it('aucun rail ne traverse une file de la ligne de part en part', () => {
    const pieces = zoneTiles()
      .flatMap((tile) => railPieces(map, tile))
      .filter(inZone);
    expect(pieces.length).toBeGreaterThan(40);
    let crossing = 0;
    for (const piece of pieces) {
      const [, az, , bz] = ends(piece);
      for (const line of [97.5 - rail.halfGauge, 97.5 + rail.halfGauge])
        if (Math.min(az, bz) < line - 0.02 && Math.max(az, bz) > line + 0.02) crossing++;
    }
    expect(crossing).toBe(0);
    // Deux lames effilées (pointe plus fine qu'un rail) et des pièces plus courtes que les rails
    // ordinaires: cœur, pattes de lièvre et contre-rails.
    const tips = pieces.filter((p) => p.d < rail.railWidth * 0.6);
    expect(tips.length).toBeGreaterThanOrEqual(2);
  });

  it('des traverses longues communes, aucune traverse sur une autre', () => {
    const field = groundField(map);
    const sleepers = zoneTiles()
      .flatMap((tile) => tileDecor(field, map, tile).boxes)
      .filter((b) => b.color === rail.sleeperColor && b.h === rail.sleeper.h)
      .filter(inZone);
    expect(sleepers.some((s) => s.w > rail.sleeper.w + 1.5)).toBe(true);
    for (let i = 0; i < sleepers.length; i++)
      for (let j = i + 1; j < sleepers.length; j++) {
        const a = sleepers[i];
        const b = sleepers[j];
        if (a === undefined || b === undefined) continue;
        expect(
          overlap(a, b),
          `${a.x.toFixed(2)},${a.z.toFixed(2)} / ${b.x.toFixed(2)},${b.z.toFixed(2)}`,
        ).toBe(false);
      }
  });

  it('la ligne garde ses rails et ses traverses ordinaires hors des branchements', () => {
    const ligne = tracks.find((t) => t.id === 'ligne');
    expect(ligne?.points).toEqual(map.rails?.find((t) => t.id === 'ligne')?.points);
  });
});

describe('baie de la forge (N6)', () => {
  it('le fond braise d’un foyer connu peint l’atelier, sans texture ni passe de plus', () => {
    const material = new InkMaterial(createInkUniforms());
    expect(material.fragmentShader).toContain('hearthRoom(vWorld, N, glow, uOwn.w)');
    // Aucune lecture de texture dans l'atelier peint.
    const body = material.fragmentShader.split('vec3 hearthRoom(')[1]?.split('\n}\n')[0] ?? '';
    expect(body.length).toBeGreaterThan(200);
    expect(body).not.toContain('texture(');
    material.onBeforeRender(undefined, undefined, undefined, undefined, {
      userData: {
        [INK_HEARTH]: { value: 1, bay: { x: 265.5, z: 106, halfWidth: 1.2, sill: 0 } },
      },
    });
    expect(material.uniforms.uBay?.value).toEqual(new Vector4(265.5, 106, 1.2, 0));
    expect((material.uniforms.uOwn?.value as Vector4).w).toBe(1);
    // Sans baie connue (autre maillage dessiné par le même matériau): l'ancien dégradé.
    material.onBeforeRender(undefined, undefined, undefined, undefined, { userData: {} });
    expect((material.uniforms.uBay?.value as Vector4).z).toBe(0);
  });
});
