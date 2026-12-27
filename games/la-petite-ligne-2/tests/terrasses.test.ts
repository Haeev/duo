// Terrasses de café (`simulation/foule/terrasses.ts`): la carte d'Hautefonte fabriquée en mémoire,
// comme `foule-ville.test.ts`. Reconnues à leurs meubles, occupées selon l'heure, identiques chez
// l'hôte et l'invité, personne dans une table, une chaise d'autrui ou un autre client.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { fabriquer, type Fabrication } from '../outils/lieu/chaine';
import { chargerContexte, dossierPlan, lirePlan, PAQUET } from '../outils/lieu/source';
import { loadContent, type Content, type PlaceContent } from '../src/donnees/charger';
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
});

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
