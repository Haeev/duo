// Les avis de scène, suite (relecture de la tranche 14): une fête perdue en dormant se dit (VM03), une
// fête pas encore ouverte au duo ne se perd pas (VM02), qui bloque une vraie scène l'apprend (VM04), le
// carnet montre la clôture en cours (QE04), et l'avis ne se coupe ni ne se cache (VN03, VN06).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as screens from '../src/interface/histoire/ecrans';
import { pausedText } from '../src/interface/histoire/manquee';
import { HISTOIRE_SETTINGS } from '../src/interface/histoire/reglages';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import { eventDayKey } from '../src/simulation/monde/calendrier';
import { skipToMorning } from '../src/simulation/noyau/horloge';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { storyOf } from '../src/simulation/quetes/faits';
import { journal } from '../src/simulation/quetes/lecture';
import { remember } from '../src/simulation/regles/memoire';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { installDom } from './aides-dom';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  moveTo,
  open,
  playThrough,
  quietAubrune,
  sceneNow,
  stationOnly,
} from './aides-scenes';

const content = stationOnly(aubruneContent());
const plain = (text: string | null): string => (text ?? '').replaceAll('\u00a0', ' ');
const FACTS = ['acte3.fini', 'soupe.fini', 'veillee.premiere'];
const VIGIL = 55;

let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});
afterEach(() => {
  page.body.replaceChildren();
});

function screen(world: () => Sim['world']) {
  const overlay = createSceneOverlay(
    {
      root: page.body as unknown as HTMLElement,
      content,
      keyLabel: () => 'Espace',
      keyTarget: window,
      busy: () => false,
    },
    { get: () => screens, load: () => undefined, lost: () => false },
  );
  const node = () => page.body.querySelector('.scene-missed');
  return {
    overlay,
    node,
    read: (now: number): string => {
      overlay.frame(world(), 1, now);
      const at = node();
      return at === null || at.hidden ? '' : plain(at.textContent);
    },
  };
}

/** Un jour, loin du quai, sans scène. */
function away(minutes: number, day: number, facts: readonly string[] = FACTS): Sim {
  const sim = quietAubrune(content, minutes, day, facts);
  both(sim, 'portail');
  Object.assign(storyOf(sim.world), { scene: null, queue: [] });
  return sim;
}

describe('la fête perdue ou pas encore ouverte (VM02, VM03)', () => {
  it('couchés à deux à 15 h, avant la fermeture: au réveil, ils lisent la fête manquée', () => {
    const sim = away(900, VIGIL);
    remember(contextOf(sim), eventDayKey(AUBRUNE, 'veillee-du-premier-train'), VIGIL, 'duo');
    const { read, overlay } = screen(() => sim.world);
    expect(read(0)).toBe('');
    // Ce que fait le jeu quand les deux dorment (`briques/dormir.ts`).
    skipToMorning(contextOf(sim));
    expect([sim.world.common.day, sim.world.minutes]).toEqual([VIGIL + 1, 360]);
    read(1000);
    expect(read(1000 + HISTOIRE_SETTINGS.feastWaitMs)).toMatch(
      /Veillée du premier train.*Ni vote, ni clôture.*l’an prochain, le 13 de l’hiver \(jour 111\)/,
    );
    read(60_000);
    expect(read(61_000), 'une fois').toBe('');
    overlay.dispose();
  });

  it('couchés après l’avoir vue: rien', () => {
    const sim = away(900, VIGIL);
    remember(contextOf(sim), eventDayKey(AUBRUNE, 'veillee-du-premier-train'), VIGIL, 'duo');
    const { read, overlay } = screen(() => sim.world);
    read(0);
    remember(contextOf(sim), `scenes.${AUBRUNE}.l-appel-du-registre`, VIGIL, 'duo');
    skipToMorning(contextOf(sim));
    read(1000);
    expect(read(5000)).toBe('');
    overlay.dispose();
  });

  it('l’histoire finit à 21 h un soir de fête: ils ne l’ont pas manquée', () => {
    const sim = away(1130, VIGIL, []);
    const { read, overlay } = screen(() => sim.world);
    read(0);
    sim.world.minutes = 1141;
    read(1000);
    remember(contextOf(sim), 'aubrune.acte3.fini', VIGIL, 'duo');
    remember(contextOf(sim), eventDayKey(AUBRUNE, 'veillee-du-premier-train'), VIGIL, 'duo');
    // Une scène a chargé les écrans: ils suivent la fête à chaque minute.
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    read(1500);
    storyOf(sim.world).scene = null;
    sim.world.minutes = 1260;
    read(2000);
    sim.world.minutes = 1261;
    read(6000);
    expect(read(12_000)).toBe('');
    overlay.dispose();
  });

  it('l’histoire finit pile dans la dernière heure, écrans déjà chargés: rien non plus', () => {
    const sim = away(1130, VIGIL, []);
    const { read, overlay } = screen(() => sim.world);
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    read(0);
    storyOf(sim.world).scene = null;
    sim.world.minutes = 1135;
    read(500);
    sim.world.minutes = 1141;
    remember(contextOf(sim), 'aubrune.acte3.fini', VIGIL, 'duo');
    read(1000);
    expect(read(5000)).toBe('');
    overlay.dispose();
  });
});

