// Les pires cas calculés depuis le vrai contenu (CE03, AA05, IP04), sans liste écrite à la main:
// une fin d'Aubrune où tout a été fait, et chaque lieu à son plus lourd. La progression et le lieu
// partent par morceaux: leurs vraies bornes sont le morceau, le nombre de morceaux, les faits que
// la mémoire accepte, et la sauvegarde. Les états fabriqués restent dans `tailles.test.ts`.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/donnees/charger';
import { PlaceSlowSchema, type PlaceSlow, type PlaceState } from '../src/etat/lieu';
import { ProgressSchema } from '../src/etat/progression';
import { BUDGET_BYTES, PLACE_OBJECTS_STATE_BYTES } from '../src/reseau/canaux';
import { createPlaceAssembler } from '../src/reseau/etat-lieu';
import { keyedParts, KeyedPartSchema } from '../src/reseau/par-cles';
import { createProgressAssembler, progressParts } from '../src/reseau/progression';
import { NET_SETTINGS } from '../src/reseau/reglages';
import { byteLength } from '../src/reseau/tranches';
import { snapshotOf } from '../src/sauvegarde/sauvegarde';
import { RULES } from '../src/simulation/regles/reglages';
import { gameDataFiles, newSim } from './aides';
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

  it('la mémoire accepte tous ses faits: au-delà, un fait d’histoire se perdrait', () => {
    expect(facts.length).toBeLessThan(RULES.memory.maxFacts);
  });

  it('qui a mis la main: étapes et plats des suites ouvertes ensemble (AA05)', () => {
    const hands = Object.values(worstHands(content)).filter((work) => Object.keys(work).length > 0);
    const keys = hands.flatMap((work) => Object.keys(work));
    expect(keys.some((key) => key.startsWith('plat-'))).toBe(true);
    expect(keys.some((key) => key.startsWith('duo-'))).toBe(true);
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
    expect(byteLength(place.objects)).toBeLessThanOrEqual(PLACE_OBJECTS_STATE_BYTES);
    process.stdout.write(
      `lieu ${id} au pire du contenu: ${String(byteLength(place))} octets, ${String(parts.length)} morceaux; ${JSON.stringify(weights(place).slice(0, 6))}\n`,
    );
  });
});

describe('la sauvegarde au pire, depuis le contenu', () => {
  it('tient son budget avec la progression et tous les lieux au plus lourd', () => {
    const { world } = newSim(content);
    world.progress = progress;
    for (const [id, place] of Object.entries(places)) {
      const body = { x: 319.1234567890123, y: 207.987654321, facing: -3.14159265358, speed: 1.5 };
      const villagers: PlaceState['villagers'] = {};
      for (const [who, slow] of Object.entries(place.villagers)) villagers[who] = { ...slow, body };
      world.places[id] = { ...place, villagers };
    }
    const bytes = byteLength(snapshotOf(world).data);
    process.stdout.write(`sauvegarde au pire du contenu: ${String(bytes)} octets\n`);
    expect(bytes).toBeLessThanOrEqual(SAVE_BUDGET);
  });
});
