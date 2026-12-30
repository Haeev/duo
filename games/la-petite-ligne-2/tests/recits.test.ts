// C43 de l'audit du 28 décembre 2026 (cahier 4.10, CA-32): une conversation d'histoire entendue par
// un seul joueur se relit chez l'autre au carnet, comme les scènes; rien n'est imposé aux deux.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStoryReader, startStoryDelay } from '../src/interface/carnet/recits';
import { createStepLines, storyLot } from '../src/interface/carnet/recits-a-la-demande';
import { announceStory, stepLine } from '../src/interface/etape-franchie';
import { createNotebook } from '../src/interface/carnet';
import { azertyLabel } from '../src/interface/index';
import { UI_TUNING } from '../src/interface/reglages';
import { noticeTime } from '../src/interface/temps-avis';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { DialogueDef } from '../src/donnees/schemas/dialogue';
import { heardKey, onceKey, startTalk } from '../src/simulation/dialogues/conversation';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { Sim } from '../src/simulation/noyau/pas';
import { deliveryKey } from '../src/simulation/quetes/faits';
import { missedBy, toldLines, toldStories, type ToldLine } from '../src/simulation/quetes/recits';
import { storyReadKey } from '../src/simulation/quetes/index';
import { remember } from '../src/simulation/regles/memoire';
import { RULES } from '../src/simulation/regles/reglages';
import { giveItem } from '../src/simulation/sac/actions';
import { AUBRUNE, afterStory, aubruneContent, placeOf } from './aides-fetes';
import { installDom, type FakeElement } from './aides-dom';
import { act, contextOf, wait } from './aides-l3';

const content = aubruneContent();
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);

