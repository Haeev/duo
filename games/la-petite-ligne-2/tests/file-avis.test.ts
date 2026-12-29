// CJ02 et CJ03 (revue du lot C): les avis « Étape franchie » se lisent un par un, après l'avis en
// cours, et leur temps ne court pas sous un écran qui les cache. CK01 à CK06, CL01 (relecture de la
// file): un résumé quand il y en a trop, et la ligne dit la vérité au moment où elle paraît.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { createStepLines, createStoryLot } from '../src/interface/carnet/recits-a-la-demande';
import { createStoryReader } from '../src/interface/carnet/recits';
import { stepLine, stepsLine, type StepLine } from '../src/interface/etape-franchie';
import type { ToldStory } from '../src/simulation/quetes/recits';
import { createHud } from '../src/interface/hud';
import type { PromptModel } from '../src/interface/modeles';
import { azertyLabel } from '../src/interface/index';
import { UI_TUNING } from '../src/interface/reglages';
import { refusalText } from '../src/interface/textes';
import { installDom, type FakeElement } from './aides-dom';
import { storyReadKey } from '../src/simulation/quetes/index';
import { decisionKey } from '../src/simulation/quetes/decisions';
import { openRequest } from '../src/simulation/demandes/lecture';
import { REQUESTS, requestKey } from '../src/simulation/demandes/reglages';
import { heardKey } from '../src/simulation/dialogues/conversation';
import { remember } from '../src/simulation/regles/memoire';
import { AUBRUNE, afterStory, aubruneContent, placeOf } from './aides-fetes';
import { contextOf } from './aides-l3';

const content = aubruneContent();
const FRAME = 100;

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Le même contenu sans texte d'étape finie: les formes de repli, celles d'un lieu qui n'en a pas. */
function withoutFacts(from: Content): Content {
  const place = placeOf(from);
  const quests = Object.fromEntries(
    Object.entries(place.quests).map(([id, line]) => {
      const chapters = line.chapters.map((c) => ({
        ...c,
        steps: c.steps.map((s) => {
          const bare = { ...s };
          delete bare.doneText;
          return bare;
        }),
      }));
      return [id, { ...line, chapters }];
    }),
  );
  return { ...from, places: { ...from.places, [AUBRUNE]: { ...place, quests } } };
}

/** Le même contenu, où ces étapes ont ces textes. */
function withFacts(from: Content, facts: Readonly<Record<string, string>>): Content {
  const place = placeOf(from);
  const quests = Object.fromEntries(
    Object.entries(place.quests).map(([id, line]) => {
      const chapters = line.chapters.map((c) => ({
        ...c,
        steps: c.steps.map((s) => {
          const doneText = facts[s.id];
          return doneText === undefined ? s : { ...s, doneText };
        }),
      }));
      return [id, { ...line, chapters }];
    }),
  );
  return { ...from, places: { ...from.places, [AUBRUNE]: { ...place, quests } } };
}

