// Les rames dans la rue d'Hautefonte, avec leur vrai modèle: celle qu'on vise, celle qui garde son
// exemplaire, sa lampe, sa girouette, ses gens, ce qui l'abrite, et la vue mesurée avec elles.
import '../../src/rendu/tramway/emprunts';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Box3, type Mesh, MeshStandardMaterial, type Object3D } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import type { PlayerIndex } from '../../src/donnees/schemas/communs';
import { INK_INNER } from '../../src/rendu/encre/matiere';
import { isMesh } from '../../src/rendu/fondu';
import { DecorModels } from '../../src/rendu/lieu/decors';
import { DECOR_MANIFEST, LATE_DECORS } from '../../src/rendu/lieu/decors-manifeste';
import { castOf, loadAt, seatsOf } from '../../src/rendu/tramway/equipage';
import { letterShape } from '../../src/rendu/tramway/girouette';
import { rideMoment } from '../../src/rendu/tramway/moment';
import { TramLayer } from '../../src/rendu/tramway/rames';
import type { Sim } from '../../src/simulation/noyau/pas';
import { type DoorSpot, eachDoor } from '../../src/simulation/tramway/rames';
import { TRAMWAY } from '../../src/simulation/tramway/reglages';
import { act, wait } from '../aides-l3';
import { HAUTEFONTE } from '../aides-hautefonte';
import { atDoor, inTown, tramContent, until } from '../aides-tram';
import { DECOR_CALLS, DECOR_CEILING } from './plafonds';
import { buildPlaceView } from './vue-aubrune';

const h = (hours: number, minutes = 0): number => hours * 60 + minutes;
const DECORS = fileURLToPath(new URL('../../assets/commun/decors/', import.meta.url));
let content: Content;
let models: DecorModels;

beforeAll(async () => {
  content = await tramContent();
  const loader = new GLTFLoader();
  models = new DecorModels(DECOR_MANIFEST, (file) => {
    const buffer = readFileSync(DECORS + file);
    return loader.parseAsync(
      buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
      '',
    );
  });
  await models.ready;
  await models.need(LATE_DECORS);
}, 60_000);

function layerOf(of: Content = content): TramLayer {
  const place = of.places[HAUTEFONTE];
  if (place === undefined) throw new Error('lieu');
  const standIn = new MeshStandardMaterial({ vertexColors: true });
  return new TramLayer(place, of, models, { standIn, ink: null }, () => 0);
}
/** Pose la rue à cette heure; `at`: un joueur qu'une caisse peut cacher. */
function show(
  layer: TramLayer,
  sim: Sim,
  minutes: number,
  at: { x: number; y: number }[] = [],
): void {
  sim.world.minutes = minutes;
  layer.advance(1, sim.world);
  layer.update(
    1,
    at.map(({ x, y }) => ({ x, y: 1, z: y })),
    { x: -0.5, y: 0.7, z: 0.5 },
  );
}
const cars = (layer: TramLayer): Object3D[] =>
  layer.root.children.filter((o) => o.name.startsWith('tram-') && o.visible);
const near = (layer: TramLayer, y: number): Object3D | undefined =>
  cars(layer).find((car) => Math.abs(car.position.z - y) < 1);

