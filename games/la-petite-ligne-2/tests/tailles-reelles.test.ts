// Les pires cas calculés depuis le vrai contenu (CE03, AA05, IP04), sans liste écrite à la main:
// une fin d'Aubrune où tout a été fait, et chaque lieu à son plus lourd. La progression et le lieu
// partent par morceaux: leurs vraies bornes sont le morceau, le nombre de morceaux et la sauvegarde. Les états fabriqués restent dans `tailles.test.ts`.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { beforeAll, describe, expect, it } from 'vitest';
import manifest from '../duo-game.json';
import { loadContent, type Content } from '../src/donnees/charger';
import { PLACE_BRICK_OBJECTS_MAX } from '../src/donnees/schemas/lieu';
import { initialBrickStates } from '../src/etat/briques';
import { PlaceSlowSchema, type PlaceSlow, type PlaceState } from '../src/etat/lieu';
import { ProgressSchema, WorkKeySchema, type ProgressState } from '../src/etat/progression';
import { BUDGET_BYTES } from '../src/reseau/canaux';
import { createPlaceAssembler } from '../src/reseau/etat-lieu';
import { keyedParts, KeyedPartSchema, MAX_PARTS } from '../src/reseau/par-cles';
import { createProgressAssembler, progressParts } from '../src/reseau/progression';
import { NET_SETTINGS } from '../src/reseau/reglages';
import { byteLength } from '../src/reseau/tranches';
import { snapshotOf } from '../src/sauvegarde/sauvegarde';
import { DIALOGUES } from '../src/simulation/dialogues/reglages';
import { isDish } from '../src/simulation/quetes/auteurs';
import { remember, signFact } from '../src/simulation/regles/memoire';
import { RULES } from '../src/simulation/regles/reglages';
import { gameDataFiles, newSim } from './aides';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { contextOf } from './aides-l3';
import { weights, worstPlace } from './aides-lieu-au-pire';
import { playedPlaces, worstHands, worstProgress } from './aides-progression';

/** Comme dans `tailles.test.ts`. */
const HANDS_MAX = 2560;
const SAVE_BUDGET = 512 * 1024;
/** Le nombre de morceaux que l'hôte signale (`hote.ts`): le pire du contenu reste dessous. */
const PARTS_WARNED = Math.ceil(MAX_PARTS * NET_SETTINGS.partsWarnShare);

const content = playedPlaces(loadContent(gameDataFiles()));
const progress = worstProgress(content);
const places = Object.fromEntries(
  Object.entries(content.places).map(([id, place]): [string, PlaceSlow] => [
    id,
    worstPlace(content, place),
  ]),
);
const facts = Object.keys(progress.memory);
/** Le jeu avec Hautefonte, montée une seule fois. */
let mounted: Promise<Content> | null = null;
const withHautefonte = (): Promise<Content> => (mounted ??= openHautefonte().then(playedPlaces));

/**
 * Les fichiers de la simulation qui écrivent un fait, et les débuts de clé qu'on doit leur trouver au
 * pire cas, après le nombre d'écritures du fichier. Sans famille: la clé vient d'une donnée (`collectFacts`) ou de l'appelant.
 */
