// Le tramway d'Hautefonte (02-gameplay-exclusif.md, section 4): horaire, rames, trajets.
import { readFileSync } from 'node:fs';
import { Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import { aimOf } from '../src/simulation/briques/visee';
import { ramesNow } from '../src/simulation/monde/trains';
import type { Sim } from '../src/simulation/noyau/pas';
import {
  awayOf,
  boardOf,
  meetingsOf,
  nextTram,
  rideNow,
  shelterPassage,
} from '../src/simulation/tramway/lecture';
import { hourBands, passagesAt, visitsAt } from '../src/simulation/tramway/horaires';
import { findRoute } from '../src/simulation/habitants/chemins';
import { zoneViews } from '../src/simulation/lieux/zones';
import { tramLinks } from '../src/simulation/tramway/liaisons';
import { eachDoor, ramePoses, type RamePose } from '../src/simulation/tramway/rames';
import type { TramLineDef } from '../src/donnees/schemas/tramway';
import { placeSystems } from '../src/simulation/noyau/systemes-de-lieu';
import { eatPrompt } from '../src/interface/manger';
import { playableDialogues } from '../src/simulation/dialogues/conversation';
import { remember } from '../src/simulation/regles/memoire';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { sceneHolds } from '../src/simulation/scenes/tenue';
import { stripComments } from '../outils/nouveau';
import {
  crowdAtTime,
  prepareCrowd,
  type CrowdPlan,
  type CrowdWalker,
} from '../src/simulation/foule';
import { crowdPassages } from '../src/simulation/tramway/foule';
import { CrowdPlacer } from '../src/rendu/foule/placement';
import { RENDER_SETTINGS } from '../src/rendu/reglages';
import { CrowdYield } from '../src/rendu/tramway/passants';
import type { WorldState } from '../src/etat/monde';
import { createGuest } from '../src/reseau/invite';
import { createHost } from '../src/reseau/hote';
import { idleInput } from '../src/simulation/noyau/entrees';
import { step } from '../src/simulation/noyau/pas';
import { createPredictor } from '../src/simulation/noyau/prediction';
import { MEMBERS } from './aides';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { act, contextOf, wait } from './aides-l3';
import { put } from './aides-noyau';
import { HAUTEFONTE, hautefonteFiles, owned, recall, resumed } from './aides-hautefonte';
import { atDoor, byStop, inTown, putByStop, tramContent, until } from './aides-tram';

/** Passage libre du portail (m): mesuré dans son modèle livré, entre ses deux poteaux. */
let gateOpening = 0;
async function measureGate(): Promise<number> {
  const file = readFileSync(new URL('../assets/commun/decors/ville-places.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    '',
  );
  scene.updateMatrixWorld(true);
  const at = new Vector3();
  let half = Infinity;
  scene.getObjectByName('tram-gate')?.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const points = (node as Mesh).geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      at.fromBufferAttribute(points, i).applyMatrix4(node.matrixWorld);
      half = Math.min(half, Math.abs(at.x));
    }
  });
  return half * 2;
}

let content: Content;
let place: PlaceContent;
const line = (id: string): TramLineDef => {
  const def = content.time.trams[HAUTEFONTE]?.lines[id];
  if (def === undefined) throw new Error(id);
  return def;
};
const h = (hours: number, minutes = 0): number => hours * 60 + minutes;

beforeAll(async () => {
  content = await tramContent();
  const found = content.places[HAUTEFONTE];
  if (found === undefined) throw new Error('lieu');
  place = found;
  gateOpening = await measureGate();
  expect(gateOpening).toBeGreaterThan(3);
  expect(gateOpening).toBeLessThan(4);
}, 60_000);

describe('l’horaire', () => {
  it('la Ceinture part de la Gare à la grille du cahier, sans la rame de 21 h 12, puis à 22 h 30 et 23 h', () => {
    const times = passagesAt(line('ceinture'), 'gare').map((p) => p.at);
    const grid: number[] = [];
    for (let at = h(6); at <= h(22); at += 12) if (at !== h(21, 12)) grid.push(at);
    expect(times).toEqual([...grid, h(22, 30), h(23)]);
    const at = (stop: string): number[] => passagesAt(line('ceinture'), stop).map((p) => p.at);
    expect(at('port')).not.toContain(h(21, 22));
    expect(at('arcades')).not.toContain(h(21, 32));
    expect(at('hauteurs')).not.toContain(h(21, 42));
    expect(at('arcades')).toContain(h(21, 44));
    expect(at('hauteurs')).toContain(h(21, 54));
    expect(at('hauteurs')).toContain(h(22, 18));
    expect(at('hauteurs').at(-1)).toBe(h(23, 30));
  });

  it('la Rapide va et vient toutes les vingt minutes, de 6 h à 21 h 40', () => {
    for (const stop of ['gare', 'arcades']) {
      const times = passagesAt(line('rapide'), stop).map((p) => p.at);
      expect(times[0]).toBe(h(6));
      expect(times.at(-1)).toBe(h(21, 40));
      expect(times).toHaveLength(48);
    }
  });

  it('le panneau réunit les heures semblables', () => {
    expect(hourBands([360, 372, 420, 432, 480])).toEqual([
      { from: 6, to: 7, minutes: [0, 12] },
      { from: 8, to: 8, minutes: [0] },
    ]);
  });
});

/** Toutes les rames vues dans la journée, par pas de `step` minutes. */
function eachMoment(
  step: number,
  visit: (rames: readonly RamePose[], minutes: number) => void,
): void {
  const pool: RamePose[] = [];
  for (let minutes = 0; minutes < 1440; minutes += step) {
    const count = ramePoses(content, HAUTEFONTE, minutes, pool);
    visit(pool.slice(0, count), minutes);
  }
}