describe('la rame visée', () => {
  it('à 10 h 18, c’est celle qui est à quai qui répond, pas celle de 10 h 12 qui s’éloigne', () => {
    const sim = inTown(content, h(10, 18));
    const layer = layerOf();
    show(layer, sim, h(10, 18));
    expect(cars(layer).length).toBeGreaterThanOrEqual(4);
    const quay = layer.current().find((r) => r.line === 'ceinture' && r.phase === 'stopped');
    const handle = layer.aimable('tram-ceinture-gare')?.object;
    const lit: Object3D[] = [];
    handle?.traverse((o) => {
      if (isMesh(o)) lit.push(o);
    });
    // Le tour d'un seul marchepied, rien d'autre de la rame.
    expect(lit).toHaveLength(1);
    const line = content.time.trams[HAUTEFONTE]?.lines.ceinture;
    if (quay === undefined || line === undefined) throw new Error('rame');
    const doors: DoorSpot[] = [];
    eachDoor(line, quay, TRAMWAY.doorSide, (door) => doors.push({ ...door }));
    expect(doors).toHaveLength(4);
    const step = quay.quay.doors === 'left' ? 'marchepied-gauche' : 'marchepied-droite';
    // Il suit le joueur d'une portière à l'autre, sans que la cible change de nom ni d'objet.
    for (const door of doors) {
      show(layer, sim, h(10, 18), [{ x: door.x + door.nx, y: door.y + door.ny }]);
      expect(layer.aimable('tram-ceinture-gare')?.object).toBe(handle);
      layer.root.updateMatrixWorld(true);
      const rim = new Box3();
      for (const node of lit) rim.expandByObject(node);
      for (const other of doors) {
        const inside = other.y > rim.min.z && other.y < rim.max.z;
        expect(inside, `portière à ${String(other.y)}`).toBe(other === door);
      }
      // Autour du marchepied sorti, au plus près, à sa hauteur.
      const car = quay.vehicles.find((v) => Math.abs(v.y - door.y) < v.front);
      const foot = near(layer, car?.y ?? 0)?.getObjectByName(step);
      if (foot === undefined) throw new Error('marchepied');
      const tread = new Box3().setFromObject(foot);
      const edge = (box: Box3): number => (door.nx > 0 ? box.max.x : -box.min.x);
      expect(edge(rim) - edge(tread)).toBeGreaterThan(0.05);
      expect(edge(rim) - edge(tread)).toBeLessThan(0.15);
      expect(rim.max.z - rim.min.z).toBeGreaterThan(0.95);
      expect(rim.max.z - rim.min.z).toBeLessThan(1.3);
      expect(rim.min.y).toBeLessThan(tread.min.y + 0.05);
      expect(rim.max.y).toBeGreaterThan(tread.max.y - 0.05);
      expect(rim.max.y).toBeLessThan(0.5);
    }
    // Le rebond de la visée ne fait pas gonfler treize mètres de tôle.
    const car = near(layer, quay.vehicles[0]?.y ?? 0);
    handle?.scale.setScalar(1.08);
    layer.root.updateMatrixWorld(true);
    expect(car?.matrixWorld.getMaxScaleOnAxis()).toBeCloseTo(1, 6);
    // Personne à quai: rien ne s'éclaire.
    show(layer, sim, h(10, 14));
    expect(layer.aimable('tram-ceinture-gare')).toBeNull();
    layer.dispose();
  });

  it('le trait se cache tant que la caisse de cette portière est effacée, même à demi, et revient avec elle', () => {
    const sim = inTown(content, h(10, 18));
    const layer = layerOf();
    show(layer, sim, h(10, 18));
    const quay = layer.current().find((r) => r.line === 'ceinture' && r.phase === 'stopped');
    const line = content.time.trams[HAUTEFONTE]?.lines.ceinture;
    if (quay === undefined || line === undefined) throw new Error('rame');
    const doors: DoorSpot[] = [];
    eachDoor(line, quay, TRAMWAY.doorSide, (door) => doors.push({ ...door }));
    let rim: Object3D | undefined;
    layer.aimable('tram-ceinture-gare')?.object.traverse((o) => (rim = o));
    // Une portière de chaque caisse: c'est la sienne qui compte.
    for (const door of [doors[0], doors[3]]) {
      if (door === undefined) throw new Error('portière');
      const at = [{ x: door.x + door.nx, y: 0, z: door.y + door.ny }];
      const hull = quay.vehicles.find((v) => Math.abs(v.y - door.y) < v.front);
      const car = near(layer, hull?.y ?? 0);
      const opacity = (): number => {
        let least = 1;
        car?.traverse((o) => {
          if (isMesh(o) && !Array.isArray(o.material) && o.material.colorWrite)
            least = Math.min(least, o.material.transparent ? o.material.opacity : 1);
        });
        return least;
      };
      const full = opacity();
      const seen: boolean[] = [];
      const halves: number[] = [];
      // La caméra fait lentement le tour, du quai (180 images) à l'autre côté de la rame, et revient.
      for (let i = 0; i <= 360; i += 1) {
        const turn = (Math.PI * (i <= 180 ? i : 360 - i)) / 180;
        const look = { x: 0.64 * Math.cos(turn) * door.nx, y: 0.77, z: 0.64 * Math.sin(turn) };
        layer.update(1 / 60, at, look);
        const now = opacity();
        if (now < full) halves.push(now);
        expect(rim?.visible, `image ${String(i)}`).toBe(now >= full);
        seen.push(rim?.visible === true);
      }
      expect(halves.length).toBeGreaterThan(0);
      // Il s'en va une fois et revient une fois: aucun clignotement.
      expect(seen[0]).toBe(true);
      expect(seen.at(-1)).toBe(true);
      expect(seen.filter((v, i) => i > 0 && v !== seen[i - 1])).toHaveLength(2);
    }
    layer.dispose();
  });

  it('une rame garde son exemplaire tant qu’elle se voit, quand l’autre disparaît', () => {
    const sim = inTown(content, h(10, 17));
    const layer = layerOf();
    const seen = new Set<string>();
    for (let minutes = h(10, 17); minutes < h(10, 23.4); minutes += 0.2) {
      show(layer, sim, minutes);
      const quay = layer.current().find((r) => r.line === 'ceinture' && r.phase === 'stopped');
      seen.add(near(layer, quay?.vehicles[0]?.y ?? 0)?.name ?? 'absente');
    }
    expect([...seen]).toHaveLength(1);
    layer.dispose();
  });
});

