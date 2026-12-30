// Les pires cas calculés depuis le vrai contenu (CE03, AA05, IP04), sans liste écrite à la main:
// une fin d'Aubrune où tout a été fait, et chaque lieu à son plus lourd. La progression et le lieu
// partent par morceaux: leurs vraies bornes sont le morceau, le nombre de morceaux et la sauvegarde. Les états fabriqués restent dans `tailles.test.ts`.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { beforeAll, describe, expect, it } from 'vitest';
import manifest from '../duo-game.json';
import { loadContent, type Content } from '../src/donnees/charger';
import { PlaceSlowSchema, type PlaceSlow, type PlaceState } from '../src/etat/lieu';
import { ProgressSchema, WorkKeySchema, type ProgressState } from '../src/etat/progression';
import { BUDGET_BYTES } from '../src/reseau/canaux';
import { createPlaceAssembler } from '../src/reseau/etat-lieu';
import { keyedParts, KeyedPartSchema } from '../src/reseau/par-cles';
import { createProgressAssembler, progressParts } from '../src/reseau/progression';
import { NET_SETTINGS } from '../src/reseau/reglages';
import { byteLength } from '../src/reseau/tranches';
import { snapshotOf } from '../src/sauvegarde/sauvegarde';
import { isDish } from '../src/simulation/quetes/auteurs';
import { remember, signFact } from '../src/simulation/regles/memoire';
import { RULES } from '../src/simulation/regles/reglages';
import { gameDataFiles, newSim } from './aides';
import { openHautefonte } from './aides-hautefonte';
import { contextOf } from './aides-l3';
import { weights, worstPlace } from './aides-lieu-au-pire';
import { playedPlaces, worstHands, worstProgress } from './aides-progression';

/** Comme dans `tailles.test.ts`. */
const HANDS_MAX = 2560;
const SAVE_BUDGET = 512 * 1024;

const content = playedPlaces(loadContent(gameDataFiles()));
const progress = worstProgress(content);
const places = Object.fromEntries(
  Object.entries(content.places).map(([id, place]): [string, PlaceSlow] => [
    id,
    worstPlace(content, place),
  ]),
);
const facts = Object.keys(progress.memory);

/** Les faits retenus dans les vraies parties enregistrées, par fichier. */
function savedFacts(): [string, string[]][] {
  const root = fileURLToPath(new URL('./donnees/', import.meta.url));
  const memoryOf = (value: unknown): string[] => {
    if (typeof value !== 'object' || value === null) return [];
    if ('memory' in value && 'quests' in value) return Object.keys(value.memory ?? {});
    return Object.values(value).flatMap(memoryOf);
  };
  return ['sauvegardes-0.22.0', 'sauvegardes-0.24.0'].flatMap((folder) =>
    readdirSync(`${root}${folder}`)
      .filter((name) => name.endsWith('.json'))
      .map((name): [string, string[]] => [
        name,
        memoryOf(JSON.parse(readFileSync(`${root}${folder}/${name}`, 'utf8'))),
      ]),
  );
}