describe('les rames visibles', () => {
  it('une journée entière: chaque heure affichée a sa rame, portes ouvertes puis partie; aucune rame de trop', () => {
    const step = 0.1;
    const seen = new Map<string, number[]>();
    let previous = new Set<string>();
    eachMoment(step, (rames, minutes) => {
      const stopped = new Set(rames.filter((r) => r.phase === 'stopped').map((r) => r.line));
      for (const rame of rames)
        if (rame.phase === 'leaving' && rame.visit.leaving !== null && previous.has(rame.line)) {
          // Elle vient de partir: c'est l'heure dite, à un pas près.
          const list = seen.get(rame.line) ?? [];
          if (list.at(-1) !== rame.visit.depart) list.push(rame.visit.depart);
          seen.set(rame.line, list);
          if (minutes - rame.visit.depart < step) expect(rame.run).toBeLessThan(0.1);
        }
      previous = stopped;
    });
    for (const id of ['ceinture', 'rapide']) {
      const printed = boardOf({ content, world: inTown(content, 0).world }, 'gare')
        .filter((b) => b.line === id)
        .flatMap((b) =>
          b.bands.flatMap((band) => {
            const out: number[] = [];
            for (let hour = band.from; hour <= band.to; hour++)
              out.push(...band.minutes.map((m) => hour * 60 + m));
            return out;
          }),
        );
      expect(seen.get(id)).toEqual(printed);
      expect(printed).toEqual(passagesAt(line(id), 'gare').map((p) => p.at));
    }
  });

  it('rien ne roule la nuit', () => {
    eachMoment(0.5, (rames, minutes) => {
      if (minutes > h(23, 55) || minutes < h(5, 45)) expect(rames).toHaveLength(0);
    });
  });

  it('s’arrête portières au quai: chaque porte de la Ceinture entre les deux bouts du quai', () => {
    const quay = place.map.buildings?.['arret-gare']?.rect;
    if (quay === undefined) throw new Error('quai');
    const pool: RamePose[] = [];
    ramePoses(content, HAUTEFONTE, h(10, 6), pool);
    const rame = pool.find((r) => r.line === 'ceinture' && r.phase === 'stopped');
    expect(rame?.phase).toBe('stopped');
    expect(rame?.open).toBe(1);
    for (const [i, car] of (rame?.vehicles ?? []).entries()) {
      expect(Math.abs(Math.cos(car.yaw) - 1)).toBeLessThan(1e-9);
      for (const along of line('ceinture').consist[i]?.doors ?? []) {
        expect(car.y + along).toBeGreaterThan(quay.y + 0.5);
        expect(car.y + along).toBeLessThan(quay.y + quay.h - 0.5);
      }
    }
  });

  it('ne traverse rien: ni meuble, ni bâtiment (hors des portails), ni une autre rame', () => {
    const half = 1.22;
    const solids = place.map.objects.flatMap((o) => {
      // La grille du portail est posée sous les rails: la rame roule dessus, exprès.
      if (o.id === 'ville-portail-grille') return [];
      const prop = content.props[o.type];
      if (prop === undefined) return [];
      // Un meuble non solide (abri, bidon) compte aussi: on le voit.
      const quarter = o.rotation % 2 === 1;
      const w = quarter ? prop.size.h : prop.size.w;
      const d = quarter ? prop.size.w : prop.size.h;
      return [{ id: o.id, x0: o.x - w / 2, x1: o.x + w / 2, y0: o.y - d / 2, y1: o.y + d / 2 }];
    });
    // La halle du dépôt continue vers l'est sous un second bâtiment: la rame y dort en entier.
    const portals = new Set([
      'rampe-tram',
      'depot-trams',
      'suite-depot-trams-e',
      'depot-trams-2',
      'suite-depot-trams-2-e',
      'depot-trams-3',
      'suite-depot-trams-3-e',
    ]);
    for (const [id, b] of Object.entries(place.map.buildings ?? {}))
      if (!portals.has(id))
        solids.push({
          id,
          x0: b.rect.x,
          x1: b.rect.x + b.rect.w,
          y0: b.rect.y,
          y1: b.rect.y + b.rect.h,
        });
    // Le portail du tram: la rame passe entre ses vantaux ouverts, elle n'en touche aucun.
    const gate = solids.findIndex((s) => s.id === 'ville-portail-tram');
    const frame = solids[gate];
    if (frame === undefined) throw new Error('portail du tram absent');
    const middle = (frame.x0 + frame.x1) / 2;
    solids.splice(
      gate,
      1,
      { ...frame, id: 'vantail ouest', x1: middle - gateOpening / 2 },
      { ...frame, id: 'vantail est', x0: middle + gateOpening / 2 },
    );
    // La grille sous les rails est la voie; les vantaux, eux, restent des obstacles.
    expect(solids.map((s) => s.id)).toEqual(
      expect.arrayContaining(['vantail ouest', 'vantail est']),
    );
    const hits = new Set<string>();
    const inside = (
      car: RamePose['vehicles'][number],
      x: number,
      y: number,
      margin: number,
    ): boolean => {
      const dx = x - car.x;
      const dy = y - car.y;
      const along = dx * Math.sin(car.yaw) + dy * Math.cos(car.yaw);
      const side = dx * Math.cos(car.yaw) - dy * Math.sin(car.yaw);
      return (
        Math.abs(side) < half + margin && along < car.front + margin && along > -car.back - margin
      );
    };
    eachMoment(0.25, (rames, minutes) => {
      const cars = rames.flatMap((r, i) => r.vehicles.map((car) => ({ car, i })));
      for (const { car, i } of cars) {
        for (let a = -car.back; a <= car.front; a += 0.55)
          for (const b of [-half, 0, half]) {
            const x = car.x + Math.sin(car.yaw) * a + Math.cos(car.yaw) * b;
            const y = car.y + Math.cos(car.yaw) * a - Math.sin(car.yaw) * b;
            for (const s of solids)
              if (x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1) hits.add(s.id);
            for (const other of cars)
              if (other.i !== i && inside(other.car, x, y, 0.2))
                hits.add(`rame ${String(minutes)}`);
          }
      }
    });
    expect([...hits]).toEqual([]);
  });
});

describe('la rame qui s’en va', () => {
  it('au sud, ne disparaît qu’une fois hors de vue de qui se tient au portail', () => {
    // La caméra du jeu au plus large, tournée comme on veut: le coin de l'image au sol, plus ce
    // qu'une caisse de 3,05 m y ajoute, l'élan de la vue et la hauteur du point suivi.
    const { camera } = RENDER_SETTINGS;
    const width = camera.maxWidth * (1 + camera.zoomOvershoot);
    const tilt = (camera.pitchFarDeg * Math.PI) / 180;
    const deep =
      (width * 9) / 16 / 2 / Math.sin(tilt) + (3.05 + camera.focusHeight) / Math.tan(tilt);
    const reach = Math.hypot(width / 2, deep) + camera.lookAheadMax;
    let last = 0;
    eachMoment(0.05, (rames) => {
      for (const r of rames)
        if (r.line === 'ceinture' && r.phase === 'leaving' && r.visit.to === 'line')
          last = Math.max(last, Math.min(...r.vehicles.map((v) => v.y - v.back)));
    });
    // Le joueur s'arrête à la palissade (y 448).
    expect(last - 448).toBeGreaterThan(reach);
  });
});