describe('sa lampe, sa girouette, ses gens', () => {
  it('une lampe par rame; celle qui rentre au dépôt est éteinte, sans lettre', () => {
    const sim = inTown(content, h(22, 2));
    const layer = layerOf();
    const lit = (): number => layer.lamps.filter((lamp) => (lamp.share ?? 1) > 0).length;
    const signs = (): string[] => {
      const out: string[] = [];
      for (const car of cars(layer))
        car.traverse((o) => {
          if (o.visible && o.name.startsWith('girouette-')) out.push(o.name);
        });
      return out;
    };
    show(layer, sim, h(20, 50));
    const rames = layer.current().filter((r) => r.line === 'ceinture').length;
    expect(signs().filter((s) => s === 'girouette-a')).toHaveLength(rames);
    expect(lit()).toBe(layer.current().length);
    show(layer, sim, h(22, 5));
    const home = layer.current().filter((r) => r.visit.leaving === null);
    expect(home.length).toBeGreaterThan(0);
    expect(lit()).toBe(layer.current().length - home.length);
    layer.dispose();
  });

  it('une ligne C sans modèle ni code: sa lettre s’écrit à la place de A et B', async () => {
    const extra = await tramContent((files) => {
      const sheet = files[`lieux/${HAUTEFONTE}/tramway/ceinture.json`];
      if (sheet !== undefined) sheet.letter = 'C';
    });
    const layer = layerOf(extra);
    show(layer, inTown(extra, h(10, 8)), h(10, 8));
    const car = cars(layer)[0];
    const names: string[] = [];
    car?.children.forEach((o) => {
      if (o.name.startsWith('girouette-') && o.visible) names.push(o.name);
    });
    expect(names).toEqual([]);
    let written = 0;
    car?.traverse((o) => {
      if (!isMesh(o) || !o.visible) return;
      o.geometry.computeBoundingBox();
      const box = o.geometry.boundingBox;
      // Un aplat au-dessus de la vitre avant, là où sont les lettres livrées.
      if (box !== null && box.min.y > 2.74 && box.max.y < 3 && box.max.z === box.min.z)
        written += 1;
    });
    expect(written).toBe(1);
    for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ')
      expect(letterShape(letter, [1, 1, 1], [0, 0, 0, 0])?.index.length, letter).toBeGreaterThan(0);
    layer.dispose();
  });

  it('peu de monde la nuit, debout aux pointes; une place sur deux change à l’arrêt', () => {
    expect([loadAt(h(8)), loadAt(h(10)), loadAt(h(18)), loadAt(h(23))]).toEqual([
      'rush',
      'calm',
      'rush',
      'night',
    ]);
    const count = (minutes: 'night' | 'calm' | 'rush'): number =>
      seatsOf('a', 1, 2, minutes).flat().length;
    expect(count('night')).toBeLessThan(count('calm'));
    expect(count('calm')).toBeLessThan(count('rush'));
    expect(
      seatsOf('a', 1, 2, 'rush')
        .flat()
        .some(([, , seated]) => !seated),
    ).toBe(true);
    const [now, next] = [seatsOf('a', 1, 2, 'rush'), seatsOf('a', 2, 2, 'rush')].map((c) =>
      c.flat(),
    );
    const kept = now?.filter((seat, i) => seat[1] === next?.[i]?.[1]).length ?? 0;
    expect(kept).toBeGreaterThan(2);
    expect(kept).toBeLessThan(now?.length ?? 0);
  });

  it('Jo aux commandes de la 7, aux teintes de sa fiche; une autre silhouette ailleurs', () => {
    const line = content.time.trams[HAUTEFONTE]?.lines.ceinture;
    const service = line?.services[0];
    if (line === undefined || service === undefined) throw new Error('ligne');
    const driver = (departure: number) =>
      castOf(content, HAUTEFONTE, line, { service, departure }, 1).driver;
    const jo = driver(h(16, 48));
    expect(jo.coat.toLowerCase()).toBe('#3f6453');
    expect(driver(h(16, 36))).not.toEqual(jo);
    expect(driver(h(10, 12))).not.toEqual(driver(h(16, 36)));
  });
});