describe('qui tient la scène en cours le lit, dans un état que le jeu produit (VM04)', () => {
  function shelved(): Sim {
    const sim = quietAubrune(content, 311.8, 3);
    open(sim, 'aubrune.acte3.veillee');
    both(sim, 'pn-s');
    wait(sim, 1);
    playThrough(sim, 'l-autorail-creme', { until: 2 });
    both(sim, 'portail');
    const story = storyOf(sim.world);
    if (story.scene === null) throw new Error('pas de scène');
    Object.assign(story, { paused: [story.scene], scene: null });
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    sim.world.minutes = 450;
    return sim;
  }
  const said = (sim: Sim, me: 0 | 1): string =>
    plain(pausedText(content, sim.world, me, 'l-autorail-creme'));

  it('lui seul est à son poste des leviers: « quitte », puis sa consigne', () => {
    const sim = shelved();
    const signal = sceneNow(sim)?.roleA === 0 ? 1 : 0;
    moveTo(sim, signal, 'pg0');
    expect(said(sim, signal)).toMatch(/passée\. Quitte « Les leviers »\. (À la barrière|Au bout)/);
    moveTo(sim, signal, 'portail');
    expect(said(sim, signal)).not.toContain('uitte');
  });

  it('les deux y sont: chacun lit « quittez », et sa consigne', () => {
    const sim = shelved();
    const cabin = sceneNow(sim)?.roleA === 0 ? 0 : 1;
    const signal = cabin === 0 ? 1 : 0;
    moveTo(sim, cabin, 'poste-cabine-leviers');
    moveTo(sim, signal, 'pg0');
    for (const me of [0, 1] as const)
      expect(said(sim, me)).toMatch(/passée\. Quittez « Les leviers »\. (À la barrière|Au bout)/);
    // Un seul s'en va: l'autre la tient encore.
    moveTo(sim, cabin, 'portail');
    expect(said(sim, cabin)).toContain(`${sim.world.players[signal].name} doit quitter`);
    expect(said(sim, signal)).toContain('Quitte « Les leviers ».');
  });
});

describe('le carnet pendant la fête (QE04)', () => {
  it.each(['en cours', 'rangée'])('pommes non livrées, clôture %s: les deux se lisent', (how) => {
    const quest = 'la-veillee-d-hiver';
    const sim = away(1200, VIGIL);
    const line = content.places[AUBRUNE]?.quests[quest];
    sim.world.progress.quests[quest] = {
      chapter: line?.chapters[0]?.id ?? '',
      step: 'pommes',
      done: false,
      passed: ['ouverture', 'devise'],
    };
    remember(contextOf(sim), eventDayKey(AUBRUNE, 'veillee-du-premier-train'), VIGIL, 'duo');
    remember(contextOf(sim), `scenes.${AUBRUNE}.l-appel-du-registre`, VIGIL, 'duo');
    const steps = (): string[] =>
      journal(sim.world, content, 0)
        .find((e) => e.quest === quest)
        ?.steps.map((s) => s.id) ?? [];
    expect(steps(), 'pas lancée').toEqual(['pommes']);
    queueScene(contextOf(sim), 'la-lanterne-et-la-cloche', 0, HOOKS);
    const story = storyOf(sim.world);
    expect(story.scene?.id).toBe('la-lanterne-et-la-cloche');
    if (how === 'rangée') Object.assign(story, { paused: [story.scene], scene: null });
    expect(steps()).toEqual(['pommes', 'lanterne']);
  });
});

describe('l’avis à l’écran (VN03, VN06)', () => {
  it('attend que le titre de la scène s’efface', () => {
    const sim = away(1130, VIGIL);
    remember(contextOf(sim), eventDayKey(AUBRUNE, 'veillee-du-premier-train'), VIGIL, 'duo');
    const { read, overlay } = screen(() => sim.world);
    const title = document.createElement('div');
    title.className = 'scene-title';
    page.body.append(title as never);
    read(0);
    sim.world.minutes = 1141;
    read(1000);
    expect(read(5000)).toBe('');
    title.hidden = true;
    expect(read(5100)).toMatch(/Veillée du premier train/);
    overlay.dispose();
  });

  it('ni un titre, ni une date, ni une heure ne se coupent en bout de ligne', () => {
    const sim = away(640, VIGIL);
    const { node, overlay } = screen(() => sim.world);
    overlay.onEvent(
      { type: 'scene_ended', scene: 'la-lanterne-et-la-cloche', completed: false, missed: 'late' },
      1,
      0,
    );
    overlay.frame(sim.world, 1, 10);
    overlay.frame(sim.world, 1, 20);
    const kept = [...(node()?.querySelectorAll('.tenu') ?? [])].map((n) => plain(n.textContent));
    expect(kept).toEqual([
      '« La lanterne et la cloche »',
      'l’an prochain',
      'le 13 de l’hiver',
      '(jour 111)',
      'à 10 h',
    ]);
    overlay.dispose();
  });
});