describe('la foule et les rames', () => {
  /** La foule de l'arrêt comme le jeu la montre, image par image; rend les heures jouées. */
  const show = (
    spans: readonly (readonly [number, number])[],
    look: (shown: readonly CrowdWalker[], rames: readonly RamePose[], minutes: number) => void,
    players: readonly { x: number; y: number }[] = [],
  ): CrowdPlan => {
    const plan = prepareCrowd(
      place,
      7,
      content.settings.clock.secondsPerHour,
      undefined,
      crowdPassages(content, HAUTEFONTE),
    );
    if (plan === null) throw new Error('foule absente');
    const near = byStop(content, -14, -12);
    const far = byStop(content, 6, 82);
    const rect = { minX: near.x, minY: near.y, maxX: far.x, maxY: far.y };
    const order = new Int32Array(200).map((_, k) => k);
    const dt = 1 / 20;
    const perStep = (dt * 60) / content.settings.clock.secondsPerHour;
    for (const [from, to] of spans) {
      const hold = new CrowdYield(place);
      const placer = new CrowdPlacer(200);
      const rames: RamePose[] = [];
      const walkers: CrowdWalker[] = [];
      for (let minutes = from; minutes < to; minutes += perStep) {
        const now = rames.slice(0, ramePoses(content, HAUTEFONTE, minutes, rames));
        hold.begin(now);
        const n = crowdAtTime(plan, 5 * 1440 + minutes, rect, walkers);
        const count = placer.place(
          walkers,
          order,
          n,
          players,
          players.length,
          plan.settings.stride,
          dt,
          hold,
        );
        look(placer.shown.slice(0, count), now, minutes);
      }
    }
    return plan;
  };

  // Deux tours de grille: huit heures, puis dix-huit heures et la rentrée d'une rame au dépôt.
  const RUSH = [
    [h(7, 58), h(8, 26)],
    [h(17, 58), h(18, 14)],
    [h(22, 0), h(22, 12)],
  ] as const;

  it('aucun passant affiché n’est dans une rame, à quai ou en marche, aux heures de pointe', () => {
    const hits: string[] = [];
    let waited = 0;
    show(RUSH, (shown, rames, minutes) => {
      for (const w of shown) {
        // Arrêté au bord du passage piéton pendant qu'une rame roule.
        if ((w.moving ?? 1) < 0.1 && w.y > byStop(content, 0, 8.4).y) waited += 1;
        for (const rame of rames)
          for (const car of rame.vehicles) {
            const dx = w.x - car.x;
            const dy = w.y - car.y;
            const along = dx * Math.sin(car.yaw) + dy * Math.cos(car.yaw);
            const side = dx * Math.cos(car.yaw) - dy * Math.sin(car.yaw);
            if (Math.abs(side) < 1.3 && along < car.front && along > -car.back)
              hits.push(
                `${rame.phase} ${minutes.toFixed(1)} (${w.x.toFixed(1)}, ${w.y.toFixed(1)})`,
              );
          }
      }
    });
    expect(hits.slice(0, 5)).toEqual([]);
    expect(waited).toBeGreaterThan(0);
  });

  it('on monte et on descend par une portière ouverte: personne ne s’évapore au quai', () => {
    const quay = { x0: byStop(content, -1.2, 0).x, y1: byStop(content, 0, 8).y };
    let before = new Map<number, CrowdWalker>();
    const wrong: string[] = [];
    let boarded = 0;
    let landed = 0;
    show([[h(7, 58), h(8, 26)]], (shown, rames, minutes) => {
      const now = new Map(shown.map((w) => [w.id, { ...w }]));
      const open = rames.some((r) => r.line === 'ceinture' && r.open > 0.9);
      const check = (w: CrowdWalker, what: string): boolean => {
        if (w.x < quay.x0 || w.y > quay.y1) return false;
        const door = Math.min(
          ...(crowdPassages(content, HAUTEFONTE)('gare', 'ceinture')[0]?.doors ?? []).map((d) =>
            Math.hypot(d.x - w.x, d.y - w.y),
          ),
        );
        if (!open || door > 0.6)
          wrong.push(
            `${what} ${minutes.toFixed(2)} (${w.x.toFixed(1)}, ${w.y.toFixed(1)}) ${String(open)}`,
          );
        return true;
      };
      if (before.size > 0) {
        for (const [id, w] of before) if (!now.has(id) && check(w, 'disparu')) boarded += 1;
        for (const [id, w] of now) if (!before.has(id) && check(w, 'apparu')) landed += 1;
      }
      before = now;
    });
    expect(wrong).toEqual([]);
    expect(boarded).toBeGreaterThan(4);
    expect(landed).toBeGreaterThan(2);
  });

  it('un joueur qui attend au bord du passage n’est pas pris dans ceux qui attendent', () => {
    // Pile à l'écart où s'arrêtent les passants venus du terre-plein.
    // Le passage piéton est où le plan le met: au droit de son nœud, côté terre-plein.
    const crossing = place.map.graph?.nodes['arret-tp-e'];
    if (crossing === undefined) throw new Error('passage piéton absent du plan');
    const player = { x: byStop(content, -4.25, 0).x, y: crossing.y };
    const close: string[] = [];
    let around = 0;
    show(
      RUSH.slice(0, 2),
      (shown, _rames, minutes) => {
        for (const w of shown) {
          if ((w.moving ?? 1) >= 0.1) continue;
          const d = Math.hypot(w.x - player.x, w.y - player.y);
          if (d < 2) around += 1;
          if (d < 0.45) close.push(`${minutes.toFixed(2)} ${d.toFixed(2)}`);
        }
      },
      [player],
    );
    expect(around).toBeGreaterThan(0);
    expect(close).toEqual([]);
  });

  it('retenu, un passant marche avec ses jambes, sans saut, et ne se mêle pas aux autres', () => {
    const jumps: string[] = [];
    const pairs = new Set<string>();
    let seen = 0;
    let before = new Map<number, CrowdWalker>();
    const plan = show(RUSH.slice(0, 2), (shown, _rames, minutes) => {
      const now = new Map(shown.map((w) => [w.id, { ...w }]));
      for (const [id, w] of now) {
        const was = before.get(id);
        if (was === undefined) continue;
        const moved = Math.hypot(w.x - was.x, w.y - was.y);
        let turned = w.cycle - was.cycle;
        turned -= Math.round(turned);
        // 5 m/s au plus: allure, rattrapage et pas de côté ajoutés.
        if (moved > 0.25)
          jumps.push(
            `${minutes.toFixed(2)} ${String(id)} ${moved.toFixed(2)} (${was.x.toFixed(1)}, ${was.y.toFixed(1)}) (${w.x.toFixed(1)}, ${w.y.toFixed(1)})`,
          );
        // Il avance nettement sans que son cycle tourne: il glisse.
        const forward = (w.x - was.x) * w.fx + (w.y - was.y) * w.fy;
        if (forward > 0.08 && Math.abs(turned) < 0.01) jumps.push(`glisse ${minutes.toFixed(2)}`);
      }
      const list = [...now.values()].filter((w) => w.y > byStop(content, 0, 8.2).y);
      list.forEach((a, i) => {
        for (const b of list.slice(i + 1)) {
          seen += 1;
          // En marche, deux passants qui se croisent se frôlent (`foule-ville.test.ts` le borne);
          // arrêtés au bord de la voie, ils ont chacun leur place.
          const still = (a.moving ?? 1) < 0.1 && (b.moving ?? 1) < 0.1;
          if (still && Math.hypot(a.x - b.x, a.y - b.y) < 0.5)
            pairs.add(
              `${minutes.toFixed(2)} ${String(a.id)}-${String(b.id)} (${a.x.toFixed(1)}, ${a.y.toFixed(1)}) (${b.x.toFixed(1)}, ${b.y.toFixed(1)})`,
            );
        }
      });
      before = now;
    });
    expect(plan.corridors.length).toBeGreaterThan(0);
    expect(jumps).toEqual([]);
    expect(seen).toBeGreaterThan(1000);
    expect([...pairs]).toEqual([]);
  });
});

/** Fait monter ce joueur dans la Ceinture à quai. */
function board(sim: Sim, player: 0 | 1, door = 0): void {
  atDoor(sim, player, door);
  wait(sim, 0.1);
  expect(aimOf(sim, player)).toMatchObject({
    id: 'tram-ceinture-gare',
    verb: 'Monter',
    refusal: null,
  });
  const events = act(sim, player, { type: 'act' });
  expect(events).toContainEqual(expect.objectContaining({ type: 'tram_boarded', player }));
  expect(events).toContainEqual(expect.objectContaining({ type: 'tram_punched', player }));
}

