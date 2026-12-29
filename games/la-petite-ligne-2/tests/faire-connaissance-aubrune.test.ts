// « Faire connaissance », la suite facultative des premiers jours (BR13, BS08 à BS17): elle s'ouvre
// le jour d'arrivée, se joue de bout en bout, ne prend jamais ce que l'histoire attend, ne retient
// ni ne cache rien.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { eventsOn } from '../src/simulation/monde/agenda';
import { worldSources } from '../src/interface/carnet/lectures';
import { hasSomethingFor } from '../src/simulation/habitants/lecture';
import { toldLines, toldStories } from '../src/simulation/quetes/recits';
import { glanceTarget, journal } from '../src/simulation/quetes/lecture';
import { pickDialogue, startTalk } from '../src/simulation/dialogues/conversation';
import { idleInput } from '../src/simulation/noyau/entrees';
import { countHeld } from '../src/simulation/regles/conditions';
import { removeAccepted } from '../src/simulation/regles/belle-qualite';
import { remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import { step as advance, type Sim } from '../src/simulation/noyau/pas';
import { faceObject } from './aides-geste';
import { act, contextOf, wait } from './aides-l3';
import {
  ACT_1,
  ACT_2,
  aubruneAt,
  aubruneContent,
  moveTo,
  openStep,
  passed,
  readOn,
  talk,
} from './aides-suites-aubrune';
import { visit, visitObject } from './aides-visite';

const content = aubruneContent();
const QUEST = 'faire-connaissance';
const stepsOf = (quest: string): string[] =>
  content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [];
const VISITS = content.places.aubrune?.quests[QUEST]?.chapters[0]?.steps.map((s) => s.id) ?? [];

/** Oublie ce que `aubruneAt` a tenu pour vécu: ni actes suivants, ni autres suites. */
function clean(sim: Sim, kept: readonly string[]): void {
  const { memory, quests } = sim.world.progress;
  for (const key of Object.keys(memory))
    if (/^aubrune\.(?!acte1\.)/.test(key) || key === 'aubrune.acte1.fini')
      Reflect.deleteProperty(memory, key);
  for (const quest of Object.keys(quests))
    if (!kept.includes(quest)) Reflect.deleteProperty(quests, quest);
}

function arrival(extra: readonly string[] = []): Sim {
  const steps = ['quai', 'lettre', 'maison', 'pension', 'pompe', ...extra];
  const sim = aubruneAt(content, { [ACT_1]: steps });
  clean(sim, [ACT_1]);
  wait(sim, 0.5);
  return sim;
}

function sitBoth(sim: Sim, bench: string): void {
  for (const p of [0, 1] as const) {
    faceObject(sim, p, bench);
    act(sim, p, { type: 'act' });
    wait(sim, 0.4);
  }
}

const CONSTAT = 'constat-du-kepi';
const objectiveOf = (sim: Sim, step: string): string | undefined =>
  journal(sim.world, sim.content, 0)
    .find((q) => q.quest === QUEST)
    ?.steps.find((s) => s.id === step)?.objective;

/** La suite jusqu'aux deux démentis ouverts, un constat dans chaque poche. */
function atDenials(): Sim {
  const steps = content.places.aubrune?.quests[QUEST]?.chapters.flatMap((c) => c.steps) ?? [];
  const at = steps.findIndex((s) => s.id === 'bruit-ambroise-dementi');
  const sim = arrival();
  const state = sim.world.progress.quests[QUEST];
  if (state === undefined) throw new Error(QUEST);
  state.passed = steps.slice(0, at).map((s) => s.id);
  sim.world.minutes = 600;
  remember(contextOf(sim), 'aubrune.bruit.firmin-constat-dit', true, 'duo');
  for (const p of [0, 1] as const) expect(giveItem(contextOf(sim), p, CONSTAT, 1)).toBe(1);
  wait(sim, 0.4);
  return sim;
}

describe('faire connaissance', () => {
  it('s’ouvre à la toilette du premier matin, toutes les visites d’un coup; jamais après l’acte 1', () => {
    const sim = arrival();
    expect(sim.world.progress.quests[QUEST]?.done).toBe(false);
    const open = VISITS.filter((id) => sim.world.progress.memory[`aubrune.voisins.${id}`]);
    expect(open).toEqual([
      'jeanne',
      'achille',
      'mado',
      'solange',
      'ambroise',
      'marthe',
      'honorine',
    ]);

    const late = aubruneAt(content, { [ACT_1]: true });
    clean(late, [ACT_1]);
    remember(contextOf(late), 'aubrune.acte1.fini', true, 'duo');
    wait(late, 0.5);
    expect(late.world.progress.quests[QUEST]).toBeUndefined();
  });

  it('au comptoir d’Achille, par la touche: demande, retour le même jour, merci, puis la boutique', () => {
    const sim = arrival();
    const press = (): string | null => {
      visitObject(sim, 0, 'fournil-comptoir');
      act(sim, 0, { type: 'act' });
      wait(sim, 0.3);
      const said = sim.world.players[0].talk?.dialogue ?? null;
      readOn(sim, 0);
      if (sim.world.players[0].talk !== null) act(sim, 0, { type: 'talk_close' });
      wait(sim, 0.3);
      return said;
    };
    expect(press()).toBe('achille-voisinage');
    giveItem(contextOf(sim), 0, 'bois-flotte', 1);
    expect(press()).toBe('achille-voisinage-merci');
    expect(countHeld(sim.world.players[0], 'bois-flotte')).toBe(0);
    expect(passed(sim, QUEST)).toContain('achille');
    expect(press()).toBeNull();
  });

  it('chaque remise se dit: demande puis merci, et rien ne part sans le merci', () => {
    const sim = arrival();
    for (const [villager, item] of [
      ['jeanne', 'coquille-de-riviere'],
      ['ambroise', 'galet-veine'],
      ['marthe', 'tesson-de-faience'],
    ] as const) {
      expect(talk(sim, 0, villager)[0]).toBe(`${villager}-voisinage#n1`);
      giveItem(contextOf(sim), 0, item, 1);
      expect(talk(sim, 0, villager)).toEqual([`${villager}-voisinage-merci#a1`]);
      expect(passed(sim, QUEST)).toContain(villager);
    }
  });

  it('ouverte en même temps que l’histoire, elle ne prend rien de ce que l’histoire attend', () => {
    const sim = aubruneAt(content, {
      [ACT_1]: true,
      [ACT_2]: stepsOf(ACT_2).slice(0, stepsOf(ACT_2).indexOf('hache-forgee')),
    });
    clean(sim, [ACT_1, ACT_2]);
    sim.world.progress.quests[QUEST] = {
      chapter: 'les-voisins',
      step: 'jeanne',
      done: false,
      passed: [],
    };
    openStep(sim, 'aubrune.acte2.hache-forgee');
    wait(sim, 0.4);
    const ctx = contextOf(sim);
    for (const [item, count] of [
      ['hache', 1],
      ['pierre', 3],
      ['buche', 2],
    ] as const)
      giveItem(ctx, 0, item, count);
    expect(talk(sim, 0, 'mado')[0]).toMatch(/^mado-(forge|hache)/);
    expect(passed(sim, ACT_2)).toContain('hache-forgee');
    expect(countHeld(sim.world.players[0], 'hache-forgee')).toBe(1);

    // Aucune remise de la suite ne demande un objet qu'une autre étape livre au même habitant.
    const place = content.places.aubrune;
    const mine = new Map<string, string>();
    for (const d of place?.dialogues ?? [])
      for (const n of Object.values(d.nodes))
        if (d.id.endsWith('-voisinage-merci') && n.kind === 'effects')
          for (const e of n.effects) if (e.type === 'take_item') mine.set(d.villager, e.item);
    expect(mine.size).toBe(4);
    for (const quest of Object.values(place?.quests ?? {}))
      for (const step of quest.chapters.flatMap((c) => c.steps))
        for (const c of step.done)
          if (c.type === 'deliver') {
            expect(quest.id).not.toBe(QUEST);
            expect(c.item, `${quest.id}/${step.id}`).not.toBe(mine.get(c.villager));
          }
  });

  it('se joue à deux jusqu’au savon: soufflet, pose, moitiés d’histoire, bruit du bourg', () => {
    const sim = arrival();
    const bring = (p: PlayerIndex, villager: string, item: string): void => {
      giveItem(contextOf(sim), p, item, 1);
      talk(sim, p, villager);
    };
    bring(0, 'jeanne', 'coquille-de-riviere');
    bring(1, 'achille', 'bois-flotte');
    bring(0, 'ambroise', 'galet-veine');
    bring(1, 'marthe', 'tesson-de-faience');
    // Le soufflet: un seul à la forge ne suffit pas.
    visit(sim, 0, 'mado');
    talk(sim, 0, 'mado');
    moveTo(sim, 1, 'pl');
    moveTo(sim, 0, 'mado-foyer');
    wait(sim, 0.4);
    expect(passed(sim, QUEST)).not.toContain('soufflet');
    moveTo(sim, 1, 'mado-foyer');
    wait(sim, 0.4);
    expect(passed(sim, QUEST)).toContain('soufflet');
    talk(sim, 1, 'solange');
    sitBoth(sim, 'banc-place');
    expect(passed(sim, QUEST)).toContain('pose');
    // Honorine: une moitié chacun, jamais les deux au même.
    for (const p of [0, 1] as const) visit(sim, p, 'honorine');
    expect(talk(sim, 1, 'honorine')[0]).toBe('honorine-debut#n1');
    expect(talk(sim, 1, 'honorine')[0]).toBe('honorine-attend#n1');
    expect(talk(sim, 0, 'honorine')[0]).toBe('honorine-suite#n1');
    sitBoth(sim, 'banc-berge');
    expect(passed(sim, QUEST)).toContain('banc');
    expect(talk(sim, 0, 'honorine', 'toi')).toContain('honorine-recolle#toi');
    expect(passed(sim, QUEST)).toEqual(expect.arrayContaining(VISITS));

    // Le second pari attend la nuit à la pension.
    expect(talk(sim, 0, 'jeanne')[0]).not.toContain('bruit');
    sim.world.progress.quests[ACT_1]?.passed?.push(
      'outils',
      'besaces',
      'souper',
      'nuit-pension',
      'abattre',
      'toit',
    );
    wait(sim, 0.4);
    const round = ['jeanne', 'marthe', 'basile', 'honorine', 'firmin', 'mado', 'ambroise'].concat([
      'solange',
      'odette',
      'achille',
      'firmin',
      'firmin',
    ]);
    round.forEach((villager, i) => {
      // Le constat du képi: Firmin veut les deux témoins sur le quai, un seul ne suffit pas.
      if (villager === 'firmin' && round[i - 1] === 'firmin') {
        moveTo(sim, 1, 'pl');
        moveTo(sim, 0, 'quai');
        wait(sim, 0.4);
        expect(passed(sim, QUEST)).not.toContain('bruit-temoins');
        moveTo(sim, 1, 'quai');
        // Firmin déjeune: pas de témoins sans képi (BT08).
        const now = sim.world.minutes;
        sim.world.minutes = 13 * 60;
        wait(sim, 0.4);
        expect(passed(sim, QUEST)).not.toContain('bruit-temoins');
        expect(objectiveOf(sim, 'bruit-temoins')).toMatch(/Firmin a quitté le quai/);
        sim.world.minutes = now;
        wait(sim, 0.4);
        expect(passed(sim, QUEST)).toContain('bruit-temoins');
      }
      const player: PlayerIndex = i % 2 === 0 ? 0 : 1;
      let first = '';
      // L'histoire principale passe devant: on reparle au besoin.
      for (let n = 0; n < 4 && !first.startsWith('bruit-'); n++)
        first = talk(sim, player, villager, 'merci')[0] ?? '';
      expect(first).toMatch(new RegExp(`^bruit-${villager}`));
    });
    // Le constat: un exemplaire par témoin, chacun remet le sien; un seul ne fait pas les deux.
    expect(sim.world.players.map((p) => countHeld(p, CONSTAT))).toEqual([1, 1]);
    expect(talk(sim, 0, 'honorine')).toEqual([
      'bruit-honorine-dementi#n1',
      'bruit-honorine-dementi#n2',
    ]);
    expect(countHeld(sim.world.players[0], CONSTAT)).toBe(0);
    expect(talk(sim, 0, 'ambroise')[0]).not.toContain('dementi');
    expect(passed(sim, QUEST)).not.toContain('bruit-ambroise-dementi');
    expect(talk(sim, 1, 'ambroise')[0]).toBe('bruit-ambroise-dementi#n1');
    expect(countHeld(sim.world.players[1], CONSTAT)).toBe(0);
    // Chacun n'a entendu qu'une version, et ne peut raconter que celle-là: il faut les deux.
    expect(talk(sim, 0, 'jeanne')[0]).toBe('bruit-jeanne-version-honorine#n1');
    expect(objectiveOf(sim, 'bruit-jeanne-versions')).toMatch(/manque celle d'Ambroise/);
    expect(talk(sim, 0, 'jeanne')[0]).not.toContain('bruit-');
    expect(passed(sim, QUEST)).not.toContain('bruit-jeanne-versions');
    // La seconde version: Jeanne a déjà l'autre, elle ne la réclame pas (BH03).
    expect(talk(sim, 1, 'jeanne')[0]).toBe('bruit-jeanne-version-ambroise#n2');
    // Le démenti a relancé le bruit: Jeanne fête ce qu'il est devenu.
    expect(talk(sim, 0, 'jeanne')[0]).toBe('bruit-jeanne-gagne#n1');
    expect(sim.world.progress.quests[QUEST]?.done).toBe(true);
    for (const p of sim.world.players) expect(countHeld(p, 'savon-parfume')).toBe(1);
  });

  it('celui qui n’a pas livré est salué aussi, une fois: le bourg connaît les deux', () => {
    const sim = arrival();
    const gifts = [
      ['jeanne', 'coquille-de-riviere'],
      ['achille', 'bois-flotte'],
      ['ambroise', 'galet-veine'],
      ['marthe', 'tesson-de-faience'],
    ] as const;
    gifts.forEach(([villager, item], i) => {
      const giver: PlayerIndex = i % 2 === 0 ? 0 : 1;
      const other: PlayerIndex = giver === 0 ? 1 : 0;
      giveItem(contextOf(sim), giver, item, 1);
      expect(talk(sim, giver, villager)).toContain(`${villager}-voisinage-merci#a1`);
      expect(talk(sim, giver, villager)[0]).not.toContain('voisinage');
      expect(talk(sim, other, villager)[0]).toBe(`${villager}-voisinage-apres#n1`);
      expect(talk(sim, other, villager)[0]).not.toContain('voisinage');
    });
  });

  it('Achille parti pêcher sur l’Île: l’objectif y envoie, le soir non (BT07)', () => {
    const sim = arrival();
    expect(objectiveOf(sim, 'achille')).toMatch(/au fournil/);
    remember(contextOf(sim), 'aubrune.acte2.lecon', 'fait', 'duo');
    sim.world.minutes = 600;
    expect(objectiveOf(sim, 'achille')).toMatch(/à la fosse, sur l'Île/);
    sim.world.minutes = 1100;
    expect(objectiveOf(sim, 'achille')).toMatch(/au fournil/);
    remember(contextOf(sim), 'aubrune.acte2.fosse', 'fait', 'duo');
    sim.world.minutes = 600;
    expect(objectiveOf(sim, 'achille')).toMatch(/au fournil/);
  });

  it('la tournée du bruit suit Achille à la fosse (BT07), et le képi attend le lendemain des fêtes (BT08)', () => {
    const all = content.places.aubrune?.quests[QUEST]?.chapters.flatMap((c) => c.steps) ?? [];
    const upTo = (id: string): string[] =>
      all
        .slice(
          0,
          all.findIndex((s) => s.id === id),
        )
        .map((s) => s.id);
    const sim = arrival();
    const state = sim.world.progress.quests[QUEST];
    if (state === undefined) throw new Error(QUEST);
    state.passed = upTo('bruit-achille');
    sim.world.minutes = 600;
    expect(objectiveOf(sim, 'bruit-achille')).toMatch(/au fournil/);
    remember(contextOf(sim), 'aubrune.acte2.lecon', 'fait', 'duo');
    expect(objectiveOf(sim, 'bruit-achille')).toMatch(/à la fosse, sur l'Île/);

    state.passed = upTo('bruit-temoins');
    // Les fêtes viennent après l'acte 3: le jour de celle des barrières, puis le lendemain.
    remember(contextOf(sim), 'aubrune.acte3.fini', true, 'duo');
    const feast = Array.from({ length: 60 }, (_, d) => d + 1).find((d) =>
      eventsOn(sim, 'aubrune', d).some((e) => e.id === 'fete-des-barrieres-fleuries'),
    );
    if (feast === undefined) throw new Error('fête absente');
    sim.world.common.day = feast;
    sim.world.minutes = 700;
    for (const p of [0, 1] as const) moveTo(sim, p, 'quai');
    wait(sim, 0.4);
    expect(objectiveOf(sim, 'bruit-temoins')).toMatch(/C'est la fête/);
    expect(passed(sim, QUEST)).not.toContain('bruit-temoins');
    sim.world.common.day = feast + 1;
    wait(sim, 0.4);
    expect(passed(sim, QUEST)).toContain('bruit-temoins');
  });

  it('négligée, chaque demande se dit une fois à chacun et ne cache plus rien', () => {
    const sim = arrival();
    for (const villager of ['jeanne', 'achille', 'ambroise', 'marthe']) {
      for (const p of [0, 1] as const)
        expect(talk(sim, p, villager)[0]).toBe(`${villager}-voisinage#n1`);
      expect(talk(sim, 0, villager)[0]).not.toContain('voisinage');
    }
  });

  for (const villager of ['ambroise', 'honorine'] as const)
    it(`les deux devant ${villager} au même pas: un seul constat part, la suite se finit (BG01)`, () => {
      const sim = atDenials();
      for (const p of [0, 1] as const) {
        visit(sim, p, villager);
        expect(startTalk(contextOf(sim), p, villager)).toBe(true);
        expect(sim.world.players[p].talk?.dialogue).toBe(`bruit-${villager}-dementi`);
      }
      // Chacun passe la réplique au même pas.
      const next = (player: PlayerIndex) => ({ player, intent: { type: 'talk_next' } as const });
      advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], [next(0), next(1)]);
      const held = sim.world.players.map((p) => countHeld(p, CONSTAT));
      expect(held).toEqual([0, 1]);
      for (const p of [0, 1] as const) act(sim, p, { type: 'talk_close' });
      wait(sim, 0.4);
      const other = villager === 'ambroise' ? 'honorine' : 'ambroise';
      expect(talk(sim, 1, other)[0]).toBe(`bruit-${other}-dementi#n1`);
      expect(passed(sim, QUEST)).toContain(`bruit-${other}-dementi`);
    });

  it('Jeanne ne réclame l’autre version que si elle lui manque (BH03)', () => {
    const lines = (id: string): Record<string, string> =>
      Object.fromEntries(
        Object.entries(
          content.places.aubrune?.dialogues.find((d) => d.id === id)?.nodes ?? {},
        ).flatMap(([key, n]) => (n.kind === 'line' ? [[key, n.text]] : [])),
      );
    for (const witness of ['ambroise', 'honorine']) {
      const told = lines(`bruit-jeanne-version-${witness}`);
      expect(told.n1).toMatch(/l'autre version \?/);
      expect(told.n2).toMatch(/je recolle les deux/);
      expect(told.n2).not.toMatch(/l'autre version/);
    }
  });

  it('plus un seul constat: l’objectif le dit, Firmin en redonne un, un seul (BG01)', () => {
    const sim = atDenials();
    for (const p of sim.world.players)
      expect(removeAccepted(sim.content, p, CONSTAT, 1)).toBe(true);
    expect(objectiveOf(sim, 'bruit-ambroise-dementi')).toMatch(/Plus un seul constat/);
    // Les deux le demandent au même pas.
    for (const p of [0, 1] as const) {
      visit(sim, p, 'firmin');
      const again = content.places.aubrune?.dialogues.find(
        (d) => d.id === 'bruit-firmin-constat-encore',
      );
      expect(startTalk(contextOf(sim), p, 'firmin', again)).toBe(true);
    }
    const next = (player: PlayerIndex) => ({ player, intent: { type: 'talk_next' } as const });
    advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], [next(0), next(1)]);
    expect(sim.world.players.map((p) => countHeld(p, CONSTAT))).toEqual([1, 0]);
    for (const p of [0, 1] as const) act(sim, p, { type: 'talk_close' });
    expect(objectiveOf(sim, 'bruit-ambroise-dementi')).toMatch(/Un constat chacun/);
    expect(talk(sim, 1, 'firmin')[0]).not.toContain('constat-encore');
    expect(talk(sim, 0, 'ambroise')[0]).toBe('bruit-ambroise-dementi#n1');
    expect(talk(sim, 1, 'firmin')[0]).toBe('bruit-firmin-constat-encore#n1');
  });

  it('une version que personne n’a entendue se raconte quand même (BG05)', () => {
    const sim = atDenials();
    const state = sim.world.progress.quests[QUEST];
    state?.passed?.push('bruit-ambroise-dementi', 'bruit-honorine-dementi');
    wait(sim, 0.4);
    expect(talk(sim, 0, 'jeanne')[0]).toMatch(/^bruit-jeanne-version-/);
    expect(talk(sim, 0, 'jeanne')[0]).toMatch(/^bruit-jeanne-version-/);
    wait(sim, 0.4);
    expect(passed(sim, QUEST)).toContain('bruit-jeanne-versions');
  });

  it('le matin de la fête des barrières, dès que Firmin quitte le quai, le képi attend (BW07)', () => {
    const steps = content.places.aubrune?.quests[QUEST]?.chapters.flatMap((c) => c.steps) ?? [];
    const sim = arrival();
    const state = sim.world.progress.quests[QUEST];
    if (state === undefined) throw new Error(QUEST);
    state.passed = steps
      .slice(
        0,
        steps.findIndex((s) => s.id === 'bruit-temoins'),
      )
      .map((s) => s.id);
    remember(contextOf(sim), 'aubrune.acte3.fini', true, 'duo');
    const feast = Array.from({ length: 60 }, (_, d) => d + 1).find((d) =>
      eventsOn(sim, 'aubrune', d).some((e) => e.id === 'fete-des-barrieres-fleuries'),
    );
    if (feast === undefined) throw new Error('fête absente');
    sim.world.common.day = feast;
    sim.world.minutes = 9 * 60 + 20;
    for (const p of [0, 1] as const) moveTo(sim, p, 'quai');
    wait(sim, 0.4);
    expect(passed(sim, QUEST)).not.toContain('bruit-temoins');
    expect(objectiveOf(sim, 'bruit-temoins')).toMatch(/C'est la fête/);
    // Avant 9 h 15, il est encore à son poste.
    sim.world.minutes = 8 * 60;
    wait(sim, 0.4);
    expect(passed(sim, QUEST)).toContain('bruit-temoins');
  });

  /** Les visites ouvertes, Honorine pas encore entendue. */
  function atHonorine(): Sim {
    const sim = arrival();
    sim.world.minutes = 600;
    wait(sim, 0.4);
    return sim;
  }
  const half = (p: PlayerIndex): string => `aubrune.voisins.honorine-moitie.j${String(p)}`;

  it('les deux devant Honorine au même pas: une moitié chacun, l’étape se franchit (BJ01)', () => {
    const sim = atHonorine();
    for (const p of [0, 1] as const) {
      visit(sim, p, 'honorine');
      const debut = content.places.aubrune?.dialogues.find((d) => d.id === 'honorine-debut');
      expect(startTalk(contextOf(sim), p, 'honorine', debut)).toBe(true);
    }
    const next = (player: PlayerIndex) => ({ player, intent: { type: 'talk_next' } as const });
    // La fin vient dans la même conversation, sans refermer ni reparler.
    advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], [next(0), next(1)]);
    expect(sim.world.players.map((p) => p.talk?.node)).toEqual(['n2', 'fin-1']);
    const { memory } = sim.world.progress;
    expect([memory[half(0)]?.v, memory[half(1)]?.v]).toEqual([true, undefined]);
    for (const p of [0, 1] as const) act(sim, p, { type: 'talk_close' });
    // Fermer sur la réplique qui conclut ne perd rien: le fait est déjà écrit (BM06).
    wait(sim, 0.4);
    expect(passed(sim, QUEST)).toContain('honorine');
  });

  it('sans l’aiguillage, la garde seule ne donne qu’une moitié (BJ01)', () => {
    const debut = content.places.aubrune?.dialogues.find((d) => d.id === 'honorine-debut');
    if (debut?.nodes.dit === undefined) throw new Error('honorine-debut');
    // Tout droit au don, avec la garde du dialogue, puis sans aucune garde écrite.
    for (const when of [debut.when, debut.when.filter((c) => c.type !== 'not')]) {
      const sim = atHonorine();
      for (const p of [0, 1] as const)
        startTalk(contextOf(sim), p, 'honorine', {
          ...debut,
          when,
          start: 'dit',
          nodes: { dit: debut.nodes.dit },
        });
      const { memory } = sim.world.progress;
      expect([memory[half(0)]?.v, memory[half(1)]?.v]).toEqual([true, undefined]);
    }
  });

  for (const player of [0, 1] as const)
    it(`une partie où les deux ont eu le début: J${String(player + 1)} entend quand même la fin (BJ01)`, () => {
      const sim = atHonorine();
      remember(contextOf(sim), 'aubrune.voisins.honorine-debut', true, 'duo');
      for (const p of [0, 1] as const) remember(contextOf(sim), half(p), true, p);
      const said = talk(sim, player, 'honorine');
      expect(said[0]).toBe('honorine-suite#n1');
      // Il a déjà eu le début d'elle: elle ne l'envoie pas le redemander (BN05).
      expect(said).toContain('honorine-suite#n3');
      wait(sim, 0.4);
      expect(passed(sim, QUEST)).toContain('honorine');
    });

  it('les deux versions racontées en même temps: la seconde n’est pas réclamée pour rien (BH03)', () => {
    const sim = atDenials();
    sim.world.progress.quests[QUEST]?.passed?.push(
      'bruit-ambroise-dementi',
      'bruit-honorine-dementi',
    );
    remember(contextOf(sim), 'aubrune.bruit.ambroise-entendu.j0', true, 0);
    remember(contextOf(sim), 'aubrune.bruit.honorine-entendu.j1', true, 1);
    wait(sim, 0.4);
    for (const p of [0, 1] as const) {
      visit(sim, p, 'jeanne');
      expect(startTalk(contextOf(sim), p, 'jeanne')).toBe(true);
    }
    const next = (player: PlayerIndex) => ({ player, intent: { type: 'talk_next' } as const });
    advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], [next(0), next(1)]);
    expect(sim.world.players[1].talk?.node).toBe('n3');
    for (const p of [0, 1] as const) act(sim, p, { type: 'talk_close' });
    wait(sim, 0.4);
    expect(passed(sim, QUEST)).toContain('bruit-jeanne-versions');
  });

  it('sa part dite, ni repère ni bulle: c’est au tour de l’autre (BP04)', () => {
    const quiet = (sim: Sim) => {
      const { aubrune } = sim.content.places;
      if (aubrune === undefined) throw new Error('aubrune');
      return {
        world: sim.world,
        content: { ...sim.content, places: { aubrune: { ...aubrune, dialogues: [] } } },
      };
    };
    const seen = (sim: Sim, step: string, chapter: string, villager: string) => {
      Object.assign(sim.world.progress.quests[QUEST] ?? {}, { chapter, step });
      return ([0, 1] as const).map((p) => [
        journal(sim.world, sim.content, p)
          .find((q) => q.quest === QUEST)
          ?.steps.find((s) => s.id === step)?.objective,
        hasSomethingFor(quiet(sim), villager, p),
      ]);
    };
    const tale = atHonorine();
    remember(contextOf(tale), 'aubrune.voisins.honorine-debut', true, 'duo');
    remember(contextOf(tale), half(0), true, 0);
    const chapter = content.places.aubrune?.quests[QUEST]?.chapters[0]?.id ?? '';
    expect(seen(tale, 'honorine', chapter, 'honorine')).toEqual([
      [expect.stringMatching(/^Tu as le début/), false],
      [expect.stringMatching(/^Honorine a une histoire/), true],
    ]);

    const sim = atDenials();
    sim.world.progress.quests[QUEST]?.passed?.push(
      'bruit-ambroise-dementi',
      'bruit-honorine-dementi',
    );
    remember(contextOf(sim), 'aubrune.bruit.ambroise-entendu.j0', true, 0);
    remember(contextOf(sim), 'aubrune.bruit.honorine-entendu.j1', true, 1);
    remember(contextOf(sim), 'aubrune.bruit.version-ambroise-dite', true, 'duo');
    expect(seen(sim, 'bruit-jeanne-versions', 'le-bruit', 'jeanne')).toEqual([
      [expect.stringMatching(/c'est à ta moitié de la raconter/), false],
      [expect.stringMatching(/à qui l'a entendue/), true],
    ]);
  });

  it('qui a déjà sa moitié: ni bulle ni repère sur Honorine, avec tous ses dialogues (BP04)', () => {
    const sim = atHonorine();
    for (const p of [0, 1] as const) act(sim, p, { type: 'quest_track', quest: QUEST });
    // Les autres visites sont faites: le repère ne peut mener que chez Honorine.
    const state = sim.world.progress.quests[QUEST];
    const visits = content.places.aubrune?.quests[QUEST]?.chapters[0]?.steps.map((s) => s.id) ?? [];
    if (state === undefined) throw new Error(QUEST);
    Object.assign(state, {
      step: 'honorine',
      passed: visits
        .slice(0, visits.length)
        .filter((id) => VISITS.includes(id) && id !== 'honorine'),
    });
    const at = (p: PlayerIndex) => [
      hasSomethingFor(sim, 'honorine', p),
      glanceTarget(sim.world, sim.content, p)?.target.id === 'honorine',
    ];
    expect([at(0), at(1)]).toEqual([
      [true, true],
      [true, true],
    ]);
    talk(sim, 0, 'honorine');
    expect(pickDialogue(sim, 0, 'honorine')?.id).toBe('honorine-attend');
    expect([at(0), at(1)]).toEqual([
      [false, false],
      [true, true],
    ]);
  });

  it('Honorine écoutée ensemble: chacun relit sa moitié au carnet (BP05)', () => {
    const sim = atHonorine();
    for (const p of [0, 1] as const) {
      visit(sim, p, 'honorine');
      startTalk(contextOf(sim), p, 'honorine');
    }
    const next = (player: PlayerIndex) => ({ player, intent: { type: 'talk_next' } as const });
    for (let i = 0; i < 4; i++)
      advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], [next(0), next(1)]);
    wait(sim, 0.4);
    const story = toldStories(sim.world, sim.content, QUEST).find((s) => s.id === 'honorine-debut');
    if (story === undefined) throw new Error('récit');
    const read = (p: PlayerIndex) => JSON.stringify(toldLines(sim.world, sim.content, p, story));
    expect(read(0)).toContain('La fin, je la garde');
    expect(read(1)).toContain('deux tasses');
    expect(read(1)).not.toContain('La fin, je la garde');
  });

  it.each([
    ['honorine-suite', 'n1', 'aubrune.voisins.honorine-suite', 'honorine'],
    ['bruit-jeanne-version-ambroise', 'n2', 'aubrune.bruit.version-ambroise-dite', 'jeanne'],
    ['bruit-jeanne-version-ambroise', 'n3', 'aubrune.bruit.version-ambroise-dite', 'jeanne'],
    ['bruit-jeanne-version-honorine', 'n2', 'aubrune.bruit.version-honorine-dite', 'jeanne'],
    ['bruit-jeanne-version-honorine', 'n3', 'aubrune.bruit.version-honorine-dite', 'jeanne'],
  ] as const)('%s, fermé sur %s: le fait est déjà écrit (BM06)', (id, node, key, villager) => {
    const sim = atDenials();
    const ctx = contextOf(sim);
    Reflect.deleteProperty(sim.world.progress.memory, key);
    const dialogue = content.places.aubrune?.dialogues.find((d) => d.id === id);
    if (dialogue === undefined) throw new Error(id);
    // La réplique d'entrée est celle d'avant: on arrive au nœud par le chemin des données.
    const before = Object.entries(dialogue.nodes).find(
      ([, n]) => n.kind === 'effects' && n.next === node,
    )?.[0];
    if (before === undefined) throw new Error(`${id}: rien n'écrit avant ${node}`);
    visit(sim, 0, villager);
    expect(startTalk(ctx, 0, villager, { ...dialogue, start: before })).toBe(true);
    expect(sim.world.players[0].talk?.node).toBe(node);
    act(sim, 0, { type: 'talk_close' });
    expect(sim.world.progress.memory[key]?.v).toBe(true);
  });

  it('la carte du carnet: sans constat sur soi, aucune marque sur Ambroise (BM03)', () => {
    const sim = atDenials();
    for (const p of [0, 1] as const) act(sim, p, { type: 'quest_track', quest: QUEST });
    const marks = () =>
      ([0, 1] as const).map(
        (p) =>
          worldSources(sim.content)
            .quests(sim.world, p)
            .find((q) => q.id === QUEST)?.target ?? null,
      );
    expect(marks()).toEqual([expect.anything(), expect.anything()]);
    removeAccepted(sim.content, sim.world.players[0], CONSTAT, 1);
    expect(marks()).toEqual([null, expect.anything()]);
  });

  it('la version d’Honorine d’abord, celle d’Ambroise en second: même réplique (BH03)', () => {
    const sim = atDenials();
    sim.world.progress.quests[QUEST]?.passed?.push(
      'bruit-ambroise-dementi',
      'bruit-honorine-dementi',
    );
    remember(contextOf(sim), 'aubrune.bruit.honorine-entendu.j0', true, 0);
    remember(contextOf(sim), 'aubrune.bruit.ambroise-entendu.j1', true, 1);
    wait(sim, 0.4);
    for (const p of [0, 1] as const) {
      visit(sim, p, 'jeanne');
      expect(startTalk(contextOf(sim), p, 'jeanne')).toBe(true);
    }
    expect(sim.world.players[1].talk?.dialogue).toBe('bruit-jeanne-version-ambroise');
    const next = (player: PlayerIndex) => ({ player, intent: { type: 'talk_next' } as const });
    advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], [next(0), next(1)]);
    expect(sim.world.players[1].talk?.node).toBe('n3');
  });

  it('un seul constat: le repère et la bulle suivent celui qui l’a en poche (BM03, BI04)', () => {
    const sim = atDenials();
    for (const p of [0, 1] as const) act(sim, p, { type: 'quest_track', quest: QUEST });
    const state = sim.world.progress.quests[QUEST];
    if (state === undefined) throw new Error(QUEST);
    Object.assign(state, { chapter: 'le-bruit', step: 'bruit-ambroise-dementi' });
    // Sans aucun dialogue en attente: seule l'étape du constat peut allumer la bulle.
    const { aubrune } = sim.content.places;
    if (aubrune === undefined) throw new Error('aubrune');
    const quiet = {
      world: sim.world,
      content: { ...sim.content, places: { aubrune: { ...aubrune, dialogues: [] } } },
    };
    const waits = (villager: string) =>
      ([0, 1] as const).map((p) => hasSomethingFor(quiet, villager, p));
    expect(waits('ambroise')).toEqual([true, true]);
    removeAccepted(sim.content, sim.world.players[0], CONSTAT, 1);
    expect(glanceTarget(sim.world, sim.content, 0)).toBeNull();
    expect(objectiveOf(sim, 'bruit-ambroise-dementi')).toMatch(/pas de constat sur toi/);
    expect(glanceTarget(sim.world, sim.content, 1)?.target.id).toBe('ambroise');
    expect(waits('ambroise')).toEqual([false, true]);
    removeAccepted(sim.content, sim.world.players[1], CONSTAT, 1);
    expect(waits('ambroise')).toEqual([false, false]);
    expect(waits('firmin')).toEqual([true, true]);
  });

  it('plus de constat: le repère mène chez Firmin, pas chez le témoin (BI04)', () => {
    const sim = atDenials();
    act(sim, 0, { type: 'quest_track', quest: QUEST });
    expect(glanceTarget(sim.world, sim.content, 0)?.target.id).toBe('ambroise');
    for (const p of sim.world.players) removeAccepted(sim.content, p, CONSTAT, 1);
    expect(glanceTarget(sim.world, sim.content, 0)?.target.id).toBe('firmin');
  });
});
