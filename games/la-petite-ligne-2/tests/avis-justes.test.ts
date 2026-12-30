// Des avis de scène qui disent vrai (relecture de la tranche 13): lus une fois, même quand le jour
// change (AO03) ou qu'un écran les cache (QE08); un rendez-vous où la scène a lieu (QE03); un carnet
// qui suit la fête du matin à la clôture (QE04, QE05, QE06); qui bloque l'apprend (AO02, AP04); la
// bonne année (QE01); le temps de revenir (AQ05); une ouverture jamais lancée (QE02).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { agendaLines, createAgendaHud } from '../src/interface/annonce';
import * as screens from '../src/interface/histoire/ecrans';
import { missedText, pausedText } from '../src/interface/histoire/manquee';
import { HISTOIRE_SETTINGS } from '../src/interface/histoire/reglages';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import { eventDayKey } from '../src/simulation/monde/calendrier';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { storyOf } from '../src/simulation/quetes/faits';
import { feastMissed, journal } from '../src/simulation/quetes/lecture';
import { remember } from '../src/simulation/regles/memoire';
import { walkBack } from '../src/simulation/scenes/attente';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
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
  stepHeld,
} from './aides-scenes';

const content = stationOnly(aubruneContent());
const plain = (text: string | null): string => (text ?? '').replaceAll('\u00a0', ' ');

/** Le final rangé au portail derrière les leviers, à cette minute. */
function shelved(minutes: number): Sim {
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
  expect(sceneNow(sim)?.id).toBe('les-leviers');
  sim.world.minutes = minutes;
  return sim;
}