describe('à l’abri', () => {
  it('la caisse où l’on voit un joueur a son toit, qui suit la rame; les autres n’en ont pas', () => {
    const sim = inTown(content, h(10, 6));
    const layer = layerOf();
    show(layer, sim, h(10, 6));
    expect(layer.shelter.children.some((roof) => roof.visible)).toBe(false);
    const inside = layer.current().find((r) => r.line === 'ceinture')?.vehicles[0];
    const body = { x: inside?.x ?? 0, y: inside?.y ?? 0 };
    show(layer, sim, h(10, 6), [body]);
    show(layer, sim, h(10, 6), [body]);
    const roofs = layer.shelter.children.filter((roof) => roof.visible);
    expect(roofs.length).toBeGreaterThan(0);
    expect(
      Math.min(...roofs.map((r) => Math.hypot(r.position.x - body.x, r.position.z - body.y))),
    ).toBeLessThan(0.1);
    const { shelterRevision } = layer;
    show(layer, sim, h(10, 6), [body]);
    expect(layer.shelterRevision).toBe(shelterRevision);
    layer.dispose();
  });
});

describe('deux joueurs, deux rames', () => {
  it('chacun ne voit que lui à bord de la sienne; dans la même, ils se voient', () => {
    const board = (sim: Sim, player: PlayerIndex): void => {
      atDoor(sim, player, player);
      wait(sim, 0.1);
      expect(act(sim, player, { type: 'act' })).toContainEqual(
        expect.objectContaining({ type: 'tram_boarded', player }),
      );
    };
    const moments = (sim: Sim) => {
      const layer = { minutes: sim.world.minutes, current: () => [] };
      return ([0, 1] as const).map((p) => rideMoment(content, sim.world, layer, p));
    };
    const apart = inTown(content, h(10, 5));
    board(apart, 0);
    until(apart, h(10, 17));
    board(apart, 1);
    until(apart, h(10, 27));
    const [a, b] = moments(apart);
    expect(a?.aboard).toEqual([true, false]);
    expect(b?.aboard).toEqual([false, true]);
    expect(a?.cast?.key).not.toBe(b?.cast?.key);
    const same = inTown(content, h(10, 5));
    board(same, 0);
    board(same, 1);
    until(same, h(10, 15));
    const [c, d] = moments(same);
    expect(c?.aboard).toEqual([true, true]);
    expect(d).toEqual(c);
  });
});

describe('la rame qui cache un joueur', () => {
  it('une seule couche transparente, sur moins d’un cinquième de l’image; elle garde ses vitres', () => {
    const sim = inTown(content, h(10, 6));
    const layer = layerOf();
    show(layer, sim, h(10, 6));
    const quay = layer.current().find((r) => r.line === 'ceinture' && r.phase === 'stopped');
    const at = quay?.vehicles[0];
    if (at === undefined) throw new Error('rame');
    // Debout sur le quai, derrière la motrice pour la caméra.
    for (let i = 0; i < 30; i += 1) show(layer, sim, h(10, 6), [{ x: at.x + 1.6, y: at.y - 1 }]);
    const materials = (car: Object3D): number[] => {
      const out: number[] = [];
      car.traverse((o) => {
        if (isMesh(o) && !Array.isArray(o.material)) out.push(o.material.opacity);
      });
      return out;
    };
    const faded = cars(layer).filter((car) => materials(car).some((opacity) => opacity < 1));
    expect(faded.length).toBeGreaterThan(0);
    let pixels = 0;
    // Caméra du jeu: 50 degrés, un angle de trois quarts, 26 m de large en 16/9.
    const [tilt, yaw] = [(50 * Math.PI) / 180, Math.PI / 4];
    for (const car of faded) {
      const body: Mesh[] = [];
      car.traverse((o) => {
        if (isMesh(o) && !Array.isArray(o.material) && o.material.transparent) body.push(o);
      });
      const veils = body.filter((o) => !(o.material as MeshStandardMaterial).colorWrite);
      const skins = body.filter((o) => (o.material as MeshStandardMaterial).colorWrite);
      // Chaque pièce a son voile, dessiné avant elle: un pixel n'est mêlé qu'une fois.
      expect(skins.length).toBeGreaterThan(0);
      for (const skin of skins) {
        const veil = veils.find((o) => o.parent === skin);
        expect(veil?.visible).toBe(true);
        expect(veil?.geometry).toBe(skin.geometry);
        expect(veil?.renderOrder).toBeLessThan(skin.renderOrder);
        expect((veil?.material as MeshStandardMaterial).depthWrite).toBe(true);
        // On voit encore une rame: les deux tiers de sa teinte, vitres comprises.
        expect((skin.material as MeshStandardMaterial).opacity).toBeGreaterThan(0.6);
      }
      const box = new Box3().setFromObject(car);
      const [sx, sy, sz] = [box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z];
      const ground = sx * sz * Math.sin(tilt);
      pixels += ground + (sx * Math.cos(yaw) + sz * Math.sin(yaw)) * sy * Math.cos(tilt);
    }
    expect(pixels / (26 * 26 * (9 / 16))).toBeLessThan(0.2);
    layer.dispose();
  });
});

