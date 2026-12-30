// Arbres nus en hiver, posés comme semés: pas de bois feuillu derrière des chênes nus. L'ombre d'un
// arbre semé est celle de ses branches là où l'on marche, la forme allégée au fond du bois hors jeu
// (c'est là que se dépensent les triangles).
import { BoxGeometry, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { SEASONS } from '../../src/donnees/schemas/temps';
import { DECOR_MANIFEST, stateModel } from '../../src/rendu/lieu/decors-manifeste';
import { HARVEST_LOOK } from '../../src/rendu/lieu/reglages-recoltes';
import { harvestSignature, objectState, placeStates } from '../../src/rendu/lieu/recoltes';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { groundField, tileDecor } from '../../src/rendu/lieu/terrain-rendu';
import { buildTile, type TileKit, type TileView } from '../../src/rendu/lieu/tuile';
import { createPlaceState } from '../../src/simulation/noyau/monde';
import { gameContent, newSim } from '../aides';
import { DECOR_TARGET } from './plafonds';
import { HOT } from './points-charges';
import { buildAubruneView, type PlaceView } from './vue-aubrune';

const content = gameContent();

/** Une partie neuve au premier jour de cette saison. */
function lookIn(season: (typeof SEASONS)[number]): Parameters<typeof objectState>[0] {
  const { world } = newSim(content);
  world.common.day = SEASONS.indexOf(season) * content.settings.clock.seasonDays + 1;
  return { content, world };
}

const aubrune = content.places.aubrune;
if (aubrune === undefined) throw new Error('aubrune absente');

/** Nombre de tuiles de la carte. */
const count = Math.ceil(aubrune.map.width / 32) * Math.ceil(aubrune.map.height / 32);

describe('arbres posés en hiver', () => {
  const winter = lookIn('winter');
  const state = (
    brick: 'harvest' | 'gather' | null,
    states: Parameters<typeof objectState>[2],
    at = winter,
  ): string | null => {
    const prop = Object.values(content.props).find(
      (p) =>
        stateModel(p.model, 'winter') !== null &&
        p.model !== 'garden-gone-wild' &&
        (brick === null ? p.bricks.length === 0 : p.bricks.some((b) => b.brick === brick)),
    );
    if (prop === undefined) throw new Error(`pas d'arbre à ${String(brick)}`);
    return objectState(at, prop.bricks, states, undefined, prop.model);
  };

  it('un arbre est nu, qu’il se récolte ou non, prêt, entamé ou cueilli', () => {
    expect(state(null, undefined)).toBe('winter');
    expect(state('harvest', undefined)).toBe('winter');
    expect(state('harvest', { harvest: { work: 1, back: null } })).toBe('winter');
    expect(state('gather', { gather: { left: 0, refillAt: 1e9 } })).toBe('winter');
  });

  it('une souche reste une souche', () => {
    expect(state('harvest', { harvest: { work: 0, back: 1e9 } })).toBe('stump');
  });

  it('les autres saisons ne changent pas', () => {
    for (const season of ['spring', 'summer', 'autumn'] as const) {
      expect(state(null, undefined, lookIn(season)), season).toBeNull();
      expect(state('harvest', { harvest: { work: 1, back: null } }, lookIn(season))).toBe(
        HARVEST_LOOK.states.worked,
      );
    }
  });

  it('tous ceux d’Aubrune le montrent, et l’empreinte change avec la saison', () => {
    const fresh = createPlaceState(content, aubrune);
    const shown = placeStates(winter, aubrune, fresh);
    const trees = aubrune.map.objects.filter(
      (o) => stateModel(content.props[o.type]?.model ?? '', 'winter') !== null,
    );
    expect(trees.length).toBeGreaterThan(10);
    expect(trees.filter((o) => shown.get(o.id) !== 'winter')).toEqual([]);
    expect(harvestSignature(winter, aubrune, fresh)).not.toBe(
      harvestSignature(lookIn('autumn'), aubrune, fresh),
    );
  });
});

describe('arbres semés en hiver', () => {
  const { map } = aubrune;
  const field = groundField(map);
  const beyond = HARVEST_LOOK.semis.light?.beyond ?? 0;
  /** Une tuile de lisière: des arbres près du chemin et d'autres au fond du bois. */
  const edge = Array.from({ length: count }, (_, tile) => tile).find((tile) => {
    const trees = tileDecor(field, map, tile).trees.filter((t) => t.stump !== true);
    const deep = trees.filter((t) => (t.away ?? 0) > beyond).length;
    return deep > 5 && trees.length - deep > 5;
  });
  if (edge === undefined) throw new Error('pas de lisière');
  const box = new BoxGeometry(1, 2, 1);
  const material = new MeshStandardMaterial();
  const build = (winter: boolean): TileView => {
    const kit: TileKit = {
      map,
      field,
      settings: TILE_SETTINGS,
      buildings: new Map(),
      materials: { ground: material, water: material, instanced: material, glass: material },
      shapes: { box, trunk: box, blob: box },
      plants: { geometryOf: () => box, winter: () => winter },
      // Un maillage par forme, à son nom.
      look: { ...HARVEST_LOOK, semis: { ...HARVEST_LOOK.semis, path: 'instances' } },
    };
    const work = buildTile(kit, edge);
    for (;;) {
      const step = work.next();
      if (step.done === true) return step.value;
    }
  };
  const drawn = (view: TileView): Set<string> =>
    new Set(
      view.group.children
        .filter((o): o is Mesh => o instanceof Mesh)
        .map((o) => o.name)
        .filter((name) => /-(tree)/.test(name)),
    );
  const isWinter = (name: string): boolean =>
    Object.values(DECOR_MANIFEST.models).some((sheet) => sheet.states?.winter === name);

  it('ne montre que des branches nues; leur ombre là où l’on marche, l’ombre allégée au fond', () => {
    const names = [...drawn(build(true))].filter((n) => !n.includes('stump'));
    const shown = names.filter((n) => !n.endsWith('-ombre'));
    const shades = names.filter((n) => n.endsWith('-ombre')).map((n) => n.slice(0, -6));
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.filter((n) => !isWinter(n))).toEqual([]);
    expect(shades.some(isWinter)).toBe(true);
    expect(shades.filter((n) => !isWinter(n) && !n.endsWith('-shade'))).toEqual([]);
    expect(shades.some((n) => n.endsWith('-shade'))).toBe(true);
  });

  it('l’ombre du fond du bois ne dépasse pas les branches: pas de nappe pleine contre la lisière', () => {
    const widest = (view: TileView): number => {
      let most = 0;
      for (const mesh of view.group.children)
        if (mesh instanceof InstancedMesh && mesh.name.endsWith('-shade-ombre'))
          for (let i = 0; i < mesh.count; i++) {
            const pose = new Matrix4();
            mesh.getMatrixAt(i, pose);
            most = Math.max(most, pose.getMaxScaleOnAxis());
          }
      return most;
    };
    expect(widest(build(false))).toBeGreaterThan(0);
    expect(widest(build(true))).toBeLessThan(widest(build(false)) / 2);
  });

  it('ne montre aucune branche nue le reste de l’année', () => {
    expect([...drawn(build(false))].filter((n) => isWinter(n.replace('-ombre', '')))).toEqual([]);
  });
});

