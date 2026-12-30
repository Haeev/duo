// Une scène qu'on laisse puis qu'on reprend (relecture de la tranche 12: AO02, AQ01, QA01, QA02):
// l'avis dit qui doit bouger, le carnet garde la clôture tant qu'elle attend, et les habitants
// reviennent à leur place au lieu de parler de loin.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as screens from '../src/interface/histoire/ecrans';
import { missedText, pausedText } from '../src/interface/histoire/manquee';
import { sceneCardModel } from '../src/interface/histoire/modele';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { storyOf } from '../src/simulation/quetes/faits';
import { journal } from '../src/simulation/quetes/lecture';
import { remember } from '../src/simulation/regles/memoire';
import { sceneHold } from '../src/simulation/scenes/distribution';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_STAGING, SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { installDom } from './aides-dom';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  alreadyPlayed,
  aubruneContent,
  both,
  gapTo,
  moveTo,
  open,
  PLAYERS,
  playThrough,
  quietAubrune,
  roleOf,
  sceneNow,
  stationOnly,
  stepHeld,
} from './aides-scenes';

const whole = aubruneContent();
const content = stationOnly(whole);

function shelve(sim: Sim, by: string): void {
  const story = sim.world.common.story;
  if (story === undefined || story.scene === null) throw new Error('pas de scène');
  Object.assign(story, { paused: [story.scene], scene: null });
  queueScene(contextOf(sim), by, 0, HOOKS);
  expect(sceneNow(sim)?.id).toBe(by);
}

describe('l’avis d’une scène rangée dit qui doit bouger (AO02, AP05)', () => {
  /** Le final rangé derrière les leviers, son heure passée. */
  function shelved(): Sim {
    const sim = quietAubrune(content, 311.8, 3);
    open(sim, 'aubrune.acte3.veillee');
    both(sim, 'pn-s');
    wait(sim, 1);
    playThrough(sim, 'l-autorail-creme', { until: 2 });
    both(sim, 'portail');
    shelve(sim, 'les-leviers');
    // Assez tard pour que l'appel coure aussi quand l'un d'eux est à son poste.
    sim.world.minutes = 450;
    return sim;
  }
  const said = (sim: Sim, me: 0 | 1): string =>
    pausedText(content, sim.world, me, 'l-autorail-creme') ?? '';

  it('l’autre est à son poste de la scène en cours: il doit la quitter aussi', () => {
    const sim = shelved();
    const run = sceneNow(sim);
    const signal = run?.roleA === 0 ? 1 : 0;
    const me = signal === 0 ? 1 : 0;
    moveTo(sim, signal, 'pg0');
    moveTo(sim, me, me === 0 ? 'pn-s' : 'quai');
    // La règle du jeu: la scène en cours a quelqu'un à son poste, elle ne rend pas la place.
    wait(sim, 2);
    expect(sceneNow(sim)?.id).toBe('les-leviers');
    const name = sim.world.players[signal].name;
    expect(said(sim, me)).toContain(`${name} doit quitter «\u00a0Les leviers\u00a0»`);
    // Celui qui bloque a sa consigne: y aller le fait déjà partir.
    expect(said(sim, signal)).toMatch(/lanterne|manivelle/);
    expect(said(sim, signal)).not.toContain('doit quitter');
    // Il s'en va: la scène reprend, comme promis.
    moveTo(sim, signal, 'portail');
    wait(sim, 2);
    expect(sceneNow(sim)?.id).toBe('l-autorail-creme');
  });

  it('personne à son poste: rien de plus', () => {
    const sim = shelved();
    for (const me of PLAYERS) expect(said(sim, me)).not.toContain('doit quitter');
  });
});

