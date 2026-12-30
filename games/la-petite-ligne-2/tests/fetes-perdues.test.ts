// Ce que le duo perd d'une fête lui est dit, avant et après (relecture de la tranche 15: EL01 à EL03,
// EL05 à EL08, EM01, EM02): au coucher, au réveil, à l'heure passée; une seule fois, pareil aux deux.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as screens from '../src/interface/histoire/ecrans';
import { pausedText } from '../src/interface/histoire/manquee';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import { settle } from '../src/simulation/briques/postures';
import { noteLying } from '../src/simulation/briques/reveil';
import { sleepThroughNight } from '../src/simulation/briques/dormir';
import { eventDayKey } from '../src/simulation/monde/calendrier';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { storyOf } from '../src/simulation/quetes/faits';
import { glanceTarget } from '../src/simulation/quetes/lecture';
import { STORY } from '../src/simulation/quetes/reglages';
import { hourText } from '../src/simulation/quetes/retour';
import { remember } from '../src/simulation/regles/memoire';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { clockStands, sceneHolds } from '../src/simulation/scenes/tenue';
import { installDom } from './aides-dom';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  moveTo,
  obstaclesOnly,
  playThrough,
  quietAubrune,
  sceneNow,
  stationOnly,
  stepHeld,
} from './aides-scenes';

const whole = aubruneContent();
const content = stationOnly(whole);
const plain = (text: string | null | undefined): string => (text ?? '').replaceAll('\u00a0', ' ');
const FACTS = ['acte3.fini', 'soupe.fini', 'veillee.premiere'];
const VIGIL = 55;
const OPENING = 'l-appel-du-registre';
const CLOSING = 'la-lanterne-et-la-cloche';

let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});
afterEach(() => {
  page.body.replaceChildren();
});

/** Un écran de joueur: ce qu'il a lu, dans l'ordre. */
function screen(world: () => Sim['world'], me: 0 | 1 = 1, using = content) {
  const root = document.createElement('div');
  page.body.append(root as never);
  const overlay = createSceneOverlay(
    {
      root,
      content: using,
      keyLabel: () => 'Espace',
      keyTarget: window,
      busy: () => false,
    },
    { get: () => screens, load: () => undefined, lost: () => false },
  );
  const seen: string[] = [];
  let now = 0;
  const run = (ms: number, events: readonly GameEvent[] = []): void => {
    for (const e of events) overlay.onEvent(e, me, now);
    for (let t = 0; t < ms; t += 100) {
      now += 100;
      overlay.frame(world(), me, now);
      const node = root.querySelector<HTMLElement>('.scene-missed');
      const text = node === null || node.hidden ? '' : plain(node.textContent);
      if (text !== '' && seen.at(-1) !== text) seen.push(text);
    }
  };
  return { overlay, seen, run };
}

/** Le jour de la veillée, loin du quai, à cette heure; l'ouverture déjà vue, ou non. */
function vigil(minutes: number, opened: boolean, using = content): Sim {
  const sim = quietAubrune(using, minutes, VIGIL, FACTS);
  both(sim, 'portail');
  Object.assign(storyOf(sim.world), { scene: null, queue: [] });
  remember(contextOf(sim), eventDayKey(AUBRUNE, 'veillee-du-premier-train'), VIGIL, 'duo');
  if (opened) remember(contextOf(sim), `scenes.${AUBRUNE}.${OPENING}`, VIGIL, 'duo');
  return sim;
}

/** Couche ce joueur dans le lit double du garde, comme la brique le fait. */
function lie(sim: Sim, player: 0 | 1): void {
  const bed = whole.places[AUBRUNE]?.map.objects.find(
    (o) =>
      whole.props[o.type]?.bricks.some((b) => b.brick === 'sleep') === true &&
      o.type === 'lit-double',
  );
  const def = bed === undefined ? undefined : whole.props[bed.type];
  const objects = sim.world.places[AUBRUNE]?.objects;
  if (bed === undefined || def === undefined || objects === undefined) throw new Error('lit');
  const states = (objects[bed.id] ??= {});
  states.sleep ??= [null, null];
  const target = { ...bed, states, params: { brick: 'sleep', wakeAt: 100 } } as never;
  settle(contextOf(sim), player, target, def, states.sleep, player);
  noteLying(contextOf(sim), player);
}