describe('Aubrune en hiver, à la caméra du jeu', () => {
  const season = { winter: true };
  let view: PlaceView;
  beforeAll(async () => {
    view = await buildAubruneView(season);
  }, 20_000);

  it('tient la cible du décor, à l’arrêt et pendant que la caméra tourne', () => {
    const over: string[] = [];
    const check = (name: string, triangles: number): void => {
      if (triangles > DECOR_TARGET) over.push(`${name}: ${String(Math.round(triangles))}`);
    };
    for (const [name, x, y] of HOT) {
      view.look(x, y, 28, 450);
      check(name, view.count().triangles);
    }
    for (const { triangles } of view.spin(44, 97.5, 28, 450)) check('tw5 en tournant', triangles);
    expect(over).toEqual([]);
  });

  it('aucun arbre semé ne pousse devant la porte d’un bâtiment', () => {
    const { kit } = view.tiled as unknown as { kit: TileKit };
    const doors = Object.entries(kit.map.buildings ?? {}).flatMap(([id, { door }]) =>
      door === null ? [] : [{ id, ...door }],
    );
    expect(doors.length).toBeGreaterThan(10);
    const blocked: string[] = [];
    let trees = 0;
    for (let tile = 0; tile < count; tile++) {
      const decor = tileDecor(kit.field, kit.map, tile, kit.settings, kit.keepOut ?? null);
      trees += decor.trees.length;
      for (const { x, z } of decor.trees)
        for (const door of doors)
          if (Math.abs(x - door.x) < 3 && Math.abs(z - door.y) < 3)
            blocked.push(`${door.id}: arbre en ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
    expect(trees).toBeGreaterThan(1000);
    expect(blocked).toEqual([]);
  });

  it('refait les tuiles déjà montrées quand la saison change, sans les retirer d’abord', () => {
    view.look(60, 60, 28, 720);
    const winter = view.count().triangles;
    const tiles = view.tiled.stats().loaded;
    season.winter = false;
    view.tiled.update(0.016, 60, 60, 1, 0, [], { x: 0, y: 1, z: 0 });
    expect(view.tiled.stats().pending).toBeGreaterThan(0);
    expect(view.tiled.stats().loaded).toBeGreaterThan(0);
    view.look(60, 60, 28, 720);
    expect(view.tiled.stats().loaded).toBe(tiles);
    expect(view.count().triangles).not.toBe(winter);
  });
});