describe('les vitres, la nuit', () => {
  it('la caisse effacée garde ses vitres sur la lampe de la rame: elles s’allument avec elle', () => {
    const place = content.places[HAUTEFONTE];
    if (place === undefined) throw new Error('lieu');
    const ink = new MeshStandardMaterial({ vertexColors: true });
    const layer = new TramLayer(place, content, models, { standIn: ink, ink }, () => 0);
    const sim = inTown(content, h(21, 40));
    show(layer, sim, h(21, 40));
    const quay = layer.current().find((r) => r.line === 'ceinture' && r.phase === 'stopped');
    const at = quay?.vehicles[0];
    if (at === undefined) throw new Error('rame');
    for (let i = 0; i < 30; i += 1) show(layer, sim, h(21, 40), [{ x: at.x + 1.6, y: at.y - 1 }]);
    const lamp = layer.lamps.find((one) => Math.hypot(one.x - at.x, one.z - at.y) < 8);
    expect(lamp?.share).toBeGreaterThan(0);
    // Le nuanceur lit la lueur des vitres dans `glass`: la même pour la lampe et pour la tôle.
    const glass = lamp?.glass;
    expect(glass).toBeDefined();
    let panes = 0;
    for (const car of cars(layer))
      car.traverse((o) => {
        if (!isMesh(o) || Array.isArray(o.material) || o.name === 'lisere') return;
        const material = o.material as MeshStandardMaterial;
        if (!material.transparent || !material.colorWrite) return;
        expect(o.userData[INK_INNER], o.name).toBe(glass);
        panes += 1;
      });
    expect(panes).toBeGreaterThan(0);
    layer.dispose();
  });
});

describe('la rame d’en face', () => {
  it('passe sur le viaduc tant que la Rapide roule; plus à 22 h 30 ni à 23 h', () => {
    const crossed = (departure: number): boolean | undefined => {
      const sim = inTown(content, departure + 33);
      const state = sim.world.places[HAUTEFONTE];
      const service = content.time.trams[HAUTEFONTE]?.lines.ceinture?.services[0]?.id;
      if (state === undefined || service === undefined) throw new Error('lieu');
      const { day } = sim.world.common;
      const trip = { line: 'ceinture', service, departure, day, from: 0 };
      state.tramway = { rides: [{ ...trip, paid: 'cash', hurry: false }, null], meetings: {} };
      const layer = layerOf();
      layer.advance(1, sim.world);
      const seen = rideMoment(content, sim.world, layer, 0);
      expect(seen?.stopName).toBe('Gare');
      layer.dispose();
      return seen?.crosses;
    };
    expect(crossed(h(10, 12))).toBe(true);
    expect(crossed(h(21))).toBe(true);
    expect(crossed(h(22, 30))).toBe(false);
    expect(crossed(h(23))).toBe(false);
  });
});

