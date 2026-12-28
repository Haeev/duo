// Façades d'Hautefonte sur le vrai plan (revue du 2026-12-28): la travée de porte au droit du
// passage où l'on entre (S15), le nom d'un commerce tenu et ses heures (S15, S31), le pied de la
// tour de l'Horloge (S11), le pied de mur d'un immeuble effacé (S16).
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../../src/donnees/charger';
import { hostOf } from '../../src/rendu/encre/lumieres';
import { lampHosts, tradingHouses, type TradingHouse } from '../../src/rendu/lieu/eclairage';
import {
  CITY_SETTINGS,
  PAINTED_KIND,
  SHOP_SETTINGS,
} from '../../src/rendu/lieu/reglages-immeubles';
import {
  buildingsByTile,
  type BuildingShape,
  type FacadeQuad,
  placeSigns,
} from '../../src/rendu/lieu/terrain-rendu';
import { GeometryBuilder } from '../../src/rendu/lieu/geometrie';
import { fitBays } from '../../src/rendu/lieu/travees';
import { openHautefonte } from '../aides-hautefonte';
import { Color } from 'three';

let content: Content;
let place: PlaceContent;
let houses: ReadonlyMap<string, TradingHouse>;
let shapes: Map<string, BuildingShape>;

beforeAll(async () => {
  content = await openHautefonte();
  const found = content.places.hautefonte;
  if (found === undefined) throw new Error('Hautefonte absente');
  place = found;
  houses = tradingHouses(content, place);
  shapes = new Map(
    [...buildingsByTile(place.map, undefined, houses).values()].flat().map((s) => [s.id, s]),
  );
}, 20_000);

/** Limites des travées d'un lot peint, en mètres le long du lot. */
function edges(quad: FacadeQuad): number[] {
  const out = [0];
  for (const run of quad.runs ?? [])
    for (let i = 0; i < run.bays; i++) out.push((out.at(-1) ?? 0) + run.bay);
  return out;
}

/** Milieu de la travée de porte d'un immeuble, sur la carte. */
function paintedDoor(shape: BuildingShape): { x: number; y: number; width: number } | null {
  for (const quad of shape.facades ?? []) {
    if (quad.door < 0) continue;
    const length = Math.hypot(quad.x1 - quad.x0, quad.z1 - quad.z0);
    const cuts = edges(quad);
    const i = cuts.findIndex((from, k) => quad.door >= from && quad.door < (cuts[k + 1] ?? 0));
    const from = cuts[i] ?? 0;
    const to = cuts[i + 1] ?? 0;
    const t = (from + to) / 2 / length;
    return {
      x: quad.x0 + (quad.x1 - quad.x0) * t,
      y: quad.z0 + (quad.z1 - quad.z0) * t,
      width: to - from,
    };
  }
  return null;
}

describe('travée de porte', () => {
  it('range des travées entières de part et d’autre de la porte, sans travée naine', () => {
    for (const [left, right] of [
      [14, 14],
      [32.5, 4.5],
      [16.25, 3.25],
      [4, 4],
      [1.8, 12],
    ] as const) {
      const runs = fitBays(left, right, 3.6);
      const door = runs.find((r) => r.door);
      if (door === undefined) throw new Error('porte absente');
      const before = runs.slice(0, runs.indexOf(door)).reduce((s, r) => s + r.bay * r.bays, 0);
      expect(before + door.bay / 2).toBeCloseTo(left, 6);
      expect(runs.reduce((s, r) => s + r.bay * r.bays, 0)).toBeCloseTo(left + right, 6);
      for (const r of runs) expect(r.bay).toBeGreaterThan(1.9);
      for (const r of runs) expect(r.bay).toBeLessThan(5.4);
    }
  });

  it('est au droit de la porte du plan, celle du passage quand on entre', () => {
    const wrong: string[] = [];
    for (const [id, building] of Object.entries(place.map.buildings ?? {})) {
      const shape = shapes.get(id);
      const { door } = building;
      if (shape?.facades === undefined || shape.landmark !== undefined || door === null) continue;
      const passage = Object.values(place.map.doors ?? {}).find(
        (d) => Math.hypot(d.x - door.x, d.y - door.y) < 1.5,
      );
      const real = passage ?? door;
      const drawn = paintedDoor(shape);
      const along = shape.doorSide === 'north' || shape.doorSide === 'south';
      const gap = drawn === null ? Infinity : Math.abs(along ? drawn.x - real.x : drawn.y - real.y);
      if (gap > 0.02) wrong.push(`${id}: ${gap.toFixed(2)} m`);
    }
    expect(wrong).toEqual([]);
  });

  it('les lanternes de la brasserie tombent sur les piédroits de son entrée', () => {
    const brasserie = shapes.get('brasserie');
    const door = brasserie === undefined ? null : paintedDoor(brasserie);
    if (door === null) throw new Error('porte absente');
    for (const id of ['lanterne-brasserie-n', 'lanterne-brasserie-s']) {
      const lamp = place.map.objects.find((o) => o.id === id);
      expect(Math.abs(Math.abs((lamp?.y ?? 0) - door.y) - door.width / 2)).toBeLessThan(0.3);
    }
  });
});