describe('un trajet', () => {
  it('à deux: monter à l’heure dite, le tour, l’heure qui passe, descendre au terminus', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0, 0);
    board(sim, 1, 1);
    expect(sim.world.players[0].money).toBe(450);
    expect(rideNow(sim, 0)?.view.phase).toBe('waiting');
    until(sim, h(10, 13));
    expect(rideNow(sim, 0)?.view).toMatchObject({ phase: 'rolling', rank: 1 });
    until(sim, h(10, 21.5));
    // Au Port, les portes restent fermées et on dit pourquoi.
    expect(rideNow(sim, 1)?.view).toMatchObject({ phase: 'stopped', rank: 1 });
    expect(act(sim, 1, { type: 'act' })).toContainEqual({
      type: 'refused',
      player: 1,
      reason: 'tram-stop-closed',
      target: 'port',
    });
    until(sim, h(10, 52));
    expect(rideNow(sim, 0)?.view.phase).toBe('terminus');
    const phases = ramesNow(sim, place)
      .filter((r) => r.line === 'ceinture')
      .map((r) => r.phase);
    expect(phases).toContain('stopped');
    wait(sim, 2);
    expect(act(sim, 0, { type: 'act' })).toContainEqual({
      type: 'tram_alighted',
      player: 0,
      stop: 'gare',
    });
    // L'autre ne bouge pas: tout le monde descend.
    until(sim, h(10, 54));
    expect(rideNow(sim, 1)).toBeNull();
    for (const p of [0, 1] as const) {
      const { x, y } = sim.world.players[p].body;
      expect(x).toBeGreaterThan(byStop(content, -0.5, 0).x);
      expect(x).toBeLessThan(byStop(content, 2.5, 0).x);
      expect(y).toBeGreaterThan(byStop(content, 0, -8).y);
      expect(y).toBeLessThan(byStop(content, 0, 8).y);
    }
  });

  it('un joueur à bord, l’autre à quai: le premier s’éloigne et revient, le second marche et l’heure est la même', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 1);
    atDoor(sim, 0, 3);
    until(sim, h(10, 14));
    const before = { ...sim.world.players[0].body };
    expect(rideNow(sim, 0)).toBeNull();
    expect(sim.world.players[1].body.y).toBeGreaterThan(95);
    const started = sim.world.minutes;
    wait(sim, 125 / 60);
    // Seul à le vouloir, l'heure ne file pas pour l'autre.
    act(sim, 1, { type: 'act' });
    wait(sim, 125 / 60);
    expect(sim.world.minutes - started).toBeCloseTo(2, 0);
    expect(sim.world.players[0].body.x).toBeCloseTo(before.x, 1);
    until(sim, h(10, 54));
    expect(rideNow(sim, 1)).toBeNull();
  });

  it('à deux qui le veulent, l’heure file: la scène raccourcit, l’heure d’arrivée ne change pas', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0, 0);
    board(sim, 1, 1);
    until(sim, h(10, 14));
    const tick = sim.world.tick;
    // Un seul le veut, l'autre à bord sans rien demander: l'heure garde son allure.
    act(sim, 0, { type: 'act' });
    const slow = sim.world.minutes;
    wait(sim, 125 / 60);
    expect(sim.world.minutes - slow).toBeCloseTo(1, 1);
    act(sim, 0, { type: 'act' });
    wait(sim, 0.6);
    // À chaque tronçon, l'accord se redemande: l'arrêt, même fermé, le fait tomber.
    const events: ReturnType<typeof until> = [];
    for (const leg of [12, 22, 32, 42]) {
      until(sim, h(10, leg + 0.5));
      for (const p of [0, 1] as const) {
        expect(rideNow(sim, p)?.ride.hurry).toBe(false);
        act(sim, p, { type: 'act' });
      }
      events.push(...until(sim, h(10, leg + 10)));
    }
    const seconds = (sim.world.tick - tick) / 30;
    // Avant TZ04, 25 s. S'y ajoutent trois arrêts fermés à l'allure ordinaire (3 minutes, 6,25 s).
    expect(seconds).toBeLessThan(45);
    expect(sim.world.minutes).toBeLessThan(h(10, 53));
    // L'entrée en gare se voit à l'allure ordinaire, avec ses freins.
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'tram_moved', what: 'approach' }),
    );
  });

  it('l’invité monte seul, par le réseau: il voit son trajet, l’hôte resté à quai a la même heure', () => {
    const sim = inTown(content, h(10, 5));
    atDoor(sim, 1, 1);
    const clock = { now: 0 };
    const link = createVirtualLink(
      { latencyMs: 30, jitterMs: 10, lossPercent: 1 },
      7,
      () => clock.now,
    );
    const log = memoryLog();
    const host = createHost(sim, link.host, log, 0, { advance: step });
    const guest = createGuest(content, link.guest, MEMBERS[1].id, {
      now: () => clock.now,
      predictor: createPredictor(content),
    });
    const seen: string[] = [];
    guest.onEvent((event) => seen.push(event.type));
    let seq = 0;
    const run = (seconds: number): void => {
      for (let i = 0; i < seconds * 30; i += 1) {
        clock.now += 1000 / 30;
        link.deliver(clock.now);
        host.step(idleInput(0));
        guest.step(idleInput((seq += 1)));
      }
    };
    const world = (): WorldState => {
      const known = guest.world();
      if (known === null) throw new Error('invité sans état');
      return known;
    };
    const view = () => rideNow({ content, world: world() }, 1)?.view;
    host.sendAll();
    run(1);
    expect(guest.localIndex()).toBe(1);
    guest.queueIntent({ type: 'act' });
    run(1);
    expect(seen).toContain('tram_boarded');
    expect(seen).toContain('tram_punched');
    expect(world().players[1].money).toBe(450);
    expect(view()?.phase).toBe('waiting');
    expect(rideNow(sim, 0)).toBeNull();
    // En route: chacun son écran, une seule horloge.
    while (sim.world.minutes < h(10, 14)) run(1);
    expect(view()).toMatchObject({ phase: 'rolling', rank: 1 });
    expect(rideNow(sim, 1)?.view.phase).toBe('rolling');
    expect(Math.abs(world().minutes - sim.world.minutes)).toBeLessThan(0.5);
    while (sim.world.minutes < h(10, 52)) run(1);
    run(2);
    expect(view()?.phase).toBe('terminus');
    guest.queueIntent({ type: 'act' });
    run(1);
    expect(seen).toContain('tram_alighted');
    expect(rideNow({ content, world: world() }, 1)).toBeNull();
    expect(world().players[1].body.x).toBeGreaterThan(byStop(content, -0.5, 0).x);
    expect(log.entries.filter((e) => e.level === 'error')).toEqual([]);
  });

  it('le ticket d’abord; rendu à qui redescend avant le départ; refusé sans un sou', () => {
    const sim = inTown(content, h(10, 5));
    const me = sim.world.players[0];
    me.toolbar[0] = { item: 'ticket-de-tramway', count: 1 };
    board(sim, 0);
    expect(owned(sim, 0, 'ticket-de-tramway')).toBe(0);
    expect(me.money).toBe(500);
    wait(sim, 0.6);
    expect(act(sim, 0, { type: 'act' })).toContainEqual({
      type: 'tram_alighted',
      player: 0,
      stop: 'gare',
    });
    expect(owned(sim, 0, 'ticket-de-tramway')).toBe(1);
    sim.world.players[1].money = 10;
    atDoor(sim, 1);
    wait(sim, 0.1);
    expect(aimOf(sim, 1)?.refusal).toBe('tram-no-fare');
  });

  it('fermée avant le kiosque; la Rapide avant le badge de service', () => {
    const sim = inTown(content, h(10, 5), false);
    atDoor(sim, 0);
    wait(sim, 0.1);
    expect(aimOf(sim, 0)).toMatchObject({ id: 'tram-ceinture-gare', refusal: 'tram-line-closed' });
    sim.world.minutes = h(10, 10);
    putByStop(sim, 0, -8.5, -5.3, 0);
    wait(sim, 0.1);
    expect(aimOf(sim, 0)).toMatchObject({ id: 'tram-rapide-gare', refusal: 'tram-line-closed' });
  });

  it('reprise d’une sauvegarde faite à bord: le trajet continue, puis finit', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0);
    until(sim, h(10, 27));
    const again = resumed(sim);
    wait(again, 0.2);
    expect(rideNow(again, 0)?.view).toMatchObject({ phase: 'rolling', rank: 2 });
    until(again, h(10, 54));
    expect(rideNow(again, 0)).toBeNull();
  });

  it('la première rame du matin se prend avant l’aube; la dernière rentre au dépôt', () => {
    const sim = inTown(content, h(5, 59));
    board(sim, 0);
    until(sim, h(6, 3));
    expect(rideNow(sim, 0)?.view).toMatchObject({ phase: 'rolling', rank: 1 });
    const last = visitsAt(line('ceinture'), 'gare').at(-1);
    expect(last).toMatchObject({ arrive: h(23, 40), leaving: null, to: 'depot' });
    const late = inTown(content, h(23, 41));
    atDoor(late, 0);
    wait(late, 0.1);
    expect(aimOf(late, 0)?.refusal).toBe('tram-to-depot');
  });

  it('un appui ne sert qu’une fois: descendre un plat en main le laisse intact, à bord rien ne part de la main', () => {
    const sim = inTown(content, h(10, 5));
    const me = sim.world.players[0];
    me.toolbar[0] = { item: 'tartine', count: 2 };
    me.toolbar[1] = { item: 'filet', count: 1 };
    me.toolbar[2] = { item: 'appareil-photo', count: 1 };
    me.selected = 0;
    me.needs.hunger = 40;
    board(sim, 0);
    wait(sim, 0.6);
    expect(eatPrompt(content, sim.world, 0, 'Espace')).toBeNull();
    const down = act(sim, 0, { type: 'act' }).map((e) => e.type);
    expect(down).toContain('tram_alighted');
    expect(down.filter((t) => t === 'ate' || t === 'refused')).toEqual([]);
    expect(me.toolbar[0]).toEqual({ item: 'tartine', count: 2 });
    wait(sim, 0.6);
    // À bord et en route: la touche fait filer l'heure, le filet et l'appareil restent en main.
    atDoor(sim, 0);
    wait(sim, 0.1);
    act(sim, 0, { type: 'act' });
    until(sim, h(10, 15));
    for (const [slot, own] of [
      [1, { type: 'net_swing' }],
      [2, { type: 'photo_take' }],
    ] as const) {
      me.selected = slot;
      wait(sim, 0.6);
      const kinds = [...act(sim, 0, { type: 'act' }), ...act(sim, 0, own)].map((e) => e.type);
      expect(kinds).toContain('tram_hurry');
      expect(kinds.filter((t) => t !== 'tram_hurry' && t !== 'tram_moved')).toEqual([]);
    }
  });

  it('un double appui ne fait pas redescendre; un appui d’avant le départ ne fait pas filer l’heure', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0);
    wait(sim, 0.1);
    act(sim, 0, { type: 'act' });
    expect(rideNow(sim, 0)?.view.phase).toBe('waiting');
    until(sim, h(10, 11.9));
    const { tick } = sim.world;
    until(sim, h(10, 13.5));
    expect(rideNow(sim, 0)?.view.phase).toBe('rolling');
    // Parti de l'autre machine avant le départ (« descendre »), reçu bien après.
    act(sim, 0, { type: 'act', tick });
    expect(rideNow(sim, 0)?.ride.hurry).toBe(false);
    act(sim, 0, { type: 'act', tick: sim.world.tick });
    expect(rideNow(sim, 0)?.ride.hurry).toBe(true);
  });

  it('à bord à deux, pressés: une scène qui se joue garde l’heure à son allure (JF02)', () => {
    const place = content.places[HAUTEFONTE];
    const some = Object.values(place?.scenes ?? {})[0];
    if (place === undefined || some === undefined) throw new Error('ville sans scène');
    // Une voix que l'on entend de partout: elle tient aussi ceux qui sont à bord.
    const voice: typeof some = {
      ...some,
      id: 'annonce',
      trigger: null,
      beats: [
        {
          do: 'say',
          who: 'narrator',
          text: 'Une voix, au loin.',
          emote: null,
          sound: null,
          to: 'both',
          seconds: 5,
        },
      ],
    };
    const scenes = { ...place.scenes, annonce: voice };
    const town = { ...content, places: { ...content.places, [HAUTEFONTE]: { ...place, scenes } } };
    const sim = inTown(town, h(10, 5));
    // Aucune scène ne s'ouvre à bord: celle-ci est partie avant, et dure encore.
    queueScene(contextOf(sim), 'annonce', 0, HOOKS);
    wait(sim, 0.1);
    const run = structuredClone(sim.world.common.story?.scene ?? null);
    if (run === null) throw new Error('la voix ne s’est pas fait entendre');
    Object.assign(sim.world.common.story ?? {}, { scene: null });
    for (const p of [0, 1] as const) board(sim, p);
    until(sim, h(10, 13.5));
    for (const p of [0, 1] as const) act(sim, p, { type: 'act', tick: sim.world.tick });
    expect(rideNow(sim, 0)?.ride.hurry).toBe(true);
    const passed = (seconds: number): number => {
      const { minutes } = sim.world;
      wait(sim, seconds);
      return sim.world.minutes - minutes;
    };
    const natural = (0.3 * 60) / content.settings.clock.secondsPerHour;
    const scene = { ...run, since: sim.world.tick };
    Object.assign(sim.world.common.story ?? {}, { scene });
    expect(sceneHolds(contextOf(sim))).toBe(true);
    expect(passed(0.3)).toBeLessThan(natural * 1.1);
    Object.assign(sim.world.common.story ?? {}, { scene: null, queue: [] });
    expect(passed(0.3)).toBeGreaterThan(natural * 2);
  });

  it('l’autre attend sur le marchepied du train: le tour continue et l’on descend; un départ d’histoire l’oublie', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0);
    until(sim, h(10, 20));
    sim.world.common.phase = 'boarding';
    sim.world.common.travel = {
      to: 'aubrune',
      boarded: [false, true],
      loaded: [false, false],
      since: null,
    };
    until(sim, h(10, 54));
    expect(rideNow(sim, 0)).toBeNull();
    const away = inTown(content, h(10, 5));
    board(away, 0);
    until(away, h(10, 20));
    const town = away.world.places[HAUTEFONTE];
    if (town === undefined) throw new Error('lieu');
    if (town.tramway !== undefined) town.tramway.pauses = [{ at: h(10, 19), ran: 3 }];
    placeSystems.leave?.(contextOf(away), town);
    expect(town.tramway?.rides).toEqual([null, null]);
    // Une avance de rame ne se retrouve pas un autre jour, au retour.
    expect(town.tramway?.pauses).toBeUndefined();
  });

  it('la Rapide ne s’offre jamais aujourd’hui: aucune fiche n’écrit le fait qui l’ouvre', async () => {
    const rapide = line('rapide');
    const keys = rapide.open.flatMap((c) => (c.type === 'remembered' ? [c.key] : []));
    expect(keys).toEqual(['hautefonte.acte1.visas-complets']);
    const writers: string[] = [];
    const visit = (value: unknown, file: string): void => {
      if (typeof value !== 'object' || value === null) return;
      const { type, key } = value as { type?: unknown; key?: unknown };
      // Une condition lit (`remembered`); tout le reste qui nomme ce fait pourrait l'écrire.
      if (typeof key === 'string' && keys.includes(key) && type !== 'remembered')
        writers.push(file);
      for (const inner of Object.values(value)) visit(inner, file);
    };
    for (const [file, sheet] of Object.entries(await hautefonteFiles())) visit(sheet, file);
    expect(writers).toEqual([]);
    // Toute la journée, à sa portière: réservée, et on ne monte pas.
    for (const minutes of [h(6, 0), h(10, 10), h(21, 40)]) {
      const sim = inTown(content, minutes);
      putByStop(sim, 0, -8.5, -5.3, 0);
      wait(sim, 0.1);
      const aim = aimOf(sim, 0);
      if (aim !== null) expect(aim.refusal, String(minutes)).toBe('tram-line-closed');
      act(sim, 0, { type: 'act' });
      expect(rideNow(sim, 0)).toBeNull();
    }
  });

  it('une ligne qui ne mène à aucun arrêt ouvert ne se prend pas, même ouverte par l’histoire', () => {
    const sim = inTown(content, h(10, 10));
    remember(contextOf(sim), 'hautefonte.acte1.visas-complets', 'fait', 'duo');
    putByStop(sim, 0, -8.5, -5.3, 0);
    wait(sim, 0.1);
    expect(aimOf(sim, 0)).toMatchObject({ id: 'tram-rapide-gare', refusal: 'tram-nowhere' });
    expect(act(sim, 0, { type: 'act' })).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'tram-nowhere' }),
    );
    expect(rideNow(sim, 0)).toBeNull();
  });

  it('sous l’abri, on attend la rame qui ramène l’autre', () => {
    const sim = inTown(content, h(10, 5));
    expect(shelterPassage(sim, 'ville-abri-arret')).toBe(h(10, 16));
    board(sim, 0);
    until(sim, h(10, 20));
    expect(shelterPassage(sim, 'ville-abri-arret')).toBe(h(10, 52));
    // Hors de vue, l'autre n'est nulle part dans la rue: on dit où et quand il revient.
    until(sim, h(10, 25));
    expect(awayOf(sim, 0)).toMatchObject({ stop: { id: 'gare' }, at: h(10, 52) });
    expect(awayOf(sim, 1)).toBeNull();
  });

  it('une partie reprise entre deux quartiers laisse le corps du voyageur où il est, sans gêner l’autre', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0);
    until(sim, h(10, 25));
    const { x, y } = sim.world.players[0].body;
    const again = resumed(sim);
    expect(again.world.players[0].body).toMatchObject({ x, y });
    // L'autre passe au même endroit sans buter sur lui.
    putByStop(again, 1, 1, 5, 0);
    const spot = again.world.players[1].body;
    Object.assign(again.world.players[0].body, { x: spot.x + 0.1, y: spot.y });
    const before = { x: spot.x, y: spot.y };
    wait(again, 0.3);
    expect(again.world.players[1].body).toMatchObject(before);
  });

  it('une ligne lente se voit jusqu’au bout de son parcours', async () => {
    const slow = await tramContent((files) => {
      const sheet = files[`lieux/${HAUTEFONTE}/tramway/ceinture.json`] as {
        speed: { cruise: number };
      };
      sheet.speed.cruise = 1.5;
    });
    const pool: RamePose[] = [];
    let last = 0;
    for (let minutes = h(10, 12); minutes < h(11, 0); minutes += 0.1) {
      const count = ramePoses(slow, HAUTEFONTE, minutes, pool);
      for (const r of pool.slice(0, count))
        if (r.line === 'ceinture' && r.visit.depart === h(10, 12)) last = r.run;
    }
    expect(last).toBeGreaterThan(119);
  });

  it('un joueur surpris au milieu de la chaussée est rangé de côté, une seule fois', () => {
    const sim = inTown(content, h(10, 11.5));
    const start = byStop(content, -2.5, 30);
    putByStop(sim, 0, -2.5, 30, 0);
    const moved = until(sim, h(10, 24)).filter((e) => e.type === 'unstuck');
    expect(moved).toHaveLength(1);
    const { x, y } = sim.world.players[0].body;
    expect(Math.hypot(x - start.x, y - start.y)).toBeLessThan(4);
    expect(Math.abs(y - start.y)).toBeLessThan(0.6);
  });

  it('un joueur surpris sur la voie est écarté, jamais traversé', () => {
    const sim = inTown(content, h(10, 11.9));
    putByStop(sim, 0, -2.5, 34, 0);
    for (let t = 0; t < 12; t += 0.1) {
      wait(sim, 0.1);
      const { x, y } = sim.world.players[0].body;
      for (const rame of ramesNow(sim, place))
        for (const car of rame.vehicles)
          expect(Math.abs(x - car.x) > 1.22 || Math.abs(y - car.y) > 3.3).toBe(true);
    }
  });
});

