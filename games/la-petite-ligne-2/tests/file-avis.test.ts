// CJ02 et CJ03 (revue du lot C): les avis « Étape franchie » se lisent un par un, après l'avis en
// cours, et leur temps ne court pas sous un menu.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStepLines, createStoryLot } from '../src/interface/carnet/recits-a-la-demande';
import { createHud } from '../src/interface/hud';
import { azertyLabel } from '../src/interface/index';
import { UI_TUNING } from '../src/interface/reglages';
import { installDom, type FakeElement } from './aides-dom';
import { afterStory, aubruneContent, placeOf } from './aides-fetes';

const content = aubruneContent();
const FRAME = 100;

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Le HUD du joueur 1, branché sur les lignes d'étape comme `interface/index.ts` doit l'être. */
function hudOf() {
  const page = installDom();
  const root = document.createElement('div') as unknown as FakeElement;
  page.body.append(root);
  const sim = afterStory(content, []);
  const hud = createHud(root as unknown as HTMLElement, content, azertyLabel, undefined);
  const lot = createStoryLot();
  const lines = createStepLines(content, lot);
  let now = 0;
  return {
    hud,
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

const steps = Object.values(placeOf(content).quests)
  .flatMap((q) => q.chapters.flatMap((c) => c.steps.map((s) => ({ quest: q.id, s }))))
  .filter(({ s }) => !s.together && s.done.every((c) => c.type === 'deliver'))
  .slice(0, 3)
  .map(({ quest, s }) => ({ type: 'quest_step_done', quest, step: s.id, by: 0 }) as const);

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
});