describe('au coucher, ce que dormir ferait manquer (EL02)', () => {
  it.each([
    ['ouverture pas vue', 930, false, 'L’ouverture se joue avant 19 h.'],
    ['ouverture vue, clôture à venir', 930, true, 'La clôture commence à 19 h.'],
    ['ouverture vue, clôture ouverte', 1200, true, 'La clôture se joue avant 22 h.'],
  ])(
    '%s: les deux le lisent avec l’heure, et la nuit attend la lecture',
    (_, minutes, opened, said) => {
      const sim = vigil(minutes, opened, whole);
      const [host, guest] = [screen(() => sim.world, 0, whole), screen(() => sim.world, 1, whole)];
      host.run(500);
      guest.run(500);
      lie(sim, 0);
      host.run(500);
      guest.run(500);
      for (const { seen } of [host, guest]) {
        expect(seen).toHaveLength(1);
        expect(seen[0]).toMatch(/^Veillée du premier train : ce n’est pas fini\./);
        expect(seen[0]).toContain(said);
      }
      lie(sim, 1);
      sleepThroughNight(contextOf(sim));
      expect(sim.world.common.day, 'le temps de lire').toBe(VIGIL);
      // Rien ne l'interdit: passé ce temps, la nuit vient.
      sim.world.tick += STORY.feastReadSeconds * 30 + 1;
      sleepThroughNight(contextOf(sim));
      expect(sim.world.common.day).toBe(VIGIL + 1);
    },
  );

  it('rien à perdre: ni avis, ni attente', () => {
    const plainDay = quietAubrune(whole, 1320, 50, FACTS);
    const done = vigil(1200, true, whole);
    remember(contextOf(done), `scenes.${AUBRUNE}.${CLOSING}`, VIGIL, 'duo');
    for (const sim of [plainDay, done]) {
      Object.assign(storyOf(sim.world), { scene: null, queue: [] });
      const { seen, run } = screen(() => sim.world, 1, whole);
      run(300);
      const { day } = sim.world.common;
      lie(sim, 0);
      run(300);
      expect(seen).toEqual([]);
      lie(sim, 1);
      sleepThroughNight(contextOf(sim));
      expect(sim.world.common.day).toBe(day + 1);
    }
  });
});

describe('après, ce qui est perdu (EL02, EL06, EM01)', () => {
  it.each([
    [
      'ouverture',
      false,
      /^Hier, Veillée du premier train : vous avez dormi sans voir l’ouverture\. Ni vote/,
    ],
    [
      'clôture',
      true,
      /^Hier, Veillée du premier train : vous avez dormi sans voir la clôture\. Pas de récompense cette fois/,
    ],
  ])('au réveil, %s: « Hier », pourquoi, et l’an prochain', (_, opened, said) => {
    const sim = vigil(930, opened);
    const { seen, run } = screen(() => sim.world);
    run(300);
    Object.assign(sim.world, { minutes: 360 });
    sim.world.common.day += 1;
    run(20_000);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(said);
    expect(seen[0]).toContain('rendez-vous l’an prochain, le 13 de l’hiver (jour 111), à 10 h');
  });

  it('la clôture passe à 22 h sans eux: son avis, une fois', () => {
    const sim = vigil(1318, true);
    const { seen, run } = screen(() => sim.world);
    run(300);
    sim.world.minutes = 1321;
    run(20_000);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(
      /l’heure de la clôture est passée\. Pas de récompense cette fois : rendez-vous/,
    );
  });

  it('la clôture vue: rien', () => {
    const sim = vigil(1318, true);
    const { seen, run } = screen(() => sim.world);
    run(300);
    remember(contextOf(sim), `scenes.${AUBRUNE}.${CLOSING}`, VIGIL, 'duo');
    sim.world.minutes = 1321;
    run(20_000);
    expect(seen).toEqual([]);
  });
});

