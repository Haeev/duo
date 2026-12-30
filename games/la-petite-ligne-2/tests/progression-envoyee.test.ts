// La progression telle qu'elle PART (question 80): dans une suite, les étapes franchies et les mains
// voyagent par leur rang dans la fiche. L'invité reconstruit l'état de l'hôte à l'identique, et la
// forme envoyée tient sous les mêmes plafonds que l'état en mémoire (`tailles.test.ts`).
import { createMemoryStore, startLocalDuo } from '@duo/sdk-dev';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import manifest from '../duo-game.json';
import type { GameAction } from '../src/actions';
import { loadContent, type Content } from '../src/donnees/charger';
import type { ProgressState } from '../src/etat/progression';
import { BUDGET_BYTES } from '../src/reseau/canaux';
import { COMPAT_TEXTS, localHello, NET_PROTOCOL } from '../src/reseau/compatibilite';
import {
  cloneProgress,
  createProgressAssembler,
  progressDoc,
  progressParts,
} from '../src/reseau/progression';
import { NET_SETTINGS } from '../src/reseau/reglages';
import { byteLength, sliceMessage } from '../src/reseau/tranches';
import { createSession } from '../src/session';
import { isDish } from '../src/simulation/quetes/auteurs';
import { idleInput } from '../src/simulation/noyau/entrees';
import { gameContent, gameDataFiles, newSim } from './aides';
import { cutBench } from './aides-coupure';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { playedPlaces, worstProgress } from './aides-progression';
import { worstWorld } from './aides-sauvegarde';

/** Comme dans `tailles.test.ts`: les mêmes plafonds, ici pour ce qui part. */
const HANDS_MAX = 2560;
const { partBytes } = NET_SETTINGS.progress;
const livres = playedPlaces(loadContent(gameDataFiles()));
let ville: Content;
beforeAll(async () => {
  ville = playedPlaces(await openHautefonte());
}, 30_000);

type Quest = ProgressState['quests'][string];
const lines = (content: Content) =>
  Object.values(content.places).flatMap((place) => Object.values(place.quests));

/** Ce que l'invité reconstruit d'une progression, passée par le fil (JSON). */
function received(state: ProgressState, host: Content, guest: Content): ProgressState | null {
  const assembler = createProgressAssembler(guest);
  for (const part of progressParts(null, state, 1, -1, 1, partBytes, host))
    assembler.receive(JSON.parse(JSON.stringify(part)) as typeof part);
  return assembler.current();
}

/** Chaque suite: un acte ouvert, toutes les mains dans tous les sens, tout le reste franchi. */
function busyQuests(content: Content): Record<string, Quest> {
  const hands: (0 | 1)[][] = [[0], [1], [0, 1], [1, 0]];
  return Object.fromEntries(
    lines(content).map((line): [string, Quest] => {
      const acts = line.chapters.map((c) => c.steps);
      const open = acts.reduce((a, b) =>
        b.map((s) => s.id).join().length > a.map((s) => s.id).join().length ? b : a,
      );
      const dishes = open
        .flatMap((s) => s.done)
        .flatMap((c) =>
          c.type === 'deliver' && isDish(content, c.item) ? [`plat:${c.item}`] : [],
        );
      const keys = [...open.map((s) => s.id), ...dishes];
      return [
        line.id,
        {
          chapter: line.chapters[0]?.id ?? '',
          step: open[0]?.id ?? '',
          done: false,
          // Dans l'ordre où elles ont été franchies, pas celui de la fiche.
          passed: acts
            .filter((steps) => steps !== open)
            .flatMap((steps) => steps.map((s) => s.id))
            .reverse(),
          work: Object.fromEntries(keys.map((key, i) => [key, hands[i % 4] ?? [0]])),
        },
      ];
    }),
  );
}

