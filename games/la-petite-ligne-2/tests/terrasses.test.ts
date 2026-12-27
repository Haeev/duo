// Terrasses de café (`simulation/foule/terrasses.ts`): la carte d'Hautefonte fabriquée en mémoire,
// comme `foule-ville.test.ts`. Reconnues à leurs meubles, occupées selon l'heure, identiques chez
// l'hôte et l'invité, personne dans une table, une chaise d'autrui ou un autre client.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as v from 'valibot';
import { beforeAll, describe, expect, it } from 'vitest';
import { fabriquer, type Fabrication } from '../outils/lieu/chaine';
import { chargerContexte, dossierPlan, lirePlan, PAQUET } from '../outils/lieu/source';
import { loadContent, type Content, type PlaceContent } from '../src/donnees/charger';
import { CrowdSchema } from '../src/donnees/schemas/foule';
import type { MapDef } from '../src/donnees/schemas/lieu';
import {
  crowdAtTime,
  prepareCrowd,
  type CrowdRect,
  type CrowdWalker,
} from '../src/simulation/foule';
import { TERRACE } from '../src/simulation/foule/reglages';
import {
  prepareTerraces,
  SeatYields,
  terraceGuests,
  terraceSpots,
  type TerracePlan,
} from '../src/simulation/foule/terrasses';
import { dataFiles, SEED } from './aides';

const LIEU = 'hautefonte';
const EVERYWHERE: CrowdRect = { minX: -1e4, minY: -1e4, maxX: 1e4, maxY: 1e4 };

let fabrication: Fabrication;
let content: Content;
let plan: TerracePlan;

function load(fab: Fabrication): Content {
  const files = dataFiles();
  for (const [chemin, texte] of fab.fichiers)
    files[`lieux/${LIEU}/${chemin}`] = JSON.parse(texte) as unknown;
  files[`lieux/${LIEU}/lieu.json`] = JSON.parse(
    readFileSync(path.join(PAQUET, 'donnees-src', 'lieux', LIEU, 'lieu-du-jeu.json'), 'utf8'),
  ) as unknown;
  return loadContent(files);
}

function placeOf(c: Content): PlaceContent {
  const place = c.places[LIEU];
  if (place === undefined) throw new Error('lieu absent');
  return place;
}

function terracesOf(c: Content, seed = SEED): TerracePlan {
  const place = placeOf(c);
  const crowd = prepareCrowd(place, seed, c.settings.clock.secondsPerHour);
  if (crowd === null) throw new Error('foule absente');
  return prepareTerraces(crowd, place.map, place.crowdSolids, c.props);
}

function at(p: TerracePlan, day: number, minutes: number): CrowdWalker[] {
  const out: CrowdWalker[] = [];
  const n = terraceGuests(p, day * 1440 + minutes, EVERYWHERE, out);
  return out.slice(0, n).map((w) => ({ ...w }));
}

/** Clients assis en moyenne sur cinq jours, sur une heure qui commence à `minutes`. */
function seated(p: TerracePlan, minutes: number): number {
  let total = 0;
  for (let day = 1; day <= 5; day++)
    for (let k = 0; k < 12; k++)
      total += at(p, day, minutes + k * 5).filter((w) => (w.sitting ?? 0) === 1).length;
  return total / 60;
}

beforeAll(async () => {
  fabrication = await fabriquer(lirePlan(dossierPlan(LIEU)), chargerContexte(LIEU));
  content = load(fabrication);
  plan = terracesOf(content);
  // Fabriquer le lieu prend quelques secondes, plus quand d'autres fichiers tournent à côté.
}, 60_000);

