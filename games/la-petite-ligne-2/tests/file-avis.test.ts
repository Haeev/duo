// CJ02 et CJ03 (revue du lot C): les avis « Étape franchie » se lisent un par un, après l'avis en
// cours, et leur temps ne court pas sous un écran qui les cache. CK01 à CK06, CL01 (relecture de la
// file): un résumé quand il y en a trop, et la ligne dit la vérité au moment où elle paraît.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStepLines, createStoryLot } from '../src/interface/carnet/recits-a-la-demande';
import { createStoryReader } from '../src/interface/carnet/recits';
import { createHud } from '../src/interface/hud';
import { azertyLabel } from '../src/interface/index';
import { UI_TUNING } from '../src/interface/reglages';
import { installDom, type FakeElement } from './aides-dom';
import { storyReadKey } from '../src/simulation/quetes/index';
import { remember } from '../src/simulation/regles/memoire';
import { AUBRUNE, afterStory, aubruneContent, placeOf } from './aides-fetes';
import { contextOf } from './aides-l3';

const content = aubruneContent();
const FRAME = 100;

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Le HUD du joueur 1, branché sur les lignes d'étape comme dans `interface/index.ts`. */
function hudOf() {
  const page = installDom();
  const root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
  const sim = afterStory(content, []);
  const hud = createHud(root as unknown as HTMLElement, content, azertyLabel, undefined);
  const lot = createStoryLot();
  let now = 0;
  const lines = createStepLines(content, { lot, now: () => now, notebookKey: () => 'C' });
  return {
    hud,
    page,
    root,
    sim,
    lines,
    now: () => now,
    async ready(): Promise<void> {
      lot.load();
      await vi.dynamicImportSettled();
    },
    /** Avance de `ms`; rend les avis montrés dans l'ordre, chacun avec sa durée visible. */
    run(ms: number, menu = false): { text: string; ms: number }[] {
      const seen: { text: string; ms: number }[] = [];
      for (let t = 0; t < ms; t += FRAME) {
        now += FRAME;
        const stepped = lines.frame(sim.world, 1);
        if (stepped !== null) hud.queueNotice('plume', stepped.text, stepped.extraMs);
        hud.frame({ now, world: sim.world, local: 1, prompt: null, menu, yaw: 0 });
        const node = root.querySelector('.notice');
        const text = node === null || node.hidden ? '' : node.textContent;
        const last = seen.at(-1);
        if (last?.text === text) last.ms += FRAME;
        else seen.push({ text, ms: FRAME });
      }
      return seen.filter((s) => s.text !== '');
    },
  };
}

const allSteps = Object.values(placeOf(content).quests)
  .flatMap((q) => q.chapters.flatMap((c) => c.steps.map((s) => ({ quest: q.id, s }))))
  .filter(({ s }) => !s.together && s.done.every((c) => c.type === 'deliver'))
  .map(({ quest, s }) => ({ type: 'quest_step_done', quest, step: s.id, by: 0 }) as const);

/** Les étapes d'une suite qui attendent une conversation, avec elle. */
function allTalks(quest: string): { step: string; dialogue: string }[] {
  return (placeOf(content).quests[quest]?.chapters ?? [])
    .flatMap((c) => c.steps)
    .filter((s) => !s.together && s.done.length === 1)
    .flatMap((s) =>
      s.done.flatMap((c) =>
        c.type === 'talked' &&
        placeOf(content).dialogues.find((d) => d.id === c.dialogue)?.once === null
          ? [{ step: s.id, dialogue: c.dialogue }]
          : [],
      ),
    );
}

const steps = allSteps.slice(0, 3);