describe('un dernier appel se lit une fois (AO03, QE08)', () => {
  let page: ReturnType<typeof installDom>;
  beforeEach(() => {
    page = installDom();
  });
  afterEach(() => {
    page.body.replaceChildren();
  });
  const cards = (busy = () => false) =>
    createSceneOverlay(
      {
        root: page.body as unknown as HTMLElement,
        content,
        keyLabel: () => 'Espace',
        keyTarget: window,
        busy,
      },
      { get: () => screens, load: () => undefined, lost: () => false },
    );
  const shownNow = (): string | null => {
    const node = page.body.querySelector('.scene-missed');
    return node === null || node.hidden ? null : node.textContent;
  };

  it.each([0, 1] as const)('joueur %i: l’aube passe pendant l’appel, il ne se relit pas', (me) => {
    const sim = shelved(356);
    const overlay = cards();
    overlay.frame(sim.world, me, 0);
    expect(shownNow()).toMatch(/L'autorail crème/);
    // 6 h 01: le jour de jeu a changé, l'appel court toujours.
    sim.world.minutes = 361;
    sim.world.common.day += 1;
    expect(pausedText(content, sim.world, me, 'l-autorail-creme')).not.toBeNull();
    overlay.frame(sim.world, me, 60_000);
    overlay.frame(sim.world, me, 60_100);
    expect(shownNow(), 'déjà lu').toBeNull();
    // Le lendemain, c'est un autre train: il se redit.
    sim.world.minutes = 356;
    overlay.frame(sim.world, me, 120_000);
    expect(shownNow()).toMatch(/L'autorail crème/);
    overlay.dispose();
  });

  it('caché par un écran jusqu’à ce que l’appel cesse, il n’est pas compté lu', () => {
    const sim = shelved(356);
    let screen = true;
    const overlay = cards(() => screen);
    overlay.frame(sim.world, 1, 0);
    expect(shownNow(), 'l’écran le cache').toBeNull();
    // L'appel cesse avant que l'écran se ferme: rien à lire.
    const story = storyOf(sim.world);
    const { paused } = story;
    delete story.paused;
    screen = false;
    overlay.frame(sim.world, 1, 1000);
    expect(shownNow()).toBeNull();
    if (paused !== undefined) story.paused = paused;
    overlay.frame(sim.world, 1, 2000);
    expect(shownNow(), 'jamais affiché: il se lit').toMatch(/L'autorail crème/);
    overlay.dispose();
  });
});

describe('celui qui bloque la reprise l’apprend, même sa part faite (AO02, AP04)', () => {
  /** Le guet rangé derrière les leviers, bien après son heure: sa part se garde (pas de geste ensemble). */
  function watch(): Sim {
    const sim = quietAubrune(content, 1400, 3);
    open(sim, 'aubrune.fantome.second-guet');
    both(sim, 'guet-moulin');
    wait(sim, 0.5);
    playThrough(sim, 'la-main-dans-la-pate', { until: 2 });
    const story = storyOf(sim.world);
    const run = story.scene;
    if (run === null) throw new Error('pas de scène');
    // Ensemble à la cachette, l'attente s'est finie d'elle-même: on y revient, l'autre part reste à faire.
    run.beat = 2;
    both(sim, 'portail');
    Object.assign(story, { paused: [run], scene: null });
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    // Assez tard pour que l'appel coure aussi quand l'un d'eux est à son poste.
    sim.world.minutes = 215;
    return sim;
  }

  it('à son poste des leviers, sa part du guet déjà faite', () => {
    const sim = watch();
    const signal = sceneNow(sim)?.roleA === 0 ? 1 : 0;
    const other = signal === 0 ? 1 : 0;
    const run = storyOf(sim.world).paused?.[0];
    if (run === undefined) throw new Error('rien de rangé');
    run.parts = run.roleA === signal ? [true, false] : [false, true];
    moveTo(sim, signal, 'pg0');
    const said = (): string =>
      plain(pausedText(content, sim.world, signal, 'la-main-dans-la-pate'));
    const name = sim.world.players[other].name;
    expect(said()).toContain(`Quitte « Les leviers » et appelle ${name}, la scène l’attend`);
    // L'autre arrive à son poste du guet: rien ne reprend tant qu'il reste là, puis tout reprend.
    moveTo(sim, other, run.roleA === other ? 'mc' : 'guet-moulin');
    wait(sim, 2);
    expect(sceneNow(sim)?.id).toBe('les-leviers');
    moveTo(sim, signal, 'portail');
    expect(said(), 'il ne bloque plus').toContain(`Appelle ${name}, la scène l’attend`);
    wait(sim, 2);
    expect(sceneNow(sim)?.id).toBe('la-main-dans-la-pate');
  });

  it('la consigne de l’autre est citée, avec un seul point', () => {
    const sim = watch();
    const run = storyOf(sim.world).paused?.[0];
    if (run === undefined) throw new Error('rien de rangé');
    run.parts = run.roleA === 0 ? [true, false] : [false, true];
    const text = plain(pausedText(content, sim.world, 0, 'la-main-dans-la-pate'));
    // Le joueur 0 a fait sa part: c'est la consigne du rôle de l'autre qu'on cite.
    const theirs = run.roleA === 0 ? 'Reste à la cachette' : 'Colle-toi au mur';
    expect(text).toContain(`l’attend : « ${theirs}`);
    expect(text).toMatch(/[^»]\. » Sinon, /);
    expect(text).not.toMatch(/\. »\./);
  });
});

describe('le rendez-vous est un soir où la scène a lieu (QE03)', () => {
  const back = (scene: string, day: number): string =>
    plain(missedText(content, AUBRUNE, scene, 'away', day));

  it.each([
    [12, /le 14 du printemps.*à 18 h 30/],
    [26, /le 14 de l’été.*à 18 h 30/],
    [40, /le 14 de l’automne.*à 18 h 30/],
    [54, /le 14 de l’hiver.*à 18 h 30/],
  ])('la veillée du quai manquée la veille d’une fête, jour %i', (day, expected) => {
    expect(back('la-veillee-du-quai', day)).toMatch(expected);
  });

  it('un autre soir, elle revient dès le lendemain: l’heure suffit', () => {
    expect(back('la-veillee-du-quai', 5)).toMatch(/Rendez-vous à 18 h 30/);
    expect(back('la-felee-sonne', 5)).toMatch(/Rendez-vous à 22 h/);
  });

  it('la fêlée, la veille des lumignons: pas le soir où elle se tait', () => {
    expect(back('la-felee-sonne', 26)).toMatch(/le 14 de l’été.*à 22 h/);
  });

  it('une fête pas encore ouverte au duo n’empêche rien', () => {
    const sim = quietAubrune(content, 640, 26);
    const say = (): string =>
      plain(missedText(content, AUBRUNE, 'la-felee-sonne', 'away', 26, sim.world));
    expect(say()).toMatch(/Rendez-vous à 22 h/);
    remember(contextOf(sim), 'aubrune.acte3.fini', 1, 'duo');
    expect(say()).toMatch(/le 14 de l’été/);
  });
});

describe('le carnet suit la fête du matin à la clôture (QE04, QE05, QE06)', () => {
  const FACTS = ['acte3.fini', 'soupe.fini', 'veillee.premiere'];
  function feast(quest: string, day: number, minutes: number, passed: string[]): Sim {
    const sim = quietAubrune(content, minutes, day, FACTS);
    const line = content.places[AUBRUNE]?.quests[quest];
    const first = line?.chapters[0];
    sim.world.progress.quests[quest] = {
      chapter: first?.id ?? '',
      step: first?.steps[0]?.id ?? '',
      done: false,
      passed,
    };
    Object.assign(storyOf(sim.world), { scene: null, queue: [] });
    return sim;
  }
  const entry = (sim: Sim, quest: string) =>
    journal(sim.world, content, 0).find((e) => e.quest === quest);

  it('une étape du milieu manque, la clôture attend encore: la fête n’est pas finie', () => {
    const quest = 'la-veillee-d-hiver';
    const sim = feast(quest, 55, 1321, ['ouverture', 'devise']);
    remember(contextOf(sim), `scenes.${AUBRUNE}.l-appel-du-registre`, 55, 'duo');
    expect(entry(sim, quest)?.resting).toBe(true);
    queueScene(contextOf(sim), 'la-lanterne-et-la-cloche', 0, HOOKS);
    expect(entry(sim, quest)?.resting).toBeUndefined();
    expect(entry(sim, quest)?.steps.map((s) => s.id)).toEqual(['lanterne']);
  });

  it('l’ouverture attend encore, son heure passée: plus d’heure limite, « finissez »', () => {
    const quest = 'la-veillee-d-hiver';
    const sim = feast(quest, 55, 1100, []);
    remember(contextOf(sim), eventDayKey(AUBRUNE, 'veillee-du-premier-train'), 55, 'duo');
    queueScene(contextOf(sim), 'l-appel-du-registre', 0, HOOKS);
    const run = sceneNow(sim);
    if (run === null) throw new Error('pas de scène');
    // Son attente: signer le registre.
    run.beat = 5;
    both(sim, 'portail');
    const said = (): string => entry(sim, quest)?.steps[0]?.objective ?? '';
    expect(plain(said()), 'à l’heure').toContain('avant 19 h');
    sim.world.minutes = 1150;
    expect(plain(said())).not.toContain('19 h');
    expect(plain(said())).toMatch(/« L'appel du registre » : l’heure est passée, finissez/);
    expect(entry(sim, quest)?.resting).toBeUndefined();
  });

  it.each([
    ['la-veillee-d-hiver', 55, 'Veillée du premier train', 'le 13 de l’hiver'],
    ['la-nuit-des-lumignons', 27, 'Nuit des lumignons', 'le 13 de l’été'],
  ])('%s, le matin même: c’est aujourd’hui, et pas « fini »', (quest, day, name, date) => {
    const text = (sim: Sim): string => plain(entry(sim, quest)?.steps[0]?.objective ?? '');
    expect(text(feast(quest, day, 480, []))).toBe(
      `${name} : c’est aujourd’hui, ${date}. Rendez-vous à 10 h.`,
    );
    expect(text(feast(quest, day - 1, 480, []))).toMatch(/fini pour cette fois/);
    expect(text(feast(quest, day, 200, [])), 'la nuit d’après').toMatch(/fini pour cette fois/);
  });
});

describe('la date se lit sans se tromper d’année (QE01)', () => {
  it('manquée le jour même: l’an prochain, et le numéro du jour que montre l’horloge', () => {
    const same = plain(missedText(content, AUBRUNE, 'la-lanterne-et-la-cloche', 'late', 55));
    expect(same).toContain(
      'Rendez-vous l’an prochain, le 13 de l’hiver (jour 111), à 10 h, pour tout recommencer.',
    );
    const eve = plain(missedText(content, AUBRUNE, 'la-lanterne-et-la-cloche', 'late', 54));
    expect(eve).toContain('Rendez-vous le 13 de l’hiver (jour 55), à 10 h');
    expect(eve).not.toContain('prochain');
  });

  it('le dernier jour de l’année, puis le premier', () => {
    const at = (day: number): string =>
      plain(missedText(content, AUBRUNE, 'le-banc-du-samedi', 'late', day));
    expect(at(56)).toContain('l’an prochain, le 6 du printemps (jour 62), à 18 h 30');
    expect(at(57)).toContain('Rendez-vous le 6 du printemps (jour 62), à 18 h 30');
  });
});

describe('une scène qui n’attend que la fin d’une autre a le temps de revenir (AQ05)', () => {
  /** La lanterne et la cloche rangées derrière les leviers, l'heure tout juste passée. */
  function waiting(): Sim {
    const sim = quietAubrune(content, 640, 55, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
    const story = storyOf(sim.world);
    Object.assign(story, { scene: null, queue: [] });
    queueScene(contextOf(sim), 'la-lanterne-et-la-cloche', 0, HOOKS);
    const run = sceneNow(sim);
    if (run === null) throw new Error('pas de scène');
    run.beat = 3;
    both(sim, 'portail');
    Object.assign(story, { paused: [run], scene: null });
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    remember(contextOf(sim), eventDayKey(AUBRUNE, 'veillee-du-premier-train'), 55, 'duo');
    remember(contextOf(sim), `scenes.${AUBRUNE}.l-appel-du-registre`, 55, 'duo');
    sim.world.minutes = 1321;
    return sim;
  }
  /** Minutes de jeu et secondes jouées avant son abandon, `null`: elle tient encore. */
  function untilDropped(sim: Sim, seconds: number): { minutes: number; seconds: number } | null {
    for (let i = 0; i < seconds * 30; i++) {
      stepHeld(sim, []);
      if (sim.events.some((e) => e.type === 'scene_ended' && e.scene.startsWith('la-lanterne')))
        return { minutes: sim.world.minutes, seconds: i / 30 };
    }
    return null;
  }

  it('elle attend tant que l’autre tient la place, jusqu’à sa borne', () => {
    const sim = waiting();
    expect(
      untilDropped(sim, 2 * SCENE_WAITING.idleSeconds + 30),
      'bien plus d’une minute',
    ).toBeNull();
    const dropped = untilDropped(sim, 200);
    const closed = ((dropped?.minutes ?? 0) - 1320 + 1440) % 1440;
    expect(closed).toBeGreaterThan(SCENE_WAITING.onStageMinutes);
    expect(closed).toBeLessThan(SCENE_WAITING.onStageMinutes + 3);
  });

  it('l’heure dite est celle où elle s’arrête: là une minute avant, plus une minute après', () => {
    const sim = waiting();
    const text = plain(pausedText(content, sim.world, 0, 'la-lanterne-et-la-cloche'));
    expect(text).toContain('avant minuit');
    // Le dernier geste est loin, comme en jeu: deux heures s'écoulent en plus de quatre minutes.
    expect(untilDropped(sim, SCENE_WAITING.untriedSeconds + 5)).toBeNull();
    sim.world.minutes = 1439;
    expect(untilDropped(sim, 1)).toBeNull();
    sim.world.minutes = 1;
    expect(untilDropped(sim, 1)).not.toBeNull();
  });

  it('l’autre finie, elle reprend, et laisse une minute plus la marche', () => {
    const sim = waiting();
    expect(untilDropped(sim, 70)).toBeNull();
    storyOf(sim.world).scene = null;
    wait(sim, 0.5);
    expect(sceneNow(sim)?.id).toBe('la-lanterne-et-la-cloche');
    const points = content.places[AUBRUNE]?.map.points ?? {};
    const [from, to] = [points.portail, points.quai];
    if (from === undefined || to === undefined) throw new Error('points');
    const walk =
      (Math.hypot(from.x - to.x, from.y - to.y) / content.settings.movement.runSpeed) *
      SCENE_WAITING.walkBackMargin;
    expect(walk).toBeGreaterThan(10);
    const dropped = untilDropped(sim, 300);
    expect(dropped?.seconds).toBeGreaterThan(SCENE_WAITING.idleSeconds + walk - 5);
    expect(dropped?.seconds).toBeLessThan(SCENE_WAITING.idleSeconds + walk + 5);
  });

  it('au bout du pays, la marche accordée a un plafond', () => {
    const sim = waiting();
    sim.world.players[0].body.x = -4000;
    expect(walkBack({ world: sim.world, content }, 'la-lanterne-et-la-cloche', 3)).toBe(
      SCENE_WAITING.walkBackMaxSeconds,
    );
  });

  it('l’avis presse, sans promettre « aussitôt »', () => {
    const sim = waiting();
    const run = storyOf(sim.world).paused?.[0];
    if (run === undefined) throw new Error('rien de rangé');
    const said = (): string => plain(pausedText(content, sim.world, 0, run.id));
    // Une fête: sa date prend la place, l'avis reste court.
    expect(said()).toContain(
      'Finissez « Les leviers » avant minuit. Sinon, rendez-vous l’an prochain',
    );
    Object.assign(run, { id: 'la-veillee-du-quai', beat: 5 });
    expect(said()).toContain(
      'Finissez « Les leviers » avant minuit, elle reprendra ensuite. Sinon, rendez-vous à 18 h 30.',
    );
    expect(said()).not.toContain('aussitôt');
  });
});

describe('une ouverture jamais lancée se dit manquée (QE02)', () => {
  const FACTS = ['acte3.fini', 'soupe.fini', 'veillee.premiere'];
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
    return {
      overlay,
      read: (now: number): string => {
        overlay.frame(world(), 1, now);
        const node = page.body.querySelector('.scene-missed');
        return node === null || node.hidden ? '' : plain(node.textContent);
      },
    };
  }
  /** Le jour de la veillée, un peu avant 19 h, loin du quai: l'appel ne s'est pas lancé. */
  function eve(day = 55): Sim {
    const sim = quietAubrune(content, 1130, day, FACTS);
    both(sim, 'portail');
    Object.assign(storyOf(sim.world), { scene: null, queue: [] });
    if (day === 55)
      remember(contextOf(sim), eventDayKey(AUBRUNE, 'veillee-du-premier-train'), 55, 'duo');
    return sim;
  }
  const over = (sim: Sim): boolean => {
    const event = content.time.events[AUBRUNE]?.find((e) => e.id === 'veillee-du-premier-train');
    if (event === undefined) throw new Error('veillée');
    return feastMissed(sim.world, content, event, AUBRUNE);
  };

  it('19 h passent: chacun lit que la fête est manquée, et quand elle revient, une seule fois', () => {
    const sim = eve();
    const { read, overlay } = screen(() => sim.world);
    expect(read(0)).toBe('');
    expect(over(sim)).toBe(false);
    sim.world.minutes = 1141;
    expect(over(sim), 'l’agenda peut cesser d’inviter').toBe(true);
    expect(read(1000), 'le temps que l’hôte dise si elle est rangée').toBe('');
    expect(read(1000 + HISTOIRE_SETTINGS.feastWaitMs)).toBe(
      'Veillée du premier train : l’heure est passée. Ni vote, ni clôture, ni récompense cette fois : rendez-vous l’an prochain, le 13 de l’hiver (jour 111), à 10 h.',
    );
    read(60_000);
    expect(read(61_000)).toBe('');
    overlay.dispose();
  });

  it('l’agenda, le coup d’œil et le bandeau n’y invitent plus, chez les deux (VM01)', () => {
    const ID = 'veillee-du-premier-train';
    const sim = eve();
    sim.world.common.outlook = { weather: 'clear', events: [] };
    const now = (): string[] =>
      agendaLines(content, sim.world)
        .filter((l) => l.id === ID)
        .map((l) => l.when);
    expect(now(), 'avant 19 h, il est encore temps').toEqual(['now']);
    const huds = ([0, 1] as const).map((me) => {
      const root = document.createElement('div');
      page.body.append(root as unknown as (typeof page.body.children)[number]);
      return { me, root, hud: createAgendaHud(root, content) };
    });
    let clock = 0;
    const run = (ms: number): void => {
      for (const end = clock + ms; clock < end; clock += 100)
        for (const { hud, me } of huds) hud.frame(clock, sim.world, false, true, me);
    };
    const invites = (): boolean[] =>
      huds.map(({ root }) =>
        ['.annonce', '.annonce-dite', '.annonce-coup-d-oeil'].some((name) => {
          const node = root.querySelector<HTMLElement>(name);
          return node?.hidden === false && plain(node.textContent).includes('Veillée');
        }),
      );
    run(1000);
    expect(invites()).toEqual([true, true]);
    sim.world.minutes = 1141;
    expect(now()).toEqual([]);
    run(1000);
    expect(invites()).toEqual([false, false]);
    for (const { hud } of huds) hud.dispose();
  });

  it('l’hôte l’annonce aussi (elle attendait dans la file): pas deux fois la même chose', () => {
    for (const hostFirst of [true, false]) {
      const sim = eve();
      const { read, overlay } = screen(() => sim.world);
      read(0);
      const tell = (now: number): void => {
        overlay.onEvent(
          { type: 'scene_ended', scene: 'l-appel-du-registre', completed: false, missed: 'away' },
          1,
          now,
        );
      };
      sim.world.minutes = 1141;
      if (hostFirst) tell(500);
      read(1000);
      expect(read(4000)).toMatch(/Ni vote, ni clôture/);
      if (!hostFirst) tell(4500);
      read(60_000);
      expect(read(61_000), hostFirst ? 'hôte d’abord' : 'hôte ensuite').toBe('');
      overlay.dispose();
      page.body.replaceChildren();
    }
  });

  it('vue, en cours, rangée, un autre jour, ou partie ouverte après: rien', () => {
    const seen = eve();
    remember(contextOf(seen), `scenes.${AUBRUNE}.l-appel-du-registre`, 55, 'duo');
    const running = eve();
    queueScene(contextOf(running), 'l-appel-du-registre', 0, HOOKS);
    const plainDay = eve(50);
    for (const sim of [seen, running, plainDay]) {
      const { read, overlay } = screen(() => sim.world);
      read(0);
      sim.world.minutes = 1141;
      expect(over(sim)).toBe(false);
      read(1000);
      expect(read(4000)).not.toMatch(/Veillée du premier train/);
      overlay.dispose();
      page.body.replaceChildren();
    }
    const late = eve();
    late.world.minutes = 1200;
    const { read, overlay } = screen(() => late.world);
    read(0);
    read(1000);
    expect(read(4000)).toBe('');
    overlay.dispose();
  });

  /** L'invité ne reçoit les scènes rangées qu'à leur dernier appel (`reseau/tranches.ts`). */
  it.each(['partie rouverte', 'scène vue commencer'])(
    'chez l’invité, l’ouverture rangée n’est pas dite manquée: %s',
    (how) => {
      const sim = eve();
      queueScene(contextOf(sim), 'l-appel-du-registre', 0, HOOKS);
      const story = storyOf(sim.world);
      const run = story.scene;
      if (run === null) throw new Error('pas de scène');
      run.beat = 5;
      const { read, overlay } = screen(() => sim.world);
      if (how === 'scène vue commencer') read(0);
      story.scene = null;
      sim.world.minutes = 1135;
      read(1000);
      sim.world.minutes = 1141;
      expect(read(2000)).toBe('');
      if (how === 'scène vue commencer') {
        // Quelqu'un est sur place: l'appel, et la liste, ne viennent que bien plus tard.
        expect(read(30_000)).toBe('');
      } else {
        story.paused = [run];
        expect(read(3000), 'le dernier appel').toMatch(/L'appel du registre/);
        read(60_000);
      }
      // Abandonnée pour de bon: l'hôte le dit, et cela se lit.
      delete story.paused;
      sim.world.minutes = 1300;
      overlay.onEvent(
        { type: 'scene_ended', scene: 'l-appel-du-registre', completed: false, missed: 'away' },
        1,
        61_000,
      );
      expect(read(61_100)).toMatch(/L'appel du registre.*Ni vote, ni clôture/);
      overlay.dispose();
    },
  );
});