describe('terrasses: reconnues à leurs meubles', () => {
  it('chaque table de terrasse de la brasserie et des cafés, avec toutes ses chaises', () => {
    const spots = terraceSpots(placeOf(content).map, content.props);
    for (const id of ['terrasse-table-1', 'terrasse-table-4', 'cafe-lampisterie-table-1'])
      expect(spots.map((s) => s.id)).toContain(id);
    expect(spots.find((s) => s.id === 'terrasse-table-1')?.chairs.length).toBe(4);
    // Un étal sans chaise n'en est pas une.
    expect(spots.map((s) => s.id)).not.toContain('etal-lampisterie');
    const joined = plan.tables.map((t) => `${t.id}: ${String(t.seats.length)}`);
    expect(joined).toEqual(expect.arrayContaining(['terrasse-table-1: 4', 'terrasse-table-3: 4']));
    // Une cour fermée n'est pas une terrasse: nul couloir de la foule ne la rejoint.
    expect(joined.join()).not.toContain('cour-loge');
  });

  it('gabarit: une table et deux chaises ajoutées devant une boutique font une terrasse, sans rien d’autre', () => {
    const place = placeOf(content);
    const added = [
      { id: 'essai-table', type: 'table-a-manger', x: 118, y: 103, rotation: 0 },
      { id: 'essai-chaise-n', type: 'chaise', x: 118, y: 102, rotation: 0 },
      { id: 'essai-chaise-s', type: 'chaise', x: 118, y: 104, rotation: 2 },
    ];
    const map = { ...place.map, objects: [...place.map.objects, ...added] } as MapDef;
    const crowd = prepareCrowd(place, SEED, content.settings.clock.secondsPerHour);
    if (crowd === null) throw new Error('foule absente');
    const more = prepareTerraces(crowd, map, place.crowdSolids, content.props);
    expect(more.tables.find((t) => t.id === 'essai-table')?.seats.length).toBe(2);
    expect(more.tables.length).toBe(plan.tables.length + 1);
  });
});

describe('terrasses: les clients', () => {
  it('hôte et invité: deux chargements, mêmes clients au bit près; une autre partie, d’autres', () => {
    const guest = terracesOf(load(fabrication));
    for (const minutes of [480, 735.25, 1065, 1290]) {
      expect(at(guest, 4, minutes)).toEqual(at(plan, 4, minutes));
    }
    expect(at(plan, 4, 735).length).toBeGreaterThan(0);
    expect(at(terracesOf(content, SEED + 1), 4, 735)).not.toEqual(at(plan, 4, 735));
  });

  it('pleines à midi et en fin d’après-midi, creuses entre deux, vides la nuit', () => {
    const noon = seated(plan, 735);
    const evening = seated(plan, 1050);
    const lull = seated(plan, 930);
    expect(noon).toBeGreaterThan(plan.seatCount * 0.3);
    expect(evening).toBeGreaterThan(plan.seatCount * 0.3);
    expect(lull).toBeLessThan(noon * 0.8);
    expect(lull).toBeLessThan(evening * 0.8);
    for (let day = 1; day <= 8; day++) {
      for (let minutes = 0; minutes < TERRACE.opens; minutes += 10)
        expect(at(plan, day, minutes).filter((w) => (w.sitting ?? 0) > 0)).toEqual([]);
      for (const minutes of [150, 180, 210]) expect(at(plan, day, minutes)).toEqual([]);
      for (let minutes: number = TERRACE.closes; minutes < 1440; minutes += 5)
        expect(at(plan, day, minutes).filter((w) => (w.sitting ?? 0) > 0)).toEqual([]);
    }
  });

  it('chacun sur sa chaise, tourné vers la table; jamais deux au même endroit ni un corps dans un meuble', () => {
    const place = placeOf(content);
    const solids = place.crowdSolids;
    const chairs = place.map.objects.filter((o) => o.type === 'chaise');
    let sat = 0;
    let walking = 0;
    for (let day = 1; day <= 3; day++)
      for (let minutes = 400; minutes < 1440; minutes += 1.7) {
        const guests = at(plan, day, minutes);
        expect(new Set(guests.map((w) => w.id)).size).toBe(guests.length);
        const still = guests.filter((w) => (w.sitting ?? 0) > 0);
        still.forEach((w, i) => {
          for (const other of still.slice(i + 1))
            expect(Math.hypot(w.x - other.x, w.y - other.y)).toBeGreaterThan(0.6);
        });
        for (const w of guests) {
          if ((w.sitting ?? 0) === 1) {
            sat++;
            const chair = chairs.find((c) => Math.hypot(c.x - w.x, c.y - w.y) < 0.1);
            expect(chair).toBeDefined();
            const front = [0, Math.PI / 2, Math.PI, -Math.PI / 2][chair?.rotation ?? 0] ?? 0;
            expect(Math.cos(w.yaw - front)).toBeCloseTo(1, 6);
          } else if ((w.moving ?? 1) > 0) {
            walking++;
            expect(
              solids.some((r) => w.x > r.x && w.x < r.x + r.w && w.y > r.y && w.y < r.y + r.h),
              `${w.x.toFixed(1)}, ${w.y.toFixed(1)}`,
            ).toBe(false);
          }
        }
      }
    expect(sat).toBeGreaterThan(1000);
    expect(walking).toBeGreaterThan(100);
  });

  it('sans saut: il marche jusqu’à sa chaise, s’assoit, se lève et repart d’un bout de couloir', () => {
    const step = 1 / 125;
    for (const start of [700, 1060]) {
      let before = new Map(at(plan, 2, start).map((w) => [w.id, w]));
      for (let k = 1; k < 5000; k++) {
        const now = at(plan, 2, start + k * step);
        for (const w of now) {
          const last = before.get(w.id);
          if (last === undefined) {
            // Un nouveau venu entre par le bout de son trajet, jamais au milieu de la rue.
            expect(w.along).toBeLessThan(0.1);
            continue;
          }
          expect(Math.hypot(w.x - last.x, w.y - last.y)).toBeLessThan(0.08);
          expect(Math.abs((w.sitting ?? 0) - (last.sitting ?? 0))).toBeLessThan(0.1);
        }
        before = new Map(now.map((w) => [w.id, w]));
      }
    }
  });

  it('le tampon partagé avec les passants: un passant n’hérite pas de la pose assise', () => {
    const place = placeOf(content);
    const crowd = prepareCrowd(place, SEED, content.settings.clock.secondsPerHour);
    if (crowd === null) throw new Error('foule absente');
    const out: CrowdWalker[] = [];
    const n = terraceGuests(plan, 1440 + 740, EVERYWHERE, out);
    expect(out.slice(0, n).some((w) => w.sitting === 1)).toBe(true);
    const walkers = crowdAtTime(crowd, 1440 + 740, EVERYWHERE, out, 400);
    expect(out.slice(0, walkers).every((w) => (w.sitting ?? 0) === 0)).toBe(true);
  });
});

