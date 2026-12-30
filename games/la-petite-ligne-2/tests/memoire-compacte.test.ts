// La mémoire des faits s'écrit compacte dans la sauvegarde (`sauvegarde/faits.ts`): débuts de clé
// partagés, valeurs en petites listes. Aucun fait ne se perd, et l'ancienne forme se relit toujours.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRandom } from '@duo/sdk/sim';
import { describe, expect, it } from 'vitest';
import { loadContent } from '../src/donnees/charger';
import { DATA_SCHEMA, type ReadonlyWorld, type WorldState } from '../src/etat/monde';
import type { Fact } from '../src/etat/progression';
import { createHost } from '../src/reseau/hote';
import { createGuest } from '../src/reseau/invite';
import { byteLength } from '../src/reseau/tranches';
import { packFacts, unpackFacts } from '../src/sauvegarde/faits';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { heardKey, onceKey } from '../src/simulation/dialogues/conversation';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { concludingStory, type ToldStory } from '../src/simulation/quetes/recits';
import { remember } from '../src/simulation/regles/memoire';
import { gameContent, gameDataFiles, MEMBERS } from './aides';
import { AUBRUNE, afterStory, aubruneContent, placeOf } from './aides-fetes';
import { contextOf } from './aides-l3';
import { playedPlaces, worstProgress } from './aides-progression';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { livedWorld, referenceSave } from './aides-sauvegarde';

const content = loadContent(gameDataFiles());
const DONNEES = fileURLToPath(new URL('./donnees/', import.meta.url));

/**
 * L'état entier en texte, clés triées: deux mondes égaux donnent le même, à l'octet près. L'ordre des
 * faits compte (le carnet s'en sert pour deux conversations du même jour): il est écrit devant.
 */
function canonical(world: WorldState): string {
  return JSON.stringify([Object.keys(world.progress.memory), world], (_, one: unknown) =>
    typeof one === 'object' && one !== null && !Array.isArray(one)
      ? Object.fromEntries(Object.entries(one).sort(([a], [b]) => (a < b ? -1 : 1)))
      : one,
  );
}
const viaJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

function reopen(from: typeof content, dataSchema: number, data: unknown): WorldState {
  const back = restoreWorld(from, { dataSchema, data }, MEMBERS);
  if (!back.ok) throw new Error(back.reason);
  return back.world;
}

/** Une sauvegarde de la forme d'avant: la mémoire écrite telle quelle. */
function longForm(world: WorldState, from: typeof content): unknown {
  const data = viaJson(snapshotOf(world, from).data) as { progress: Record<string, unknown> };
  const progress: Record<string, unknown> = { ...data.progress };
  delete progress.facts;
  return { ...data, progress: { ...progress, memory: viaJson(world.progress.memory) } };
}

describe('la mémoire des faits, écrite compacte', () => {
  it('rend chaque fait tel quel: toutes les valeurs, tous les auteurs, toutes les formes de clé', () => {
    const memory: Record<string, Fact> = {};
    const keys = [
      'a',
      'a.b',
      'a.b.c',
      'a.b.c.d',
      'a.b.z',
      'a.b.12',
      'a.b.3',
      'a.b.12.x',
      '7',
      'a.b.',
      '',
      '.',
      'a..b',
      'a.b..c',
    ];
    let n = 0;
    for (const value of [true, false, 0, 1, -2.5, '', 'vrai', '1'])
      for (const by of [0, 1, 'duo'] as const)
        for (const who of [undefined, 0, 1] as const) {
          n += 1;
          const fact: Fact = { v: value, by, day: n, ...(who === undefined ? {} : { who }) };
          memory[`famille.sujet-${String(n % 7)}.detail-${String(n)}.j1`] = fact;
          const odd = keys[n];
          if (odd !== undefined) memory[odd] = fact;
        }
    const back = unpackFacts(viaJson(packFacts(memory)));
    expect(back).toEqual(memory);
    expect(Object.keys(back ?? {})).toEqual(Object.keys(memory));
  });

  it('au pire du contenu, aucun fait perdu ni déplacé, et bien moins lourd', () => {
    const { memory: sorted } = worstProgress(playedPlaces(content));
    // Dans une vraie partie, les familles se mélangent: l'ordre coûte alors le plus cher.
    const random = createRandom(7);
    const mixed = Object.entries(sorted)
      .map((entry): [number, typeof entry] => [random.next(), entry])
      .sort(([a], [b]) => a - b)
      .map(([, entry]) => entry);
    const memory = Object.fromEntries(mixed);
    const packed = packFacts(memory);
    const back = unpackFacts(viaJson(packed));
    expect(back).toEqual(viaJson(memory));
    expect(Object.keys(back ?? {})).toEqual(Object.keys(memory));
    const [before, after] = [byteLength(memory), byteLength(packed)];
    process.stdout.write(
      `mémoire au pire, lieux livrés: ${String(before)} octets, compacte ${String(after)}, ${String(byteLength(packFacts(sorted)))} rangée par famille\n`,
    );
    expect(after).toBeLessThan(before * 0.6);
  });

  it('une mémoire abîmée refuse la partie, sans lever', () => {
    const trial = gameContent();
    const good = viaJson(snapshotOf(livedWorld(trial), trial).data) as {
      progress: Record<string, unknown>;
    };
    expect(good.progress).not.toHaveProperty('memory');
    for (const facts of [
      null,
      3,
      [],
      { a: 3 },
      { a: [] },
      { a: { b: [9, 1, 1] } },
      { a: { b: [0] } },
      { a: { b: [0, 0, 1] } },
    ]) {
      const data = { ...good, progress: { ...good.progress, facts } };
      const back = restoreWorld(trial, { dataSchema: DATA_SCHEMA, data }, MEMBERS);
      expect(back, JSON.stringify(facts)).toMatchObject({ ok: false });
    }
  });
});