describe('le budget des vues, rames comprises', () => {
  it('à l’arrêt, au plus chargé: sous le plafond du décor', async () => {
    const view = await buildPlaceView(content, HAUTEFONTE);
    const layer = layerOf();
    view.scene.add(layer.root);
    const sim = inTown(content, h(10));
    const rows: { at: string; triangles: number; calls: number; rames: number }[] = [];
    for (const [name, x, y] of [
      ['quai', 208, 369],
      ['rampe', 206, 352],
      ['dépôt', 209, 392],
      ['place, côté tram', 185, 360],
      ['bout du quai 9', 215, 309],
    ] as const)
      // Rame partante, rame à quai et Rapide ensemble; puis la caisse ouverte sur ses voyageurs.
      for (const minutes of [h(8, 17), h(18, 17), h(22, 6)]) {
        view.look(x, y, 28, minutes);
        // Un joueur dedans: c'est alors que la caisse s'ouvre sur ses voyageurs.
        const state = sim.world.places[HAUTEFONTE];
        const trip = { line: 'ceinture', service: 'tour', departure: minutes + 7, from: 0 };
        const ride = { ...trip, day: sim.world.common.day, paid: 'cash' as const, hurry: false };
        if (state !== undefined) state.tramway = { rides: [ride, null], meetings: {} };
        for (let i = 0; i < 2; i++) show(layer, sim, minutes, [{ x: 206, y: 366 }]);
        view.scene.updateMatrixWorld();
        // À 8 h 17 et 18 h 17, la mesure vaut avec la caisse ouverte sur ses voyageurs: elle l'est.
        const inside = layer.root.children.some(
          (o) => o.visible && o.name === '' && isMesh(o) && o.geometry.index !== null,
        );
        // À 22 h 06 elle rentre vide au dépôt.
        expect(inside, `${name} à ${String(minutes)}`).toBe(minutes < h(22));
        const { triangles, calls } = view.count();
        layer.root.visible = false;
        const bare = view.count();
        layer.root.visible = true;
        rows.push({
          at: `${name} à ${String(minutes)}`,
          triangles: Math.round(triangles),
          calls,
          rames: Math.round(triangles - bare.triangles),
        });
      }
    rows.sort((a, b) => b.triangles - a.triangles);
    const [worst] = rows;
    process.stdout.write(
      `vue la plus lourde avec les rames: ${JSON.stringify(rows.slice(0, 3))}\n`,
    );
    // Les rames sont bien dans la mesure.
    expect(Math.max(...rows.map((r) => r.rames))).toBeGreaterThan(10_000);
    expect(worst?.triangles).toBeLessThan(DECOR_CEILING.hautefonte ?? 0);
    expect(Math.max(...rows.map((r) => r.calls))).toBeLessThanOrEqual(DECOR_CALLS);
    layer.dispose();
  }, 90_000);
});

describe('une scène fige l’heure pendant qu’une rame roule', () => {
  it('à l’écran, image par image, elle garde son allure: ni arrêt, ni saut', () => {
    const sim = inTown(content, h(10, 12));
    const layer = layerOf();
    const start = sim.world.minutes;
    const rolling = () =>
      layer.current().find((r) => r.line === 'ceinture' && r.phase === 'leaving');
    let last: { run: number; speed: number } | null = null;
    let slowest = Number.POSITIVE_INFINITY;
    let fastest = 0;
    let frames = 0;
    // Deux scènes, de 4 à 7 s puis de 8,5 à 14,5 s: 60 images par seconde, deux images par pas.
    for (let t = 0; t < 20; t += 1 / 30) {
      // Le pas ajoute son temps: on le retire avant, l'état garde la même heure.
      if ((t > 4 && t < 7) || (t > 8.5 && t < 14.5))
        sim.world.minutes -= 60 / sim.content.settings.clock.secondsPerHour / 30;
      wait(sim, 1 / 30);
      for (let image = 0; image < 2; image += 1) {
        layer.advance(1 / 60, sim.world);
        const rame = rolling();
        if (rame === undefined || t < 3) continue;
        // Surprise par la scène: elle a toute l'avance affichée.
        expect(layer.minutes + layer.shownLead).toBeCloseTo(rame.time, 6);
        if (last !== null && last.speed > 2) {
          const pace = ((rame.run - last.run) * 60) / rame.speed;
          slowest = Math.min(slowest, pace);
          fastest = Math.max(fastest, pace);
          frames += 1;
        }
        last = { run: rame.run, speed: rame.speed };
      }
    }
    expect(sim.world.minutes).toBeGreaterThan(start);
    expect(frames).toBeGreaterThan(600);
    expect(slowest).toBeGreaterThan(0.7);
    expect(fastest).toBeLessThan(1.3);
  }, 60_000);
});