describe('terrasses: le soir et les heures du lieu', () => {
  it('quelques clients jusque peu avant la fermeture, moins qu’à midi, puis personne', () => {
    const noon = seated(plan, 735);
    const night = seated(plan, 1260);
    const last = seated(plan, 1300);
    expect(night).toBeGreaterThan(plan.seatCount * 0.12);
    expect(night).toBeLessThan(noon * 0.8);
    expect(last).toBeGreaterThan(plan.seatCount * 0.08);
    for (let day = 1; day <= 6; day++)
      expect(at(plan, day, TERRACE.closes).every((w) => (w.sitting ?? 0) === 0)).toBe(true);
  });

  it('`terraces` de foule.json change les heures; sans lui, rien ne change; un champ fautif est refusé', () => {
    const place = placeOf(content);
    const crowd = prepareCrowd(place, SEED, content.settings.clock.secondsPerHour);
    if (crowd === null) throw new Error('foule absente');
    const make = (hours?: { opens?: number; closes?: number }): TerracePlan =>
      prepareTerraces(crowd, place.map, place.crowdSolids, content.props, undefined, hours);
    expect(at(make(), 3, 1265)).toEqual(at(plan, 3, 1265));
    const short = make({ opens: 660, closes: 1080 });
    expect(seated(short, 735)).toBeGreaterThan(1);
    for (const minutes of [540, 600, 655, 1080, 1140, 1260])
      expect(at(short, 3, minutes).filter((w) => (w.sitting ?? 0) > 0)).toEqual([]);
    const file = { ...place.crowd, terraces: { opens: 480, closes: 1320, pourquoi: 'essai' } };
    expect(v.safeParse(CrowdSchema, file).success).toBe(true);
    for (const terraces of [
      { opens: 1320, closes: 480, pourquoi: 'à l’envers' },
      { opens: -5, pourquoi: 'hors du jour' },
      { opens: 480 },
    ])
      expect(v.safeParse(CrowdSchema, { ...file, terraces }).success).toBe(false);
  });
});

