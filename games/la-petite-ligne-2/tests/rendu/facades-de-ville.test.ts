// Façades d'Hautefonte sur le vrai plan (revue du 2026-12-28): la travée de porte au droit du
// passage où l'on entre (S15), le nom d'un commerce tenu et ses heures (S15, S31), le pied de la
// tour de l'Horloge (S11), le pied de mur d'un immeuble effacé (S16).
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../../src/donnees/charger';
import { hostOf } from '../../src/rendu/encre/lumieres';
import {
  lampHosts,
  openHouses,
  tradingHouses,
  type TradingHouse,
} from '../../src/rendu/lieu/eclairage';
import {
  CITY_SETTINGS,
  HOUSE_SHIFT,
  PAINTED_KIND,
  SHOP_SETTINGS,
} from '../../src/rendu/lieu/reglages-immeubles';
import { placeSigns } from '../../src/rendu/lieu/immeubles-ville';
import {
  buildingsByTile,
  type BuildingShape,
  type FacadeQuad,
} from '../../src/rendu/lieu/terrain-rendu';
import { GeometryBuilder } from '../../src/rendu/lieu/geometrie';
import { fitBays } from '../../src/rendu/lieu/travees';
import { TILE_SIZE } from '../../src/donnees/carte';
import type { ShopDef } from '../../src/donnees/schemas/commerce';
import { drain } from '../../src/rendu/lieu/etapes';
import { buildTile, type TileKit } from '../../src/rendu/lieu/tuile';
import { createWorld } from '../../src/simulation/noyau/monde';
import { buildPlace } from './tuiles-aubrune';
import { openHautefonte } from '../aides-hautefonte';
import { Color } from 'three';
import { litWindows } from '../../src/rendu/lieu/atlas-facades';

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
  it('la brasserie a son nom en façade et son rang; les autres vitrines sont anonymes, 21 h', () => {
    expect(houses.get('brasserie')).toEqual({
      name: 'BRASSERIE DU TERMINUS',
      shops: ['brasserie-du-terminus'],
      slot: 0,
    });
    // Le kiosque est tenu aussi: ses lampes le suivent, mais il n'a pas de vitrine peinte.
    expect(houses.get('kiosque')?.slot ?? -1).toBe(-1);
    const signs = placeSigns(place.map, houses).map((s) => (typeof s === 'string' ? s : s.text));
    expect(signs).toEqual(['HAUTEFONTE', 'BRASSERIE DU TERMINUS', "TOUR DE L'HORLOGE"]);
    const quads = shapes.get('brasserie')?.facades ?? [];
    const plates = shapes.get('brasserie')?.plates ?? [];
    const names = plates.filter((q) => q.plaque?.sign === 1);
    // Une enseigne par face de boutiques, aucune répétée sur la même face.
    expect(names.length).toBeGreaterThan(0);
    expect(new Set(names.map((q) => `${String(q.nx)},${String(q.nz)}`)).size).toBe(names.length);
    for (const quad of [...quads, ...plates]) expect(quad.slot).toBe(0);
    expect(SHOP_SETTINGS.night.closes).toBe(1260);
    expect(shapes.get('g-lampisterie-o-e')?.facades?.every((q) => q.slot === undefined)).toBe(true);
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

  it('le rang passe exact au nuanceur avec le tirage du lot', () => {
    const quad = shapes.get('brasserie')?.facades?.[0];
    if (quad === undefined) throw new Error('lot absent');
    const builder = new GeometryBuilder(true);
    builder.facade(quad, new Color('#fff'));
    const packed = builder.build()?.getAttribute('aSpan').getZ(0) ?? 0;
    expect(Math.floor(packed)).toBe(1);
    expect((packed % 1) * 256).toBe(Math.floor((packed % 1) * 256));
    expect(builder.build()?.getAttribute('aFacade').getX(0)).toBeGreaterThanOrEqual(HOUSE_SHIFT);
  });

  it('s’éclaire comme la simulation l’entend: heures de la fiche, minuit, histoire', () => {
    const world = createWorld(content, 1, [
      { id: 'a', name: 'A' },
      { id: 'b', name: 'B' },
    ]);
    world.common.place = 'hautefonte';
    const shop = place.shops['brasserie-du-terminus'];
    if (shop === undefined) throw new Error('fiche absente');
    const openAt = (minutes: number, sheet: Partial<ShopDef> = {}): boolean => {
      world.minutes = minutes;
      const changed = {
        ...place,
        shops: { ...place.shops, [shop.id]: { ...shop, ...sheet } },
      };
      return openHouses({ content, world }, changed, houses).has('brasserie');
    };
    const { from, to } = shop.hours;
    expect([from - 1, from, to - 1, to].map((m) => openAt(m))).toEqual([false, true, true, false]);
    const night = { hours: { from: 1200, to: 120 } };
    expect([1199, 1200, 1439, 0, 119, 120].map((m) => openAt(m, night))).toEqual([
      false,
      true,
      true,
      true,
      true,
      false,
    ]);
    expect(openAt(from, { when: [{ type: 'time_is', from: 0, to: 1 }] })).toBe(false);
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

describe('murs mitoyens', () => {
  it('chaque souche est au droit d’un joint de lots, sur les deux grandes faces', () => {
    let stacks = 0;
    for (const shape of shapes.values()) {
      const quads = shape.facades ?? [];
      const alongX = shape.rect.w >= shape.rect.h;
      const joints = (sign: number): number[] =>
        quads
          .filter((q) => (alongX ? q.nz : q.nx) === sign)
          .flatMap((q) => (alongX ? [q.x0, q.x1] : [q.z0, q.z1]));
      if (shape.roof?.paint !== 'zinc' || quads.some((q) => q.edifice === true)) continue;
      if (joints(1).length <= 2) continue;
      for (const box of shape.roofBoxes ?? []) {
        if (box.color !== CITY_SETTINGS.chimney.color) continue;
        stacks += 1;
        const at = alongX ? box.x : box.z;
        for (const sign of [1, -1])
          expect(
            Math.min(...joints(sign).map((j) => Math.abs(j - at))),
            `${shape.id}, face ${String(sign)}`,
          ).toBeLessThan(0.01);
      }
    }
    expect(stacks).toBeGreaterThan(10);
  });
});

describe('immeuble effacé', () => {
  it('pose sous chaque immeuble une emprise en pierre hachurée et un pied de mur, qui restent', async () => {
    const { place: tiled } = await buildPlace(content, 'hautefonte');
    const { kit } = tiled as unknown as { kit: TileKit };
    const { foot } = CITY_SETTINGS.hollow;
    const cols = Math.ceil(place.map.width / TILE_SIZE);
    for (const id of ['brasserie', 'siege', 'g-lampisterie-o-e']) {
      const shape = shapes.get(id);
      if (shape === undefined) throw new Error(id);
      const { x, y, w, h } = shape.rect;
      const tile = Math.floor((y + h / 2) / TILE_SIZE) * cols + Math.floor((x + w / 2) / TILE_SIZE);
      const view = drain(buildTile(kit, tile));
      const mesh = view.fading.find((f) => f.mesh.name === 'facades');
      if (mesh === undefined) throw new Error('façades absentes');
      const { geometry } = mesh;
      const at = geometry.getAttribute('position');
      const kind = geometry.getAttribute('aFacade');
      const ranges = (mesh as unknown as { ranges: Map<string, { start: number; count: number }> })
        .ranges;
      const fades = (i: number): boolean =>
        [...ranges.values()].some((r) => i >= r.start && i < r.start + r.count);
      // Les sommets au sol, hors de toute partie qui s'efface: la dalle, puis le pied des murs.
      const slab: number[] = [];
      const wall: { x: number; z: number }[] = [];
      for (let i = 0; i < (geometry.index?.count ?? 0); i++) {
        const v = geometry.index?.getX(i) ?? 0;
        const [px, py, pz] = [at.getX(v), at.getY(v), at.getZ(v)];
        if (px < x || px > x + w || pz < y || pz > y + h || fades(i)) continue;
        if (kind.getX(v) === PAINTED_KIND.hollow) slab.push(px);
        else if (kind.getX(v) === PAINTED_KIND.plain && Math.abs(py - foot.height) < 1e-4)
          wall.push({ x: px, z: pz });
      }
      expect(Math.max(...slab) - Math.min(...slab), id).toBeCloseTo(w - foot.inset * 2, 3);
      // En retrait derrière le nu des façades: caché tant que l'immeuble est plein.
      expect(Math.min(...wall.map((p) => p.x)) - x, id).toBeCloseTo(foot.inset, 3);
      // La porte où l'on entre reste ouverte; un immeuble où l'on n'entre pas a son mur entier.
      const door = shape.entrance;
      expect(door === undefined, id).toBe(id === 'g-lampisterie-o-e');
      if (door !== undefined) {
        const near = wall.map((p) => Math.hypot(p.x - door.x, p.z - door.y));
        expect(Math.min(...near), id).toBeGreaterThan(foot.door / 2 - 0.01);
        expect(Math.min(...near), id).toBeLessThan(foot.door / 2 + 0.7);
      }
      view.dispose();
    }
  }, 20_000);

  it('est plus clair que le noir d’avant', () => {
    const stone = new Color(CITY_SETTINGS.hollow.color);
    expect(stone.g).toBeGreaterThan(new Color('#2E2A27').g * 4);
    expect(new Set(Object.values(PAINTED_KIND)).size).toBe(Object.keys(PAINTED_KIND).length);
  });
});

describe('fenêtres allumées la nuit', () => {
  it('s’éteignent peu à peu de 19 h à 1 h, jamais toutes, sans saut à minuit', () => {
    let last = 1;
    for (let minutes = 1140; minutes <= 1500; minutes += 5) {
      const share = litWindows(minutes % 1440);
      expect(share).toBeLessThan(last);
      expect(last - share).toBeLessThan(0.25);
      last = share;
    }
    for (let minutes = 0; minutes < 1440; minutes++) {
      expect(litWindows(minutes)).toBeGreaterThan(0.1);
      expect(litWindows(minutes)).toBeLessThan(0.8);
    }
    expect(litWindows(1350)).toBeGreaterThan(0.6);
    expect(litWindows(1439.99)).toBeCloseTo(litWindows(0), 2);
  });

  it('sont les mêmes chez les deux joueurs: chacun construit la ville de son côté', () => {
    // Le tirage d'une fenêtre tient à son lot, écrit dans la géométrie; l'heure est celle du monde.
    const draws = (): number[] =>
      [...buildingsByTile(place.map, undefined, houses).values()].flat().flatMap((shape) =>
        (shape.facades ?? []).flatMap((quad) => {
          const builder = new GeometryBuilder(true);
          builder.facade(quad, new Color('#fff'));
          return [...(builder.build()?.getAttribute('aSpan').array ?? [])];
        }),
      );
    const host = draws();
    expect(new Set(host).size).toBeGreaterThan(50);
    expect(draws()).toEqual(host);
  });
});
