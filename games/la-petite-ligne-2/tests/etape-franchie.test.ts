// Cahier 4.10 et CA-32: une étape franchie par l'un, l'autre en reçoit une ligne, une seule fois;
// celui qui l'a franchie n'a rien, et rien ne paraît au chargement d'une partie.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { stepLine } from '../src/interface/etape-franchie';
import { createStepLines, createStoryLot } from '../src/interface/carnet/recits-a-la-demande';
import { createInterface } from '../src/interface/index';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { startTalk } from '../src/simulation/dialogues/conversation';
import { stepText } from '../src/simulation/quetes/lecture';
import { remember } from '../src/simulation/regles/memoire';
import { installDom, type FakeElement, type FakePage } from './aides-dom';
import { afterStory, aubruneContent, placeOf } from './aides-fetes';
import { act, contextOf, wait } from './aides-l3';

const content = aubruneContent();
const QUEST = 'la-minute-d-ecart';
const STEP = 'confidence';

afterEach(() => {
  vi.unstubAllGlobals();
});

/** L'acte 2 à l'étape de la confidence d'Honorine. */
function atStep(): Sim {
  const sim = afterStory(content, []);
  const quest = sim.world.progress.quests[QUEST];
  if (quest?.passed === undefined) throw new Error(QUEST);
  quest.done = false;
  quest.passed = quest.passed.slice(0, quest.passed.indexOf(STEP));
  remember(contextOf(sim), 'aubrune.acte2.confidence', 'ouvert', 'duo');
  return sim;
}