const WRITERS: Readonly<Record<string, readonly [writes: number, ...families: string[]]>> = {
  'besoins/parfum.ts': [2, 'besoins.parfum'],
  'besoins/repas.ts': [2, 'besoins.repas'],
  'briques/reveil.ts': [7, 'sommeil.reveil-choisi', 'sommeil.reveil-tot.j0'],
  'commandes/index.ts': [
    10,
    'commande',
    'commande-ligne',
    'commande-livre',
    'courrier',
    'objets.obtenu',
  ],
  'commerces/faits.ts': [4, 'commerces', 'ventes'],
  'courses/index.ts': [3, 'courses'],
  'cuisine/index.ts': [2, 'cuisine.recette'],
  'demandes/index.ts': [8, 'demandes'],
  'dialogues/amitie.ts': [2, 'amitie'],
  'dialogues/conversation.ts': [9, 'dialogues', 'entendu', 'refus', DIALOGUES.postponedPrefix],
  'elevage/abri.ts': [1, 'elevage'],
  'fabrication/index.ts': [4, 'fabrication.plan', 'fabrication.commande'],
  'habitants/index.ts': [5, 'habitants'],
  'habitants/presence.ts': [4, 'habitants'],
  'logement/index.ts': [4],
  'monde/faits-agenda.ts': [3, 'agenda'],
  'monde/index.ts': [1, 'agenda'],
  'musique/index.ts': [3, 'musique.joue', 'musique.chapeau'],
  'noyau/horloge.ts': [1, 'sommeil.reveil-tot'],
  'peche/index.ts': [2, 'fish'],
  'quetes/decisions.ts': [4, 'decisions'],
  'quetes/dons.ts': [1, 'dons'],
  'quetes/effets.ts': [2, 'zones', 'habitants'],
  'quetes/index.ts': [1, 'relu'],
  'quetes/moteur.ts': [1, 'remises'],
  'quilles/index.ts': [13, 'quilles'],
  'rapprochements/index.ts': [2, 'archives'],
  'regles/apparence.ts': [2, 'joueurs.apparence'],
  'regles/effets.ts': [2],
  'regles/memoire.ts': [4],
  'regles/recompenses.ts': [3, 'garde-robe', 'cuisine.recette', 'fabrication.plan'],
  'regles/souvenirs.ts': [3, 'souvenirs'],
  // Panneaux lus; le lien d'un animal nommé (`rue.lien`) attend un meuble qui en déclare un.
  'rue/briques.ts': [2, 'hautefonte.manchette-lue'],
  'rue/gains.ts': [1, 'rue.gains'],
  'rue/index.ts': [1, 'envies'],
  'scenes/lecteur.ts': [1, 'scenes'],
  'service/moteur.ts': [16, 'services'],
  'tramway/index.ts': [2, 'tram.vu', 'tram.cadeau'],
  'tramway/rendez-vous.ts': [1, 'rendez-vous'],
};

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

  it('compte une famille de faits par fichier qui en écrit: un nouveau se déclare ici (AJ04)', async () => {
    const root = fileURLToPath(new URL('../src/simulation/', import.meta.url));
    const writes = /\b(?:remember|bump)\(\s*sim\b|\bmemory\[[^\]]+\] = /g;
    const found = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .map((name) => name.replaceAll('\\', '/'))
      .filter((name) => name.endsWith('.ts'))
      .map((name): [string, number] => [
        name,
        [...readFileSync(`${root}${name}`, 'utf8').matchAll(writes)].length,
      ])
      .filter(([, count]) => count > 0);
    // Une écriture de plus dans un fichier connu se déclare aussi: elle ouvre peut-être une famille.
    const declared = Object.entries(WRITERS).map(([file, [count]]) => [file, count]);
    expect(Object.fromEntries(found)).toEqual(Object.fromEntries(declared));
    const memory = Object.keys(worstProgress(await withHautefonte()).memory);
    for (const [file, [, ...families]] of Object.entries(WRITERS))
      for (const family of families)
        expect(
          memory.some((key) => key === family || key.startsWith(`${family}.`)),
          `${file}: ${family}`,
        ).toBe(true);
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

  it.each(['lieux livrés', 'avec Hautefonte'])('qui a mis la main, %s (AA05)', async (where) => {
    const played = where === 'lieux livrés' ? content : await withHautefonte();
    const hands = Object.values(worstHands(played)).filter((work) => Object.keys(work).length > 0);
    const keys = hands.flatMap((work) => Object.keys(work));
    // Une clé d'une autre forme mesurerait autre chose sans le dire: une étape, ou un vrai plat.
    const steps = new Set(
      Object.values(played.places)
        .flatMap((place) => Object.values(place.quests))
        .flatMap((line) => line.chapters.flatMap((c) => c.steps.map((step) => step.id))),
    );
    for (const key of keys) {
      expect(v.is(WorkKeySchema, key), key).toBe(true);
      const [family = '', dish] = key.split(':');
      if (dish === undefined) expect(steps.has(key), key).toBe(true);
      else expect(isDish(played, dish), `${family}: ${dish}`).toBe(true);
    }
    for (const family of ['plat:', 'duo:', 'avant:'])
      expect(
        keys.some((key) => key.startsWith(family)),
        family,
      ).toBe(true);
    const share = hands.reduce((sum, work) => sum + byteLength(work) + ',"work":'.length, 0);
    process.stdout.write(`qui a mis la main, ${where}: ${String(share)} octets\n`);
    expect(share).toBeLessThanOrEqual(HANDS_MAX);
  });
});