function onceOrHeard(d: DialogueDef): string {
  return d.once === null ? heardKey(AUBRUNE, d, 0) : onceKey(AUBRUNE, d, 0);
}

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
  vi.restoreAllMocks();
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
      // L'acte 1 en attendait six par `talked`. Trois donnaient quelque chose (la soupe, les graines,
      // les poules): fermées après leur choix, elles ne se rejouaient plus et bloquaient l'étape (C46).
      // Ces étapes attendent maintenant le fait écrit avec le don. Restent les trois qui ne donnent
      // rien; sans aucun fait « entendu », les trois autres manquent donc à la relecture.
      if (quest === 'le-train-de-5h12')
        expect(talks).toEqual(['firmin-lettre', 'odette-pension', 'firmin-matin']);
      else expect(talks?.length).toBeGreaterThan(5);
      for (const id of talks ?? []) expect(told).toContain(id);
    }
  });

  it('chaque récit d’Aubrune a du texte, sans balise ni doublon, et va jusqu’à sa fin', () => {
    const sim = afterStory(content, []);
    for (const scene of Object.keys(placeOf(content).scenes))
      remember(contextOf(sim), `scenes.${AUBRUNE}.${scene}`, 1, 'duo');
    // Tous les dialogues ont été entendus: ceux qu'aucune étape n'attend par `talked` (livraisons,
    // votes des fêtes) n'entrent dans la liste qu'à ce prix.
    for (const d of placeOf(content).dialogues)
      remember(contextOf(sim), onceOrHeard(d), d.once === null ? 1 : true, 0);
    remember(contextOf(sim), 'aubrune.maison-du-garde.cuisine', 'restored', 'duo');
    let scenes = 0;
    const handed: string[] = [];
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
        // Le même texte pour les deux, quoi que chacun ait en poche.
        sim.world.players[1].toolbar.fill(null);
        const empty = toldLines(sim.world, content, 1, story);
        sim.world.players[1].toolbar[0] = { item: 'buche', count: 8 };
        sim.world.players[1].toolbar[1] = { item: 'pierre', count: 8 };
        expect(toldLines(sim.world, content, 1, story), where).toEqual(empty);
        const nodes = placeOf(content).dialogues.find((d) => d.id === story.id)?.nodes ?? {};
        const step = placeOf(content)
          .quests[quest]?.chapters.flatMap((c) => c.steps)
          .find((s) => s.id === story.step);
        const delivery = Object.values(nodes).some(
          (n) =>
            n.kind === 'branch' &&
            n.cases.some((c) =>
              c.when.some(
                (w) =>
                  w.type === 'item_in_bag' &&
                  step?.done.some((d) => d.type === 'deliver' && d.item === w.item),
              ),
            ),
        );
        // Une livraison se relit remise (`a1` et la suite), jamais comme la demande (`n1`).
        if (delivery) {
          handed.push(story.id);
          for (const [id, n] of Object.entries(nodes)) {
            if (n.kind !== 'line' || n.text.includes('[[')) continue;
            if (/^a\d/.test(id)) expect(lines, `${where}#${id}`).toContain(n.text);
            if (/^n\d/.test(id)) expect(lines, `${where}#${id}`).not.toContain(n.text);
          }
        }
        const node = nodes.fin;
        if (node?.kind === 'line' && !node.text.includes('[['))
          expect(
            lines.filter((t) => t === node.text),
            where,
          ).toHaveLength(1);
      }
    expect(scenes).toBeGreaterThan(30);
    expect(handed.sort()).toEqual([
      'achille-fosse',
      'basile-coupe',
      'basile-cuisine',
      'colette-repas',
      'colette-repas-attente',
      'mado-bras',
      'mado-forge',
      'marthe-oeuf',
      'paulin-gue',
    ]);
  });

  it('l’œuf remis à Marthe se relit avec son aveu, les poches vides, chez les deux', () => {
    const sim = afterStory(content, []);
    remember(contextOf(sim), 'entendu.aubrune.marthe-oeuf.j0', 1, 0);
    const story = toldStories(sim.world, content, 'la-minute-d-ecart').find(
      (s) => s.id === 'marthe-oeuf',
    );
    if (story === undefined) throw new Error('récit absent');
    for (const reader of [0, 1] as const) {
      const lines = texts(toldLines(sim.world, content, reader, story)).join(' ');
      expect(lines).toContain('Ne le lui dis pas');
      expect(lines).toContain('quarante ans');
      expect(lines).not.toContain('Alors je sonne midi');
    }
  });

  it('le panier de Margot se relit tel qu’il a été donné, le jour même comme le lendemain', () => {
    const sim = afterStory(content, []);
    remember(contextOf(sim), 'entendu.aubrune.margot-panier.j0', 1, 0);
    const read = (): string => {
      const story = toldStories(sim.world, content, 'le-concours-de-la-soupe').find(
        (s) => s.id === 'margot-panier',
      );
      if (story === undefined) throw new Error('récit absent');
      return texts(toldLines(sim.world, content, 1, story)).join(' ');
    };
    remember(contextOf(sim), 'aubrune.concours.panier.j0', true, 0);
    const today = read();
    expect(today).toContain('Le panier du concours');
    expect(today).not.toContain('Un second panier');
    sim.world.common.day += 1;
    expect(read()).toBe(today);
  });

  it('livraison ouverte par les deux: le récit ne prétend pas que chacun a tout entendu', () => {
    const sim = afterStory(content, []);
    for (const p of [0, 1] as const)
      remember(contextOf(sim), `entendu.aubrune.marthe-oeuf.j${String(p)}`, 1, p);
    const story = toldStories(sim.world, content, 'la-minute-d-ecart').find(
      (s) => s.id === 'marthe-oeuf',
    );
    expect(story?.heard).toEqual([false, false]);
  });

  it('l’un demande, l’autre remet l’œuf: le récit est à celui qui l’a remis (CR03)', () => {
    for (const giver of [0, 1] as const) {
      const asker: PlayerIndex = giver === 0 ? 1 : 0;
      const sim = afterStory(content, []);
      const quest = sim.world.progress.quests['la-minute-d-ecart'];
      const step = placeOf(content)
        .quests['la-minute-d-ecart']?.chapters.flatMap((c) => c.steps)
        .find((s) => s.done.some((c) => c.type === 'deliver' && c.villager === 'marthe'));
      const wanted = step?.done.find((c) => c.type === 'deliver');
      if (quest?.passed === undefined || step === undefined || wanted === undefined)
        throw new Error('étape');
      quest.done = false;
      quest.passed = quest.passed.filter((s) => s !== step.id);
      for (const e of step.onStart)
        if (e.type === 'remember') remember(contextOf(sim), e.key, e.value, 'duo');
      const dialogue = placeOf(content).dialogues.find((d) => d.id === 'marthe-oeuf');
      const open = (player: PlayerIndex): void => {
        expect(startTalk(contextOf(sim), player, 'marthe', dialogue)).toBe(true);
        wait(sim, 0.4);
        act(sim, player, { type: 'talk_close' });
        wait(sim, 0.4);
      };
      const told = () =>
        toldStories(sim.world, content, 'la-minute-d-ecart').find((s) => s.id === 'marthe-oeuf');
      open(asker);
      expect(quest.passed).not.toContain(step.id);
      expect(giveItem(contextOf(sim), giver, wanted.item, wanted.count)).toBe(wanted.count);
      open(giver);
      expect(quest.passed).toContain(step.id);
      expect(told()?.heard).toEqual([giver === 0, giver === 1]);
      const line = stepLine(sim.world, content, asker, {
        type: 'quest_step_done',
        quest: 'la-minute-d-ecart',
        step: step.id,
        by: giver,
      });
      expect(line?.text).toContain('À\u00a0lire\u00a0au\u00a0carnet');
    }
  });

  it('une demande dite pareil aux deux est entendue par les deux, même si un seul livre (CN01)', () => {
    const cases = [
      ['le-train-de-5h12', 'abattre', 'basile-bois', [true, true]],
      ['la-guerre-de-la-soupe', 'truite', 'colette-truite', [true, true]],
      ['la-guerre-de-la-soupe', 'truite', 'colette-truite-merci', [false, true]],
    ] as const;
    const sim = afterStory(content, []);
    for (const [quest, step, dialogue, heard] of cases) {
      for (const p of [0, 1] as const)
        if (heard[p]) remember(contextOf(sim), `entendu.aubrune.${dialogue}.j${String(p)}`, 1, p);
      remember(contextOf(sim), deliveryKey(quest, step), true, 1);
      const story = toldStories(sim.world, content, quest).find((s) => s.id === dialogue);
      expect(story?.heard, dialogue).toEqual(heard);
    }
    const line = (quest: string, step: string): string =>
      stepLine(sim.world, content, 0, { type: 'quest_step_done', quest, step, by: 1 })?.text ?? '';
    expect(line('le-train-de-5h12', 'abattre')).toMatch(/^Étape franchie/);
    expect(line('le-train-de-5h12', 'abattre')).not.toContain('carnet');
    expect(line('la-guerre-de-la-soupe', 'truite')).toContain('À\u00a0lire\u00a0au\u00a0carnet');
  });

  it('l’œuf remis ensemble: chacun l’a entendu (CN04)', () => {
    const sim = afterStory(content, []);
    for (const p of [0, 1] as const)
      remember(contextOf(sim), `entendu.aubrune.marthe-oeuf.j${String(p)}`, 1, p);
    remember(contextOf(sim), deliveryKey('la-minute-d-ecart', 'marthe-oeuf'), true, 'duo');
    const story = toldStories(sim.world, content, 'la-minute-d-ecart').find(
      (s) => s.id === 'marthe-oeuf',
    );
    expect(story?.heard).toEqual([true, true]);
  });

  it('au retour d’une fête, le vote relu est celui de la première année', () => {
    const sim = afterStory(content, []);
    for (const [quest, dialogue] of [
      ['la-fete-des-barrieres-fleuries', 'honorine-premier-passage'],
      ['la-nuit-des-lumignons', 'marthe-pour-qui'],
      ['le-concours-de-la-soupe', 'honorine-louche'],
      ['la-veillee-d-hiver', 'firmin-devise'],
    ] as const) {
      const decision = placeOf(content)
        .quests[quest]?.chapters.flatMap((c) => c.steps)
        .find((s) => s.decision !== undefined)?.decision;
      const taken = decision?.options[0];
      if (decision === undefined || taken === undefined) throw new Error(quest);
      remember(contextOf(sim), `entendu.aubrune.${dialogue}.j0`, 1, 0);
      remember(contextOf(sim), `decisions.${decision.id}`, taken, 'duo');
      const read = (): string[] => {
        const story = toldStories(sim.world, content, quest).find((s) => s.id === dialogue);
        if (story === undefined) throw new Error(dialogue);
        return texts(toldLines(sim.world, content, 1, story));
      };
      const first = read();
      const nodes = placeOf(content).dialogues.find((d) => d.id === dialogue)?.nodes ?? {};
      // « Ta moitié m'a déjà dit son idée » se dit les deux années.
      const common = nodes.autre?.kind === 'line' ? nodes.autre.text : '';
      const again = Object.entries(nodes).flatMap(([id, n]) =>
        id.startsWith('an-') && n.kind === 'line' && n.text !== common ? [n.text] : [],
      );
      expect(again.length).toBeGreaterThan(3);
      expect(
        first.filter((t) => again.includes(t)),
        dialogue,
      ).toEqual([]);
      Reflect.deleteProperty(sim.world.progress.memory, `decisions.${decision.id}`);
      remember(contextOf(sim), `decisions.${decision.id}.precedente`, taken, 'duo');
      expect(read(), dialogue).toEqual(first);
    }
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

  it('plusieurs conversations manquées: D ouvre celle qu’on vient d’annoncer, puis les autres', () => {
    installDom();
    const sim = afterStory(content, []);
    const quest = 'la-minute-d-ecart';
    for (const id of ['firmin-occupation', 'honorine-confidence', 'firmin-farce'])
      remember(contextOf(sim), `entendu.aubrune.${id}.j0`, 1, 0);
    let clock = 0;
    const sent: Intent[] = [];
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      (intent) => sent.push(intent),
      () => clock,
    );
    const missed = (): number => reader.counts(sim.world, 1, quest).missed;
    /** Le récit ouvert, lu `ms`; rend son identifiant, puis revient aux quêtes. */
    const open = (ms: number): string => {
      reader.open(sim.world, 1, quest);
      const page = reader.render(sim.world, 1, '').right?.[0];
      clock += ms;
      reader.signature(sim.world);
      reader.key('KeyA', sim.world);
      return page?.dataset.page ?? '';
    };
    expect(missed()).toBe(3);
    const told = stepLine(sim.world, content, 1, {
      type: 'quest_step_done',
      quest,
      step: 'confidence',
      by: 0,
    });
    expect(told?.text).toContain('À\u00a0lire\u00a0au\u00a0carnet');
    const missedStory = told?.stories[0] ?? null;
    if (missedStory === null) throw new Error('récit à relire');
    announceStory(missedStory);
    // À peine ouvert, il n'est pas compté comme relu.
    expect(open(200)).toBe('talk:honorine-confidence');
    expect(missed()).toBe(3);
    expect(open(3000)).toBe('talk:honorine-confidence');
    expect(missed()).toBe(2);
    expect(open(3000)).toBe('talk:firmin-occupation');
    expect(open(3000)).toBe('talk:firmin-farce');
    expect(missed()).toBe(0);
    // Chacun part une fois vers l'hôte, dans l'ordre où il a été lu.
    expect(sent).toEqual(
      ['honorine-confidence', 'firmin-occupation', 'firmin-farce'].map((dialogue) => ({
        type: 'story_read',
        place: AUBRUNE,
        dialogue,
      })),
    );
  });

  it('au carnet de l’autre joueur: compté comme manqué, ouvert par D, refermé par Q', async () => {
    const sim = confidence(0);
    if (sim.world.common.story) sim.world.common.story.tracked = [null, 'la-minute-d-ecart'];
    const page = installDom();
    const root = page.body as unknown as HTMLElement;
    const sent: Intent[] = [];
    const book = createNotebook(root, content, (intent) => sent.push(intent), azertyLabel, 0, {
      follow: { get: () => 'la-minute-d-ecart', set: () => undefined },
    });
    const shown = (): string => page.body.textContent;
    book.frame(sim.world, 1);
    book.open(0, 'quests');
    // Le lot de la relecture arrive carnet ouvert: la page se redessine avec son bouton.
    expect(shown()).not.toContain('Relire');
    await vi.dynamicImportSettled();
    book.frame(sim.world, 1);
    expect(shown()).toContain('1 conversation entendue sans toi');
    expect(shown()).toContain('relire');
    expect(book.key('KeyD', false, 1000)).toBe(true);
    // Le temps de la lire: ouverte puis quittée aussitôt, elle resterait comptée.
    const later = performance.now() + 5000;
    vi.spyOn(performance, 'now').mockReturnValue(later);
    book.frame(sim.world, 1);
    // La conversation manquée est choisie d'office, avec qui l'a entendue.
    expect(shown()).toContain('Déjà raconté');
    expect(shown()).toContain('Entendu par Ada');
    expect(shown()).toContain('Et il est parti derrière. À pied, sur la voie.');
    book.key('KeyW', false, 1100);
    expect(shown()).not.toContain('Et il est parti derrière. À pied, sur la voie.');
    book.key('KeyA', false, 1200);
    expect(shown()).not.toContain('Déjà raconté');
    expect(sent).toEqual([{ type: 'story_read', place: AUBRUNE, dialogue: 'honorine-confidence' }]);
    // Relue, elle n'est plus comptée.
    expect(shown()).not.toContain('sans toi');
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

  it('C ouvre l’onglet Quêtes sur la suite annoncée, une fois par annonce; sa carte garde la marque (CP02, CP04, CP05)', async () => {
    const sim = afterStory(content, []);
    const page = installDom();
    const root = page.body as unknown as HTMLElement;
    const followed = 'la-guerre-de-la-soupe';
    for (const id of [followed, 'la-minute-d-ecart']) {
      const quest = sim.world.progress.quests[id];
      if (quest?.passed === undefined) throw new Error(id);
      quest.done = false;
      quest.passed = quest.passed.slice(0, -1);
    }
    const book = createNotebook(root, content, () => undefined, azertyLabel, 0, {
      follow: { get: () => followed, set: () => undefined },
    });
    const title = (): string => page.body.querySelector('.detail--quete')?.textContent ?? '';
    const titleOf = (id: string): string => placeOf(content).quests[id]?.title ?? '?';
    book.frame(sim.world, 1);
    book.open(0, 'quests');
    await vi.dynamicImportSettled();
    book.frame(sim.world, 1);
    expect(title()).toContain(titleOf(followed));
    book.close();

    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    const told = toldStories(sim.world, content, 'la-minute-d-ecart').find(
      (s) => s.id === 'honorine-confidence',
    );
    if (told === undefined) throw new Error('récit');
    // L'onglet laissé ouvert est un autre: c'est l'annonce qui décide, sans onglet demandé.
    book.open(0, 'settings');
    book.close();
    const tab = (): string =>
      page.body.querySelector('.signet[aria-selected=true]')?.getAttribute('title') ?? '';
    const marks = (): string[] =>
      page.body.querySelectorAll('.a-relire').map((n) => n.textContent.trim());
    const pages = (): string => page.body.querySelector('.pages')?.textContent ?? '';
    announceStory(told);
    book.open(0);
    book.frame(sim.world, 1);
    expect(tab()).toBe('Quêtes');
    expect(title()).toContain(titleOf('la-minute-d-ecart'));
    expect(marks()).toEqual(['1 à lire']);
    book.close();
    // Pas relu: C redevient C, à l'onglet d'avant le détour; la marque de l'onglet Quêtes reste.
    book.open(0);
    book.frame(sim.world, 1);
    expect(tab()).toBe('Réglages');
    expect(page.body.querySelector('.signet__marque')?.textContent).toBe('1');
    book.close();
    book.open(0, 'quests');
    book.frame(sim.world, 1);
    expect(title()).toContain(titleOf(followed));
    expect(marks()).toEqual(['1 à lire']);
    // Sur une autre page de la liste, le numéro de page dit qu'il en reste ailleurs.
    expect(pages()).not.toContain('à lire');
    book.close();
    // Trop tard après l'avis, il n'y a plus de détour (CQ03, CR02).
    announceStory(told);
    startStoryDelay([told]);
    noticeTime.ms += UI_TUNING.storyOpenMs;
    book.open(0, 'settings');
    book.close();
    book.open(0);
    book.frame(sim.world, 1);
    expect(tab()).toBe('Réglages');
    book.close();
    // Une nouvelle annonce le rouvre dessus; D ouvre le récit, et relu, la marque s'en va.
    announceStory(told);
    book.open(0);
    book.frame(sim.world, 1);
    book.key('KeyD', false, 1000);
    expect(page.body.querySelector('.recit-page')?.dataset.page).toBe('talk:honorine-confidence');
    vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5000);
    book.frame(sim.world, 1);
    book.key('KeyA', false, 7000);
    expect(title()).toContain(titleOf('la-minute-d-ecart'));
    expect(marks()).toEqual([]);
    book.dispose();
  });

  it('deux annonces: chacune ouvre le carnet une fois, la plus récente d’abord (CQ03)', () => {
    installDom();
    const sim = afterStory(content, []);
    for (const id of ['honorine-confidence', 'achille-decision', 'firmin-occupation'])
      remember(contextOf(sim), `entendu.aubrune.${id}.j0`, 1, 0);
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    const quests = Object.keys(placeOf(content).quests);
    const told = quests.flatMap((quest) =>
      toldStories(sim.world, content, quest)
        .filter((s) => missedBy(s, 1))
        .slice(0, 1),
    );
    const [first, second] = told;
    if (first === undefined || second === undefined) throw new Error('deux suites');
    announceStory(first);
    noticeTime.ms += 1000;
    announceStory(second);
    expect(reader.takeAnnounced(sim.world, 1)).toBe(second.quest);
    expect(reader.takeAnnounced(sim.world, 1)).toBe(first.quest);
    expect(reader.takeAnnounced(sim.world, 1)).toBeNull();
    announceStory(first);
    // Tant que sa ligne n'est pas lue, le délai ne commence pas.
    noticeTime.ms += UI_TUNING.storyOpenMs;
    startStoryDelay([first]);
    noticeTime.ms += UI_TUNING.storyOpenMs - 1;
    expect(reader.takeAnnounced(sim.world, 1)).toBe(first.quest);
    announceStory(first);
    startStoryDelay([first]);
    noticeTime.ms += UI_TUNING.storyOpenMs;
    expect(reader.takeAnnounced(sim.world, 1)).toBeNull();
  });

  it('mémoire pleine: un fait en remplace un autre, et le carnet ouvert se redessine (GB01)', async () => {
    const sim = afterStory(content, []);
    const { memory } = sim.world.progress;
    const today = sim.world.common.day;
    const free = placeOf(content).dialogues.find((d) => d.id === 'colette-souvenir-pluie');
    if (free === undefined) throw new Error('conversation libre');
    // Deux « entendu » qu'aucun récit ne reprend, d'un jour passé: les seuls à pouvoir s'oublier.
    for (const player of [0, 1] as const)
      memory[heardKey(AUBRUNE, free, player)] = { v: 1, by: player, day: today - 1 };
    // Le plus vieux de tous, mais relu par « colette-souvenir-savon »: lui se garde.
    const reread = 'entendu.aubrune.colette-hygiene.j0';
    memory[reread] = { v: 1, by: 0, day: today - 2 };
    for (let i = 0; Object.keys(memory).length < RULES.memory.maxFacts; i++)
      memory[`ventes.essai.objet-${String(i)}.j1`] = { v: 1, by: 1, day: today - 1 };
    const page = installDom();
    const book = createNotebook(
      page.body as unknown as HTMLElement,
      content,
      () => undefined,
      azertyLabel,
      0,
    );
    const mark = (): string => page.body.querySelector('.signet__marque')?.textContent ?? '';
    book.open(0, 'quests');
    book.frame(sim.world, 1);
    await vi.dynamicImportSettled();
    book.frame(sim.world, 1);
    expect(mark()).toBe('');
    const facts = [
      ['entendu.aubrune.honorine-confidence.j0', 0, '1'],
      [storyReadKey(AUBRUNE, 'honorine-confidence', 1), 1, ''],
    ] as const;
    for (const [key, by, shown] of facts) {
      expect(remember(contextOf(sim), key, 1, by)).toBe(true);
      expect(Object.keys(memory), 'un fait est parti').toHaveLength(RULES.memory.maxFacts);
      book.frame(sim.world, 1);
      expect(mark(), key).toBe(shown);
    }
    expect(memory[reread], 'un fait relu ne s’oublie pas').toBeDefined();
    book.dispose();
  });

  it('des récits sur deux autres pages: le total, et la page la plus proche (CS07)', () => {
    const page = installDom();
    const sim = afterStory(content, []);
    const book = createNotebook(
      page.body as unknown as HTMLElement,
      content,
      () => undefined,
      azertyLabel,
      0,
    );
    book.frame(sim.world, 1);
    book.open(0, 'quests');
    book.frame(sim.world, 1);
    // Une suite secondaire par page de la liste, dans l'ordre où le carnet les montre.
    const titles: string[][] = [];
    for (let i = 0; i < 4; i++) {
      titles.push(page.body.querySelectorAll('.quete .quete__titre').map((n) => n.textContent));
      book.key('KeyE', false, 1000 + i);
      book.frame(sim.world, 1);
    }
    book.close();
    const side = Object.values(placeOf(content).quests);
    const missOn = (at: number): void => {
      for (const title of titles[at] ?? []) {
        const quest = side.find((q) => q.title === title);
        const step = quest?.chapters
          .flatMap((c) => c.steps)
          .find((s) => s.done.some((c) => c.type === 'talked') && s.decision === undefined);
        const talked = step?.done.flatMap((c) => (c.type === 'talked' ? [c.dialogue] : []))[0];
        const dialogue = placeOf(content).dialogues.find((d) => d.id === talked);
        if (dialogue === undefined) continue;
        remember(contextOf(sim), onceOrHeard(dialogue), 1, 0);
        return;
      }
      throw new Error(`page ${String(at + 1)} sans conversation`);
    };
    missOn(1);
    missOn(2);
    book.open(0, 'quests');
    book.frame(sim.world, 1);
    const foot = (): string => page.body.querySelector('.pages')?.textContent ?? '';
    expect(foot()).toBe('Page 1 sur 4, 2 à lire, d’abord page 2');
    book.key('KeyE', false, 9000);
    book.frame(sim.world, 1);
    expect(foot()).toBe('Page 2 sur 4, 1 à lire page 3');
    book.dispose();
  });

  it('entendu il y a longtemps, franchi aujourd’hui: le récit est nouveau sur l’onglet (CT05)', () => {
    const page = installDom();
    const sim = afterStory(content, []);
    const quest = sim.world.progress.quests['ceux-qui-partent'];
    if (quest?.passed === undefined) throw new Error('suite');
    quest.passed = quest.passed.filter((s) => s !== 'moulin');
    const step = placeOf(content)
      .quests['ceux-qui-partent']?.chapters.flatMap((c) => c.steps)
      .find((s) => s.id === 'moulin');
    if (step === undefined) throw new Error('moulin');
    remember(contextOf(sim), 'entendu.aubrune.berthe-vanne.j0', 1, 0);
    const book = createNotebook(
      page.body as unknown as HTMLElement,
      content,
      () => undefined,
      azertyLabel,
      0,
    );
    const mark = (): string => page.body.querySelector('.signet__marque')?.textContent ?? '';
    sim.world.common.day += 5;
    book.frame(sim.world, 1);
    book.open(0);
    book.frame(sim.world, 1);
    expect(mark()).toBe('');
    quest.passed.push('moulin');
    for (const e of step.onDone)
      if (e.type === 'remember') remember(contextOf(sim), e.key, e.value, 'duo');
    book.frame(sim.world, 1);
    expect(mark()).toBe('1');
    book.dispose();
  });

  it('une annonce jamais lue ne passe pas d’une partie à la suivante', async () => {
    const lot = await import('../src/interface/carnet/recits-lot');
    const sim = afterStory(content, []);
    remember(contextOf(sim), 'entendu.aubrune.berthe-vanne.j0', 1, 0);
    const told = toldStories(sim.world, content, 'ceux-qui-partent').find(
      (s) => s.id === 'berthe-vanne',
    );
    if (told === undefined) throw new Error('récit');
    const options = {
      now: () => 0,
      notebookKey: () => 'C',
      lot: { get: () => lot, load: () => undefined },
    };
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    const game = createStepLines(content, options);
    game.frame(sim.world, 1);
    announceStory(told);
    game.frame(sim.world, 1);
    expect(reader.takeAnnounced(sim.world, 1)).toBe('ceux-qui-partent');
    announceStory(told);
    createStepLines(content, options).frame(sim.world, 1);
    expect(reader.takeAnnounced(sim.world, 1)).toBeNull();
  });

  it('`readHint: false`: ni marque ni compte; le récit se lit quand même (Honorine, avant le banc)', () => {
    installDom();
    const sim = afterStory(content, []);
    remember(contextOf(sim), 'entendu.aubrune.honorine-debut.j0', 1, 0);
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    const visits = 'faire-connaissance';
    const [before] = [reader.counts(sim.world, 1, visits)];
    expect(before.all).toBeGreaterThan(0);
    expect([before.missed, before.recent]).toEqual([0, 0]);
    reader.open(sim.world, 1, visits);
    expect(reader.render(sim.world, 1, '').right?.[0]?.dataset.page).toBe('talk:honorine-debut');
    // Dans la liste non plus: la page ne se marque pas, et ne passe pas devant.
    const marked = (): string[] =>
      (reader.render(sim.world, 1, '').left as unknown as FakeElement[]).flatMap((node) =>
        node.querySelectorAll('.recit--manque').map((row) => row.textContent),
      );
    expect(marked()).toEqual([]);
    // Les autres conversations de la suite se comptent toujours; celles de cette étape, jamais.
    for (const d of placeOf(content).dialogues) remember(contextOf(sim), onceOrHeard(d), 1, 0);
    const missed = toldStories(sim.world, content, visits).filter((s) => missedBy(s, 1));
    const quiet = (placeOf(content).quests[visits]?.chapters ?? [])
      .flatMap((c) => c.steps)
      .filter((s) => s.readHint === false)
      .map((s) => s.id);
    // Honorine, et les deux démentis du képi.
    expect(quiet).toEqual(['honorine', 'bruit-ambroise-dementi', 'bruit-honorine-dementi']);
    const others = missed.filter((s) => !quiet.includes(s.step));
    expect(others.length).toBeGreaterThan(5);
    expect(missed.length).toBeGreaterThan(others.length);
    expect(reader.counts(sim.world, 1, visits).missed).toBe(others.length);
    reader.open(sim.world, 1, visits);
    expect(marked()).toHaveLength(others.length);
    expect(reader.render(sim.world, 1, '').right?.[0]?.dataset.page).toBe(
      `talk:${others[0]?.id ?? '?'}`,
    );
    // Un récit manqué qui invite à lire passe devant, même plus loin dans la suite.
    const all = toldStories(sim.world, content, visits);
    const at = all.findIndex((s) => s.id === 'honorine-debut');
    const later = placeOf(content).dialogues.find(
      (d) => d.id === all.slice(at).find((s) => others.some((o) => o.id === s.id))?.id,
    );
    if (at < 0 || later === undefined) throw new Error('récit plus loin');
    const fresh = afterStory(content, []);
    for (const key of ['entendu.aubrune.honorine-debut.j0', onceOrHeard(later)])
      remember(contextOf(fresh), key, 1, 0);
    reader.open(fresh.world, 1, visits);
    expect(reader.render(fresh.world, 1, '').right?.[0]?.dataset.page).toBe(`talk:${later.id}`);
  });

  it('l’onglet ne compte que les récits des deux derniers jours; les pages gardent tout (CQ05)', () => {
    const page = installDom();
    const sim = afterStory(content, []);
    const book = createNotebook(
      page.body as unknown as HTMLElement,
      content,
      () => undefined,
      azertyLabel,
      0,
      { follow: { get: () => 'la-minute-d-ecart', set: () => undefined } },
    );
    const mark = (): string => page.body.querySelector('.signet__marque')?.textContent ?? '';
    const card = (): string => page.body.querySelector('.a-relire')?.textContent ?? '';
    const day = sim.world.common.day;
    remember(contextOf(sim), 'entendu.aubrune.firmin-occupation.j0', 1, 0);
    sim.world.common.day = day + 1;
    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    const read = (at: number): [string, string] => {
      sim.world.common.day = at;
      book.frame(sim.world, 1);
      return [mark(), card()];
    };
    book.frame(sim.world, 1);
    const quest = sim.world.progress.quests['la-minute-d-ecart'];
    if (quest === undefined) throw new Error('suite');
    quest.done = false;
    book.open(0, 'quests');
    expect(read(day + 1)).toEqual(['2', '2 à lire']);
    expect(read(day + 2)).toEqual(['1', '2 à lire']);
    expect(read(day + 3)).toEqual(['', '2 à lire']);
    // Sorti de la pastille sans avoir été lu: sa page le marque toujours, et D l'ouvre.
    book.key('KeyD', false, 5000);
    book.frame(sim.world, 1);
    expect(page.body.querySelectorAll('.recit--manque')).toHaveLength(2);
    expect(page.body.querySelector('.recit-page')?.dataset.page).toMatch(/^talk:/);
    book.dispose();
  });

  it('un récit sur une autre page de la liste: le numéro de page le dit (CQ04, CR03)', () => {
    const page = installDom();
    const sim = afterStory(content, []);
    const book = createNotebook(
      page.body as unknown as HTMLElement,
      content,
      () => undefined,
      azertyLabel,
      0,
    );
    const quest = Object.keys(placeOf(content).quests).find((id) => id === 'la-baronne') ?? '';
    const talk = placeOf(content)
      .quests[quest]?.chapters.flatMap((c) => c.steps)
      .flatMap((s) => s.done.flatMap((c) => (c.type === 'talked' ? [c.dialogue] : [])))[0];
    const dialogue = placeOf(content).dialogues.find((d) => d.id === talk);
    if (dialogue === undefined) throw new Error('récit');
    remember(contextOf(sim), onceOrHeard(dialogue), 1, 0);
    book.frame(sim.world, 1);
    book.open(0, 'quests');
    book.frame(sim.world, 1);
    const foots: string[] = [];
    let marked = 0;
    for (let i = 1; i <= 4; i++) {
      foots.push(page.body.querySelector('.pages')?.textContent ?? '');
      if (page.body.querySelectorAll('.a-relire').length > 0) marked = i;
      book.key('KeyE', false, 1000 + i);
      book.frame(sim.world, 1);
    }
    // Sur les autres pages, le numéro exact de celle qui porte la marque; sur elle, rien.
    expect(marked).toBeGreaterThan(0);
    foots.forEach((foot, i) => {
      const here = `Page ${String(i + 1)} sur 4`;
      expect(foot).toBe(i + 1 === marked ? here : `${here}, 1 à lire page ${String(marked)}`);
    });
    book.dispose();
  });

  it('au premier C de la partie, l’annonce ouvre déjà les Quêtes (CP02)', async () => {
    const sim = afterStory(content, []);
    const page = installDom();
    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    const told = toldStories(sim.world, content, 'la-minute-d-ecart').find(
      (s) => s.id === 'honorine-confidence',
    );
    if (told === undefined) throw new Error('récit');
    storyLot.load();
    await vi.dynamicImportSettled();
    const book = createNotebook(
      page.body as unknown as HTMLElement,
      content,
      () => undefined,
      azertyLabel,
      0,
    );
    book.frame(sim.world, 1);
    announceStory(told);
    book.open(0);
    book.frame(sim.world, 1);
    expect(page.body.querySelector('.signet[aria-selected=true]')?.getAttribute('title')).toBe(
      'Quêtes',
    );
    book.dispose();
  });
});
