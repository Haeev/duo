// C01 et C45 de l'audit du 28 décembre 2026: la suite d'une fête continue quand on ferme la
// conversation juste après le vote à deux, et le carnet ne demande plus une chose impossible une
// fois la fête passée.
import { describe, expect, it, vi } from 'vitest';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { decisionTaken } from '../src/simulation/quetes/decisions';
import { toldLines, toldStories } from '../src/simulation/quetes/recits';
import { decisionReminders, glanceTarget, journal } from '../src/simulation/quetes/lecture';
import { remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import type { Sim } from '../src/simulation/noyau/pas';
import { worldSources } from '../src/interface/carnet/lectures';
import { questsModel, toggleFollow } from '../src/interface/carnet/quetes';
import {
  afterStory,
  aubruneContent,
  both,
  dayAt,
  placeOf,
  playScene,
  talk,
  YEAR,
} from './aides-fetes';
import { act, contextOf, wait } from './aides-l3';

vi.setConfig({ testTimeout: 60_000 });

const content = aubruneContent();
const FEASTS = [
  ['la-fete-des-barrieres-fleuries', 13, 'les-lisses-en-fleurs', 'honorine', 'enfants', 'passage'],
  ['la-nuit-des-lumignons', 27, 'la-cire-et-la-meche', 'marthe', 'reviennent', 'pour-qui'],
  ['le-concours-de-la-soupe', 41, 'les-marmites-de-la-place', 'honorine', 'moulin', 'louche'],
  ['la-veillee-d-hiver', 55, 'l-appel-du-registre', 'firmin', 'de-la-place', 'devise'],
] as const;
const QUESTS = FEASTS.map((f) => f[0]);
const DATES = ['13 du printemps', '13 de l’été', '13 de l’automne', '13 de l’hiver'];

function passed(sim: Sim, quest: string): readonly string[] {
  return sim.world.progress.quests[quest]?.passed ?? [];
}

/** Le jour de la fête, sa scène d'ouverture déjà vue (écrite dans l'état, sans la jouer). */
function opened(quest: string, day: number, scene: string): Sim {
  const sim = afterStory(content, QUESTS);
  dayAt(sim, day, 640);
  remember(contextOf(sim), `scenes.aubrune.${scene}`, day, 'duo');
  wait(sim, 0.4);
  expect(passed(sim, quest)).toEqual(['ouverture']);
  return sim;
}

describe('C01: fermer la conversation juste après le vote à deux', () => {
  for (const [quest, day, scene, judge, option, step] of FEASTS)
    it(`${quest}: la décision prise suffit à franchir l’étape`, () => {
      const sim = opened(quest, day, scene);
      talk(sim, 0, judge, option);
      expect(passed(sim, quest)).not.toContain(step);
      // Le second vote pareil, puis touche Retour sur la première réplique qui suit.
      const seen = talk(sim, 1, judge, option, `dit-${option}`);
      expect(seen.at(-1)).toContain(`#dit-${option}`);
      expect(passed(sim, quest)).toContain(step);
    });

  it('la fête des barrières jouée à deux va au bout, récompense comprise', () => {
    const sim = afterStory(content, QUESTS);
    const [quest, day, opening, judge, option] = FEASTS[0];
    dayAt(sim, day, 640);
    both(sim, 'pn-s');
    wait(sim, 1);
    playScene(sim, opening);
    expect(giveItem(contextOf(sim), 0, 'coquelicot', 3)).toBe(3);
    talk(sim, 0, 'firmin');
    talk(sim, 1, judge, option);
    talk(sim, 0, judge, option, 'dit-');
    expect(passed(sim, quest)).toEqual(expect.arrayContaining(['ouverture', 'bouquet', 'passage']));
    sim.world.minutes = 1025;
    both(sim, 'pn-s');
    wait(sim, 1);
    playScene(sim, 'la-barriere-se-leve');
    expect(sim.world.progress.quests[quest]?.done).toBe(true);
    expect(sim.world.progress.memory['cuisine.recette.omelette-aux-herbes']).toBeDefined();
  });

  // L'état d'une vraie partie bloquée: activité faite, deux voix pareilles, clôture déjà jouée.
  const STUCK = [
    ['bouquet', 'premier-passage', 'aubrune.barrieres.premier', 'la-barriere-se-leve'],
    ['coquilles', 'lumignon-des-gardes', 'aubrune.lumignons.pour', 'le-lumignon-de-la-barriere'],
    ['marmite', 'louche-des-gardes', 'aubrune.concours.laureate', 'tous-premiers'],
    ['pommes', 'devise-de-la-halte', 'aubrune.halte.devise', 'la-lanterne-et-la-cloche'],
  ] as const;
  for (const [i, [quest, day, scene, , option, step]] of FEASTS.entries())
    it(`${quest}: une partie de la 0.24.0 bloquée après le vote va au bout, récompenses comprises`, () => {
      const stuck = STUCK[i];
      if (stuck === undefined) throw new Error(quest);
      const [activity, decision, fact, closing] = stuck;
      const sim = opened(quest, day, scene);
      const state = sim.world.progress.quests[quest];
      state?.passed?.push(activity);
      const ctx = contextOf(sim);
      for (const p of [0, 1] as const)
        remember(ctx, `decisions.${decision}.j${String(p)}`, option, p);
      remember(ctx, `decisions.${decision}`, option, 'duo');
      remember(ctx, fact, option, 'duo');
      remember(ctx, `scenes.aubrune.${closing}`, day, 'duo');
      expect(passed(sim, quest)).not.toContain(step);
      const money =
        sim.world.players[0].money + sim.world.players[1].money + sim.world.common.chest;
      dayAt(sim, day + 1, 660);
      expect(sim.world.progress.quests[quest]?.done).toBe(true);
      const has = (item: string): boolean =>
        sim.world.players.every((p) =>
          [...p.toolbar, ...(p.bag?.slots ?? [])].some((s) => s?.item === item),
        );
      const memory = sim.world.progress.memory;
      if (i === 0) {
        expect(memory['cuisine.recette.omelette-aux-herbes']).toBeDefined();
        expect(has('omelette')).toBe(true);
      } else if (i === 1)
        expect(Object.keys(memory).some((k) => k.endsWith('.lanterne'))).toBe(true);
      else if (i === 2) {
        const after =
          sim.world.players[0].money + sim.world.players[1].money + sim.world.common.chest;
        expect(after - money).toBeGreaterThanOrEqual(1000);
        expect(has('soupe-aux-herbes')).toBe(true);
      } else expect(has('tourte-du-quai')).toBe(true);
    });

  it('aucune étape de fête n’attend un dialogue que sa propre décision rend injouable', () => {
    for (const line of Object.values(placeOf(content).quests))
      for (const step of line.chapters.flatMap((c) => c.steps)) {
        if (step.decision === undefined) continue;
        for (const c of step.done) {
          if (c.type !== 'talked') continue;
          const when = placeOf(content).dialogues.find((d) => d.id === c.dialogue)?.when ?? [];
          const closed = when.some(
            (w) => w.type === 'not' && JSON.stringify(w).includes(`"${step.decision?.id ?? ''}"`),
          );
          expect(closed, `${line.id}/${step.id}`).toBe(false);
        }
      }
  });
});

describe('C45: une fête passée ne demande plus rien au carnet', () => {
  for (const [i, [quest, day, scene]] of FEASTS.entries())
    it(`${quest}: le lendemain, le carnet donne le jour du retour et ne guide plus`, () => {
      const sim = opened(quest, day, scene);
      const objective = (): string =>
        journal(sim.world, content, 0)
          .find((e) => e.quest === quest)
          ?.steps.map((s) => s.objective)
          .join(' ') ?? '';
      const during = objective();
      expect(during).not.toContain(DATES[i]);
      if (sim.world.common.story) sim.world.common.story.tracked = [quest, quest];
      expect(glanceTarget(sim.world, content, 0)).not.toBeNull();

      dayAt(sim, day + 1, 660);
      expect(objective()).toContain(DATES[i]);
      expect(objective()).not.toContain(during.slice(0, 20));
      expect(glanceTarget(sim.world, content, 0)).toBeNull();
      // Ni suivie, ni proposée au suivi, et derrière les suites où il y a quelque chose à faire.
      const lines = worldSources(content).quests(sim.world, 0);
      expect(toggleFollow(lines, null, quest)).toBeNull();
      const model = questsModel(lines, quest, quest);
      expect(model.detail).toMatchObject({ canFollow: false, followed: false, together: false });

      // L'an suivant, le jour dit, l'étape revient telle quelle.
      // d'abord le rendez-vous d'ouverture, sans lequel le vote reste fermé ce jour-là.
      dayAt(sim, day + YEAR, 660);
      const opening = placeOf(content).quests[quest]?.chapters[0]?.steps[0]?.objective ?? '?';
      expect(objective().startsWith(opening)).toBe(true);
      expect(during).not.toContain(opening);
      remember(contextOf(sim), `scenes.aubrune.${scene}`, day + YEAR, 'duo');
      expect(objective()).toBe(during);
    });

  /** Ce que le carnet demande pour cette suite, au joueur 0. */
  const asked = (sim: Sim, quest: string): string =>
    journal(sim.world, content, 0)
      .find((e) => e.quest === quest)
      ?.steps.map((s) => s.objective)
      .join(' ') ?? '';

  for (const [i, [quest, day, scene]] of FEASTS.entries())
    it(`${quest}: l’heure du rendez-vous est dite, et passée elle ne se demande plus (CJ06)`, () => {
      const limit = [1020, 1230, 1020, 1140][i] ?? 0;
      const sim = afterStory(content, QUESTS);
      // Loin du rendez-vous: une ouverture en train de se jouer se demande encore (AZ03).
      both(sim, 'portail');
      dayAt(sim, day, 640);
      const spoken = ['17 h', '20 h 30', '17 h', '19 h'][i] ?? '?';
      expect(asked(sim, quest).replaceAll('\u00a0', ' ')).toContain(`avant ${spoken}`);
      sim.world.minutes = limit - 1;
      expect(asked(sim, quest)).not.toContain(DATES[i]);
      sim.world.minutes = limit;
      expect(asked(sim, quest)).toContain(DATES[i]);
      // Ouverture vue, la suite se joue jusqu'à la fin de la fête, puis se repose le soir même.
      const played = opened(quest, day, scene);
      played.world.minutes = limit;
      expect(asked(played, quest)).not.toContain(DATES[i]);
      played.world.minutes = i === 1 ? 121 : 1321;
      expect(asked(played, quest)).toContain(DATES[i]);
    });

  it('l’an suivant, le carnet mène au rendez-vous puis au vote, et le vote se prend (CJ07)', () => {
    const [quest, day, scene, judge, option, step] = FEASTS[0];
    const sim = opened(quest, day, scene);
    dayAt(sim, day + YEAR, 660);
    expect(asked(sim, quest)).toContain('avant 17');
    expect(asked(sim, quest)).not.toContain('Décidez à deux');
    both(sim, 'pn-s');
    wait(sim, 1);
    playScene(sim, scene);
    expect(asked(sim, quest)).toContain('Décidez à deux');
    talk(sim, 0, judge, option);
    talk(sim, 1, judge, option);
    expect(passed(sim, quest)).toContain(step);
  });

  it('la troisième année, chaque vote relu est celui de l’an dernier, rappel compris (CR05)', () => {
    for (const [quest, day, scene, judge, second, step] of FEASTS) {
      const sim = opened(quest, day, scene);
      const decision = placeOf(content)
        .quests[quest]?.chapters.flatMap((c) => c.steps)
        .find((s) => s.id === step)?.decision;
      const first = decision?.options.find((o) => o !== second);
      if (decision === undefined || first === undefined) throw new Error(quest);
      const vote = (option: string): string => {
        talk(sim, 0, judge, option);
        return talk(sim, 1, judge, option)[0]?.split('#')[0] ?? '';
      };
      const dialogue = vote(first);
      const read = (): string => {
        const story = toldStories(sim.world, content, quest).find((s) => s.id === dialogue);
        if (story === undefined) throw new Error(dialogue);
        return JSON.stringify(toldLines(sim.world, content, 1, story));
      };
      const year1 = read();
      const again = (year: number): void => {
        dayAt(sim, day + year * YEAR, 640);
        remember(contextOf(sim), `scenes.aubrune.${scene}`, day + year * YEAR, 'duo');
        wait(sim, 0.4);
      };
      again(1);
      expect(read(), `${quest}, an 2 rouvert`).toBe(year1);
      vote(second);
      expect(decisionTaken(sim.world, decision.id), quest).toBe(second);
      const year2 = read();
      expect(year2).not.toBe(year1);
      again(2);
      expect(decisionTaken(sim.world, decision.id)).toBeNull();
      expect(read(), `${quest}, an 3 rouvert`).toBe(year2);
    }
  });

  it('lue d’un autre lieu, une fête en cours n’est pas dite finie (CJ08)', () => {
    const [quest, day] = FEASTS[0];
    const sim = afterStory(content, QUESTS);
    dayAt(sim, day, 640);
    const here = asked(sim, quest);
    sim.world.common.place = 'essai-halte';
    expect(asked(sim, quest)).toBe(here);
    // Le duo était déjà parti quand elle a commencé: aucun fait du jour ne le dit.
    Reflect.deleteProperty(sim.world.progress.memory, `agenda.aubrune.fete-des-barrieres-fleuries`);
    expect(asked(sim, quest)).toBe(here);
    sim.world.minutes = 590;
    expect(asked(sim, quest)).toContain(DATES[0]);
    sim.world.common.day = day + 1;
    sim.world.minutes = 640;
    expect(asked(sim, quest)).toContain(DATES[0]);
  });

  it('sur le quai à 19 h, l’appel se joue: pas de repos pendant, et le carnet dit juste après (AZ03)', () => {
    const [quest, day, scene] = FEASTS[3];
    const limit = 1140;
    /** La fête ouverte par le vrai déclencheur, et 19 h passées pendant la scène. */
    const playing = (): Sim => {
      const sim = afterStory(content, QUESTS);
      both(sim, 'portail');
      dayAt(sim, day, limit - 5);
      both(sim, 'quai');
      wait(sim, 1);
      expect(sim.world.common.story?.scene?.id).toBe(scene);
      sim.world.minutes = limit + 1;
      wait(sim, 0.2);
      expect(sim.world.common.story?.scene?.id).toBe(scene);
      expect(asked(sim, quest)).toContain('l’heure est passée');
      expect(asked(sim, quest)).not.toContain('avant 19');
      expect(asked(sim, quest)).not.toContain(DATES[3]);
      return sim;
    };
    // Jouée jusqu'au bout: l'étape suivante, le vote.
    const played = playing();
    playScene(played, scene);
    expect(passed(played, quest)).toContain('ouverture');
    expect(asked(played, quest)).toContain('Décidez à deux');
    expect(asked(played, quest)).not.toContain(DATES[3]);
    // Laissée en plan jusqu'à son abandon: repos, avec la date de la prochaine.
    const left = playing();
    both(left, 'portail');
    left.world.minutes = limit + 130;
    for (let i = 0; i < 200 && left.world.common.story?.scene?.id === scene; i++) {
      for (const p of [0, 1] as const) act(left, p, { type: 'scene_next' });
      wait(left, 1);
    }
    expect(left.world.common.story?.scene ?? null).toBeNull();
    expect(asked(left, quest)).toContain(DATES[3]);
  });

  it('un vote resté en attente n’est plus rappelé après la fête', () => {
    const [quest, day, scene, judge, option] = FEASTS[0];
    const sim = opened(quest, day, scene);
    talk(sim, 0, judge, option);
    expect(decisionReminders(sim.world, content, 1)).toHaveLength(1);
    dayAt(sim, day + 1, 660);
    expect(decisionReminders(sim.world, content, 1)).toEqual([]);
  });
});

describe('AW02: la clôture suit l’ouverture de l’année', () => {
  const CLOSINGS = [
    ['la-barriere-se-leve', 'pn-s', 1025, 'bouquet'],
    ['le-lumignon-de-la-barriere', 'pn-s', 1240, 'coquilles'],
    ['tous-premiers', 'pl', 1025, 'marmite'],
    ['la-lanterne-et-la-cloche', 'quai', 1145, 'pommes'],
  ] as const;
  for (const [i, [quest, day, scene, , , step]] of FEASTS.entries()) {
    const [closing, at, minute, activity] = CLOSINGS[i] ?? CLOSINGS[0];

    it(`${quest}: sans ouverture, pas de clôture le soir`, () => {
      const sim = afterStory(content, QUESTS);
      dayAt(sim, day, minute);
      both(sim, at);
      wait(sim, 3);
      expect(sim.world.common.story?.scene?.id).not.toBe(closing);
      remember(contextOf(sim), `scenes.aubrune.${scene}`, day, 'duo');
      wait(sim, 3);
      expect(sim.world.common.story?.scene?.id).toBe(closing);
    });

    it(`${quest}: ouverture manquée l’an suivant, plus rien ne mène à la clôture (AZ03)`, () => {
      const limit = [1020, 1230, 1020, 1140][i] ?? 0;
      const sim = opened(quest, day, scene);
      const line = placeOf(content).quests[quest];
      const steps = (line?.chapters ?? []).flatMap((c) => c.steps);
      // Tout est fait la première année, sauf la clôture.
      const mine = sim.world.progress.quests[quest];
      if (mine === undefined) throw new Error(quest);
      mine.passed = steps
        .filter((s) => !s.done.some((c) => c.type === 'scene_seen' && c.scene === closing))
        .map((s) => s.id);
      if (sim.world.common.story)
        Object.assign(sim.world.common.story, { tracked: [quest, quest], scene: null });
      const asked = (): string =>
        journal(sim.world, content, 0)
          .find((e) => e.quest === quest)
          ?.steps.map((s) => s.objective)
          .join(' ') ?? '';
      both(sim, 'portail');
      dayAt(sim, day + YEAR, limit - 5);
      expect(asked()).not.toContain(DATES[i]);
      sim.world.minutes = limit + 1;
      expect(asked()).toContain(DATES[i]);
      expect(glanceTarget(sim.world, content, 0)).toBeNull();
      sim.world.minutes = minute;
      expect(asked()).toContain(DATES[i]);
      // L'ouverture jouée ce jour-là, la clôture se demande.
      remember(contextOf(sim), `scenes.aubrune.${scene}`, day + YEAR, 'duo');
      expect(asked()).not.toContain(DATES[i]);
    });

    it(`${quest}: l’ouverture se joue encore à l’heure limite, le carnet ne dit pas repos (AZ03)`, () => {
      const limit = [1020, 1230, 1020, 1140][i] ?? 0;
      const sim = afterStory(content, QUESTS);
      dayAt(sim, day, limit - 10);
      queueScene(contextOf(sim), scene, 0, HOOKS);
      expect(sim.world.common.story?.scene?.id).toBe(scene);
      sim.world.minutes = limit + 1;
      const asked = (): string =>
        journal(sim.world, content, 0)
          .find((e) => e.quest === quest)
          ?.steps.map((s) => s.objective)
          .join(' ') ?? '';
      expect(asked()).not.toContain(DATES[i]);
      if (sim.world.common.story) sim.world.common.story.scene = null;
      expect(asked()).toContain(DATES[i]);
    });

    it(`${quest}: la clôture d’une autre année ne donne pas les récompenses de celle-ci`, () => {
      const sim = afterStory(content, QUESTS);
      // Loin de l'ouverture: c'est la mémoire qui la dit vue.
      both(sim, 'portail');
      dayAt(sim, day, 640);
      // La 0.24.0 a pu jouer la clôture seule, la première année.
      remember(contextOf(sim), `scenes.aubrune.${closing}`, day, 'duo');
      const next = day + YEAR;
      dayAt(sim, next, 640);
      remember(contextOf(sim), `scenes.aubrune.${scene}`, next, 'duo');
      wait(sim, 0.4);
      sim.world.progress.quests[quest]?.passed?.push(activity, step);
      wait(sim, 1);
      expect(sim.world.progress.quests[quest]?.done).toBe(false);
      sim.world.minutes = minute;
      both(sim, at);
      wait(sim, 2);
      playScene(sim, closing);
      expect(sim.world.progress.quests[quest]?.done).toBe(true);
    });
  }
});