describe('la tranche « lieu » au pire, depuis le contenu (IP04)', () => {
  /** Ce lieu part en morceaux sous leur budget, et l'invité le reconstruit tel quel. */
  function travels(id: string, worst: PlaceSlow | undefined): void {
    const place = v.parse(PlaceSlowSchema, worst);
    const head = { target: id, rev: 0, baseRev: -1, tick: 1 };
    const { parts } = keyedParts(null, place, head, NET_SETTINGS.place.partBytes);
    expect(parts.length, id).toBeLessThan(PARTS_WARNED);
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
  }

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
    travels(id, places[id]);
  });

  it('Hautefonte montée aussi, service, tramway et archives compris (AJ03)', async () => {
    const played = await withHautefonte();
    const def = played.places[HAUTEFONTE];
    if (def === undefined) throw new Error(HAUTEFONTE);
    const place = worstPlace(played, def);
    for (const field of ['service', 'tramway', 'archives']) expect(place).toHaveProperty(field);
    travels(HAUTEFONTE, place);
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
  return byteLength(snapshotOf({ ...world, places: visited }, played).data);
}

describe('trente jours de jeu où tout se fait, la règle d’oubli en marche', () => {
  let both: Content;
  let worst: ProgressState;
  let here: Run;
  let further: Run;

  beforeAll(async () => {
    both = await withHautefonte();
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
      expect(parts.length, name).toBeLessThan(PARTS_WARNED);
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

  it('avec Hautefonte, pas encore ouverte, elle tient aussi, loin du mur du manifeste', () => {
    const soon = saveBytes(both, further);
    const late = saveBytes(both, thirtyDays(both, worst, LATE));
    process.stdout.write(
      `sauvegarde avec Hautefonte: ${String(soon)}, au jour 999: ${String(late)}\n`,
    );
    expect(Math.max(soon, late)).toBeLessThanOrEqual(SAVE_BUDGET);
    expect(Math.max(soon, late)).toBeLessThan(manifest.saves.maxBytes * 0.9);
  });

  it('une ville meublée jusqu’au plafond tient: 400 meubles à état et tous les siens sans état', () => {
    const city = both.places[HAUTEFONTE];
    const model = city?.map.objects[0];
    if (city === undefined || model === undefined) throw new Error('Hautefonte absente');
    const bricks = (type: string) => initialBrickStates(both.props[type]?.bricks ?? []);
    const { objects } = city.map;
    const stateful = objects.filter((o) => Object.keys(bricks(o.type)).length > 0);
    // Des sièges, ce qu'une ville ajoute: leur état dit qui y est assis.
    const seat = stateful.find((o) => Object.keys(bricks(o.type)).join() === 'sit')?.type ?? '';
    const more = Array.from({ length: PLACE_BRICK_OBJECTS_MAX - stateful.length }, (_, i) => ({
      ...model,
      id: `place-de-la-gare-meuble-${String(i)}`,
      type: seat,
    }));
    expect(more.length).toBeGreaterThan(0);
    const full = { ...city, map: { ...city.map, objects: [...objects, ...more] } };
    const state = worstPlace(both, full);
    const head = { target: HAUTEFONTE, rev: 0, baseRev: -1, tick: 1 };
    const { parts } = keyedParts(null, state, head, NET_SETTINGS.place.partBytes);
    expect(parts.length).toBeLessThan(PARTS_WARNED);
    const played = { ...both, places: { ...both.places, [HAUTEFONTE]: full } };
    const bytes = saveBytes(played, thirtyDays(both, worst, LATE));
    process.stdout.write(
      `Hautefonte à ${String(PLACE_BRICK_OBJECTS_MAX)} meubles à état (${String(stateful.length)} aujourd’hui) et ${String(objects.length - stateful.length)} sans état: ${String(byteLength(state))} octets en ${String(parts.length)} morceaux, sauvegarde ${String(bytes)}\n`,
    );
    expect(bytes).toBeLessThanOrEqual(SAVE_BUDGET);
  });
});