describe('terrasses: un joueur prend une chaise occupée', () => {
  const DAY = 2;
  const spm = 125 / 60;
  /** Une machine: ses clients, image par image, avec les chaises prises. */
  function machine(): {
    yields: SeatYields;
    at: (time: number) => CrowdWalker[];
  } {
    const yields = new SeatYields(plan.seatCount);
    return {
      yields,
      at: (time) => {
        const out: CrowdWalker[] = [];
        const n = terraceGuests(plan, time, EVERYWHERE, out, 0, Infinity, yields);
        return out.slice(0, n).map((w) => ({ ...w }));
      },
    };
  }
  const seats = (): { x: number; y: number; exits: readonly { x: number; y: number }[] }[] =>
    plan.tables.flatMap((t) => [...t.seats]);

  it('le client s’écarte et repart à pied: jamais l’un dans l’autre, sans saut, pareil des deux côtés', () => {
    let tried = 0;
    for (const start of [735, 1270])
      seats().forEach((seat, flat) => {
        const t0 = DAY * 1440 + start;
        const before = at(plan, DAY, start).find(
          (w) => w.sitting === 1 && Math.hypot(w.x - seat.x, w.y - seat.y) < 0.01,
        );
        if (before === undefined) return;
        // Il vient de chacun des côtés libres de la chaise.
        for (const from of seat.exits) {
          tried++;
          const host = machine();
          const guest = machine();
          for (const m of [host, guest]) {
            m.yields.taken[flat] = 1;
            m.yields.fromX[flat] = from.x;
            m.yields.fromY[flat] = from.y;
          }
          let last = before;
          let walked = false;
          for (let frame = 0; frame < 270; frame++) {
            const seconds = frame / 60;
            const time = t0 + seconds / spm;
            const now = host.at(time);
            expect(guest.at(time)).toEqual(now);
            const w = now.find((o) => o.id === before.id);
            if (w === undefined) break;
            // Le joueur se pose à la cadence du rendu (demi-vie de 0,05 s).
            const left = 2 ** (-seconds / 0.05);
            const px = seat.x + (from.x - seat.x) * left;
            const py = seat.y + (from.y - seat.y) * left;
            if (seat.exits.length > 1) expect(Math.hypot(w.x - px, w.y - py)).toBeGreaterThan(0.45);
            // Au plus vif de l'écart, il va aussi vite que le joueur qui se pose.
            expect(Math.hypot(w.x - last.x, w.y - last.y)).toBeLessThan(frame < 30 ? 0.2 : 0.06);
            if ((w.moving ?? 0) > 0) walked = true;
            last = w;
          }
          expect(walked).toBe(true);
          expect(Math.hypot(last.x - seat.x, last.y - seat.y)).toBeGreaterThan(2);
        }
      });
    expect(tried).toBeGreaterThan(10);
  });

  it('qui venait vers cette chaise fait demi-tour; personne ne s’y assoit tant qu’elle est prise', () => {
    const m = machine();
    const list = seats();
    m.yields.taken.fill(1);
    list.forEach((seat, i) => {
      m.yields.fromX[i] = seat.x;
      m.yields.fromY[i] = seat.y;
    });
    let previous = new Map<number, CrowdWalker>();
    let met = 0;
    for (let frame = 0; frame < 2500; frame++) {
      const now = m.at(DAY * 1440 + 720 + frame / 125);
      for (const w of now) {
        met++;
        expect(w.sitting).toBe(0);
        for (const seat of list)
          expect(Math.hypot(w.x - seat.x, w.y - seat.y)).toBeGreaterThan(0.3);
        const old = previous.get(w.id);
        if (old !== undefined) expect(Math.hypot(w.x - old.x, w.y - old.y)).toBeLessThan(0.1);
      }
      previous = new Map(now.map((w) => [w.id, w]));
    }
    expect(met).toBeGreaterThan(100);
  });
});