describe('les rendez-vous', () => {
  /** Donné à 14 h: les deux ont leur billet. */
  function given(minutes = h(16, 30)): Sim {
    const sim = inTown(content, minutes);
    remember(contextOf(sim), 'rendez-vous.neuf-secondes.ouvert', true, 'duo');
    expect(wait(sim, 0.1)).toContainEqual({ type: 'rendezvous_opened', id: 'neuf-secondes' });
    return sim;
  }
  const done = (sim: Sim): unknown => recall(sim.world, 'rendez-vous.neuf-secondes');

  it('chaque joueur ne reçoit que sa moitié: aucune ne dit l’heure et les lieux', () => {
    const sim = given();
    const halves = ([0, 1] as const).map((p) => meetingsOf(sim, p)[0]);
    expect(halves[0]?.half.title).not.toBe(halves[1]?.half.title);
    const texts = halves.map((m) => JSON.stringify(m));
    const places = texts.map((t) => t.includes('tour de l'));
    const hours = texts.map((t) => t.includes('dix-sept heures'));
    expect(places.filter(Boolean)).toHaveLength(1);
    expect(hours.filter(Boolean)).toHaveLength(1);
    expect(places.indexOf(true)).not.toBe(hours.indexOf(true));
    // Rien d'autre dans ce que l'interface lit: ni les lieux, ni l'heure de la fiche.
    for (const view of halves)
      expect(Object.keys(view ?? {}).sort()).toEqual(['half', 'id', 'inDays', 'late', 'title']);
  });

  it.each([0, 1] as const)(
    'joué à deux, le joueur %i dans la rame de 16 h 48, l’autre sous l’horloge',
    (rider) => {
      const sim = given(h(16, 41));
      const other = rider === 0 ? 1 : 0;
      board(sim, rider);
      const tower = place.map.points['horloge-tour'];
      if (tower === undefined) throw new Error('point « horloge-tour » absent');
      put(sim, other, tower.x, tower.y, -Math.PI / 2);
      // Tant que la rame est à quai, on peut redescendre: rien n'est joué.
      const early = until(sim, h(16, 47.9));
      expect(early.some((e) => e.type === 'rendezvous_met')).toBe(false);
      const events = until(sim, h(16, 48.5));
      expect(events).toContainEqual({ type: 'rendezvous_met', id: 'neuf-secondes' });
      expect(done(sim)).toBe('fait');
      expect(meetingsOf(sim, 0)).toEqual([]);
      for (const p of [0, 1] as const) expect(owned(sim, p, 'ticket-de-tramway')).toBe(1);
    },
  );

  it('Jo ne donne rien à personne avant l’ouverture de la Ceinture', () => {
    const talk = (open: boolean): boolean => {
      const sim = inTown(content, h(14, 30), open);
      remember(contextOf(sim), 'hautefonte.jo.accueil', 'fait', 'duo');
      return playableDialogues(sim, 0, 'jo').some((d) => d.id === 'jo-rendez-vous');
    };
    expect(talk(false)).toBe(false);
    expect(talk(true)).toBe(true);
  });

  it('un seul à sa place: manqué, « demain, même heure », rien n’est perdu', () => {
    const sim = given(h(16, 41));
    board(sim, 0);
    const events = until(sim, h(16, 50));
    expect(events).toContainEqual({ type: 'rendezvous_missed', id: 'neuf-secondes' });
    expect(done(sim)).toBeUndefined();
    expect(meetingsOf(sim, 1)[0]).toMatchObject({ inDays: 1, late: true });
  });

  it('un gabarit suffit: une ligne, un arrêt et un rendez-vous factices, sans rien d’autre', async () => {
    const template = (name: string, edit: Record<string, unknown>): Record<string, unknown> => ({
      ...(JSON.parse(
        stripComments(
          readFileSync(new URL(`../donnees/_gabarits/${name}.jsonc`, import.meta.url), 'utf8'),
        ),
      ) as Record<string, unknown>),
      ...edit,
    });
    const extra = await tramContent((files) => {
      const at = `lieux/${HAUTEFONTE}/tramway`;
      const rapide = files[`${at}/rapide.json`];
      // La ligne d'essai prend la voie de la Rapide, le temps du test.
      if (rapide !== undefined) Reflect.deleteProperty(files, `${at}/rapide.json`);
      const gare = files[`${at}/gare.json`] as { platform: { quays: { line: string }[] } };
      gare.platform.quays = gare.platform.quays.map((q) =>
        q.line === 'rapide' ? { ...q, line: 'ligne-factice' } : q,
      );
      files[`${at}/ligne-factice.json`] = template('ligne-de-tram', { id: 'ligne-factice' });
      files[`${at}/arret-factice.json`] = template('arret', { id: 'arret-factice' });
      files[`${at}/rendez-vous-factice.json`] = template('rendez-vous', {
        id: 'rendez-vous-factice',
      });
    });
    const sim = inTown(extra, h(10, 8));
    const board10 = boardOf(sim, 'gare').find((b) => b.line === 'ligne-factice');
    expect(board10?.towards).toContain(extra.time.trams[HAUTEFONTE]?.stops['arret-factice']?.name);
    const found = extra.places[HAUTEFONTE];
    if (found === undefined) throw new Error('lieu');
    let seen = false;
    for (let t = 0; t < 45 && !seen; t += 0.5) {
      wait(sim, 0.5);
      seen = ramesNow(sim, found).some((r) => r.line === 'ligne-factice' && r.phase === 'stopped');
    }
    expect(seen).toBe(true);
    expect(meetingsOf(sim, 0).map((m) => m.id)).toContain('rendez-vous-factice');
  });
});