describe('le carnet garde la clôture d’une fête tant qu’elle attend (AQ01)', () => {
  const CLOSINGS = [
    ['la-fete-des-barrieres-fleuries', 13, 'les-lisses-en-fleurs', 'la-barriere-se-leve', 1321],
    ['la-nuit-des-lumignons', 27, 'la-cire-et-la-meche', 'le-lumignon-de-la-barriere', 121],
    ['le-concours-de-la-soupe', 41, 'les-marmites-de-la-place', 'tous-premiers', 1321],
    ['la-veillee-d-hiver', 55, 'l-appel-du-registre', 'la-lanterne-et-la-cloche', 1321],
  ] as const;

  it.each(CLOSINGS)('%s', (quest, day, opening, closing, over) => {
    const sim = quietAubrune(content, 640, day, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
    remember(contextOf(sim), `scenes.${AUBRUNE}.${opening}`, day, 'duo');
    const line = content.places[AUBRUNE]?.quests[quest];
    const steps = line?.chapters.flatMap((c) => c.steps) ?? [];
    const last = steps.at(-1);
    if (last === undefined) throw new Error(quest);
    sim.world.progress.quests[quest] = {
      chapter: line?.chapters[0]?.id ?? '',
      step: last.id,
      done: false,
      passed: steps.slice(0, -1).map((s) => s.id),
    };
    const story = storyOf(sim.world);
    Object.assign(story, { scene: null, queue: [] });
    const entry = () => journal(sim.world, content, 0).find((e) => e.quest === quest);
    sim.world.minutes = over;
    expect(entry()?.resting, 'jamais lancée: c’est fini').toBe(true);
    queueScene(contextOf(sim), closing, 0, HOOKS);
    const run = sceneNow(sim);
    expect(run?.id).toBe(closing);
    expect(entry()?.resting, 'elle se joue encore').toBeUndefined();
    expect(entry()?.steps.map((s) => s.id)).toEqual([last.id]);
    Object.assign(story, { scene: null, paused: [run] });
    expect(
      entry()?.steps.map((s) => s.id),
      'rangée, elle attend encore',
    ).toEqual([last.id]);
    delete story.paused;
    expect(entry()?.resting, 'abandonnée').toBe(true);
  });
});

describe('une seule formule pour dire quand elle revient (AQ02 à AQ05, QA06)', () => {
  /** « rendez-vous l'an prochain, le 13 de l'hiver (jour 111), à 10 h », sans la majuscule ni les espaces insécables. */
  const formula = (text: string): string | undefined =>
    /rendez-vous[^.]*?à \d+ h( \d+)?/i.exec(text.replaceAll('\u00a0', ' '))?.[0].toLowerCase();

  it.each([
    [
      'la-veillee-d-hiver',
      55,
      'l-appel-du-registre',
      5,
      1140,
      'l’an prochain, le 13 de l’hiver (jour 111), à 10 h',
    ],
    [
      'la-veillee-d-hiver',
      55,
      'la-lanterne-et-la-cloche',
      3,
      1320,
      'l’an prochain, le 13 de l’hiver (jour 111), à 10 h',
    ],
    [
      'la-nuit-des-lumignons',
      27,
      'la-cire-et-la-meche',
      4,
      1230,
      'l’an prochain, le 13 de l’été (jour 83), à 10 h',
    ],
    [
      'la-nuit-des-lumignons',
      27,
      'le-lumignon-de-la-barriere',
      4,
      120,
      'l’an prochain, le 13 de l’été (jour 83), à 10 h',
    ],
  ] as const)(
    '%s, jour %i, %s: carte, avis rangé, arrêt et carnet disent la même date',
    (...row) => {
      const [quest, day, scene, beat, over, expected] = row;
      const sim = quietAubrune(content, 640, day, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
      const story = storyOf(sim.world);
      Object.assign(story, { scene: null, queue: [] });
      queueScene(contextOf(sim), scene, 0, HOOKS);
      const run = sceneNow(sim);
      if (run?.id !== scene) throw new Error(scene);
      run.beat = beat;
      both(sim, 'portail');
      sim.world.minutes = (over + 5) % 1440;
      const card = sceneCardModel(sim.world, content, 0)?.note ?? '';
      Object.assign(story, { scene: null, paused: [run] });
      const shelved = pausedText(content, sim.world, 0, scene) ?? '';
      delete story.paused;
      const ended = missedText(content, AUBRUNE, scene, 'away', day);
      const line = content.places[AUBRUNE]?.quests[quest];
      const first = line?.chapters[0]?.steps[0]?.id ?? '';
      sim.world.progress.quests[quest] = {
        chapter: line?.chapters[0]?.id ?? '',
        step: first,
        done: false,
        passed: [],
      };
      sim.world.minutes = quest === 'la-nuit-des-lumignons' ? 130 : 1330;
      const book = journal(sim.world, content, 0).find((e) => e.quest === quest);
      expect(book?.resting).toBe(true);
      // Les avis disent la date; le carnet nomme aussi la fête.
      const feast =
        quest === 'la-veillee-d-hiver' ? 'Veillée du premier train' : 'Nuit des lumignons';
      expect(book?.steps[0]?.objective).toContain(feast);
      const all = [card, shelved, ended, book?.steps[0]?.objective ?? ''].map(formula);
      expect(all).toEqual(Array.from({ length: 4 }, () => `rendez-vous ${expected}`));
      // L'ouverture manquée emporte le reste, et on le dit; la clôture, non.
      const opens = scene === 'l-appel-du-registre' || scene === 'la-cire-et-la-meche';
      expect(/ni vote, ni clôture, ni récompense/i.test(ended), ended).toBe(opens);
      for (const text of [card, shelved]) expect(text.includes('fête manquée'), text).toBe(opens);
    },
  );

  it('la date vient du calendrier: une fête déplacée, le texte suit; les veillées, la prochaine', () => {
    const moved = aubruneContent((files) => {
      Object.assign(files['lieux/aubrune/evenements/veillee-du-premier-train.json'] ?? {}, {
        when: { type: 'date', season: 'winter', day: 9 },
      });
    });
    const at = (c: typeof content, scene: string, day: number) =>
      formula(missedText(c, AUBRUNE, scene, 'late', day));
    expect(at(moved, 'la-lanterne-et-la-cloche', 51)).toBe(
      'rendez-vous l’an prochain, le 9 de l’hiver (jour 107), à 10 h',
    );
    expect(at(content, 'le-banc-du-samedi', 6)).toBe(
      'rendez-vous le 6 de l’été (jour 20), à 18 h 30',
    );
    expect(at(content, 'le-banc-du-samedi', 48)).toBe(
      'rendez-vous l’an prochain, le 6 du printemps (jour 62), à 18 h 30',
    );
    expect(at(content, 'l-autorail-creme', 3)).toBe('rendez-vous à 5 h 12');
  });
});

describe('les annonces à l’écran (AO03, AP02, AP06)', () => {
  let page: ReturnType<typeof installDom>;
  beforeEach(() => {
    page = installDom();
  });
  afterEach(() => {
    page.body.replaceChildren();
  });
  const cards = () =>
    createSceneOverlay(
      {
        root: page.body as unknown as HTMLElement,
        content,
        keyLabel: () => 'Espace',
        keyTarget: window,
        busy: () => false,
      },
      { get: () => screens, load: () => undefined, lost: () => false },
    );
  const shownNow = (): string | null => {
    const node = page.body.querySelector('.scene-missed');
    return node === null || node.hidden ? null : node.textContent;
  };
  function shelved(): Sim {
    const sim = quietAubrune(content, 311.8, 3);
    open(sim, 'aubrune.acte3.veillee');
    both(sim, 'pn-s');
    wait(sim, 1);
    playThrough(sim, 'l-autorail-creme', { until: 2 });
    both(sim, 'portail');
    shelve(sim, 'les-leviers');
    sim.world.minutes = 356;
    return sim;
  }

  it('une scène reprise puis rangée de nouveau ne redit pas son appel le même jour', () => {
    const sim = shelved();
    const overlay = cards();
    overlay.frame(sim.world, 1, 0);
    expect(shownNow()).toMatch(/L'autorail crème/);
    const story = storyOf(sim.world);
    const { paused } = story;
    // Chez l'invité, la liste disparaît dès que l'appel ne court plus.
    delete story.paused;
    overlay.frame(sim.world, 1, 20_000);
    expect(shownNow()).toBeNull();
    if (paused !== undefined) story.paused = paused;
    overlay.frame(sim.world, 1, 21_000);
    expect(shownNow(), 'déjà lu').toBeNull();
    overlay.dispose();
  });

  it('un au revoir retenu par la scène ne bloque pas le dernier appel', () => {
    const sim = shelved();
    sim.world.minutes = 340;
    const overlay = cards();
    overlay.frame(sim.world, 0, 0);
    // Masqué par un écran refermé depuis: il attend la fin de la scène en cours.
    const story = storyOf(sim.world);
    const run = story.scene;
    story.scene = null;
    overlay.frame(sim.world, 0, 5);
    overlay.onEvent(
      { type: 'talk_ended', player: 0, villager: 'rosalie', farewell: 'foot' },
      0,
      10,
    );
    expect(shownNow()).toMatch(/Rosalie/);
    story.scene = run;
    overlay.frame(sim.world, 0, 20);
    expect(shownNow(), 'retenu').toBeNull();
    sim.world.minutes = 356;
    overlay.frame(sim.world, 0, 30);
    expect(shownNow()).toMatch(/L'autorail crème/);
    // La scène finie, il reprend là où on l'avait coupé.
    story.scene = null;
    delete story.paused;
    overlay.frame(sim.world, 0, 20_000);
    expect(shownNow()).toMatch(/Rosalie/);
    overlay.dispose();
  });
});

describe('rangée en plein geste « ensemble »: chacun recommence (QA05)', () => {
  it.each(['l-autorail-creme', 'le-toit'])('%s: la moitié tenue ne reste pas notée faite', (id) => {
    const sim = quietAubrune(whole, id === 'le-toit' ? 700 : 311.8, 3);
    if (id === 'l-autorail-creme') open(sim, 'aubrune.acte3.veillee');
    const beats = whole.places[AUBRUNE]?.scenes[id]?.beats ?? [];
    const at = beats.findIndex((b) => b.do === 'await' && b.together !== undefined);
    const beat = beats[at];
    if (beat?.do !== 'await') throw new Error(id);
    const spots = beat.parts.map((part) => {
      const c = part.done.find((x) => x.type === 'reach');
      return c?.type === 'reach' ? c.point : 'portail';
    });
    both(sim, spots[0] ?? 'portail');
    wait(sim, 0.5);
    if (sceneNow(sim)?.id !== id) queueScene(contextOf(sim), id, 0, HOOKS);
    playThrough(sim, id, { until: at });
    const run = sceneNow(sim);
    if (run?.id !== id) throw new Error(id);
    // Celui qui tient fait sa moitié, seul; l'autre est loin.
    const part = beat.parts.findIndex((p) => p.gesture?.type === 'hold');
    const holder = roleOf(run, beat.parts[part]?.role ?? 'a');
    moveTo(sim, holder, spots[part] ?? 'portail');
    moveTo(sim, holder === 0 ? 1 : 0, 'portail');
    for (let i = 0; i < 5 * 30; i++) stepHeld(sim, [holder]);
    expect(run.parts[part], 'sa moitié est tenue').toBe(true);
    // Ils se retrouvent plus loin: une autre scène à deux prend la place, par la règle du jeu.
    both(sim, 'portail');
    expect(queueScene(contextOf(sim), 'les-leviers', 0, HOOKS)).toBe(true);
    expect(sceneNow(sim)?.id).toBe('les-leviers');
    expect(storyOf(sim.world).paused?.[0]).toMatchObject({ id, parts: [false, false] });
    // Ils y reviennent: elle reprend sans « Pas en même temps ».
    const gestures: string[] = [];
    beat.parts.forEach((p, i) => {
      moveTo(sim, roleOf(run, p.role), spots[i] ?? 'portail');
    });
    for (let i = 0; i < 3 * 30; i++) {
      stepHeld(sim, []);
      for (const e of sim.events) if (e.type === 'scene_gesture') gestures.push(e.state);
    }
    expect(sceneNow(sim)?.id).toBe(id);
    expect(gestures).not.toContain('lost');
  });
});

describe('les habitants d’une scène délaissée (QA01, QA02)', () => {
  it('la coulée, quittée le matin: Mado et les sœurs reviennent, sans bond sous les yeux', () => {
    const sim = quietAubrune(whole, 500, 3);
    open(sim, 'aubrune.robe.coulee');
    both(sim, 'mado-enclume');
    wait(sim, 0.5);
    playThrough(sim, 'la-coulee', { until: 8 });
    const cast = ['mado', 'marthe', 'honorine'];
    for (const id of cast) expect(gapTo(sim, id), id).toBeLessThan(SCENE_STAGING.sight);
    both(sim, 'portail');
    wait(sim, SCENE_WAITING.idleSeconds + 40);
    const at = whole.places[AUBRUNE]?.map.points['mado-enclume'] ?? { x: 0, y: 0 };
    const bodyOf = (id: string) => sim.world.places[AUBRUNE]?.villagers[id]?.body ?? at;
    const away = cast.filter(
      (id) => Math.hypot(bodyOf(id).x - at.x, bodyOf(id).y - at.y) > SCENE_STAGING.sight,
    );
    expect(away, 'rendus à leur journée').toContain('honorine');
    both(sim, 'mado-enclume');
    const last = new Map(cast.map((id) => [id, { ...bodyOf(id), gap: gapTo(sim, id) }]));
    for (let i = 0; i < 15 * 30; i++) {
      stepHeld(sim, []);
      // Entrer par une porte se voit et s'entend: ce n'est pas un bond.
      const doors = new Set(
        sim.events.flatMap((e) => (e.type === 'villager_door' ? [e.villager] : [])),
      );
      for (const id of cast) {
        const [was, now, gap] = [last.get(id), bodyOf(id), gapTo(sim, id)];
        if (
          was !== undefined &&
          !doors.has(id) &&
          (was.gap < SCENE_STAGING.sight || gap < SCENE_STAGING.sight)
        )
          expect(Math.hypot(now.x - was.x, now.y - was.y), `${id} ne saute pas`).toBeLessThan(0.5);
        last.set(id, { ...now, gap });
      }
    }
    expect(sceneNow(sim)?.id).toBe('la-coulee');
    for (const id of cast) expect(gapTo(sim, id), id).toBeLessThan(6);
  });

  it('qui passe près d’une scène rangée en retard continue son chemin', () => {
    const day = 55;
    const sim = quietAubrune(content, 640, day, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
    alreadyPlayed(sim, 'l-appel-du-registre');
    sim.world.minutes = 1200;
    both(sim, 'quai');
    wait(sim, 70);
    if (sceneNow(sim) === null) queueScene(contextOf(sim), 'la-lanterne-et-la-cloche', 0, HOOKS);
    playThrough(sim, 'la-lanterne-et-la-cloche', { until: 3 });
    shelve(sim, 'les-leviers');
    sim.world.minutes = 1325;
    const firmin = sim.world.places[AUBRUNE]?.villagers.firmin;
    if (firmin?.life === undefined) throw new Error('firmin');
    expect(sceneHold(contextOf(sim), 'firmin'), 'à sa place: il attend').toBe('placed');
    firmin.body.x -= 5;
    firmin.life.pose = 'walk';
    expect(sceneHold(contextOf(sim), 'firmin'), 'de passage: il passe').toBe('free');
  });
});
