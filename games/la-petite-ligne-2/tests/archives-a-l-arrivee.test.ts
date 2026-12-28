// Les dossiers d'archives arrivent avec le lot de leur lieu (ADR 0029), jamais au démarrage: rien
// d'eux dans les fiches du démarrage, un dossier jouable après l'arrivée par le voyage, et ni perte
// ni doublon après un départ et un retour.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { PAQUET } from '../outils/lieu/source';
import { readLots } from '../outils/lots-lieux';
import { loadContent, type Content } from '../src/donnees/charger';
import { createPlaceLoader, type PlaceLoader } from '../src/donnees/lieux-a-la-demande';
import { hasBoard } from '../src/interface/carnet/enquete';
import type { Sim } from '../src/simulation/noyau/pas';
import { storyOf } from '../src/simulation/quetes/faits';
import { archivesAt, boardPages, isCaseClosed } from '../src/simulation/rapprochements/lecture';
import { remember } from '../src/simulation/regles/memoire';
import { newSim } from './aides';
import { HAUTEFONTE, hautefonteFiles } from './aides-hautefonte';
import { act, contextOf, wait } from './aides-l3';
import { createBench, FAST } from './aides-machine-lente';
import { CASE, caseDef, DESK_503, DESK_511, sitAt, solve, stateOf } from './aides-rapprochements';

type Files = Record<string, unknown>;

let start: Files;
let lot: Files;

beforeAll(async () => {
  const props = readLots(PAQUET).find((l) => l.place === HAUTEFONTE)?.props ?? [];
  start = {};
  lot = {};
  for (const [file, value] of Object.entries(await hautefonteFiles())) {
    const own = file.startsWith(`lieux/${HAUTEFONTE}/`) && !file.endsWith('/lieu.json');
    // La foule n'a rien à voir avec les archives et son contrôle est long.
    if (file === `lieux/${HAUTEFONTE}/foule.json`) continue;
    (own || props.includes(`/donnees/${file}`) ? lot : start)[file] = value;
  }
}, 30_000);

function machine(): { content: Content; places: PlaceLoader; read: string[] } {
  const read: string[] = [];
  const content = loadContent(start, new Set([HAUTEFONTE]));
  const places = createPlaceLoader({
    content,
    read: (place) => {
      read.push(place);
      return Promise.resolve(lot);
    },
  });
  return { content, places, read };
}

/** Le voyage de l'histoire vers ce lieu, jusqu'au quai d'arrivée. */
function travel(sim: Sim, to: string): void {
  const story = storyOf(sim.world);
  story.scene = null;
  story.queue = [];
  story.departure = { to, since: sim.world.tick, ending: null };
  for (let i = 0; i < 200 && sim.world.common.phase !== 'travel'; i++) wait(sim, 0.1);
  for (const p of [0, 1] as const) act(sim, p, { type: 'place_loaded', place: to });
  for (const p of [0, 1] as const) act(sim, p, { type: 'act' });
  for (let i = 0; i < 300 && sim.world.common.phase !== 'day'; i++) wait(sim, 0.1);
  expect(sim.world.common).toMatchObject({ phase: 'day', place: to });
}

/** Un mardi à 10 h, Corbière a donné sa consigne, chacun à son pupitre. */
function sitDown(sim: Sim): void {
  Object.assign(storyOf(sim.world), { scene: null, queue: [] });
  sim.world.common.day = 9;
  sim.world.minutes = 600;
  remember(contextOf(sim), 'hautefonte.acte2.corbiere-consigne', 'fait', 'duo');
  wait(sim, 0.5);
  Object.assign(storyOf(sim.world), { scene: null, queue: [] });
  sitAt(sim, 0, DESK_511);
  sitAt(sim, 1, DESK_503);
}

describe('archives et lots de lieu', () => {
  it('lieu fermé: rien des archives au démarrage, ni dans ses fiches ni dans le contenu', () => {
    const papers = Object.keys(lot).filter((f) => f.includes('/archives/'));
    expect(papers.length).toBeGreaterThan(14);
    const boot = JSON.stringify(start);
    expect(Object.keys(start).filter((f) => f.includes('/archives/'))).toEqual([]);
    for (const file of papers) {
      const sheet = lot[file] as { id: string; lines?: string[]; question?: string };
      for (const text of [...(sheet.lines ?? []), sheet.question ?? sheet.id])
        expect(boot, file).not.toContain(JSON.stringify(text).slice(1, -1));
    }
    const { content, read } = machine();
    expect(content.book.archives[HAUTEFONTE]).toBeUndefined();
    expect(archivesAt(content, HAUTEFONTE).cases).toEqual({});
    expect(read).toEqual([]);
    // Et les fiches du dépôt vivent hors de `donnees/`, que le démarrage embarque.
    const source = path.join(PAQUET, 'donnees-src', 'lieux', HAUTEFONTE, 'archives');
    expect(readFileSync(path.join(source, `${CASE}.json`), 'utf8')).toContain(CASE);
  });

  it('arrivé par le voyage, le dossier se joue; parti puis revenu, rien ne manque ni ne double', async () => {
    const { content, places, read } = machine();
    const sim = newSim(content);
    wait(sim, 0.2);
    await places.load([HAUTEFONTE]);
    travel(sim, HAUTEFONTE);
    sitDown(sim);
    const def = caseDef(content, CASE);
    for (const link of def.links.slice(0, 2)) solve(sim, CASE, link.id);
    wait(sim, 3);
    const papers = stateOf(sim, CASE).papers;
    const sheets = JSON.stringify(content.book.archives);

    travel(sim, 'aubrune');
    // Le Tableau suit le duo: il se lit aussi ailleurs.
    expect(boardPages(sim).map((p) => [p.id, p.threads.length])).toEqual([[CASE, 2]]);
    // L'invité ne reçoit que le lieu courant: son carnet montre pourtant le même dossier.
    const bench = createBench(sim, content, FAST, 5);
    bench.run(1500);
    const world = bench.guest.world();
    if (world === null) throw new Error('invité sans état');
    expect(Object.keys(world.places)).toEqual(['aubrune']);
    expect(hasBoard(content, world)).toBe(true);
    expect(boardPages({ content, world })).toEqual(boardPages(sim));
    bench.dispose();
    await places.load([HAUTEFONTE]);
    travel(sim, HAUTEFONTE);
    expect(read).toEqual([HAUTEFONTE]);
    expect(JSON.stringify(content.book.archives)).toBe(sheets);
    expect(stateOf(sim, CASE).papers).toEqual(papers);
    expect(stateOf(sim, CASE).desks.map((d) => d.player)).toEqual([null, null]);

    sitDown(sim);
    for (const link of def.links.slice(2)) solve(sim, CASE, link.id);
    expect(isCaseClosed(sim.world, CASE)).toBe(true);
  });
});
