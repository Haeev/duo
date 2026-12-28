// C43 de l'audit du 28 décembre 2026 (cahier 4.10, CA-32): une conversation d'histoire entendue par
// un seul joueur se relit chez l'autre au carnet, comme les scènes; rien n'est imposé aux deux.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createNotebook } from '../src/interface/carnet';
import { azertyLabel } from '../src/interface/index';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { startTalk } from '../src/simulation/dialogues/conversation';
import type { Sim } from '../src/simulation/noyau/pas';
import { missedBy, toldLines, toldStories, type ToldLine } from '../src/simulation/quetes/recits';
import { remember } from '../src/simulation/regles/memoire';
import { AUBRUNE, afterStory, aubruneContent, placeOf } from './aides-fetes';
import { installDom } from './aides-dom';
import { act, contextOf, wait } from './aides-l3';

const content = aubruneContent();
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);

/** Tous les textes d'un récit, questions au choix comprises. */
function texts(lines: readonly ToldLine[]): string[] {
  return lines.flatMap((l) =>
    l.kind === 'line' ? [l.text] : l.options.flatMap((o) => [o.text, ...texts(o.lines)]),
  );
}

/** Le joueur `player` lit la confidence d'Honorine jusqu'au bout; l'étape vient d'être franchie. */
function confidence(player: PlayerIndex): Sim {
  const sim = afterStory(content, []);
  const quest = sim.world.progress.quests['la-minute-d-ecart'];
  if (quest?.passed === undefined) throw new Error('acte 2');
  quest.done = false;
  quest.passed = quest.passed.slice(0, quest.passed.indexOf('confidence'));
  remember(contextOf(sim), 'aubrune.acte2.confidence', 'ouvert', 'duo');
  const dialogue = placeOf(content).dialogues.find((d) => d.id === 'honorine-confidence');
  expect(startTalk(contextOf(sim), player, 'honorine', dialogue)).toBe(true);
  const told = (): string[] =>
    toldStories(sim.world, content, 'la-minute-d-ecart').map((s) => s.id);
  // Rien avant que l'étape soit franchie: la page ne devance pas l'histoire.
  expect(told()).not.toContain('honorine-confidence');
  for (let i = 0; i < 20 && !told().includes('honorine-confidence'); i++) {
    const choosing = sim.world.players[player].talk?.node === 'n5';
    act(sim, player, choosing ? { type: 'talk_choose', option: 'emile' } : { type: 'talk_next' });
    // Le temps de lire: le moteur des quêtes voit la dernière réplique affichée.
    wait(sim, 0.3);
  }
  return sim;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('C43: ce qui a été raconté se relit au carnet', () => {
  it('la confidence d’Honorine, entendue par l’un, se relit en entier chez l’autre', () => {
    const sim = confidence(0);
    const story = toldStories(sim.world, content, 'la-minute-d-ecart').find(
      (s) => s.id === 'honorine-confidence',
    );
    if (story === undefined) throw new Error('récit absent');
    expect(story).toMatchObject({ kind: 'talk', title: 'Honorine Valade', heard: [true, false] });
    expect(missedBy(story, 1)).toBe(true);
    expect(missedBy(story, 0)).toBe(false);
    const all = texts(toldLines(sim.world, content, 1, story));
    const dialogue = placeOf(content).dialogues.find((d) => d.id === 'honorine-confidence');
    const written = Object.values(dialogue?.nodes ?? {}).flatMap((n) =>
      n.kind === 'line' ? [n.text] : [],
    );
    // Les huit répliques, la vérité sur Émile comprise, chacune une fois.
    expect(written.length).toBeGreaterThanOrEqual(8);
    for (const text of written)
      expect(
        all.filter((t) => t === text),
        text,
      ).toHaveLength(1);
    expect(all).toContain('Et Émile, alors ?');
  });

  it('une partie de la 0.24.0, sans aucun fait « entendu », retrouve ses récits', () => {
    const sim = afterStory(content, []);
    for (const quest of ['le-train-de-5h12', 'la-minute-d-ecart', 'ceux-qui-partent']) {
      const talks = placeOf(content)
        .quests[quest]?.chapters.flatMap((c) => c.steps)
        .flatMap((s) => s.done.flatMap((c) => (c.type === 'talked' ? [c.dialogue] : [])));
      const told = toldStories(sim.world, content, quest).map((s) => s.id);
      expect(talks?.length).toBeGreaterThan(5);
      for (const id of talks ?? []) expect(told).toContain(id);
    }
  });

  it('chaque récit d’Aubrune a du texte, sans balise ni doublon, et va jusqu’à sa fin', () => {
    const sim = afterStory(content, []);
    for (const scene of Object.keys(placeOf(content).scenes))
      remember(contextOf(sim), `scenes.${AUBRUNE}.${scene}`, 1, 'duo');
    let scenes = 0;
    for (const quest of Object.keys(placeOf(content).quests))
      for (const story of toldStories(sim.world, content, quest)) {
        const where = `${quest}/${story.id}`;
        const lines = texts(toldLines(sim.world, content, 0, story));
        expect(lines.length, where).toBeGreaterThan(0);
        expect(lines.filter((t) => t.includes('[[') || t === '' || DASHES.test(t))).toEqual([]);
        if (story.kind === 'scene') {
          scenes += 1;
          continue;
        }
        const node = placeOf(content).dialogues.find((d) => d.id === story.id)?.nodes.fin;
        if (node?.kind === 'line' && !node.text.includes('[['))
          expect(
            lines.filter((t) => t === node.text),
            where,
          ).toHaveLength(1);
      }
    expect(scenes).toBeGreaterThan(30);
  });

  it('une décision à deux se relit telle qu’elle a été prise', () => {
    const sim = afterStory(content, []);
    const story = toldStories(sim.world, content, 'la-baronne').find(
      (s) => s.id === 'achille-decision',
    );
    if (story === undefined) throw new Error('décision absente');
    const decision = placeOf(content)
      .quests['la-baronne']?.chapters.flatMap((c) => c.steps)
      .find((s) => s.decision !== undefined)?.decision;
    if (decision === undefined) throw new Error('décision');
    const option = (id: string): string => {
      const nodes =
        placeOf(content).dialogues.find((d) => d.id === 'achille-decision')?.nodes ?? {};
      for (const n of Object.values(nodes))
        if (n.kind === 'choice') {
          const found = n.options.find((o) =>
            o.effects.some((e) => e.type === 'choose' && e.option === id),
          );
          if (found !== undefined) return found.text;
        }
      throw new Error(`option ${id}`);
    };
    for (const [taken, other] of [decision.options, [...decision.options].reverse()]) {
      if (taken === undefined || other === undefined) throw new Error('options');
      remember(contextOf(sim), `decisions.${decision.id}`, taken, 'duo');
      const lines = texts(toldLines(sim.world, content, 1, story));
      expect(lines).toContain(option(taken));
      expect(lines).not.toContain(option(other));
      // Rouverte (une fête, l'an suivant): on relit ce qui avait été décidé.
      Reflect.deleteProperty(sim.world.progress.memory, `decisions.${decision.id}`);
      remember(contextOf(sim), `decisions.${decision.id}.precedente`, taken, 'duo');
      expect(texts(toldLines(sim.world, content, 1, story))).toEqual(lines);
    }
  });

  it('au carnet de l’autre joueur: compté comme manqué, ouvert par D, refermé par Q', () => {
    const sim = confidence(0);
    if (sim.world.common.story) sim.world.common.story.tracked = [null, 'la-minute-d-ecart'];
    const page = installDom();
    const root = page.body as unknown as HTMLElement;
    const book = createNotebook(root, content, () => undefined, azertyLabel, 0, {
      follow: { get: () => 'la-minute-d-ecart', set: () => undefined },
    });
    const shown = (): string => page.body.textContent;
    book.frame(sim.world, 1);
    book.open(0, 'quests');
    expect(shown()).toContain('1 conversation entendue sans toi');
    expect(shown()).toContain('relire');
    expect(book.key('KeyD', false, 1000)).toBe(true);
    // La conversation manquée est choisie d'office, avec qui l'a entendue.
    expect(shown()).toContain('Déjà raconté');
    expect(shown()).toContain('Entendu par Ada');
    expect(shown()).toContain('Et il est parti derrière. À pied, sur la voie.');
    book.key('KeyW', false, 1100);
    expect(shown()).not.toContain('Et il est parti derrière. À pied, sur la voie.');
    book.key('KeyA', false, 1200);
    expect(shown()).not.toContain('Déjà raconté');
    // A et E restent les touches d'onglet, même pendant la relecture.
    book.key('KeyD', false, 1300);
    book.key('KeyE', false, 1400);
    expect(page.body.querySelector('.signet[aria-selected=true]')?.getAttribute('title')).toBe(
      'Habitants',
    );
    // Celui qui l'a entendue ne voit rien de manqué.
    const mine = createNotebook(root, content, () => undefined, azertyLabel, 0, {
      follow: { get: () => 'la-minute-d-ecart', set: () => undefined },
    });
    book.dispose();
    mine.frame(sim.world, 0);
    mine.open(0, 'quests');
    expect(shown()).toContain('Relire');
    expect(shown()).not.toContain('sans toi');
  });
});