describe('commerce tenu', () => {
  it('la brasserie a son nom en façade et les heures de sa fiche; les autres vitrines, 21 h', () => {
    expect(houses.get('brasserie')).toEqual({
      name: 'BRASSERIE DU TERMINUS',
      from: 420,
      to: 1320,
    });
    const signs = placeSigns(place.map, houses).map((s) => (typeof s === 'string' ? s : s.text));
    expect(signs).toEqual(['HAUTEFONTE', 'BRASSERIE DU TERMINUS', "TOUR DE L'HORLOGE"]);
    const quads = shapes.get('brasserie')?.facades ?? [];
    const plates = shapes.get('brasserie')?.plates ?? [];
    const names = plates.filter((q) => q.plaque?.sign === 1);
    // Une enseigne par face de boutiques, aucune répétée sur la même face.
    expect(names.length).toBeGreaterThan(0);
    expect(new Set(names.map((q) => `${String(q.nx)},${String(q.nz)}`)).size).toBe(names.length);
    for (const quad of [...quads, ...plates]) expect(quad.hours).toEqual([420, 1320]);
    expect(SHOP_SETTINGS.night.closes).toBe(1260);
    expect(shapes.get('g-lampisterie-o-e')?.facades?.every((q) => q.hours === undefined)).toBe(
      true,
    );
  });

  it('ses lanternes la suivent, celles d’un autre immeuble non', () => {
    const hosts = lampHosts(content, 'hautefonte');
    const carrier = (id: string): string | undefined => {
      const lamp = place.map.objects.find((o) => o.id === id);
      return lamp === undefined ? 'absente' : hostOf(lamp.x, lamp.y, hosts);
    };
    expect(carrier('lanterne-brasserie-n')).toBe('brasserie');
    expect(carrier('lanterne-brasserie-s')).toBe('brasserie');
    expect(carrier('ville-depot-lanterne-1')).toBeUndefined();
  });

  it('les heures passent exactes au nuanceur avec le tirage du lot', () => {
    const quad = shapes.get('brasserie')?.facades?.[0];
    if (quad === undefined) throw new Error('lot absent');
    const builder = new GeometryBuilder(true);
    builder.facade(quad, new Color('#fff'));
    const packed = builder.build()?.getAttribute('aSpan').getZ(0) ?? 0;
    expect(Math.floor(packed / 256) * 10).toBe(1320);
    expect((Math.floor(packed) % 256) * 10).toBe(420);
  });
});

describe('pied de la tour de l’Horloge', () => {
  it('a, sur la face de sa porte, une porte à marche, une plaque à son nom et une horloge basse', () => {
    const tower = shapes.get('tour-horloge');
    if (tower === undefined) throw new Error('tour absente');
    const south = 344;
    const quads = (tower.plates ?? []).filter((q) => q.nz === 1 && q.z0 > south);
    expect(quads.some((q) => q.plaque?.sign === 2)).toBe(true);
    const low = quads.find((q) => q.dial !== undefined);
    expect(low?.dial?.y).toBeGreaterThan(4);
    expect(low?.dial?.y).toBeLessThan(6.5);
    // Rien ne s'avance de plus de 0,6 m sur le trottoir, et la porte est au droit de celle du plan.
    const front = tower.walls.filter((w) => w.z + w.d / 2 > south + 0.01 && w.w < 5);
    expect(front.length).toBeGreaterThan(4);
    for (const w of front) expect(w.z + w.d / 2).toBeLessThan(south + 0.6);
    expect(front.some((w) => Math.abs(w.x - 161) < 0.01 && w.base === 0 && w.h < 0.25)).toBe(true);
  });
});

describe('immeuble effacé', () => {
  it('le fond est une nature peinte à lui, plus claire que le noir d’avant', () => {
    expect(new Set(Object.values(PAINTED_KIND)).size).toBe(Object.keys(PAINTED_KIND).length);
    const stone = new Color(CITY_SETTINGS.hollow.color);
    expect(stone.g).toBeGreaterThan(new Color('#2E2A27').g * 4);
    expect(CITY_SETTINGS.hollow.foot.height).toBeCloseTo(0.5, 6);
    expect(CITY_SETTINGS.hollow.foot.inset).toBeGreaterThan(0.03);
  });
});