describe('file des avis', () => {
  it('étape à recette franchie par l’un: l’autre lit la recette, puis l’étape (CJ03)', async () => {
    const h = hudOf();
    await h.ready();
    const [step] = steps;
    if (step === undefined) throw new Error('étape');
    h.lines.onEvent(step);
    h.hud.notice(h.now(), 'livre', 'Recette apprise');
    const seen = h.run(20_000);
    expect(seen).toHaveLength(2);
    expect(seen[0]?.text).toBe('Recette apprise');
    expect(seen[0]?.ms).toBeGreaterThanOrEqual(UI_TUNING.noticeMs - FRAME);
    expect(seen[1]?.text).toMatch(/^Étape franchie/);
    expect(seen[1]?.ms).toBeGreaterThanOrEqual(UI_TUNING.noticeMs);
  });

  it('trois étapes d’un coup: les trois se lisent, dans l’ordre (CJ02)', async () => {
    const h = hudOf();
    await h.ready();
    expect(steps).toHaveLength(3);
    for (const step of steps) h.lines.onEvent(step);
    const seen = h.run(40_000);
    expect(seen).toHaveLength(3);
    expect(new Set(seen.map((s) => s.text)).size).toBe(3);
    for (const s of seen) {
      expect(s.text).toMatch(/^Étape franchie/);
      expect(s.ms).toBeGreaterThanOrEqual(UI_TUNING.noticeMs);
    }
  });

  it('un avis né pendant la lecture passe devant, la ligne revient ensuite', () => {
    const h = hudOf();
    h.hud.queueNotice('plume', 'Étape', 0);
    expect(h.run(1000).map((s) => s.text)).toEqual(['Étape']);
    h.hud.notice(h.now(), 'livre', 'Recette');
    expect(h.run(15_000).map((s) => s.text)).toEqual(['Recette', 'Étape']);
  });

  it('sous un menu, la ligne garde tout son temps', () => {
    const h = hudOf();
    h.hud.queueNotice('plume', 'Étape', 0);
    h.run(1000);
    expect(h.run(60_000, true)).toEqual([]);
    expect(h.run(15_000)[0]?.ms).toBeGreaterThanOrEqual(UI_TUNING.noticeMs - 1000);
  });

  it('caché par un écran, quel qu’il soit, l’avis garde son temps (CK01)', () => {
    for (const hide of ['devant', 'invisible'] as const) {
      const h = hudOf();
      h.hud.queueNotice('plume', 'Étape');
      h.run(1000);
      const node = h.root.querySelector('.notice');
      const screen = document.createElement('div') as unknown as FakeElement;
      h.root.append(screen);
      if (node === null) throw new Error('avis');
      if (hide === 'devant') h.page.cover(screen);
      else node.style.visibility = 'hidden';
      h.run(60_000);
      h.page.cover(null);
      node.style.visibility = '';
      const after = h.run(15_000);
      expect(
        after.map((s) => s.text),
        hide,
      ).toEqual(['Étape']);
      expect(after[0]?.ms, hide).toBeGreaterThanOrEqual(UI_TUNING.noticeMs - 1500);
      expect(after[0]?.ms, hide).toBeLessThan(UI_TUNING.noticeMs);
    }
  });

  it('fenêtre en arrière-plan, conversation, réplique ou noir d’une scène: le temps attend (CM05, CM06, CK05)', () => {
    const scenes = Object.values(placeOf(content).scenes);
    const say = scenes.flatMap((s) => {
      const beat = s.beats.findIndex((b) => b.do === 'say');
      return beat < 0 ? [] : [{ id: s.id, beat }];
    })[0];
    const quiet = scenes.flatMap((s) => {
      const beat = s.beats.findIndex((b) => b.do === 'await');
      return beat < 0 ? [] : [{ id: s.id, beat }];
    })[0];
    if (say === undefined || quiet === undefined) throw new Error('scènes');
    const run = (at: { id: string; beat: number }, fade: 'black' | 'clear') => ({
      ...at,
      place: AUBRUNE,
      since: 0,
      roleA: 0 as const,
      read: [false, false] as [boolean, boolean],
      parts: [false, false] as [boolean, boolean],
      camera: null,
      fade,
    });
    type Bench = ReturnType<typeof hudOf>;
    const scene =
      (at: ReturnType<typeof run> | null) =>
      (h: Bench): void => {
        if (h.sim.world.common.story) h.sim.world.common.story.scene = at;
      };
    const talk =
      (on: boolean) =>
      (h: Bench): void => {
        h.sim.world.players[1].talk = on
          ? { villager: 'firmin', dialogue: 'firmin-quotidien', node: 'n1' }
          : null;
      };
    const cases: [string, (h: Bench) => void, (h: Bench) => void][] = [
      [
        'fenêtre',
        (h) => {
          h.page.focus(false);
        },
        (h) => {
          h.page.focus(true);
        },
      ],
      ['conversation', talk(true), talk(false)],
      ['réplique', scene(run(say, 'clear')), scene(null)],
      ['noir', scene(run(quiet, 'black')), scene(null)],
    ];
    for (const [name, hide, back] of cases) {
      const h = hudOf();
      h.hud.queueNotice('plume', 'Étape');
      h.run(1000);
      hide(h);
      h.run(60_000);
      back(h);
      const after = h.run(15_000);
      expect(
        after.map((s) => s.text),
        name,
      ).toEqual(['Étape']);
      expect(after[0]?.ms, name).toBeGreaterThanOrEqual(UI_TUNING.noticeMs - 1500);
      expect(after[0]?.ms, name).toBeLessThan(UI_TUNING.noticeMs);
    }
    // Une scène qui attend les joueurs, au clair, ne retient rien.
    const h = hudOf();
    scene(run(quiet, 'clear'))(h);
    h.hud.queueNotice('plume', 'Étape');
    expect(h.run(15_000)[0]?.ms).toBeLessThanOrEqual(UI_TUNING.noticeMs + 2 * FRAME);
  });

  it('un élément du monde sous l’avis ne le cache pas', () => {
    const h = hudOf();
    h.hud.queueNotice('plume', 'Étape');
    h.page.cover(h.page.body);
    expect(h.run(15_000)[0]?.ms).toBeLessThanOrEqual(UI_TUNING.noticeMs + 2 * FRAME);
  });

  it('une annonce unique attend la fin du menu et survit à « Poches pleines » (CK02, CK03)', () => {
    const h = hudOf();
    h.hud.queueNotice('info', 'Nouvelle recette');
    h.hud.queueNotice('plume', 'Étape');
    expect(h.run(10_000, true)).toEqual([]);
    expect(h.run(1000).map((s) => s.text)).toEqual(['Nouvelle recette']);
    h.hud.notice(h.now(), 'sac', 'Poches pleines');
    const seen = h.run(30_000);
    expect(seen.map((s) => s.text)).toEqual(['Poches pleines', 'Nouvelle recette', 'Étape']);
    for (const s of seen.slice(1)) expect(s.ms).toBeGreaterThanOrEqual(UI_TUNING.noticeMs / 2);
  });

  it('au-delà de trois étapes, ou après une longue attente: une seule ligne les résume (CK04)', async () => {
    const many = hudOf();
    await many.ready();
    for (const step of allSteps.slice(0, 10)) many.lines.onEvent(step);
    many.run(3000, true);
    const seen = many.run(60_000);
    expect(seen.map((s) => s.text)).toEqual([expect.stringMatching(/^10 étapes franchies : /)]);

    // Il nomme les suites, et ne promet rien que le carnet n'ait pas (CM04).
    const first = placeOf(content).quests[allSteps[0]?.quest ?? '']?.title ?? '?';
    expect(seen[0]?.text).toContain(first);
    expect(seen[0]?.text).not.toContain('tout est au carnet');

    const old = hudOf();
    await old.ready();
    for (const step of allSteps.slice(0, 2)) old.lines.onEvent(step);
    old.run(UI_TUNING.stepLine.staleMs + 1000, true);
    expect(old.run(60_000).map((s) => s.text)).toEqual([
      expect.stringMatching(/^2 étapes franchies : /),
    ]);
  });

  it('les étapes franchies pendant une lecture se résument à la ligne suivante (CK04)', async () => {
    const h = hudOf();
    await h.ready();
    const [first, ...rest] = allSteps.slice(0, 6);
    if (first === undefined) throw new Error('étapes');
    h.lines.onEvent(first);
    h.run(1000);
    for (const step of rest) h.lines.onEvent(step);
    expect(h.run(60_000).map((s) => s.text)).toEqual([
      expect.stringMatching(/^Étape franchie/),
      expect.stringMatching(/^5 étapes franchies : /),
    ]);
  });

  it('entre deux lignes, une coupure: la seconde se voit arriver (CK06)', () => {
    const h = hudOf();
    h.hud.queueNotice('plume', 'Une');
    h.hud.queueNotice('plume', 'Deux');
    const shown: string[] = [];
    for (let i = 0; i < 100; i++) shown.push(h.run(FRAME)[0]?.text ?? '');
    const gap = shown.slice(shown.lastIndexOf('Une') + 1, shown.indexOf('Deux'));
    expect(gap.length).toBeGreaterThanOrEqual(1);
    expect(gap.length * FRAME).toBeLessThanOrEqual(UI_TUNING.noticeGapMs + FRAME);
  });

  it('D ouvre le récit de la ligne affichée, et une ligne ne renvoie pas à un récit relu (CL01)', async () => {
    const h = hudOf();
    await h.ready();
    const quest = 'la-minute-d-ecart';
    const talks = allTalks(quest).slice(0, 2);
    const [one, two] = talks;
    if (one === undefined || two === undefined) throw new Error('récits');
    for (const { dialogue } of talks)
      remember(contextOf(h.sim), `entendu.${AUBRUNE}.${dialogue}.j0`, 1, 0);
    for (const { step } of talks) h.lines.onEvent({ type: 'quest_step_done', quest, step, by: 0 });
    h.run(5000, true);
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    const opened = (): string => {
      reader.open(h.sim.world, 1, quest);
      return reader.render(h.sim.world, 1, '').right?.[0]?.dataset.page ?? '';
    };
    expect(h.run(1000)[0]?.text).toContain('À relire au carnet');
    expect(opened()).toBe(`talk:${one.dialogue}`);
    // Les deux relus, carnet ouvert: ni la ligne en cours ni la suivante n'y renvoient plus.
    for (const { dialogue } of talks)
      remember(contextOf(h.sim), storyReadKey(AUBRUNE, dialogue, 1), true, 1);
    h.run(1000, true);
    const after = h.run(30_000);
    expect(after).toHaveLength(2);
    for (const s of after) {
      expect(s.text).toMatch(/^Étape franchie/);
      expect(s.text).not.toContain('À relire');
    }
  });
});