describe('la progression au pire, depuis le contenu (CE03)', () => {
  it('prévoit chaque fait des vraies parties enregistrées', () => {
    const saves = savedFacts();
    expect(Math.max(...saves.map(([, keys]) => keys.length))).toBeGreaterThan(200);
    const known = new Set(facts);
    for (const [name, keys] of saves)
      expect(
        keys.filter((key) => !known.has(key)),
        name,
      ).toEqual([]);
  });

  it('part en morceaux sous leur budget, et l’invité la reconstruit telle quelle', () => {
    const state = v.parse(ProgressSchema, progress);
    const parts = progressParts(null, state, 0, -1, 1, NET_SETTINGS.progress.partBytes);
    const guest = createProgressAssembler();
    let done = null;
    for (const part of parts) {
      expect(byteLength(part)).toBeLessThanOrEqual(BUDGET_BYTES.progressPart);
      done = guest.receive(v.parse(KeyedPartSchema, JSON.parse(JSON.stringify(part))));
    }
    expect(done).toEqual(state);
    process.stdout.write(
      `progression au pire du contenu: ${String(byteLength(state))} octets, ${String(facts.length)} faits, ${String(parts.length)} morceaux\n`,
    );
  });

  it('qui a mis la main: étapes et plats des suites ouvertes ensemble (AA05)', () => {
    const hands = Object.values(worstHands(content)).filter((work) => Object.keys(work).length > 0);
    const keys = hands.flatMap((work) => Object.keys(work));
    // Une clé d'une autre forme mesurerait autre chose sans le dire: une étape, ou un vrai plat.
    const steps = new Set(
      Object.values(content.places)
        .flatMap((place) => Object.values(place.quests))
        .flatMap((line) => line.chapters.flatMap((c) => c.steps.map((step) => step.id))),
    );
    for (const key of keys) {
      expect(v.is(WorkKeySchema, key), key).toBe(true);
      const [family = '', dish] = key.split(':');
      if (dish === undefined) expect(steps.has(key), key).toBe(true);
      else expect(isDish(content, dish), `${family}: ${dish}`).toBe(true);
    }
    for (const family of ['plat:', 'duo:', 'avant:'])
      expect(
        keys.some((key) => key.startsWith(family)),
        family,
      ).toBe(true);
    const share = hands.reduce((sum, work) => sum + byteLength(work) + ',"work":'.length, 0);
    process.stdout.write(`qui a mis la main, au pire du contenu: ${String(share)} octets\n`);
    expect(share).toBeLessThanOrEqual(HANDS_MAX);
  });
});

describe('la tranche « lieu » au pire, depuis le contenu (IP04)', () => {
  it('remplit chaque champ du lieu: aucun n’est oublié', () => {
    const filled = new Set(Object.values(places).flatMap((place) => Object.keys(place)));
    // Aucun lieu livré n'a encore de service, de tramway ni d'archives: ils viennent avec Hautefonte.
    const missing = Object.keys(PlaceSlowSchema.entries).filter((field) => !filled.has(field));
    const none = Object.keys(content.places).every(
      (id) =>
        Object.keys(content.places[id]?.services ?? {}).length === 0 &&
        content.time.trams[id] === undefined,
    );
    expect(missing).toEqual(none ? ['service', 'tramway', 'archives'] : []);
  });

  it.each(Object.keys(places))('%s: ses morceaux tiennent, et l’invité le reconstruit', (id) => {
    const place = v.parse(PlaceSlowSchema, places[id]);
    const head = { target: id, rev: 0, baseRev: -1, tick: 1 };
    const { parts } = keyedParts(null, place, head, NET_SETTINGS.place.partBytes);
    const guest = createPlaceAssembler();
    let done = null;
    for (const part of parts) {
      expect(byteLength(part)).toBeLessThanOrEqual(BUDGET_BYTES.placePart);
      done = guest.receive(v.parse(KeyedPartSchema, JSON.parse(JSON.stringify(part))));
    }
    expect(done?.state).toEqual(place);
    process.stdout.write(
      `lieu ${id} au pire du contenu: ${String(byteLength(place))} octets, ${String(parts.length)} morceaux; ${JSON.stringify(weights(place).slice(0, 6))}\n`,
    );
  });
});

const DAYS = 30;
/** Le dernier jour d'une très longue partie: les mêmes trente jours, écrits sur trois chiffres. */
const LATE = 999;

/**
 * Trente jours où le duo fait tout ce que ce contenu permet, à part égale chaque jour: chaque fait
 * passe par le vrai moteur (`remember`), qui oublie quand son seuil est atteint.
 */
function thirtyDays(played: Content, worst: ProgressState, last = DAYS) {
  const started = newSim(played);
  const { world } = started;
  const sim = contextOf(started);
  world.progress = { ...worst, memory: {} };
  const all = Object.entries(worst.memory);
  const refused: string[] = [];
  for (let turn = 0; turn < DAYS; turn++) {
    world.common.day = last - DAYS + 1 + turn;
    for (const [i, [key, fact]] of all.entries()) {
      if (i % DAYS !== turn) continue;
      if (!remember(sim, key, fact.v, fact.by)) refused.push(key);
      if (fact.who !== undefined) signFact(sim, key, fact.who);
    }
  }
  const lost = all.map(([key]) => key).filter((key) => world.progress.memory[key] === undefined);
  return { world, refused, lost, total: all.length };
}
type Run = ReturnType<typeof thirtyDays>;