describe('les vieilles parties, rouvertes puis réécrites', () => {
  const folder = (name: string): [string, number, () => unknown][] =>
    readdirSync(DONNEES + name)
      .filter((file) => file.endsWith('.json'))
      .map((file) => [
        `${name}/${file}`,
        2,
        () => JSON.parse(readFileSync(`${DONNEES}${name}/${file}`, 'utf8')) as unknown,
      ]);
  const saves = [...folder('sauvegardes-0.22.0'), ...folder('sauvegardes-0.24.0')];

  it.each(saves)('%s: même monde, à l’octet près', (_, version, read) => {
    const world = reopen(content, version, read());
    const data = snapshotOf(world, content).data;
    expect(canonical(reopen(content, DATA_SCHEMA, viaJson(data)))).toBe(canonical(world));
    // La forme d'avant, au même numéro de format, rend le même monde aussi.
    expect(canonical(reopen(content, DATA_SCHEMA, longForm(world, content)))).toBe(
      canonical(world),
    );
    expect(byteLength(data)).toBeLessThan(byteLength(longForm(world, content)));
  });

  it.each(saves)(
    '%s: écrite compacte, rouverte et réécrite, le même fichier',
    (_, version, read) => {
      const written = (world: WorldState): string =>
        JSON.stringify(snapshotOf(world, content).data);
      const first = written(reopen(content, version, read()));
      expect(first).toContain('"facts":');
      // Deux allers et retours: rien ne dérive, au caractère près.
      const second = written(reopen(content, DATA_SCHEMA, JSON.parse(first)));
      const third = written(reopen(content, DATA_SCHEMA, JSON.parse(second)));
      expect(second).toBe(first);
      expect(third).toBe(first);
    },
  );

  it.each([1, 2, 3])('la référence de la version %s: même monde, à l’octet près', (version) => {
    const trial = gameContent();
    const world = reopen(trial, version, referenceSave(version).data);
    const back = reopen(trial, DATA_SCHEMA, viaJson(snapshotOf(world, trial).data));
    expect(canonical(back)).toBe(canonical(world));
  });
});

describe('deux conversations du même jour, dans leur ordre', () => {
  const town = aubruneContent();
  const dialogues = placeOf(town).dialogues;
  const talk = (id: string): ToldStory => ({
    ...{ kind: 'talk', id, place: AUBRUNE, quest: 'la-minute-d-ecart', step: 'confidence' },
    ...{ title: '', heard: [true, false] },
  });
  // L'une se dit une seule fois, l'autre se répète: leurs faits n'ont pas le même début de clé.
  const once = dialogues.find((d) => d.once !== null && d.villager === 'colette');
  const often = dialogues.find((d) => d.once === null && d.villager === 'firmin');

  it.each([
    ['l’une puis l’autre', false],
    ['l’autre puis l’une', true],
  ])('%s: l’hôte, l’invité et la partie reprise en disent autant', (_, swapped) => {
    if (once === undefined || often === undefined) throw new Error('conversations absentes');
    const pair = swapped ? [often, once] : [once, often];
    const order = (world: ReadonlyWorld | null): string[] =>
      Object.keys(world?.progress.memory ?? {});
    const sim = afterStory(town, []);
    const keyOf = (d: typeof once): string =>
      d.once === null ? heardKey(AUBRUNE, d, 0) : onceKey(AUBRUNE, d, 0);
    for (const d of pair) Reflect.deleteProperty(sim.world.progress.memory, keyOf(d));
    // Des faits des deux débuts de clé, déjà là dans les deux sens: ranger par début de clé mélangerait.
    for (const d of [often, once, often, once])
      remember(contextOf(sim), `${keyOf(d)}-avant-${String(order(sim.world).length)}`, true, 0);
    for (const d of pair) remember(contextOf(sim), keyOf(d), true, 0);
    const step = Object.values(placeOf(town).quests)
      .flatMap((q) => q.chapters.flatMap((c) => c.steps))
      .find((one) => one.id === 'confidence');
    if (step === undefined) throw new Error('étape');
    const last = (world: ReadonlyWorld): string | undefined =>
      concludingStory(world, town, step, [talk(once.id), talk(often.id)])?.id;
    /** Ce que l'invité tient, une fois l'état complet reçu. */
    const guestOf = (host: Sim): ReadonlyWorld => {
      let now = 0;
      const link = createVirtualLink({ latencyMs: 20, jitterMs: 0, lossPercent: 0 }, 3, () => now);
      const sender = createHost(host, link.host, memoryLog(), 0);
      const guest = createGuest(town, link.guest, MEMBERS[1].id, { now: () => now });
      sender.sendAll();
      now += 100;
      link.deliver(now);
      const world = guest.world();
      if (world === null) throw new Error('invité sans état');
      return world;
    };
    expect(last(sim.world)).toBe(pair[1]?.id);
    expect(last(guestOf(sim))).toBe(pair[1]?.id);
    const world = reopen(town, DATA_SCHEMA, viaJson(snapshotOf(sim.world, town).data));
    expect(order(world)).toEqual(order(sim.world));
    expect(last(world)).toBe(pair[1]?.id);
    const resumed = guestOf(createSim(town, world));
    expect(order(resumed)).toEqual(order(world));
    expect(last(resumed)).toBe(pair[1]?.id);
  });
});