describe('ce qui se lit', () => {
  it('le panneau, le coup d’œil et l’abri donnent la même rame', () => {
    const sim = inTown(content, h(10, 14));
    const panel = boardOf(sim, 'gare').find((b) => b.line === 'ceinture');
    expect(panel?.next).toEqual([h(10, 24), h(10, 36), h(10, 48)]);
    expect(panel?.towards).toEqual(['Port', 'Arcades', 'Hauteurs', 'Gare']);
    expect(panel?.only).toEqual(['Gare']);
    expect(nextTram(sim, 0)?.lines).toEqual([{ name: 'la Ceinture', at: h(10, 24) }]);
    // Sous l'abri, on attend la rame qui se présente: elle repart à l'heure dite.
    expect(shelterPassage(sim, 'ville-abri-arret')).toBe(h(10, 16));
    putByStop(sim, 0, 1.1, 5.5, 0);
    wait(sim, 0.1);
    expect(aimOf(sim, 0)).toMatchObject({ id: 'arret-horaires', verb: 'Lire l’horaire' });
    expect(act(sim, 0, { type: 'act' })).toContainEqual({
      type: 'tram_board_read',
      player: 0,
      stop: 'gare',
    });
  });
});

// Le quartier du port n'existe pas encore: un quai factice, sur sa voie, dans une cour murée que
// rien ne relie à pied à la Gare. Seul le tour de la Ceinture y mène.
describe('d’un quartier à l’autre', () => {
  const YARD = { x: 300, y: 60, w: 40, h: 100 };
  let two: Content;
  let town: PlaceContent;

  beforeAll(async () => {
    two = await tramContent((files) => {
      const at = `lieux/${HAUTEFONTE}`;
      const map = files[`${at}/carte.json`] as unknown as {
        blocked: { x: number; y: number; w: number; h: number }[];
        points: Record<string, { x: number; y: number }>;
        rails: { id: string; points: [number, number][] }[];
        zones: Record<string, Record<string, unknown>>;
        graph: {
          nodes: Record<string, Record<string, unknown>>;
          edges: Record<string, unknown>[];
        };
      };
      // La cour: percée dans le plus grand mur, au nord de la Gare.
      const wall = map.blocked.find((r) => r.x === 0 && r.y === 0 && r.w === 512);
      if (wall === undefined) throw new Error('mur du nord absent');
      const [right, bottom] = [YARD.x + YARD.w, YARD.y + YARD.h];
      map.blocked.splice(
        map.blocked.indexOf(wall),
        1,
        { x: 0, y: 0, w: 512, h: YARD.y },
        { x: 0, y: YARD.y, w: YARD.x, h: YARD.h },
        { x: right, y: YARD.y, w: 512 - right, h: YARD.h },
        { x: 0, y: bottom, w: 512, h: wall.h - bottom },
      );
      const track = map.rails.find((r) => r.id === 'tram-ceinture');
      const node = map.graph.nodes['arret-gare'];
      const [zone] = Object.values(map.zones);
      const edge = map.graph.edges.find((e) => e.kind === 'rue');
      if (track === undefined || node === undefined || zone === undefined || edge === undefined)
        throw new Error('modèles absents de la carte');
      map.rails.push({
        ...track,
        id: 'tram-port',
        points: [
          [310, 62],
          [310, 158],
        ],
      });
      map.points['arret-port'] = { x: 312.5, y: 110 };
      map.graph.nodes['arret-port'] = { ...node, x: 312.5, y: 110 };
      map.graph.nodes['fond-port'] = { ...node, x: 330, y: 110 };
      map.graph.edges.push({ ...edge, a: 'arret-port', b: 'fond-port', kind: 'rue', lock: null });
      map.zones.port = {
        ...zone,
        name: 'Le port (essai)',
        polygon: [
          [YARD.x, YARD.y],
          [right, YARD.y],
          [right, bottom],
          [YARD.x, bottom],
        ],
      };
      const port = files[`${at}/tramway/port.json`] as Record<string, unknown>;
      port.closed = null;
      port.platform = {
        point: 'arret-port',
        boards: [],
        shelter: null,
        quays: [
          {
            line: 'ceinture',
            pourquoi: 'Quai d’essai.',
            track: 'tram-port',
            comesFrom: 'start',
            leavesTo: 'end',
            align: { point: 'arret-port', vehicle: 0, shift: 3.3 },
            approach: 20,
            exit: 20,
            doors: 'left',
            depot: null,
          },
        ],
      };
    });
    const found = two.places[HAUTEFONTE];
    if (found === undefined) throw new Error('lieu');
    town = found;
  }, 60_000);

  const inYard = (sim: Sim, p: 0 | 1): boolean => {
    const { x, y } = sim.world.players[p].body;
    return x > YARD.x && x < YARD.x + YARD.w && y > YARD.y && y < YARD.y + YARD.h;
  };

  it('on descend à un second quai, l’autre joueur reste à la Gare; on en repart', () => {
    const sim = inTown(two, h(10, 5));
    board(sim, 0);
    const before = { ...sim.world.players[1].body };
    until(sim, h(10, 21));
    expect(rideNow(sim, 0)?.view).toMatchObject({ phase: 'stopped', rank: 1 });
    expect(act(sim, 0, { type: 'act' })).toContainEqual({
      type: 'tram_alighted',
      player: 0,
      stop: 'port',
    });
    expect(rideNow(sim, 0)).toBeNull();
    expect(inYard(sim, 0)).toBe(true);
    // Sur le quai, à une portière: ni dans la rame, ni loin d'elle.
    expect(sim.world.players[0].body.x - 310).toBeGreaterThan(1.3);
    expect(sim.world.players[0].body.x - 310).toBeLessThan(4);
    const still = sim.world.players[1].body;
    expect(Math.hypot(still.x - before.x, still.y - before.y)).toBeLessThan(2);
    // Il n'est pas coincé: ni la reprise ni la demande de déblocage ne le ramènent à la Gare.
    act(sim, 0, { type: 'unstick' });
    expect(inYard(sim, 0)).toBe(true);
    const again = resumed(sim);
    wait(again, 0.5);
    expect(inYard(again, 0)).toBe(true);
    // La rame suivante le ramène: le tour finit à la Gare.
    until(again, h(10, 32));
    const next = ramesNow(again, town).find((r) => r.stop === 'port' && r.phase === 'stopped');
    if (next === undefined) throw new Error('pas de rame au port');
    const places: { x: number; y: number }[] = [];
    eachDoor(two.time.trams[HAUTEFONTE]?.lines.ceinture ?? line('ceinture'), next, 1.4, (d) =>
      places.push({ x: d.x, y: d.y }),
    );
    const [door] = places;
    if (door === undefined) throw new Error('pas de portière');
    put(again, 0, door.x, door.y, Math.PI);
    wait(again, 0.1);
    expect(act(again, 0, { type: 'act' })).toContainEqual(
      expect.objectContaining({ type: 'tram_boarded', player: 0, stop: 'port' }),
    );
    until(again, h(11, 6));
    expect(rideNow(again, 0)).toBeNull();
    const home = byStop(two, 0, 0);
    expect(
      Math.hypot(again.world.players[0].body.x - home.x, again.world.players[0].body.y - home.y),
    ).toBeLessThan(10);
  });

  it('sans liaison, le même quartier est un cul-de-sac dont on est tiré', () => {
    const cut: Content = {
      ...two,
      time: { ...two.time, trams: { ...content.time.trams } },
    };
    const sim = inTown(cut, h(10, 5));
    put(sim, 0, 330, 110, 0);
    act(sim, 0, { type: 'unstick' });
    expect(inYard(sim, 0)).toBe(false);
  });

  it('la zone s’ouvre avec la ligne, sans verrou levé', () => {
    const open = (sim: Sim): boolean | undefined =>
      zoneViews(sim).find((z) => z.id === 'port')?.open;
    const sim = inTown(two, h(10, 5), false);
    expect(open(sim)).toBe(false);
    remember(contextOf(sim), 'hautefonte.acte1.kiosque', 'fait', 'duo');
    expect(open(sim)).toBe(true);
  });

  it('un habitant y va par le tram, quai à quai, jamais en ligne droite', () => {
    const sim = inTown(two, h(10, 5));
    const state = sim.world.places[HAUTEFONTE];
    if (state === undefined) throw new Error('lieu');
    const stop = byStop(two, 0, 0);
    const { points } = findRoute(two, town, state, stop.x, stop.y + 20, 330, 110);
    const jumps = points.flatMap((p, i) => (p.jump === true ? [i] : []));
    expect(jumps).toHaveLength(1);
    expect(points[(jumps[0] ?? 0) - 1]).toMatchObject(stop);
    expect(points[jumps[0] ?? 0]).toMatchObject({ x: 312.5, y: 110 });
    expect(points.at(-1)).toEqual({ x: 330, y: 110 });
    // À pied quand on le peut: aucun trajet de la Gare ne prend le tram.
    const near = findRoute(two, town, state, stop.x, stop.y, stop.x - 14, stop.y + 24);
    expect(near.points.some((p) => p.jump === true)).toBe(false);
  });

  it('les liaisons viennent des lignes; la table du plan dit la même chose', () => {
    expect(tramLinks(two, HAUTEFONTE).map((l) => [l.from, l.to])).toEqual([
      ['arret-gare', 'arret-port'],
    ]);
    const plan = JSON.parse(
      readFileSync(
        new URL(`../donnees-src/lieux/${HAUTEFONTE}/plan/dehors/chemins.json`, import.meta.url),
        'utf8',
      ),
    ) as { liaisons?: { a: string; b: string }[] };
    const pair = (a: string, b: string): string => [a, b].sort().join(' ');
    expect((plan.liaisons ?? []).map((l) => pair(l.a, l.b)).sort()).toEqual(
      tramLinks(content, HAUTEFONTE)
        .map((l) => pair(l.from, l.to))
        .sort(),
    );
  });
});