/** La partie la plus lourde: ces trente jours, et chaque lieu au plus lourd. */
function saveBytes(played: Content, { world }: Run): number {
  const body = { x: 319.1234567890123, y: 207.987654321, facing: -3.14159265358, speed: 1.5 };
  const visited: Record<string, PlaceState> = {};
  for (const [id, def] of Object.entries(played.places)) {
    const place = places[id] ?? worstPlace(played, def);
    const villagers: PlaceState['villagers'] = {};
    for (const [who, slow] of Object.entries(place.villagers)) villagers[who] = { ...slow, body };
    visited[id] = { ...place, villagers };
  }
  return byteLength(snapshotOf({ ...world, places: visited }).data);
}

describe('trente jours de jeu où tout se fait, la règle d’oubli en marche', () => {
  let both: Content;
  let worst: ProgressState;
  let here: Run;
  let further: Run;

  beforeAll(async () => {
    both = playedPlaces(await openHautefonte());
    worst = worstProgress(both);
    here = thirtyDays(content, progress);
    further = thirtyDays(both, worst);
  }, 120_000);

  it('sous le seuil, aucun fait ne se perd ni ne se refuse', () => {
    const some = Object.entries(progress.memory).slice(0, RULES.memory.maxFacts);
    const run = thirtyDays(content, { ...progress, memory: Object.fromEntries(some) });
    expect(run.refused).toEqual([]);
    expect(run.lost).toEqual([]);
  });

  it('au-delà, rien n’est refusé, et seul s’oublie ce qui ne servait qu’un jour passé', () => {
    expect(further.total).toBeGreaterThan(RULES.memory.maxFacts);
    expect(further.refused).toEqual([]);
    expect(further.lost.length).toBeGreaterThan(0);
    // Les conversations qu'un récit relit, d'après le carnet lui-même.
    const told = new Set(
      Object.keys(worst.memory).flatMap((key) => (key.startsWith('relu.') ? [key.slice(5)] : [])),
    );
    expect(told.size).toBeGreaterThan(100);
    for (const key of further.lost) {
      const [family = ''] = key.split('.');
      expect(['entendu', 'refus'], key).toContain(family);
      if (family === 'entendu') expect(told.has(key.slice('entendu.'.length)), key).toBe(false);
    }
    // Étapes, plats et mains sont hors de la mémoire: l'oubli n'y touche pas.
    expect(further.world.progress.quests).toEqual(worst.quests);
  });

  it('la progression part toujours en morceaux sous leur budget', () => {
    for (const [name, run] of [
      ['Aubrune', here],
      ['Aubrune et Hautefonte', further],
    ] as const) {
      const state = run.world.progress;
      const parts = progressParts(null, state, 0, -1, 1, NET_SETTINGS.progress.partBytes);
      for (const part of parts)
        expect(byteLength(part)).toBeLessThanOrEqual(BUDGET_BYTES.progressPart);
      process.stdout.write(
        `${name} en ${String(DAYS)} jours: ${String(run.total)} faits écrits, ${String(run.lost.length)} oubliés, ${String(byteLength(state))} octets en ${String(parts.length)} morceaux\n`,
      );
    }
  });

  it('la sauvegarde tient avec les lieux livrés, même au jour 999', () => {
    const soon = saveBytes(content, here);
    const late = saveBytes(content, thirtyDays(content, progress, LATE));
    process.stdout.write(
      `sauvegarde, lieux livrés: ${String(soon)}, au jour 999: ${String(late)}\n`,
    );
    expect(Math.max(soon, late)).toBeLessThanOrEqual(SAVE_BUDGET);
  });

  it('avec Hautefonte, pas encore ouverte, elle reste sous le mur du manifeste', () => {
    const soon = saveBytes(both, further);
    const late = saveBytes(both, thirtyDays(both, worst, LATE));
    process.stdout.write(
      `sauvegarde avec Hautefonte: ${String(soon)}, au jour 999: ${String(late)}\n`,
    );
    expect(Math.max(soon, late)).toBeLessThanOrEqual(manifest.saves.maxBytes);
  });
});