describe('aller et retour: l’invité tient l’état exact de l’hôte', () => {
  it.each(['lieux livrés', 'avec Hautefonte'])('toutes les suites, %s', (where) => {
    const content = where === 'lieux livrés' ? livres : ville;
    const progress = { ...worstProgress(content), quests: busyQuests(content) };
    const doc = JSON.stringify(progressDoc(progress, content));
    const back = received(progress, content, content);
    expect(back).toEqual(progress);
    expect(JSON.stringify(back?.quests), 'ordre des étapes compris').toBe(
      JSON.stringify(progress.quests),
    );
    // Les étapes ne partent plus par leur nom: il ne reste que l'étape en cours de chaque suite.
    expect(doc).not.toMatch(/"passed":\["/);
    expect(doc).not.toMatch(/"work":\{/);
  });

  it('une étape que la fiche n’a plus garde son nom, une main illisible aussi', () => {
    const [line] = lines(livres);
    if (line === undefined) throw new Error('aucune suite');
    const first = line.chapters[0]?.steps[0]?.id ?? '';
    const quest: Quest = {
      ...{ chapter: 'un-acte', step: 'une-etape', done: false },
      passed: ['etape-disparue', first],
      work: { 'autre-disparue': [1, 0], [first]: [0, 0], 'avant:soupe': [0, 1] },
    };
    const progress = { ...worstProgress(livres), quests: { [line.id]: quest, inconnue: quest } };
    expect(received(progress, livres, livres)).toEqual(progress);
  });

  it('un lieu pas chargé chez l’hôte: ses suites gardent leurs noms, l’invité les lit', () => {
    const progress = { ...worstProgress(ville), quests: busyQuests(ville) };
    const others: Record<string, Content['places'][string]> = { ...ville.places };
    Reflect.deleteProperty(others, HAUTEFONTE);
    const host: Content = { ...ville, places: others };
    expect(received(progress, host, ville)).toEqual(progress);
    // Et sans aucune fiche des deux côtés.
    const bare: Content = { ...ville, places: {} };
    expect(received(progress, bare, bare)).toEqual(progress);
  });

  it('un lieu pas encore chargé chez l’invité: il attend ses fiches, puis tient tout', () => {
    const progress = { ...worstProgress(ville), quests: busyQuests(ville) };
    const places: Record<string, Content['places'][string]> = { ...ville.places };
    const city = places[HAUTEFONTE];
    if (city === undefined) throw new Error(HAUTEFONTE);
    Reflect.deleteProperty(places, HAUTEFONTE);
    const guest: Content = { ...ville, places };
    const assembler = createProgressAssembler(guest);
    for (const part of progressParts(null, progress, 1, -1, 1, partBytes, ville))
      assembler.receive(part);
    expect(assembler.current()).toBeNull();
    // Il sait déjà quels lieux demander.
    expect(assembler.opened()).toEqual(progress.opened);
    places[HAUTEFONTE] = city;
    expect(assembler.current()).toEqual(progress);
  });

  it('un morceau perdu, puis renvoyé: rien d’à moitié, puis l’état exact', () => {
    const before = { ...worstProgress(livres), quests: busyQuests(livres) };
    const after = cloneProgress(before);
    const [id = ''] = Object.keys(after.quests);
    const quest = after.quests[id];
    const [step = ''] = Object.keys(quest?.work ?? {});
    if (quest?.work === undefined) throw new Error('mains absentes');
    // Une étape franchie de plus, et ses mains effacées.
    quest.passed = [...(quest.passed ?? []), step];
    Reflect.deleteProperty(quest.work, step);
    const guest = createProgressAssembler(livres);
    const full = progressParts(null, before, 1, -1, 1, partBytes, livres);
    expect(full.length).toBeGreaterThan(2);
    for (const part of full.filter((_, i) => i !== 1)) guest.receive(part);
    expect(guest.current()).toBeNull();
    for (const part of progressParts(null, before, 2, -1, 2, partBytes, livres))
      guest.receive(part);
    expect(guest.current()).toEqual(before);
    // La différence, perdue: l'invité garde son état; la suivante, complète, le remet d'aplomb.
    const delta = progressParts(before, after, 3, 2, 3, partBytes, livres);
    expect(delta).toHaveLength(1);
    expect(byteLength(delta[0])).toBeLessThan(700);
    for (const part of progressParts(null, after, 4, -1, 4, partBytes, livres)) guest.receive(part);
    expect(guest.current()).toEqual(after);
    // Reçue, elle suffit.
    const other = createProgressAssembler(livres);
    for (const part of progressParts(null, before, 2, -1, 2, partBytes, livres))
      other.receive(part);
    for (const part of delta) other.receive(part);
    expect(other.current()).toEqual(after);
  });

  it('en pleine partie: coupure, reprise, jeu de l’invité relancé, le même état', () => {
    const content = gameContent();
    const sim = newSim(content);
    const known = Object.values(content.places['essai-gare']?.quests ?? {});
    expect(known.length).toBeGreaterThan(0);
    const [line] = known;
    const steps = line?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [];
    const quest: Quest = {
      ...{ chapter: line?.chapters[0]?.id ?? '', step: steps.at(-1) ?? '', done: false },
      passed: steps.slice(0, -1),
      work: { [steps.at(-1) ?? '']: [1, 0] },
    };
    sim.world.progress.quests[line?.id ?? ''] = quest;
    const bench = cutBench(sim);
    bench.expectSameState();
    bench.cut();
    quest.work = { [steps.at(-1) ?? '']: [0] };
    sim.revisions.progress += 1;
    bench.back();
    expect(bench.expectSameState().progress).toEqual(sim.world.progress);
    bench.cut();
    bench.relaunchGuest();
    bench.back('guest-last');
    bench.run(30);
    expect(bench.expectSameState().progress).toEqual(sim.world.progress);
    expect(bench.errors()).toEqual([]);
  });
});

describe('le poids de ce qui part, sous les mêmes plafonds', () => {
  it.each(['lieux livrés', 'avec Hautefonte'])(
    'mains, étapes franchies et progression entière, %s',
    (where) => {
      const content = where === 'lieux livrés' ? livres : ville;
      // L'état fabriqué de `tailles.test.ts`: 300 faits, 60 amitiés, 40 suites, 8 collections pleines.
      const { progress } = worstWorld(gameContent(), 1);
      progress.opened = Object.keys(content.places);
      const quests = busyQuests(content);
      for (const id of Object.keys(progress.quests).slice(0, Object.keys(quests).length))
        Reflect.deleteProperty(progress.quests, id);
      Object.assign(progress.quests, quests);
      const without = (...fields: ('work' | 'passed')[]): ProgressState => {
        const copy = cloneProgress(progress);
        for (const quest of Object.values(copy.quests))
          for (const field of fields) Reflect.deleteProperty(quest, field);
        return copy;
      };
      const sent = (state: ProgressState): number => byteLength(progressDoc(state, content));
      const inMemory = (state: ProgressState): number => byteLength(progressDoc(state));
      const weigh = (of: (state: ProgressState) => number) => ({
        mains: of(progress) - of(without('work')),
        franchies: of(progress) - of(without('passed')),
        entiere: of(progress),
      });
      const now = weigh(sent);
      // L'autre bout: toutes les suites finies, donc le plus d'étapes franchies possible.
      const finished = cloneProgress(progress);
      for (const line of lines(content))
        finished.quests[line.id] = {
          ...{
            chapter: line.chapters.at(-1)?.id ?? '',
            step: line.chapters.at(-1)?.steps.at(-1)?.id ?? '',
          },
          ...{ done: true, passed: line.chapters.flatMap((c) => c.steps.map((s) => s.id)) },
        };
      process.stdout.write(
        `progression envoyée, tout fini, ${where} (octets): ${String(sent(finished))}, par les noms ${String(inMemory(finished))}\n`,
      );
      expect(sent(finished)).toBeLessThanOrEqual(BUDGET_BYTES.progress);
      process.stdout.write(
        `progression envoyée, ${where} (octets): ${JSON.stringify(now)}, par les noms ${JSON.stringify(weigh(inMemory))}\n`,
      );
      expect(now.mains).toBeLessThanOrEqual(HANDS_MAX);
      expect(now.entiere).toBeLessThanOrEqual(BUDGET_BYTES.progress);
      // Et chaque morceau tient le sien.
      for (const part of progressParts(null, progress, 1, -1, 1, partBytes, content))
        expect(byteLength(part)).toBeLessThanOrEqual(BUDGET_BYTES.progressPart);
    },
  );

  it('le pire état de `tailles.test.ts`, au même poids en mémoire, pesé tel qu’il part', () => {
    // Refait ici: cet essai-là ne prête pas le sien. Son poids en mémoire (« progression au pire »,
    // l. 431) s'affiche à côté: s'ils s'écartent, l'un des deux a changé.
    const { world } = newSim(gameContent());
    const { progress } = world;
    for (let i = 0; i < 300; i++)
      progress.memory[`essai-gare.sujet-${String(i)}.detail`] = {
        ...{ v: `valeur-${String(i)}`, by: 'duo', day: 999 },
      };
    for (let i = 0; i < 60; i++) progress.bonds[`habitant-${String(i)}`] = 9999;
    const suites = Object.values(livres.places.aubrune?.quests ?? {});
    for (let i = suites.length; i < 40; i++)
      progress.quests[`suite-de-quetes-${String(i)}`] = {
        ...{ chapter: 'chapitre-final', step: 'derniere-etape', done: true },
      };
    for (let i = 0; i < 8; i++)
      progress.collections[`collection-${String(i)}`] = Array.from(
        { length: 40 },
        (_, n) => `entree-${String(n)}`,
      );
    const busy = busyQuests(livres);
    for (const line of suites) {
      const { work = {}, ...quest } = busy[line.id] ?? { chapter: '', step: '', done: false };
      Reflect.deleteProperty(quest, 'passed');
      const both = Object.fromEntries(Object.keys(work).map((key) => [key, [0, 1] as (0 | 1)[]]));
      progress.quests[line.id] = { ...quest, work: both };
    }
    const bare = cloneProgress(progress);
    for (const quest of Object.values(bare.quests)) Reflect.deleteProperty(quest, 'work');
    const memory = byteLength(sliceMessage(world, 'progress'));
    // Seul un lieu ouvert donne ses fiches: Aubrune l'est ici, et l'écart de son nom se rend.
    progress.opened = bare.opened = ['aubrune'];
    const envelope = memory - byteLength(progress);
    const sent = (state: ProgressState): number =>
      byteLength(progressDoc(state, livres)) + envelope;
    process.stdout.write(
      `le pire de tailles.test.ts (octets): en mémoire ${String(memory)}, dont mains ${String(byteLength(progress) - byteLength(bare))}; envoyé ${String(sent(progress))}, dont mains ${String(sent(progress) - sent(bare))}\n`,
    );
    expect(sent(progress) - sent(bare)).toBeLessThanOrEqual(HANDS_MAX);
    expect(sent(progress)).toBeLessThanOrEqual(BUDGET_BYTES.progress);
  });
});

describe('deux protocoles différents (NET_PROTOCOL 3)', () => {
  it('se refusent avec la phrase prévue, sans rien jouer ni écrire', async () => {
    expect(NET_PROTOCOL).toBe(3);
    const content = gameContent();
    const store = createMemoryStore();
    const write = vi.spyOn(store, 'write');
    const duo = await startLocalDuo<GameAction>({ manifest, seed: 5, store });
    try {
      await duo.start();
      const host = createSession({ duo: duo.hostGame, content });
      // Même numéro de version, même fabrication: seul le protocole d'avant diffère.
      const hello = { ...localHello(manifest.id, manifest.version), protocol: 2 };
      const guest = createSession({ duo: duo.guestGame, content, hello });
      const read: string[] = [];
      for (const session of [host, guest]) session.onAlert((alert) => read.push(alert.text));
      for (let i = 0; i < 60 && !(host.blocked() && guest.blocked()); i++) {
        host.step(idleInput(i));
        guest.step(idleInput(i));
        await new Promise((resolve) => setTimeout(resolve, 1));
      }
      expect([host.blocked(), guest.blocked()]).toEqual([true, true]);
      expect(read).toEqual([COMPAT_TEXTS.different, COMPAT_TEXTS.different]);
      const tick = host.hostSim()?.world.tick;
      host.step(idleInput(99));
      expect(host.hostSim()?.world.tick).toBe(tick);
      expect(await host.saveNow()).toBe('refused');
      expect(write).not.toHaveBeenCalled();
      host.dispose();
      guest.dispose();
    } finally {
      duo.dispose();
    }
  });
});