/** Le HUD du joueur 1, branché sur les lignes d'étape comme dans `interface/index.ts`. */
function hudOf(from: Content = content) {
  const page = installDom();
  const root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
  const sim = afterStory(content, []);
  const hud = createHud(root as unknown as HTMLElement, from, azertyLabel, undefined);
  const lot = createStoryLot();
  let now = 0;
  const lines = createStepLines(from, { lot, now: () => now, notebookKey: () => 'C' });
  return {
    hud,
    page,
    root,
    /** L'avis à l'écran tel quel, espaces insécables comprises. */
    raw: (): string => root.querySelector('.notice')?.textContent ?? '',
    sim,
    lines,
    now: () => now,
    /** La pause de Duo: des images sans que l'heure du HUD avance. */
    pause(frames: number): void {
      for (let i = 0; i < frames; i++)
        hud.frame({ now, world: sim.world, local: 1, prompt: null, menu: false, yaw: 0 });
    },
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
        const text = node === null || node.hidden ? '' : node.textContent.replaceAll('\u00a0', ' ');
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

const titleOf = (quest: string | undefined): string =>
  placeOf(content).quests[quest ?? '']?.title ?? '?';

/** Trois étapes de trois suites. */
const steps = allSteps
  .filter((s, i) => allSteps.findIndex((x) => x.quest === s.quest) === i)
  .slice(0, 3);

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
    const many = hudOf(withoutFacts(content));
    await many.ready();
    for (const step of allSteps.slice(0, 10)) many.lines.onEvent(step);
    many.run(3000, true);
    const seen = many.run(60_000);
    expect(seen.map((s) => s.text)).toEqual([
      expect.stringMatching(/^10 étapes franchies dans « /),
    ]);

    // Il nomme les suites, et ne promet rien que le carnet n'ait pas (CM04).
    const first = placeOf(content).quests[allSteps[0]?.quest ?? '']?.title ?? '?';
    expect(seen[0]?.text).toContain(first);
    expect(seen[0]?.text).not.toContain('tout est au carnet');

    const old = hudOf();
    await old.ready();
    for (const step of allSteps.slice(0, 2)) old.lines.onEvent(step);
    old.run(UI_TUNING.stepLine.staleMs + 1000, true);
    expect(old.run(60_000).map((s) => s.text)).toEqual([
      '2 étapes franchies par Ada. Basile a le bois du plancher. Paulin a ses pierres pour le gué.',
    ]);
  });

  it('les étapes franchies pendant une lecture se résument à la ligne suivante (CK04)', async () => {
    const h = hudOf(withoutFacts(content));
    await h.ready();
    const [first, ...rest] = allSteps.slice(0, 6);
    if (first === undefined) throw new Error('étapes');
    h.lines.onEvent(first);
    h.run(1000);
    for (const step of rest) h.lines.onEvent(step);
    expect(h.run(60_000).map((s) => s.text)).toEqual([
      expect.stringMatching(/^Étape franchie/),
      expect.stringMatching(/^5 étapes franchies dans « /),
    ]);
  });

  it('chaque étape a son texte: le résumé dit le dernier fait et le nombre des autres', async () => {
    for (const count of [5, 10]) {
      const h = hudOf();
      await h.ready();
      for (const step of allSteps.slice(0, count)) h.lines.onEvent(step);
      h.run(3000, true);
      const last = allSteps[count - 1];
      const fact = Object.values(placeOf(content).quests)
        .find((q) => q.id === last?.quest)
        ?.chapters.flatMap((c) => c.steps)
        .find((s) => s.id === last?.step)?.doneText;
      expect(h.run(60_000).map((s) => s.text)).toEqual([
        `${String(count)} étapes franchies par Ada, dont celle-ci. ${fact ?? '?'}`,
      ]);
    }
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
    const talks = ['la-minute-d-ecart', 'le-train-de-5h12'].flatMap((quest) =>
      allTalks(quest)
        .slice(0, 1)
        .map((t) => ({ ...t, quest })),
    );
    const [one, two] = talks;
    if (one === undefined || two === undefined) throw new Error('récits');
    for (const { dialogue } of talks)
      remember(contextOf(h.sim), `entendu.${AUBRUNE}.${dialogue}.j0`, 1, 0);
    for (const { step, quest } of talks)
      h.lines.onEvent({ type: 'quest_step_done', quest, step, by: 0 });
    h.run(5000, true);
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    const opened = (): string => {
      reader.open(h.sim.world, 1, one.quest);
      return reader.render(h.sim.world, 1, '').right?.[0]?.dataset.page ?? '';
    };
    expect(h.run(1000)[0]?.text).toContain('À lire au carnet');
    expect(opened()).toBe(`talk:${one.dialogue}`);
    // Les deux relus, carnet ouvert: la ligne en cours a servi, la suivante n'y renvoie plus.
    for (const { dialogue } of talks)
      remember(contextOf(h.sim), storyReadKey(AUBRUNE, dialogue, 1), true, 1);
    h.run(1000, true);
    const after = h.run(30_000);
    expect(after).toHaveLength(1);
    expect(after[0]?.text).toBe("Étape franchie par Ada. Firmin a gardé la lettre d'embauche.");
    expect(after[0]?.text).not.toContain('au carnet');
  });

  it('un récit n’est annoncé au carnet que lorsque sa ligne paraît (CL01)', async () => {
    const h = hudOf();
    await h.ready();
    const quest = 'la-minute-d-ecart';
    const [one, two] = allTalks(quest);
    if (one === undefined || two === undefined) throw new Error('récits');
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    const opened = (): string => {
      reader.open(h.sim.world, 1, quest);
      return reader.render(h.sim.world, 1, '').right?.[0]?.dataset.page ?? '';
    };
    const pass = ({ step, dialogue }: { step: string; dialogue: string }): void => {
      remember(contextOf(h.sim), `entendu.${AUBRUNE}.${dialogue}.j0`, 1, 0);
      h.lines.onEvent({ type: 'quest_step_done', quest, step, by: 0 });
    };
    // La seconde d'abord dans l'histoire: l'ordre du carnet ne peut pas donner raison par hasard.
    pass(two);
    expect(h.run(1000)).toHaveLength(1);
    // Même suite, pendant que la première ligne se lit: D ouvre toujours celle qui est à l'écran.
    pass(one);
    h.run(1000);
    expect(opened()).toBe(`talk:${two.dialogue}`);
    // Sa ligne paraît à son tour: D la suit.
    while (h.run(FRAME).length > 0);
    h.run(1000);
    expect(opened()).toBe(`talk:${one.dialogue}`);
  });

  it('un avis lu ne revient pas; coupé trop tôt, il revient jusqu’à être lu (CQ02, CR05, CS03)', () => {
    const talk = { villager: 'firmin', dialogue: 'firmin-quotidien', node: 'n1' };
    const cuts: [string, (h: ReturnType<typeof hudOf>) => void][] = [
      ['carnet', (h) => void h.run(2000, true)],
      [
        'conversation',
        (h) => {
          h.sim.world.players[1].talk = talk;
          h.run(2000);
          h.sim.world.players[1].talk = null;
        },
      ],
    ];
    for (const [name, cut] of cuts) {
      const h = hudOf();
      h.hud.queueNotice('info', 'Lu');
      h.run(3800);
      cut(h);
      expect(h.run(10_000), name).toEqual([]);
      h.hud.queueNotice('info', 'Coupé');
      h.run(500);
      cut(h);
      expect(
        h.run(500).map((s) => s.text),
        name,
      ).toEqual(['Coupé']);
      cut(h);
      // Vu 1 s sur 4: pas encore lu. Encore 1,2 s, et la moitié y est, en plusieurs fois.
      expect(
        h.run(1300).map((s) => s.text),
        name,
      ).toEqual(['Coupé']);
      cut(h);
      expect(h.run(10_000), name).toEqual([]);
    }
  });

  it('coupée plus de trente secondes, la ligne revient, et C y mène encore (CS01, CS02)', async () => {
    const quest = 'la-minute-d-ecart';
    const [talk] = allTalks(quest);
    if (talk === undefined) throw new Error('récit');
    type Bench = ReturnType<typeof hudOf>;
    const speech = { villager: 'firmin', dialogue: 'firmin-quotidien', node: 'n1' };
    const cases: [string, (h: Bench) => void][] = [
      ['boutique', (h) => void h.run(90_000, true)],
      [
        'conversation',
        (h) => {
          h.sim.world.players[1].talk = speech;
          h.run(90_000);
          h.sim.world.players[1].talk = null;
        },
      ],
      [
        'autre fenêtre',
        (h) => {
          h.page.focus(false);
          h.run(90_000);
          h.page.focus(true);
        },
      ],
      [
        'écran devant',
        (h) => {
          const front = document.createElement('div') as unknown as FakeElement;
          h.root.append(front);
          h.page.cover(front);
          h.run(90_000);
          h.page.cover(null);
        },
      ],
      [
        'pause',
        (h) => {
          h.pause(200);
        },
      ],
    ];
    for (const [name, away] of cases) {
      const h = hudOf();
      await h.ready();
      const reader = createStoryReader(
        { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
        content,
        () => undefined,
      );
      remember(contextOf(h.sim), `entendu.${AUBRUNE}.${talk.dialogue}.j0`, 1, 0);
      h.lines.onEvent({ type: 'quest_step_done', quest, step: talk.step, by: 0 });
      expect(h.run(1000), name).toHaveLength(1);
      away(h);
      expect(h.run(1000)[0]?.text, name).toContain('À lire au carnet (C)');
      expect(reader.takeAnnounced(h.sim.world, 1), name).toBe(quest);
    }
  });

  it('la ligne lue et partie, C y mène trente secondes, quoi que fasse le joueur (CR02, CT04)', async () => {
    const quest = 'la-minute-d-ecart';
    const [talk] = allTalks(quest);
    if (talk === undefined) throw new Error('récit');
    type Bench = ReturnType<typeof hudOf>;
    const speech = { villager: 'firmin', dialogue: 'firmin-quotidien', node: 'n1' };
    const cases: [string, (h: Bench) => void, string | null][] = [
      ['un peu', (h) => void h.run(15_000), quest],
      ['trop tard', (h) => void h.run(UI_TUNING.storyOpenMs), null],
      [
        'une longue conversation',
        (h) => {
          h.sim.world.players[1].talk = speech;
          h.run(60_000);
          h.sim.world.players[1].talk = null;
        },
        null,
      ],
      ['une longue boutique', (h) => void h.run(60_000, true), null],
      [
        'une pause',
        (h) => {
          h.pause(2000);
        },
        quest,
      ],
    ];
    for (const [name, then, expected] of cases) {
      const h = hudOf();
      await h.ready();
      const reader = createStoryReader(
        { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
        content,
        () => undefined,
      );
      remember(contextOf(h.sim), `entendu.${AUBRUNE}.${talk.dialogue}.j0`, 1, 0);
      h.lines.onEvent({ type: 'quest_step_done', quest, step: talk.step, by: 0 });
      while (h.run(FRAME).length > 0);
      then(h);
      expect(reader.takeAnnounced(h.sim.world, 1), name).toBe(expected);
    }
  });

  it('un avis long dure le temps de se lire, même si l’appelant ne le dit pas (CS05)', () => {
    const h = hudOf();
    const text =
      '« La fête des barrières fleuries » : deux avis différents. Parlez-en : l’un de vous peut changer le sien.';
    h.hud.queueNotice('info', text, 0, 'decision:a');
    const { baseMs, perCharMs } = UI_TUNING.stepLine;
    expect(h.run(20_000)[0]?.ms).toBeGreaterThanOrEqual(baseMs + text.length * perCharMs - FRAME);
  });

  it('la ligne qui a ouvert le carnet ne revient pas (CQ02)', async () => {
    const h = hudOf();
    await h.ready();
    const quest = 'la-minute-d-ecart';
    const [talk] = allTalks(quest);
    if (talk === undefined) throw new Error('récit');
    remember(contextOf(h.sim), `entendu.${AUBRUNE}.${talk.dialogue}.j0`, 1, 0);
    h.lines.onEvent({ type: 'quest_step_done', quest, step: talk.step, by: 0 });
    expect(h.run(1000)[0]?.text).toContain('À lire au carnet');
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    // C, refermé sans relire: l'annonce a servi, la marque de la suite prend le relais.
    expect(reader.takeAnnounced(h.sim.world, 1)).toBe(quest);
    h.run(1000, true);
    expect(h.run(20_000)).toEqual([]);
  });

  it('l’avis affiché garde les insécables, celles de la ligne comme celles du fait', async () => {
    const h = hudOf();
    await h.ready();
    const quest = 'la-minute-d-ecart';
    const step = 'article-7';
    const line = placeOf(content).quests[quest];
    const fact = line?.chapters.flatMap((c) => c.steps).find((s) => s.id === step)?.doneText ?? '?';
    expect(fact).toContain('\u00a0:');
    remember(contextOf(h.sim), `entendu.${AUBRUNE}.firmin-reglement.j0`, 1, 0);
    h.lines.onEvent({ type: 'quest_step_done', quest, step, by: 0 });
    h.run(1000);
    expect(h.raw()).toBe(
      `Étape franchie par Ada. ${fact} À\u00a0lire\u00a0au\u00a0carnet\u00a0(C).`,
    );
  });

  it('deux étapes d’une même suite: deux lignes, chacune son fait', async () => {
    const h = hudOf();
    await h.ready();
    const quest = 'la-minute-d-ecart';
    const line = placeOf(content).quests[quest];
    const steps = line?.chapters.flatMap((c) => c.steps) ?? [];
    const talks = allTalks(quest).slice(0, 2);
    for (const { step, dialogue } of talks) {
      remember(contextOf(h.sim), `entendu.${AUBRUNE}.${dialogue}.j0`, 1, 0);
      h.lines.onEvent({ type: 'quest_step_done', quest, step, by: 0 });
    }
    expect(h.run(30_000).map((s) => s.text)).toEqual(
      talks.map(({ step }) => {
        const fact = steps.find((s) => s.id === step)?.doneText ?? '?';
        return `Étape franchie par Ada. ${fact.replaceAll('\u00a0', ' ')} À lire au carnet (C).`;
      }),
    );
  });

  it('quatre étapes d’une même suite: une ligne, avec leur nombre; D ouvre celle du fait cité (CW02)', async () => {
    const h = hudOf();
    await h.ready();
    const quest = 'la-minute-d-ecart';
    const steps = placeOf(content).quests[quest]?.chapters.flatMap((c) => c.steps) ?? [];
    const talks = allTalks(quest).slice(0, 4);
    const fact = steps.find((s) => s.id === talks[3]?.step)?.doneText;
    for (const { step, dialogue } of talks) {
      remember(contextOf(h.sim), `entendu.${AUBRUNE}.${dialogue}.j0`, 1, 0);
      h.lines.onEvent({ type: 'quest_step_done', quest, step, by: 0 });
    }
    expect(h.run(30_000).map((s) => s.text)).toEqual([
      `4 étapes franchies, dont celle-ci. ${fact ?? '?'} À lire au carnet (C).`,
    ]);
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    reader.open(h.sim.world, 1, quest);
    expect(reader.render(h.sim.world, 1, '').right?.[0]?.dataset.page).toBe(
      `talk:${talks[3]?.dialogue ?? '?'}`,
    );
  });

  it('plus de trois suites: le résumé en nomme trois au plus, d’abord celles à relire (CM04, CP05)', async () => {
    const h = hudOf(withoutFacts(content));
    await h.ready();
    const quests = [...new Set(allSteps.map((s) => s.quest))].slice(0, 5);
    expect(quests).toHaveLength(5);
    const titleOf = (quest: string): string => placeOf(content).quests[quest]?.title ?? '?';
    for (const quest of quests) {
      const step = allSteps.find((s) => s.quest === quest);
      if (step !== undefined) h.lines.onEvent(step);
    }
    const [plain] = h.run(30_000);
    expect(plain?.text).toMatch(/^5 étapes franchies dans « .* » et d’autres\.$/);
    expect(plain?.text.length).toBeLessThanOrEqual(UI_TUNING.stepLine.maxChars);
    expect(quests.filter((q) => plain?.text.includes(titleOf(q))).length).toBeLessThanOrEqual(3);

    // Une conversation manquée dans la dernière: c'est elle, et elle seule, que la ligne nomme.
    const told = 'le-train-de-5h12';
    const [talk] = allTalks(told);
    if (talk === undefined) throw new Error('récit');
    remember(contextOf(h.sim), `entendu.${AUBRUNE}.${talk.dialogue}.j0`, 1, 0);
    for (const quest of quests.filter((q) => q !== told).slice(0, 4)) {
      const step = allSteps.find((s) => s.quest === quest);
      if (step !== undefined) h.lines.onEvent(step);
    }
    h.lines.onEvent({ type: 'quest_step_done', quest: told, step: talk.step, by: 0 });
    expect(h.run(30_000).map((s) => s.text)).toEqual([
      `5 étapes franchies. À lire au carnet (C) : « ${titleOf(told)} ».`,
    ]);
  });

  it('dons en rafale: une seule ligne, avec les quantités; la suivante recommence (CP06)', () => {
    const h = hudOf();
    for (const [item, n] of [
      ['Œuf', 2],
      ['Radis', 4],
      ['Œuf', 2],
      ['Bûche', 1],
      ['Pomme', 3],
      ['Pierre', 1],
    ] as const) {
      h.hud.gift('Alix', item, n);
      h.run(200, true);
    }
    expect(h.run(20_000).map((s) => s.text)).toEqual([
      'Alix te donne Bûche, Pomme × 3, Pierre, et 8 autres objets',
    ]);
    h.hud.gift('Alix', 'Pain', 1);
    h.run(1000);
    // Pendant qu'elle se lit: ce qui arrive a sa ligne, nommé, sans recompter ce qui est déjà lu.
    h.hud.gift('Alix', 'Pain', 2);
    h.hud.gift('Alix', 'Truite', 1);
    expect(h.run(20_000).map((s) => s.text)).toEqual([
      'Alix te donne Pain',
      'Alix te donne Pain × 2, Truite',
    ]);
  });

  it('un objet redonné passe en dernier, avec son compte entier', () => {
    const h = hudOf();
    for (const item of ['Radis', 'Bûche', 'Pomme', 'Pierre', 'Radis']) h.hud.gift('Alix', item, 1);
    expect(h.run(20_000).map((s) => s.text)).toEqual([
      'Alix te donne Pomme, Pierre, Radis × 2, et un autre objet',
    ]);
  });

  it('la ligne de dons tient sous le plafond avec les noms les plus longs (CS06)', () => {
    const names = Object.values(content.items)
      .map((i) => i.name)
      .sort((a, b) => b.length - a.length)
      .slice(0, 12);
    const h = hudOf();
    for (const name of names) h.hud.gift('A'.repeat(16), name, 24);
    const [line] = h.run(20_000);
    expect(line?.text.length).toBeLessThanOrEqual(UI_TUNING.stepLine.maxChars);
    // Le dernier reçu, au moins, est nommé.
    expect(line?.text).toContain(`${names.at(-1) ?? '?'} × 24`);
    expect(line?.text).toMatch(/, et \d+ autres objets$/);
  });

  it('deux étapes qui ont chacune un texte court: on lit les textes (CQ07)', () => {
    const step = (fact: string | null, quest: string): StepLine => ({
      text: '',
      extraMs: 0,
      quest,
      fact,
      written: fact !== null,
      stories: [],
    });
    const read = (...lines: StepLine[]): string =>
      stepsLine(lines, 'C')?.text.replaceAll('\u00a0', ' ') ?? '';
    expect(read(step('La douche est payée.', 'A'), step('Le four brûle bleu.', 'B'))).toBe(
      '2 étapes franchies. La douche est payée. Le four brûle bleu.',
    );
    // Une seule a son texte: on le lit, avec leur nombre, et la ligne dit que c'est l'une d'elles.
    expect(read(step('La douche est payée.', 'A'), step(null, 'B'))).toBe(
      '2 étapes franchies, dont celle-ci. La douche est payée.',
    );
    expect(
      read(step('La douche est payée.', 'A'), step('Le four brûle bleu.', 'B'), step(null, 'C')),
    ).toBe('3 étapes franchies, dont celle-ci. Le four brûle bleu.');
    expect(read(step(null, 'A'), step(null, 'B'))).toBe('2 étapes franchies dans « A », « B ».');
    const long = 'Une chose bien longue à dire est faite. '.repeat(3);
    expect(read(step(long, 'A'), step(long, 'A'))).toBe('2 étapes franchies dans « A ».');
  });

  it('un lot avec un récit manqué dit toujours quoi relire (CT03)', () => {
    const story = (quest: string): ToldStory => ({
      kind: 'talk',
      id: quest,
      place: AUBRUNE,
      quest,
      step: 's',
      title: 'X',
      heard: [true, false],
    });
    const step = (fact: string, quest: string, written: boolean, missed: boolean): StepLine => ({
      text: '',
      extraMs: 0,
      quest,
      fact,
      written,
      stories: missed ? [story(quest)] : [],
    });
    const read = (...lines: StepLine[]): string =>
      stepsLine(lines, 'C')?.text.replaceAll('\u00a0', ' ') ?? '';
    const paid = step('La douche est payée à Basile.', 'La salle d’eau', true, false);
    const one = step('Alix a parlé à Honorine Valade.', 'La minute', false, true);
    const two = step('Alix a parlé à Marthe Bousquet.', 'La robe et la cloche', false, true);
    // C ne mène pas à la suite de la douche: son fait ne se cite pas, la ligne nomme l'autre suite.
    expect(read(paid, one)).toBe('2 étapes franchies. À lire au carnet (C) : « La minute ».');
    expect(read(paid, one, two)).toBe(
      '3 étapes franchies. À lire au carnet (C) : « La minute », « La robe et la cloche ».',
    );
    // Chaque phrase a son récit: elles disent elles-mêmes quoi relire.
    expect(read(one, two)).toBe(
      '2 étapes : Alix a parlé à Honorine Valade. Alix a parlé à Marthe Bousquet. À lire au carnet (C).',
    );
  });

  it('la ligne groupée cite un fait de la suite que C ouvre, et ne le perd jamais (CU01, CU02)', async () => {
    // Deux conversations manquées de deux suites, aux vrais titres, au-delà du plafond.
    const h = hudOf();
    await h.ready();
    const place = placeOf(content);
    const factOf = (quest: string, step: string): string =>
      place.quests[quest]?.chapters.flatMap((c) => c.steps).find((s) => s.id === step)?.doneText ??
      '?';
    const pair = [
      { quest: 'la-minute-d-ecart', step: 'confidence' },
      { quest: 'la-robe-et-la-cloche', step: 'version' },
    ];
    for (const { quest, step } of pair) {
      const talk = allTalks(quest).find((t) => t.step === step);
      if (talk === undefined) throw new Error(step);
      remember(contextOf(h.sim), `entendu.${AUBRUNE}.${talk.dialogue}.j0`, 1, 0);
      h.lines.onEvent({ type: 'quest_step_done', quest, step, by: 0 });
    }
    h.run(UI_TUNING.stepLine.staleMs + 1000, true);
    const [seen] = h.run(1000);
    expect(seen?.text).toBe(
      `2 étapes, dont celle-ci. ${factOf('la-robe-et-la-cloche', 'version')} À lire au carnet (C).`,
    );
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    expect(reader.takeAnnounced(h.sim.world, 1)).toBe('la-robe-et-la-cloche');
    expect(reader.takeAnnounced(h.sim.world, 1)).toBe('la-minute-d-ecart');
  });

  it('toute paire d’étapes d’Aubrune: un fait de la suite ouverte se lit, sous le plafond (CU02)', () => {
    const sim = afterStory(content, []);
    for (const d of placeOf(content).dialogues)
      remember(contextOf(sim), heardKey(AUBRUNE, d, 0), 1, 0);
    const lines = Object.values(placeOf(content).quests)
      .flatMap((q) => q.chapters.flatMap((c) => c.steps.map((s) => ({ quest: q.id, step: s.id }))))
      .flatMap(
        (e) => stepLine(sim.world, content, 1, { type: 'quest_step_done', by: 0, ...e }) ?? [],
      );
    const told = lines.filter((l) => l.stories.length > 0);
    const bare = lines.filter((l) => l.stories.length === 0);
    expect(told.length).toBeGreaterThan(80);
    expect(bare.length).toBeGreaterThan(20);
    // Chaque étape qui donne un avis a son texte: sans lui, la ligne groupée perdrait le fait.
    expect(lines.filter((l) => !l.written).map((l) => `${l.quest}: ${l.text}`)).toEqual([]);
    for (const one of told)
      for (const two of [...told, ...bare]) {
        if (one === two) continue;
        for (const pair of [
          [one, two],
          [two, one],
        ]) {
          const line = stepsLine(pair, 'C');
          const text = line?.text ?? '';
          expect(text.length, text).toBeLessThanOrEqual(UI_TUNING.stepLine.maxChars);
          const cited = pair.filter((l) => l.fact !== null && text.includes(l.fact));
          expect(cited.length, text).toBeGreaterThan(0);
          const open = new Set(line?.stories.map((s) => s.quest));
          // La première suite est celle que C ouvre: seule, son fait est cité.
          if (cited.length === 1) expect(cited[0]?.quest).toBe(titleOf(line?.stories[0]?.quest));
          for (const c of cited) expect([...open].map(titleOf), text).toContain(c.quest);
          // Et la page ouverte est la sienne: jamais « À lire » après un fait sans conversation (CY03).
          if (cited.length === 1) expect(line?.stories[0], text).toEqual(cited[0]?.stories[0]);
          // Jamais deux fois deux-points: la tête qui en a un ne précède pas un fait qui en a (CX04).
          if (/^\d+ étapes(, dont)?\u00a0:/.test(text))
            for (const c of cited) expect(c.fact, text).not.toContain(':');
          // Un seul fait pour plusieurs étapes: la ligne dit que c'est l'une d'elles (CZ03).
          if (cited.length === 1) expect(text).toMatch(/^\d+ étapes.*, dont( celle-ci\.|\u00a0:) /);
        }
      }
    // Au milieu de neuf autres: le fait se lit encore, même le plus long.
    for (const one of told) {
      const text = stepsLine([...bare.slice(0, 9), one], 'C')?.text ?? '';
      expect(text.length, text).toBeLessThanOrEqual(UI_TUNING.stepLine.maxChars);
      expect(text).toContain(one.fact);
    }
  });

  it('C pressée tôt sur une ligne groupée: l’étape sans récit revient, l’autre non (CU03)', async () => {
    const h = hudOf();
    await h.ready();
    const quest = 'la-minute-d-ecart';
    const [talk] = allTalks(quest);
    const other = allSteps.find((s) => s.quest === 'la-guerre-de-la-soupe');
    if (talk === undefined || other === undefined) throw new Error('étapes');
    remember(contextOf(h.sim), `entendu.${AUBRUNE}.${talk.dialogue}.j0`, 1, 0);
    h.lines.onEvent({ type: 'quest_step_done', quest, step: talk.step, by: 0 });
    h.lines.onEvent(other);
    h.run(UI_TUNING.stepLine.staleMs + 1000, true);
    expect(h.run(500)[0]?.text).toContain('À lire au carnet');
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    expect(reader.takeAnnounced(h.sim.world, 1)).toBe(quest);
    h.run(3000, true);
    const back = h.run(30_000).map((s) => s.text);
    const steps = placeOf(content).quests[other.quest]?.chapters.flatMap((c) => c.steps) ?? [];
    const fact = steps.find((s) => s.id === other.step)?.doneText ?? '?';
    expect(back).toHaveLength(1);
    expect(back[0]).toContain(fact);
    expect(back[0]).not.toContain('au carnet');
    expect(back[0]).not.toContain('étapes');
  });

  /** Un groupe d'étapes en une ligne, et la touche du carnet; `missed`: J2 n'a pas entendu. */
  async function grouped(events: readonly { quest: string; step: string; missed: boolean }[]) {
    const h = hudOf();
    await h.ready();
    for (const { quest, step, missed } of events) {
      const talk = allTalks(quest).find((t) => t.step === step);
      if (missed && talk === undefined) throw new Error(step);
      if (missed) remember(contextOf(h.sim), `entendu.${AUBRUNE}.${talk?.dialogue ?? ''}.j0`, 1, 0);
      h.lines.onEvent({ type: 'quest_step_done', quest, step, by: 0 });
    }
    h.run(UI_TUNING.stepLine.staleMs + 1000, true);
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    const fact = (quest: string, step: string): string =>
      (
        placeOf(content)
          .quests[quest]?.chapters.flatMap((c) => c.steps)
          .find((s) => s.id === step)?.doneText ?? '?'
      ).replaceAll('\u00a0', ' ');
    return { h, reader, fact };
  }

  it('C pressée tard sur une ligne groupée: les étapes non citées reviennent aussi (CW01)', async () => {
    for (const before of [500, 6000]) {
      const { h, reader, fact } = await grouped([
        { quest: 'la-minute-d-ecart', step: 'confidence', missed: true },
        { quest: 'la-guerre-de-la-soupe', step: 'truite', missed: false },
        { quest: 'la-robe-et-la-cloche', step: 'version', missed: true },
      ]);
      const seen = h.run(before);
      expect(seen).toHaveLength(1);
      expect(seen[0]?.text).toBe(
        `3 étapes, dont celle-ci. ${fact('la-robe-et-la-cloche', 'version')} À lire au carnet (C).`,
      );
      expect(reader.takeAnnounced(h.sim.world, 1)).toBe('la-robe-et-la-cloche');
      h.run(3000, true);
      const back = h
        .run(40_000)
        .map((s) => s.text)
        .join(' ');
      expect(back, String(before)).toContain(fact('la-minute-d-ecart', 'confidence'));
      expect(back, String(before)).toContain(fact('la-guerre-de-la-soupe', 'truite'));
      expect(back, String(before)).not.toContain(fact('la-robe-et-la-cloche', 'version'));
    }
    // Lue jusqu'au bout sans C: elle a servi, rien ne revient.
    const { h } = await grouped([
      { quest: 'la-minute-d-ecart', step: 'confidence', missed: true },
      { quest: 'la-robe-et-la-cloche', step: 'version', missed: true },
    ]);
    expect(h.run(40_000)).toHaveLength(1);
  });

  it('une ligne qui revient avec un autre texte a sa pleine durée de lecture (CW03)', () => {
    const h = hudOf();
    let text = 'Un premier texte, assez long pour se lire sans se presser, en jouant.';
    h.hud.queueNotice('plume', () => text);
    const [whole] = h.run(20_000);
    h.hud.queueNotice('plume', () => text);
    h.run((whole?.ms ?? 0) * 0.4);
    h.run(1000, true);
    // Le même texte finit son temps; un autre recommence le sien.
    h.run((whole?.ms ?? 0) * 0.05);
    h.run(1000, true);
    text = 'Un second texte, tout aussi long que le premier, à lire en jouant aussi.';
    const [second] = h.run(20_000);
    expect(second?.text).toBe(text);
    expect(second?.ms).toBeGreaterThanOrEqual((whole?.ms ?? 0) - FRAME);
  });

  it('un récit qui n’apparaît qu’au retour de la ligne: son annonce garde un délai (CW05)', async () => {
    const h = hudOf();
    await h.ready();
    const quest = 'la-minute-d-ecart';
    const [talk] = allTalks(quest);
    if (talk === undefined) throw new Error('récit');
    h.lines.onEvent({ type: 'quest_step_done', quest, step: talk.step, by: 0 });
    expect(h.run(500)[0]?.text).not.toContain('au carnet');
    h.run(1000, true);
    // L'état qui dit qui a entendu arrive pendant que l'avis est coupé.
    remember(contextOf(h.sim), `entendu.${AUBRUNE}.${talk.dialogue}.j0`, 1, 0);
    expect(h.run(500)[0]?.text).toContain('À lire au carnet');
    h.run(20_000);
    const reader = createStoryReader(
      { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
      content,
      () => undefined,
    );
    h.run(UI_TUNING.storyOpenMs);
    expect(reader.takeAnnounced(h.sim.world, 1)).toBeNull();
  });

  it('formes de la ligne groupée, mot pour mot: le compte devant, puis le fait', () => {
    const story = (quest: string): ToldStory => ({
      kind: 'talk',
      id: quest,
      place: AUBRUNE,
      quest,
      step: 's',
      title: 'X',
      heard: [true, false],
    });
    const step = (fact: string, quest: string, missed: boolean, by: string | null): StepLine => ({
      text: '',
      extraMs: 0,
      quest,
      fact,
      written: true,
      by,
      stories: missed ? [story(quest)] : [],
    });
    const read = (...lines: StepLine[]): string =>
      stepsLine(lines, 'C')?.text.replaceAll('\u00a0', ' ') ?? '';
    const long = 'Une chose assez longue pour chasser toutes les autres, ici.';
    expect(long).toHaveLength(59);
    // Tous les faits, avec le prénom s'il est le même partout.
    expect(read(step('Un.', 'A', false, 'Alix'), step('Deux.', 'B', false, 'Alix'))).toBe(
      '2 étapes franchies par Alix. Un. Deux.',
    );
    for (const other of [null, 'Noa'])
      expect(read(step('Un.', 'A', false, 'Alix'), step('Deux.', 'B', false, other))).toBe(
        '2 étapes franchies. Un. Deux.',
      );
    expect(read(step('Un.', 'A', true, 'Alix'), step('Deux.', 'A', true, 'Alix'))).toBe(
      '2 étapes franchies par Alix. Un. Deux. À lire au carnet (C).',
    );
    // Un fait sans récit ne se cite pas: la suite à lire se nomme, puis cède, puis le prénom.
    const other = step(long, 'B', false, 'Alix');
    expect(read(other, step('Un fait court.', 'A', true, 'Alix'))).toBe(
      '2 étapes franchies par Alix, dont celle-ci. Un fait court. À lire au carnet (C) : « A ».',
    );
    const read1 = 'À lire au carnet (C).';
    const forms: readonly [string, string][] = [
      ['Un fait un peu long, disons.', '2 étapes franchies par Alix, dont celle-ci.'],
      ['Un fait de quarante signes, ou à peu près.', '2 étapes franchies, dont celle-ci.'],
      ['Un fait de cinquante signes, ni plus ni moins, là.', '2 étapes, dont celle-ci.'],
      [long, '2 étapes, dont :'],
      // Un deux-points par phrase: celui du fait suffit.
      ['Un fait de cinquante signes : ni plus ni moins, là.', '2 étapes, dont celle-ci.'],
    ];
    for (const [fact, head] of forms)
      expect(read(other, step(fact, 'Une suite', true, 'Alix'))).toBe(`${head} ${fact} ${read1}`);
    // Plusieurs faits: la tête courte cède aussi la place quand l'un d'eux a son deux-points.
    const [a, b] = ['Marthe a compté : trois cloches en tout.', 'Un second fait, tout bon.'];
    expect(read(step(b, 'A', true, null), step(a.replace(' :', ','), 'A', true, null))).toBe(
      `2 étapes : ${b} ${a.replace(' :', ',')} ${read1}`,
    );
    expect(read(step(b, 'A', true, null), step(a, 'A', true, null))).toBe(
      `2 étapes franchies, dont celle-ci. ${a} ${read1}`,
    );
  });

  it('une étape sans conversation ne prend pas la place de celle qu’on peut lire (CY03)', async () => {
    // Bob en boutique: Alix parle à Firmin, dégage la tranchée, puis atteint le wagon.
    const { h, reader, fact } = await grouped([
      { quest: 'la-minute-d-ecart', step: 'article-7', missed: true },
      { quest: 'la-minute-d-ecart', step: 'tranchee', missed: false },
      { quest: 'la-minute-d-ecart', step: 'wagon', missed: false },
    ]);
    expect(h.run(1000)[0]?.text).toBe(
      `3 étapes franchies, dont celle-ci. ${fact('la-minute-d-ecart', 'article-7')} À lire au carnet (C).`,
    );
    expect(reader.takeAnnounced(h.sim.world, 1)).toBe('la-minute-d-ecart');
    reader.open(h.sim.world, 1, 'la-minute-d-ecart');
    expect(reader.render(h.sim.world, 1, '').right?.[0]?.dataset.page).toBe(
      'talk:firmin-reglement',
    );
  });

  it('une conversation lue pendant la visite du carnet ne revient pas en avis (CY02)', async () => {
    for (const before of [500, 6000]) {
      const { h, reader, fact } = await grouped([
        { quest: 'la-minute-d-ecart', step: 'confidence', missed: true },
        { quest: 'la-guerre-de-la-soupe', step: 'truite', missed: false },
        { quest: 'la-robe-et-la-cloche', step: 'version', missed: true },
      ]);
      h.run(before);
      expect(reader.takeAnnounced(h.sim.world, 1)).toBe('la-robe-et-la-cloche');
      h.run(1000, true);
      // Carnet ouvert, il lit aussi l'autre conversation.
      remember(contextOf(h.sim), storyReadKey(AUBRUNE, 'honorine-confidence', 1), true, 1);
      h.run(3000, true);
      expect(
        h.run(40_000).map((s) => s.text),
        String(before),
      ).toEqual([`Étape franchie par Ada. ${fact('la-guerre-de-la-soupe', 'truite')}`]);
    }
  });

  it('ligne lue jusqu’au bout, puis C: les étapes non dites reviennent tant que C sert (CY05)', async () => {
    for (const [wait, back] of [
      [5000, true],
      [UI_TUNING.storyOpenMs + 1000, false],
    ] as const) {
      const { h, reader, fact } = await grouped([
        { quest: 'la-minute-d-ecart', step: 'confidence', missed: true },
        { quest: 'la-guerre-de-la-soupe', step: 'truite', missed: false },
        { quest: 'la-robe-et-la-cloche', step: 'version', missed: true },
      ]);
      const [whole] = h.run(12_000);
      expect(whole?.ms).toBeLessThan(12_000);
      expect(h.run(wait)).toEqual([]);
      expect(reader.takeAnnounced(h.sim.world, 1)).toBe(back ? 'la-robe-et-la-cloche' : null);
      h.run(3000, true);
      const seen = h.run(40_000).map((s) => s.text);
      expect(seen).toHaveLength(back ? 2 : 0);
      if (!back) continue;
      expect(seen[0]).toContain(fact('la-minute-d-ecart', 'confidence'));
      expect(seen[1]).toContain(fact('la-guerre-de-la-soupe', 'truite'));
    }
  });

  it('des étapes toutes faites à deux: la ligne groupée le dit, au rang du prénom (CZ07)', () => {
    const step = (fact: string, together: boolean): StepLine => ({
      text: '',
      extraMs: 0,
      quest: 'A',
      fact,
      written: true,
      by: null,
      together,
      stories: [],
    });
    const read = (...lines: StepLine[]): string =>
      stepsLine(lines, 'C')?.text.replaceAll('\u00a0', ' ') ?? '';
    expect(read(step('Un.', true), step('Deux.', true))).toBe(
      '2 étapes franchies à deux. Un. Deux.',
    );
    expect(read(step('Un.', true), step('Deux.', false))).toBe('2 étapes franchies. Un. Deux.');
    const long = `${'Un fait. '.repeat(6)}Fin.`;
    expect(long).toHaveLength(58);
    expect(read(step(long, true), step(long, true))).toBe(
      `2 étapes franchies à deux, dont celle-ci. ${long}`,
    );
    const longer = `${'Un fait. '.repeat(6)}Un autre.`;
    expect(longer).toHaveLength(63);
    expect(read(step(longer, true), step(longer, true))).toBe(
      `2 étapes franchies, dont celle-ci. ${longer}`,
    );
  });

  it('la zone d’annonce est là avant l’avis, reçoit son texte, puis se vide (CZ08)', () => {
    const h = hudOf();
    h.run(500);
    const zones = h.root.querySelectorAll('.avis-dit');
    expect(zones).toHaveLength(1);
    const [zone] = zones;
    if (zone === undefined) throw new Error('zone');
    expect(zone.getAttribute('role')).toBe('status');
    expect(zone.getAttribute('aria-live')).toBe('polite');
    // Le cadre visible se tait: sinon l'avis se dirait deux fois.
    const notice = h.root.querySelector('.notice');
    expect(notice?.getAttribute('aria-hidden')).toBe('true');
    expect(notice?.getAttribute('role')).toBeNull();
    const heard: string[] = [];
    const listen = (ms: number, menu = false): void => {
      for (let t = 0; t < ms; t += FRAME) {
        h.run(FRAME, menu);
        expect(zone.hidden).toBe(false);
        if (zone.textContent !== (heard.at(-1) ?? '')) heard.push(zone.textContent);
      }
    };
    h.hud.queueNotice('plume', 'Une');
    h.hud.queueNotice('plume', 'Deux');
    h.hud.notice(h.now(), 'sac', 'Poches pleines');
    listen(20_000);
    // Vidée entre deux: le même texte, redit plus tard, s'entend de nouveau.
    expect(heard).toEqual(['Poches pleines', '', 'Une', '', 'Deux', '']);
    h.hud.queueNotice('plume', 'Une');
    listen(1000);
    listen(1000, true);
    expect(heard.slice(-2)).toEqual(['Une', '']);
  });

  it('après C, un fait déjà lu ne revient pas; coupé trop tôt, il revient (DB01)', async () => {
    // Deux faits courts dans la même ligne, chacun avec sa conversation à lire.
    for (const [before, back] of [
      [500, 1],
      [6000, 0],
      [12_000, 0],
    ] as const) {
      const h = hudOf(
        withFacts(content, {
          confidence: 'Honorine a parlé.',
          version: 'Marthe a parlé.',
        }),
      );
      await h.ready();
      for (const [quest, step] of [
        ['la-minute-d-ecart', 'confidence'],
        ['la-robe-et-la-cloche', 'version'],
      ] as const) {
        const talk = allTalks(quest).find((t) => t.step === step);
        remember(contextOf(h.sim), `entendu.${AUBRUNE}.${talk?.dialogue ?? '?'}.j0`, 1, 0);
        h.lines.onEvent({ type: 'quest_step_done', quest, step, by: 0 });
      }
      h.run(UI_TUNING.stepLine.staleMs + 1000, true);
      const [seen] = h.run(before);
      expect(seen?.text).toBe(
        '2 étapes franchies par Ada. Honorine a parlé. Marthe a parlé. À lire au carnet (C).',
      );
      const reader = createStoryReader(
        { invalidate: () => undefined, goto: () => undefined, keyLabel: azertyLabel },
        content,
        () => undefined,
      );
      expect(reader.takeAnnounced(h.sim.world, 1)).not.toBeNull();
      h.run(3000, true);
      expect(h.run(40_000), String(before)).toHaveLength(back);
    }
  });

  it('les étapes qui reviennent après C se disent une à une, sans être recomptées (DB03)', async () => {
    const { h, reader, fact } = await grouped([
      { quest: 'la-robe-et-la-cloche', step: 'version', missed: true },
      ...allSteps.slice(0, 5).map(({ quest, step }) => ({ quest, step, missed: false })),
    ]);
    expect(h.run(6000)[0]?.text).toMatch(/^6 étapes/);
    expect(reader.takeAnnounced(h.sim.world, 1)).toBe('la-robe-et-la-cloche');
    // Une étape neuve arrive entre-temps: elle ne se compte pas avec elles.
    const fresh = allSteps[5];
    if (fresh === undefined) throw new Error('étape');
    h.lines.onEvent(fresh);
    h.run(3000, true);
    expect(h.run(120_000).map((s) => s.text)).toEqual(
      allSteps.slice(0, 6).map(({ quest, step }) => `Étape franchie par Ada. ${fact(quest, step)}`),
    );
  });

  it('l’avis attend que le titre d’une scène s’efface (DA08)', () => {
    const h = hudOf();
    const title = document.createElement('div') as unknown as FakeElement;
    title.className = 'scene-title';
    h.root.append(title);
    h.hud.queueNotice('plume', 'Une');
    expect(h.run(3500)).toEqual([]);
    title.hidden = true;
    expect(h.run(1000).map((s) => s.text)).toEqual(['Une']);
  });

  it('l’horloge n’est pas une zone d’annonce: elle parlerait toutes les deux secondes (DA07)', () => {
    const h = hudOf();
    h.run(500);
    const clock = h.root.querySelector('.hud-clock');
    expect(clock).not.toBeNull();
    // Un groupe: son étiquette est nommée, sans rien annoncer (DF05).
    expect(clock?.getAttribute('role')).toBe('group');
    expect(clock?.getAttribute('aria-live')).toBeNull();
  });

  it('la voix part avec l’image: rien tant que l’avis ne se voit pas (DC02)', () => {
    const cases: [string, (h: ReturnType<typeof hudOf>, on: boolean) => void][] = [
      ['fenêtre en arrière-plan', (_, on) => void Object.assign(document, { focused: !on })],
      [
        'écran devant',
        (h, on) => {
          const cover = document.createElement('div') as unknown as FakeElement;
          if (on) h.root.append(cover);
          Object.assign(document, { front: on ? cover : null });
        },
      ],
      [
        'menu Échap',
        (h, on) => {
          let layer = h.root.querySelector('.lpl-gmenu-layer');
          if (layer === null) {
            layer = document.createElement('div') as unknown as FakeElement;
            layer.className = 'lpl-gmenu-layer';
            h.root.append(layer);
          }
          layer.hidden = !on;
        },
      ],
    ];
    for (const [name, hide] of cases) {
      const h = hudOf();
      h.run(500);
      const said = (): string => h.root.querySelector('.avis-dit')?.textContent ?? '?';
      hide(h, true);
      h.hud.queueNotice('plume', 'Une');
      h.run(1500);
      expect(h.raw(), name).toBe('Une');
      expect(said(), name).toBe('');
      hide(h, false);
      h.run(500);
      expect(said(), name).toBe('Une');
      // Caché après avoir été dit: il ne se redit pas.
      hide(h, true);
      h.run(500);
      expect(said(), name).toBe('Une');
      hide(h, false);
    }
  });

  it('le même avis redit avant d’avoir disparu s’entend de nouveau (DC05)', () => {
    const h = hudOf();
    const heard: string[] = [];
    const listen = (ms: number): void => {
      for (let t = 0; t < ms; t += FRAME) {
        h.run(FRAME);
        const text = h.root.querySelector('.avis-dit')?.textContent ?? '?';
        if (text !== heard.at(-1)) heard.push(text);
      }
    };
    h.hud.notice(h.now(), 'sac', 'Poches pleines');
    listen(1000);
    h.hud.notice(h.now(), 'sac', 'Poches pleines');
    listen(1000);
    expect(heard).toEqual(['Poches pleines', '', 'Poches pleines']);
    // À l'œil, rien n'a clignoté.
    expect(h.raw()).toBe('Poches pleines');
  });

  it('une décision à deux ne se dit pas deux fois: le rappel la dit, l’avis se tait (DC04)', () => {
    const h = hudOf();
    h.sim.world.progress.quests['la-baronne'] = {
      chapter: 'la-touche',
      step: 'decision',
      done: false,
      passed: ['legende', 'heure', 'appat', 'goujons', 'affut'],
    };
    const said = (): string => h.root.querySelector('.avis-dit')?.textContent ?? '?';
    const text = 'Alix a dit son choix : à toi de dire le tien';
    remember(contextOf(h.sim), decisionKey('baronne', 0), 'relachee', 'duo');
    h.hud.notice(h.now(), 'info', text, 'decision:baronne');
    h.run(2000);
    expect(h.raw()).toContain('à toi de dire le tien');
    expect(said()).toBe('');
    // Une autre décision, que le rappel ne dit pas.
    h.hud.notice(h.now(), 'info', 'Autre suite', 'decision:pour-qui');
    h.run(2000);
    expect(said()).toBe('Autre suite');
    // Chez l'invité l'événement précède l'état: l'avis attend, puis dit seul que c'est décidé.
    h.hud.notice(h.now(), 'info', 'C’est décidé', 'decision:baronne');
    h.run(500);
    expect(said()).toBe('');
    remember(contextOf(h.sim), decisionKey('baronne'), 'relachee', 'duo');
    h.run(500);
    expect(said()).toBe('C’est décidé');
  });

  it('l’argent gagné ou dépensé se dit une fois, avec la bourse à jour (DF04)', () => {
    const h = hudOf();
    const heard: string[] = [];
    const listen = (ms: number): void => {
      for (let t = 0; t < ms; t += FRAME) {
        h.run(FRAME);
        const text = (h.root.querySelector('.bourse-dite')?.textContent ?? '?').replace(
          /\s/gu,
          ' ',
        );
        if (text !== heard.at(-1)) heard.push(text);
      }
    };
    const me = h.sim.world.players[1];
    me.money = 3850;
    listen(1000);
    expect(heard).toEqual(['']);
    h.hud.money(h.now(), '+3,00\u00a0€');
    listen(200);
    // Chez l'invité, le montant suit l'événement.
    me.money = 4150;
    listen(UI_TUNING.moneyFloatMs + 500);
    expect(heard).toEqual(['', '+3,00 €. Bourse : 41,50 €', '']);
    expect(h.root.querySelector('.bourse-dite')?.getAttribute('aria-live')).toBe('polite');
  });

  it('le coup d’œil se dit une fois en s’ouvrant (DF07)', () => {
    const h = hudOf();
    const heard: string[] = [];
    const listen = (ms: number): void => {
      for (let t = 0; t < ms; t += FRAME) {
        h.sim.world.players[0].body.x += 0.5;
        h.run(FRAME);
        const text = h.root.querySelector('.coup-d-oeil-dit')?.textContent ?? '?';
        if (text !== heard.at(-1)) heard.push(text);
      }
    };
    listen(500);
    for (let i = 0; i < 2; i++) {
      h.hud.glance(h.now());
      listen(UI_TUNING.glanceMs + 500);
    }
    // Deux ouvertures, deux annonces: l'autre qui marche ne la fait pas redire.
    expect(heard).toHaveLength(5);
    expect([heard[0], heard[2], heard[4]]).toEqual(['', '', '']);
    expect(heard[1]).toContain(h.sim.world.players[0].name);
    // Et de quel côté: l'œil le lit au bord de l'écran (DK04).
    expect(heard[1]).toMatch(/, à droite, à \d+ m\./u);
  });

  it('le jeton du coup d’œil se range sous le rappel, sans le couvrir (DJ01, DJ04)', () => {
    const h = hudOf();
    const banner = document.createElement('div') as unknown as FakeElement;
    banner.className = 'decision-rappel';
    h.root.append(banner);
    const token = h.root.querySelector('.glance-other');
    if (token === null) throw new Error('jeton');
    const box = (left: number, top: number, w: number, height: number): object => ({
      left,
      top,
      right: left + w,
      bottom: top + height,
      width: w,
      height,
    });
    Object.assign(banner, { getBoundingClientRect: () => box(400, 10, 400, 80) });
    const at = (): number => Number.parseFloat(String(token.style.top));
    Object.assign(token, { getBoundingClientRect: () => box(550, at() - 15, 100, 30) });
    // L'autre est au nord: son jeton se pose en haut, au milieu.
    const [me, other] = [h.sim.world.players[1].body, h.sim.world.players[0].body];
    Object.assign(other, { x: me.x, y: me.y - 60 });
    h.hud.glance(h.now());
    h.run(200);
    expect(at() - 15).toBeGreaterThanOrEqual(90);
    banner.hidden = true;
    h.run(200);
    expect(at() - 15).toBeLessThan(90);
  });

  it('l’objet pris en main se dit quand on change de case, et la barre nomme ses cases (DK07)', () => {
    const h = hudOf();
    const me = h.sim.world.players[1];
    me.toolbar[0] = { item: 'pain', count: 2 };
    me.toolbar[1] = null;
    me.selected = 0;
    const said = (): string => h.root.querySelector('.en-main-dit')?.textContent ?? '?';
    h.run(300);
    expect(said()).toBe('');
    me.selected = 1;
    h.run(FRAME);
    expect(said()).toBe('Case vide.');
    me.selected = 0;
    h.run(FRAME);
    expect(said()).toMatch(/^Pain, 2 sur/u);
    // Une bouchée ne le redit pas.
    me.toolbar[0] = { item: 'pain', count: 1 };
    h.run(FRAME);
    expect(said()).toMatch(/^Pain, 2 sur/u);
    expect(h.root.querySelector('.slot')?.getAttribute('role')).toBe('img');
  });

  it('un avis ordinaire attend aussi que le titre d’une scène s’efface, sans perdre son temps (DA08)', () => {
    const h = hudOf();
    const title = document.createElement('div') as unknown as FakeElement;
    title.className = 'scene-title';
    h.root.append(title);
    h.run(500);
    h.hud.notice(h.now(), 'sac', 'Poches pleines');
    expect(h.run(UI_TUNING.noticeMs * 2)).toEqual([]);
    title.hidden = true;
    const [shown, ...others] = h.run(UI_TUNING.noticeMs * 2);
    expect(others).toEqual([]);
    expect(shown?.text).toBe('Poches pleines');
    expect(shown?.ms).toBeGreaterThanOrEqual(UI_TUNING.noticeMs - 2 * FRAME);
  });

  it('la bulle d’action se dit une fois posée, touche, verbe et raison; pas à chaque cible frôlée (DC06)', () => {
    const h = hudOf();
    const zone = (): string =>
      (h.root.querySelector('.bulle-dite')?.textContent ?? '?').replaceAll('\u00a0', ' ');
    const aim = (verb: string, refusal: string | null = null) =>
      ({ kind: 'act', key: 'Espace', verb, refusal, x: 0, y: 0 }) as unknown as PromptModel;
    let now = h.now();
    const show = (prompt: PromptModel | null, ms: number): Set<string> => {
      const heard = new Set<string>();
      for (let t = 0; t < ms; t += FRAME) {
        now += FRAME;
        h.hud.frame({ now, world: h.sim.world, local: 1, prompt, menu: false, yaw: 0 });
        heard.add(zone());
      }
      return heard;
    };
    expect(h.root.querySelector('.bulle-dite')?.getAttribute('role')).toBe('status');
    expect(h.root.querySelector('.prompt')?.getAttribute('role')).toBeNull();
    // Frôlées en marchant: rien.
    expect([...show(aim('Parler'), 200), ...show(aim('Ouvrir'), 200)]).toEqual(['', '']);
    show(aim('Ouvrir'), 600);
    expect(zone()).toBe('Espace : Ouvrir');
    show(aim('Ouvrir', 'Il te faut une clé'), 600);
    // L'invite vient d'être dite: seule la raison se dit, puis rien ne se répète.
    expect(zone()).toBe('Il te faut une clé.');
    show(aim('Ouvrir'), 600);
    expect(zone()).toBe('Il te faut une clé.');
    show(null, 200);
    expect(zone()).toBe('');
    // Une cible neuve qui refuse: la raison d'abord, puis ce que ferait la touche, et à quoi.
    const chest = { ...aim('Ouvrir', 'Il te faut une clé'), target: 'Coffre' } as PromptModel;
    show(chest, 600);
    expect(zone()).toBe('Il te faut une clé. Espace : Ouvrir, Coffre');
    // Le même refus, deux fois: il s'entend deux fois.
    show(null, 200);
    const talk = { ...aim('Parler'), target: 'Colette' } as PromptModel;
    show(talk, 600);
    expect(zone()).toBe('Espace : Parler, Colette');
    for (let i = 0; i < 2; i++) {
      h.hud.refusal(now, 'Pas maintenant');
      expect([...show(talk, 700)]).toEqual(['', 'Pas maintenant.']);
    }
  });

  it('trop sale pour ce choix: l’avis dit où se laver, et se dit sans cible visée (CG02)', () => {
    const h = hudOf();
    h.hud.refusal(h.now(), refusalText('too-dirty'));
    h.run(600);
    expect(h.root.querySelector('.prompt')?.hidden).toBe(false);
    expect(h.root.querySelector('.bulle-dite')?.textContent).toBe(
      'Lave-toi d’abord, à la pompe ou chez toi.',
    );
  });

  it('la bulle d’action invisible se tait: mode déco, menu Échap (DC01)', () => {
    const h = hudOf();
    const bubble = h.root.querySelector('.prompt');
    const zone = (): string => h.root.querySelector('.bulle-dite')?.textContent ?? '?';
    const prompt = {
      kind: 'act',
      key: 'Espace',
      verb: 'Parler',
      refusal: null,
      x: 0,
      y: 0,
    } as const;
    let now = h.now();
    const run = (ms: number): void => {
      for (let t = 0; t < ms; t += FRAME) {
        now += FRAME;
        h.hud.frame({ now, world: h.sim.world, local: 1, prompt, menu: false, yaw: 0 });
      }
    };
    Object.assign(bubble ?? {}, { checkVisibility: () => false });
    run(1000);
    expect(zone()).toBe('');
    Object.assign(bubble ?? {}, { checkVisibility: () => true });
    const menu = document.createElement('div') as unknown as FakeElement;
    menu.className = 'lpl-gmenu-layer';
    h.root.append(menu);
    run(1000);
    expect(zone()).toBe('');
    menu.hidden = true;
    run(1000);
    expect(zone()).toBe('Espace\u00a0: Parler');
  });

  it('sous le menu Échap, le temps de l’avis s’arrête: il se dit et se lit après (DC02)', () => {
    for (const plain of [true, false]) {
      const h = hudOf();
      const menu = document.createElement('div') as unknown as FakeElement;
      menu.className = 'lpl-gmenu-layer';
      h.root.append(menu);
      if (plain) h.hud.notice(h.now(), 'sac', 'Poches pleines');
      else h.hud.queueNotice('sac', 'Poches pleines');
      h.run(60_000);
      expect(h.root.querySelector('.avis-dit')?.textContent).toBe('');
      menu.hidden = true;
      h.run(500);
      expect(h.root.querySelector('.avis-dit')?.textContent).toBe('Poches pleines');
      const [left] = h.run(20_000);
      expect(left?.ms, String(plain)).toBeGreaterThanOrEqual(UI_TUNING.noticeMs - 1000);
    }
  });

  it('la petite demande dit qui la fait (DC06)', () => {
    const h = hudOf();
    const { world } = h.sim;
    world.minutes = 600;
    const { facts, states } = REQUESTS;
    const pose = (fact: string, value: string | number): boolean =>
      remember(contextOf(h.sim), requestKey(AUBRUNE, fact), value, 'duo');
    pose(facts.day, world.common.day);
    pose(facts.state, states.open);
    // La première demande dont l'habitant est au bourg.
    const asked = (content.places[AUBRUNE]?.requests?.list ?? [])
      .map(({ id }) => (pose(facts.today, id) ? openRequest(content, world) : null))
      .find((open) => open !== null);
    if (asked === undefined) throw new Error('demande');
    pose(facts.today, asked.request.id);
    const body = world.places[AUBRUNE]?.villagers[asked.villager]?.body;
    if (body === undefined) throw new Error('habitant');
    Object.assign(world.players[1].body, { x: body.x, y: body.y });
    // Un HUD qui sait où est le monde à l'écran, contrairement à celui de `hudOf`.
    const root = document.createElement('div') as unknown as FakeElement;
    const hud = createHud(root as unknown as HTMLElement, content, azertyLabel, () => ({
      x: 10,
      y: 10,
    }));
    hud.frame({ now: 100, world, local: 1, prompt: null, menu: false, yaw: 0 });
    const name = placeOf(content).villagers.find((v) => v.id === asked.villager)?.name ?? '?';
    const object = content.items[asked.request.item]?.name ?? '?';
    expect(root.querySelector('.demande-dite')?.textContent.replaceAll('\u00a0', ' ')).toBe(
      `${name} demande : ${String(asked.request.count)} × ${object}`,
    );
  });

  it('un désaccord dépassé ne se lit pas: la décision prend sa place (CP01)', () => {
    for (const read of [true, false]) {
      const h = hudOf();
      h.hud.queueNotice('info', 'Deux avis', 0, 'decision:a');
      h.hud.queueNotice('info', 'Autre sujet', 0, 'decision:b');
      if (read) expect(h.run(1000).map((s) => s.text)).toEqual(['Deux avis']);
      h.hud.queueNotice('info', 'C’est décidé', 0, 'decision:a');
      const after = h.run(20_000).map((s) => s.text);
      expect(after).toEqual(['C’est décidé', 'Autre sujet']);
    }
  });

  it('le même avis deux fois pendant une conversation: une seule lecture (CP07)', () => {
    const h = hudOf();
    const talk = { villager: 'firmin', dialogue: 'firmin-quotidien', node: 'n1' };
    h.sim.world.players[1].talk = talk;
    h.hud.queueNotice('info', 'Même avis');
    h.run(500);
    h.hud.queueNotice('info', 'Même avis');
    h.run(500);
    h.sim.world.players[1].talk = null;
    // Une apparition: coupures comprises, le texte ne disparaît pas pour revenir.
    const shown = Array.from({ length: 200 }, () => h.run(FRAME)[0]?.text ?? '');
    expect(shown.filter((s, i) => s !== '' && shown[i - 1] !== s)).toEqual(['Même avis']);
    // De même s'il est à l'écran quand le second arrive.
    h.hud.queueNotice('info', 'Encore');
    h.run(1000);
    h.hud.queueNotice('info', 'Encore');
    const left = h.run(20_000);
    expect(left.map((s) => s.text)).toEqual(['Encore']);
    expect(left[0]?.ms).toBeLessThan(UI_TUNING.noticeMs);
  });

  it('pendant une scène l’avis se retire, puis revient; l’annonce ne remonte pas à la coupure (CP08)', () => {
    const h = hudOf();
    const scene = Object.values(placeOf(content).scenes).find((s) =>
      s.beats.some((b) => b.do === 'walk'),
    );
    if (scene === undefined || !h.sim.world.common.story) throw new Error('scène');
    const notice = h.root.querySelector('.notice');
    if (notice === null) throw new Error('avis');
    notice.offsetHeight = 90;
    const low = (): unknown =>
      (h.root.style.getPropertyValue as (name: string) => string)('--avis-bas');
    h.hud.queueNotice('info', 'Une');
    h.hud.queueNotice('info', 'Deux');
    h.run(1000);
    expect(low()).toBe('90px');
    h.sim.world.common.story.scene = {
      id: scene.id,
      place: AUBRUNE,
      beat: scene.beats.findIndex((b) => b.do === 'walk'),
      since: 0,
      roleA: 0,
      read: [false, false],
      parts: [false, false],
      camera: null,
      fade: 'clear',
    };
    expect(h.run(5000)).toEqual([]);
    h.sim.world.common.story.scene = null;
    const heights = new Set<unknown>();
    const seen: string[] = [];
    while (!seen.includes('Deux') && seen.length < 200) {
      seen.push(h.run(FRAME)[0]?.text ?? '');
      if (seen.includes('Une')) heights.add(low());
    }
    expect(seen).toContain('Une');
    expect(seen.at(-1)).toBe('Deux');
    expect([...heights]).toEqual(['90px']);
  });
});