describe('rangée, puis la nuit dormie (EL01, EL03, EM02)', () => {
  /** L'ouverture rangée derrière les leviers, à 15 h 30; puis la nuit. */
  function shelved(): Sim {
    const sim = vigil(930, false);
    queueScene(contextOf(sim), OPENING, 0, HOOKS);
    const story = storyOf(sim.world);
    const run = story.scene;
    if (run === null) throw new Error('pas de scène');
    run.beat = 5;
    Object.assign(story, { paused: [run], scene: null });
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    return sim;
  }

  it.each(['vue commencer', 'partie rouverte'])('%s: un seul avis, le même aux deux', (how) => {
    const sim = shelved();
    const screens2 = [screen(() => sim.world, 0), screen(() => sim.world, 1)];
    if (how === 'vue commencer') for (const s of screens2) s.run(300);
    else for (const s of screens2) s.run(100);
    Object.assign(sim.world, { minutes: 360 });
    sim.world.common.day += 1;
    // Le réveil se voit avant que l'hôte ne contrôle ses scènes: pas d'heure de la veille.
    for (const s of screens2) s.run(200);
    const ended: GameEvent[] = [];
    for (let i = 0; i < 60; i++) {
      stepHeld(sim, []);
      ended.push(...sim.events.filter((e) => e.type === 'scene_ended'));
    }
    expect(ended).toMatchObject([{ scene: OPENING, missed: 'away' }]);
    for (const s of screens2) s.run(30_000, ended);
    const [host, guest] = screens2.map((s) => s.seen);
    expect(host).toHaveLength(1);
    expect(host?.[0]).toMatch(
      /^Hier, « L'appel du registre » : vous avez dormi avant la fin\. Ni vote/,
    );
    expect(guest).toEqual(host);
  });

  it('au réveil, plus de dernier appel « avant 21 h » pour une scène de la veille', () => {
    const sim = shelved();
    sim.world.minutes = 1150;
    expect(plain(pausedText(content, sim.world, 0, OPENING))).toContain('avant 21 h');
    Object.assign(sim.world, { minutes: 360 });
    sim.world.common.day += 1;
    expect(pausedText(content, sim.world, 0, OPENING)).toBeNull();
  });
});

describe('les mots de l’heure (EL05, EL07)', () => {
  it('minuit se dit « minuit »', () => {
    expect([0, 1440, 5, 720].map((m) => plain(hourText(m)))).toEqual([
      'minuit',
      'minuit',
      '0 h 05',
      '12 h',
    ]);
  });

  it('le coup d’œil ne donne plus l’heure limite passée, comme le carnet', () => {
    const quest = 'la-veillee-d-hiver';
    const sim = vigil(1100, false);
    const line = content.places[AUBRUNE]?.quests[quest];
    sim.world.progress.quests[quest] = {
      chapter: line?.chapters[0]?.id ?? '',
      step: 'ouverture',
      done: false,
      passed: [],
    };
    const story = storyOf(sim.world);
    story.tracked = [quest, quest];
    queueScene(contextOf(sim), OPENING, 0, HOOKS);
    const said = (): string => plain(glanceTarget(sim.world, content, 0)?.objective);
    expect(said()).toContain('avant 19 h');
    sim.world.minutes = 1141;
    expect(said()).toMatch(/« L'appel du registre » : l’heure est passée/);
    expect(said()).not.toContain('avant 19');
  });
});

describe('rater exprès ne fige pas l’heure sans fin (EL08)', () => {
  const still = (sim: Sim): boolean[] => [sceneHolds(contextOf(sim)), clockStands(contextOf(sim))];

  /** Au geste ensemble du final, un seul essaie, toutes les 80 s, sans que l'autre réponde. */
  function trying(): Sim {
    const sim = quietAubrune(obstaclesOnly(content), 700, 3);
    queueScene(contextOf(sim), 'la-draisine', 0, HOOKS);
    both(sim, 'n2');
    playThrough(sim, 'la-draisine', { until: 4 });
    both(sim, 'n2');
    return sim;
  }

  it('des essais toutes les 80 s: figé jusqu’à cinq minutes, puis l’heure repart', () => {
    expect(SCENE_WAITING.struggleSeconds).toBe(300);
    const sim = trying();
    for (let s = 0; s < 360; s += 80) {
      for (let i = 0; i < 6; i++) stepHeld(sim, [0]);
      expect(still(sim), `${String(s)} s`).toEqual(s < 300 ? [true, true] : [false, false]);
      wait(sim, 79.8);
    }
  });

  it('à leur poste devant un choix, ils gardent tout leur temps', () => {
    const sim = quietAubrune(stationOnly(whole, 'po'), 700, 3);
    both(sim, 'po');
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    playThrough(sim, 'les-leviers', { until: 4 });
    moveTo(sim, 0, 'poste-cabine-leviers');
    moveTo(sim, 1, 'pg0');
    wait(sim, SCENE_WAITING.struggleSeconds + 30);
    expect(sceneNow(sim)?.id).toBe('les-leviers');
    expect(still(sim)).toEqual([true, true]);
  });
});