/** L'écran d'un joueur: ce que montre son avis, et chaque avis nouveau. */
function screen(page: FakePage, sim: Sim, me: PlayerIndex) {
  const root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
  const listeners = new Set<(event: GameEvent) => void>();
  const ui = createInterface({
    root: root as unknown as HTMLElement,
    view: {
      content,
      world: () => sim.world,
      localIndex: () => me,
      aim: () => null,
      onEvent: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    send: () => undefined,
    cameraYaw: () => 0,
    editorAtStart: false,
  });
  return {
    emit(events: readonly GameEvent[]): void {
      for (const event of events) for (const listener of listeners) listener(event);
    },
    /** L'avis montré après `seconds` de plus, `''`: aucun. */
    notice(seconds = 0.1): string {
      for (let t = 0; t < seconds; t += 0.1) ui.frame(0.1);
      const node = root.querySelector('.notice');
      return node === null || node.hidden ? '' : node.textContent;
    },
  };
}

function doneBy(by: PlayerIndex, quest: string, step: string) {
  return { type: 'quest_step_done', quest, step, by } as const;
}

describe('ligne « Étape franchie »', () => {
  for (const speaker of [0, 1] as const)
    it(`le joueur ${String(speaker)} parle seul: la ligne paraît chez l’autre, une fois`, async () => {
      const page = installDom();
      const sim = atStep();
      const screens = [screen(page, sim, 0), screen(page, sim, 1)] as const;
      const other = screens[speaker === 0 ? 1 : 0];
      // Partie chargée en cours d'histoire: aucune ligne pour les étapes déjà franchies.
      for (const s of screens) s.notice();
      await vi.dynamicImportSettled();
      for (const s of screens) expect(s.notice(1)).not.toContain('Étape franchie');

      const dialogue = placeOf(content).dialogues.find((d) => d.id === 'honorine-confidence');
      const events: GameEvent[] = [];
      expect(startTalk(contextOf(sim), speaker, 'honorine', dialogue)).toBe(true);
      const passed = (): boolean =>
        sim.world.progress.quests[QUEST]?.passed?.includes(STEP) === true;
      for (let i = 0; i < 20 && !passed(); i++) {
        const choosing = sim.world.players[speaker].talk?.node === 'n5';
        events.push(
          ...act(
            sim,
            speaker,
            choosing ? { type: 'talk_choose', option: 'emile' } : { type: 'talk_next' },
          ),
          ...wait(sim, 0.3),
        );
      }
      const steps = events.filter((e) => e.type === 'quest_step_done');
      expect(steps).toEqual([doneBy(speaker, QUEST, STEP)]);
      for (const s of screens) s.emit(steps);

      const objective = stepText(sim.world, content, speaker === 0 ? 1 : 0, QUEST, STEP) ?? '?';
      // Une ligne pour les deux choses: l'étape, et la conversation à relire.
      expect(other.notice()).toBe(`Étape franchie : ${objective} À relire au carnet.`);
      expect(screens[speaker].notice()).not.toContain('Étape franchie');
      expect(other.notice(12)).not.toContain('Étape franchie');
    });

  it('branchée dans l’interface: la recette puis chaque étape se lisent, une par une (CJ02, CJ03)', async () => {
    const page = installDom();
    const sim = afterStory(content, []);
    const guest = screen(page, sim, 1);
    guest.notice();
    await vi.dynamicImportSettled();
    const steps = Object.values(placeOf(content).quests)
      .flatMap((q) => q.chapters.flatMap((c) => c.steps.map((s) => ({ quest: q.id, s }))))
      .filter(({ s }) => !s.together && s.done.every((c) => c.type === 'deliver'))
      .slice(0, 3);
    const [recipe] = Object.values(content.recipes);
    if (recipe === undefined || steps.length < 3) throw new Error('recette ou étapes');
    guest.emit([
      ...steps.map(({ quest, s }) => doneBy(0, quest, s.id)),
      { type: 'reward_given', kind: 'recipe', id: recipe.id, by: 0 },
    ]);
    const seen: string[] = [];
    for (let i = 0; i < 450; i++) {
      const text = guest.notice();
      if (text !== '' && text !== seen.at(-1)) seen.push(text);
    }
    expect(seen[0]).toContain(recipe.name);
    const objectives = steps.map(({ quest, s }) => stepText(sim.world, content, 1, quest, s.id));
    expect(seen.slice(1)).toHaveLength(3);
    objectives.forEach((o, i) => {
      expect(seen[i + 1]).toContain(`Étape franchie : ${o ?? '?'}`);
    });
  });

  it('recette et trophée: lus après le carnet, et rien ne les efface (CK02, CK03)', () => {
    const page = installDom();
    const sim = afterStory(content, []);
    const guest = screen(page, sim, 1);
    guest.notice();
    const [recipe] = Object.values(content.recipes);
    const [prop] = Object.values(content.props);
    if (recipe === undefined || prop === undefined) throw new Error('recette ou meuble');
    page.key('keydown', 'KeyC');
    guest.emit([
      { type: 'reward_given', kind: 'recipe', id: recipe.id, by: 0 },
      { type: 'trophy_granted', prop: prop.id },
    ] as unknown as GameEvent[]);
    expect(guest.notice(15)).toBe('');
    page.key('keydown', 'KeyC');
    expect(guest.notice(1)).toContain(recipe.name);
    guest.emit([{ type: 'pockets_full', player: 1 }] as unknown as GameEvent[]);
    const seen: string[] = [];
    for (let i = 0; i < 200; i++) {
      const text = guest.notice();
      if (text !== '' && text !== seen.at(-1)) seen.push(text);
    }
    expect(seen).toHaveLength(3);
    expect(seen[0]).not.toContain(recipe.name);
    expect(seen[1]).toContain(recipe.name);
    expect(seen[2]).toContain(prop.name);
  });

  it('après une remise en deux fois, l’avis dit l’objectif courant (BU07)', () => {
    const sim = afterStory(content, []);
    const step = placeOf(content)
      .quests[QUEST]?.chapters.flatMap((c) => c.steps)
      .find((s) => s.objectives !== undefined);
    const [part] = step?.objectives ?? [];
    if (step === undefined || part === undefined) throw new Error('étape en deux fois');
    for (const c of part.when)
      if (c.type === 'remembered') remember(contextOf(sim), c.key, true, 1);
    const line = stepLine(sim.world, content, 1, doneBy(0, QUEST, step.id));
    expect(line?.text).toContain(part.text);
    expect(line?.text).not.toContain(step.objective);
  });

  it('chez l’invité, l’événement précède la progression: la ligne attend l’état et dit tout', async () => {
    const page = installDom();
    const sim = atStep();
    const guest = screen(page, sim, 1);
    guest.notice();
    await vi.dynamicImportSettled();
    guest.emit([doneBy(0, QUEST, STEP)]);
    expect(guest.notice(0.5)).not.toContain('Étape franchie');
    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    sim.world.progress.quests[QUEST]?.passed?.push(STEP);
    expect(guest.notice()).toContain('À relire au carnet.');
  });

  it('lot pas encore là, ou en échec: la ligne attend, on réessaie, elle paraît une fois', async () => {
    const sim = afterStory(content, []);
    let clock = 0;
    let tries = 0;
    const lot = createStoryLot(
      () => {
        tries += 1;
        return tries === 1
          ? Promise.reject(new Error('lot absent'))
          : import('../src/interface/carnet/recits-lot');
      },
      () => clock,
    );
    const lines = createStepLines(content, lot);
    lines.onEvent(doneBy(0, QUEST, STEP));
    const frame = async (): Promise<string | null> => {
      const line = lines.frame(sim.world, 1);
      await vi.dynamicImportSettled();
      return line?.text() ?? null;
    };
    expect(await frame()).toBeNull();
    // Échec: pas de nouvel essai à chaque image, un seul plus tard.
    for (let i = 0; i < 5; i++) expect(await frame()).toBeNull();
    expect(tries).toBe(1);
    clock = 6000;
    expect(await frame()).toBeNull();
    expect(tries).toBe(2);
    expect(await frame()).toMatch(/^Étape franchie/);
    expect(await frame()).toBeNull();
  });

  it('sans conversation manquée, la ligne ne dit que l’étape; rien si les deux y étaient', () => {
    const sim = afterStory(content, []);
    const steps = Object.values(placeOf(content).quests).flatMap((q) =>
      q.chapters.flatMap((c) => c.steps.map((s) => ({ quest: q.id, s }))),
    );
    const plain = steps.find(({ s }) => !s.together && s.done.every((c) => c.type === 'deliver'));
    const scene = steps.find(({ s }) => s.done.some((c) => c.type === 'scene_seen'));
    const vote = steps.find(({ s }) => s.decision !== undefined);
    if (plain === undefined || scene === undefined || vote === undefined) throw new Error('étapes');
    const line = (x: typeof plain, me: PlayerIndex) =>
      stepLine(sim.world, content, me, doneBy(0, x.quest, x.s.id));
    expect(line(plain, 1)?.text).toMatch(/^Étape franchie/);
    expect(line(plain, 1)?.text).not.toContain('carnet');
    expect(line(plain, 0)).toBeNull();
    expect(line(scene, 1)).toBeNull();
    expect(line(vote, 1)).toBeNull();
  });
});
