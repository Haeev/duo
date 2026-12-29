// Audit du 28 décembre, C40 et C41: le premier jour a de quoi faire avant le lit, et le coucher à
// deux ne fait plus manquer une scène de 5 h 12.
import { describe, expect, it } from 'vitest';
import { promptModel } from '../src/interface/modeles';
import { journal } from '../src/simulation/quetes/lecture';
import { countHeld } from '../src/simulation/regles/conditions';
import { recall, playerFactKey } from '../src/simulation/regles/memoire';
import { RULES } from '../src/simulation/regles/reglages';
import { step as advance, type Sim } from '../src/simulation/noyau/pas';
import { aimOf } from '../src/simulation/briques/visee';
import { STORY } from '../src/simulation/quetes/reglages';
import { alarmAnswer, alarmIsSet } from '../src/simulation/scenes/reveil';
import { isLying, lieDown, standBy } from './aides-prologue';
import { standUp } from '../src/simulation/briques/postures';
import { act, contextOf, wait } from './aides-l3';
import { idleInput } from '../src/simulation/noyau/entrees';
import { playThrough, sceneNow } from './aides-scenes';
import {
  ACT_1,
  ACT_3,
  aubruneAt,
  aubruneContent,
  moveTo,
  openStep,
  passed,
  readScenes,
  talk,
} from './aides-suites-aubrune';
import { obstaclesOnly } from './aides-scenes';

const content = obstaclesOnly(aubruneContent());
const stepsOf = (quest: string): string[] =>
  content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [];
const objective = (quest: string, step: string): string =>
  content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps).find((s) => s.id === step)
    ?.objective ?? '';

describe('le premier jour', () => {
  it('la toilette faite, les outils de Basile s’ouvrent avec le souper, sans attendre la nuit', () => {
    const sim = aubruneAt(content, { [ACT_1]: ['quai', 'lettre', 'maison', 'pension'] });
    wait(sim, 0.5);
    const steps = journal(sim.world, sim.content, 0)
      .find((q) => q.quest === ACT_1)
      ?.steps.map((s) => s.id);
    expect(steps).toEqual(['outils', 'souper']);
    talk(sim, 0, 'basile', 'merci');
    expect(countHeld(sim.world.players[0], 'beche')).toBe(1);
    expect(sim.world.common.day).toBe(1);
  });

  it('le lit attend toujours 15 h, et l’objectif dit quoi faire d’ici là', () => {
    expect(content.settings.clock.sleepFrom).toBe(15 * 60);
    for (const step of ['nuit-pension', 'premiere-nuit'])
      expect(objective(ACT_1, step)).toMatch(/\{coucher\}.*D'ici là/);
  });

  it('dormir avant de souper compte: au matin, la soupe prise, la nuit est faite', () => {
    const sim = aubruneAt(content, { [ACT_1]: ['quai', 'lettre', 'maison', 'pension', 'pompe'] });
    wait(sim, 0.3);
    sim.world.minutes = 15 * 60 + 5;
    for (const p of [0, 1] as const) lieDown(sim, p, `lit-pension-${String(p + 1)}`);
    wait(sim, 0.3);
    expect(Math.floor(sim.world.minutes)).toBe(6 * 60);
    sim.world.minutes = 7 * 60 + 30;
    talk(sim, 0, 'odette', 'merci');
    expect(passed(sim, ACT_1)).toEqual(expect.arrayContaining(['souper', 'nuit-pension']));
  });

  it('l’histoire garde sa nuit à la pension: le toit, les poules et la première nuit viennent après', () => {
    const day1 = stepsOf(ACT_1).filter((id) =>
      ['quai', 'lettre', 'maison', 'pension', 'pompe', 'outils', 'debroussailler', 'besaces']
        .concat('graines', 'potager', 'souper')
        .includes(id),
    );
    const sim = aubruneAt(content, { [ACT_1]: day1 });
    for (const p of [0, 1] as const) sim.world.players[p].needs.sleep = 100;
    wait(sim, 0.3);
    const open = journal(sim.world, sim.content, 0).find((q) => q.quest === ACT_1)?.steps;
    expect(open?.map((s) => s.id)).toEqual(['nuit-pension']);
  });
});

describe('le réveil de 5 h', () => {
  const NIGHTS = [
    { step: 'pose-longue', key: 'aubrune.acte3.pose-longue', scene: 'la-pose-longue', at: 'pn-s' },
    { step: 'veillee', key: 'aubrune.acte3.veillee', scene: 'l-autorail-creme', at: 'pn-s' },
    { step: 'depart', key: 'aubrune.acte3.depart', scene: 'en-voiture', at: 'quai' },
  ] as const;

  function evening(step: string, key: string): Sim {
    const sim = aubruneAt(content, {
      [ACT_3]: stepsOf(ACT_3).slice(0, stepsOf(ACT_3).indexOf(step)),
    });
    openStep(sim, key);
    sim.world.minutes = 21 * 60;
    return sim;
  }
  /** Se couche à deux; `alarm`: le premier couché, ce joueur, met le réveil avant que l'autre s'allonge. */
  function toBed(sim: Sim, alarm: 0 | 1 | null = null): void {
    for (const p of alarm === 1 ? ([1, 0] as const) : ([0, 1] as const)) {
      rest(sim, p);
      if (p === alarm) act(sim, p, { type: 'act' });
    }
  }
  /** S'allonge, et laisse passer le court délai où un appui ne répond pas encore. */
  function rest(sim: Sim, player: 0 | 1): void {
    lieDown(sim, player, `lit-pension-${String(player + 1)}`);
    wait(sim, 0.5);
  }

  for (const { step, key, scene, at } of NIGHTS) {
    it(`${step}: couchés à deux, debout à 5 h, et la scène se joue à 5 h 12`, () => {
      const sim = evening(step, key);
      const day = sim.world.common.day;
      // Le départ se choisit: le réveil se met au coucher.
      toBed(sim, step === 'depart' ? 0 : null);
      expect(Math.floor(sim.world.minutes)).toBe(5 * 60);
      expect(sim.world.common.day).toBe(day);
      for (const p of [0, 1] as const) {
        expect(isLying(sim, p)).toBe(false);
        expect(sim.world.players[p].needs.sleep).toBeGreaterThan(80);
      }
      for (const p of [0, 1] as const) moveTo(sim, p, at);
      wait(sim, 26);
      expect(sim.world.common.story?.scene?.id).toBe(scene);
    });

    it(`${step}: l’objectif dit qu’on peut dormir et à quelle heure sonne le réveil`, () => {
      expect(objective(ACT_3, step)).toMatch(
        step === 'depart'
          ? /mets le réveil une fois au lit: il sonne à 5 h\./
          : /couche.* à deux.*réveil sonnera à 5 h\./,
      );
    });
  }

  it('final manqué, puis recouchés: le réveil sonne de nouveau, et la scène se joue jusqu’au bout', () => {
    const sim = evening('veillee', 'aubrune.acte3.veillee');
    toBed(sim);
    for (const p of [0, 1] as const) moveTo(sim, p, 'pn-s');
    wait(sim, 27);
    expect(sceneNow(sim)?.id).toBe('l-autorail-creme');
    // Ils s'en vont sans avoir touché à la barrière: l'heure passe, la scène s'efface.
    for (const p of [0, 1] as const) moveTo(sim, p, 'portail');
    sim.world.minutes = 700;
    let missed = false;
    for (let i = 0; i < 90 * 30 && !missed; i++) {
      const heard = act(sim, 0, { type: 'scene_next' });
      missed = heard.some((e) => e.type === 'scene_ended' && e.missed === 'away');
    }
    expect(missed).toBe(true);
    sim.world.minutes = 21 * 60;
    for (const p of [0, 1] as const) sim.world.players[p].needs.sleep = 40;
    toBed(sim);
    expect(Math.floor(sim.world.minutes)).toBe(5 * 60);
    for (const p of [0, 1] as const) moveTo(sim, p, 'pn-s');
    wait(sim, 27);
    expect(sceneNow(sim)?.id).toBe('l-autorail-creme');
    expect(playThrough(sim, 'l-autorail-creme')).toBe(true);
  });

  it('qui se recouche après le réveil ne paie pas la nuit deux fois, et se lève à 6 h', () => {
    const sim = evening('depart', 'aubrune.acte3.depart');
    toBed(sim, 0);
    const before = sim.world.players.map((p) => ({ ...p.needs }));
    const day = sim.world.common.day;
    toBed(sim);
    expect(sim.world.common.day).toBe(day + 1);
    for (const p of [0, 1] as const) {
      const { hunger, hygiene } = sim.world.players[p].needs;
      expect((before[p]?.hunger ?? 0) - hunger).toBeLessThan(3);
      expect((before[p]?.hygiene ?? 0) - hygiene).toBeLessThan(3);
    }
  });

  for (const first of [0, 1] as const)
    it(`départ, deux soirs de suite: J${String(first + 1)} se couche d’abord et choisit`, () => {
      const sim = evening('depart', 'aubrune.acte3.depart');
      const beds = ['lit-pension-1', 'lit-pension-2'] as const;
      const other = first === 0 ? 1 : 0;
      const evenings = (): void => {
        // Le matin, encore au lit: aucune question, elle ne se pose qu'au coucher.
        for (const p of [0, 1] as const) {
          if (isLying(sim, p)) expect(aimOf(sim, p)).toBeNull();
          standUp(contextOf(sim), p);
        }
        sim.world.minutes = 21 * 60;
        wait(sim, 0.1);
      };
      // Premier soir: la question se pose à qui est couché, pas à qui est debout. Sans réponse, la
      // nuit attend, même à deux au lit; « dormir » la fait sauter jusqu'à 6 h.
      let day = sim.world.common.day;
      lieDown(sim, first, beds[first]);
      expect(aimOf(sim, first)).toMatchObject({ action: 'alarm', verb: 'Réveil pour le train' });
      expect(aimOf(sim, other)?.action).not.toBe('alarm');
      const keys = { act: 'Espace', board: 'Espace', confirm: 'Entrée' };
      const bubble = promptModel(content, sim.world, first, aimOf(sim, first), keys);
      expect(bubble).toMatchObject({
        verb: 'Réveil pour le train',
        second: { key: 'Entrée', verb: 'Dormir sans réveil' },
        refusal: null,
      });
      lieDown(sim, other, beds[other]);
      wait(sim, 2);
      expect(sim.world.common.day).toBe(day);
      expect(Math.floor(sim.world.minutes / 60)).toBe(21);
      for (const p of [0, 1] as const) {
        expect(isLying(sim, p)).toBe(true);
        expect(aimOf(sim, p)).toMatchObject({ action: 'alarm', second: 'Dormir sans réveil' });
      }
      expect(act(sim, other, { type: 'alarm_decline' })).toContainEqual(
        expect.objectContaining({ type: 'alarm_set', player: other, answer: 'sleep' }),
      );
      wait(sim, 0.1);
      expect(sim.world.common.day).toBe(day + 1);
      expect(Math.floor(sim.world.minutes)).toBe(6 * 60);
      // Second soir: mis, coupé, remis; l'événement part aux deux, et 5 h sonnent.
      evenings();
      day = sim.world.common.day;
      rest(sim, first);
      const set = act(sim, first, { type: 'act' });
      expect(set).toContainEqual(
        expect.objectContaining({ type: 'alarm_set', player: first, answer: 'set', minutes: 300 }),
      );
      expect(isLying(sim, first)).toBe(true);
      // Mis: Espace n'y touche plus, Entrée le coupe, et la question se repose.
      expect(aimOf(sim, first)?.second).toBeUndefined();
      expect(aimOf(sim, first)).toMatchObject({ verb: 'Couper le réveil', byConfirm: true });
      expect(promptModel(content, sim.world, first, aimOf(sim, first), keys)).toMatchObject({
        key: 'Entrée',
      });
      act(sim, first, { type: 'act' });
      expect(alarmIsSet(sim)).toBe(true);
      act(sim, first, { type: 'alarm_cut' });
      expect(alarmIsSet(sim)).toBe(false);
      // Entrée en double: le second appui ne répond pas à la question qui se repose (BF03).
      act(sim, first, { type: 'alarm_decline' });
      expect(alarmAnswer({ content, world: sim.world })).toBeNull();
      wait(sim, STORY.alarmGuardSeconds);
      expect(aimOf(sim, first)?.second).toBe('Dormir sans réveil');
      act(sim, first, { type: 'act' });
      lieDown(sim, other, beds[other]);
      wait(sim, 0.3);
      expect(sim.world.common.day).toBe(day);
      expect(Math.floor(sim.world.minutes)).toBe(5 * 60);
      // Il ne vaut que pour une nuit: le troisième soir, la question se repose.
      wait(sim, 0.1);
      expect(alarmIsSet(sim)).toBe(false);
      toBed(sim);
      evenings();
      day = sim.world.common.day;
      toBed(sim);
      expect(sim.world.common.day).toBe(day);
      expect(aimOf(sim, first)?.verb).toBe('Réveil pour le train');
    });

  for (const answer of ['act', 'alarm_decline'] as const)
    for (const player of [0, 1] as const)
      it(`départ, couchés ensemble sans réponse: J${String(player + 1)} répond (${answer}), la nuit saute`, () => {
        const sim = evening('depart', 'aubrune.acte3.depart');
        const day = sim.world.common.day;
        toBed(sim);
        expect(sim.world.common.day).toBe(day);
        act(sim, player, { type: answer });
        wait(sim, 0.1);
        expect(sim.world.common.day).toBe(answer === 'act' ? day : day + 1);
        expect(Math.floor(sim.world.minutes)).toBe(answer === 'act' ? 300 : 360);
      });

  for (const sleeper of [0, 1] as const)
    it(`réveil mis par J${String(sleeper + 1)}, l’autre veille: il sonne à 5 h et lève le dormeur`, () => {
      const sim = evening('depart', 'aubrune.acte3.depart');
      rest(sim, sleeper);
      act(sim, sleeper, { type: 'act' });
      sim.world.minutes = 299.9;
      const rung = wait(sim, 1).filter((e) => e.type === 'alarm_set');
      expect(rung).toEqual([
        expect.objectContaining({ player: sleeper, answer: 'rings', minutes: 300 }),
      ]);
      expect(isLying(sim, sleeper)).toBe(false);
      expect(alarmIsSet(sim)).toBe(false);
      // À l'aube, la nuit blanche est pour qui a veillé, pas pour le dormeur (BV02).
      sim.world.minutes = 359.9;
      wait(sim, 1);
      const sleepless = ([0, 1] as const).map(
        (p) => recall(sim.world, playerFactKey(RULES.memories.sleeplessKey, p)) !== null,
      );
      expect(sleepless).toEqual([sleeper !== 0, sleeper !== 1]);
    });

  it('réveil mis puis nuit blanche: le lendemain soir, il n’est plus mis (BU03)', () => {
    const sim = evening('depart', 'aubrune.acte3.depart');
    rest(sim, 0);
    act(sim, 0, { type: 'act' });
    standUp(contextOf(sim), 0);
    // Personne au lit à 5 h: il se tait. L'aube arrive seule.
    sim.world.minutes = 299.9;
    expect(wait(sim, 1).some((e) => e.type === 'alarm_set')).toBe(false);
    sim.world.minutes = 359.9;
    wait(sim, 1);
    sim.world.minutes = 21 * 60;
    expect(alarmIsSet(sim)).toBe(false);
    const day = sim.world.common.day;
    toBed(sim);
    act(sim, 1, { type: 'alarm_decline' });
    wait(sim, 0.1);
    expect(sim.world.common.day).toBe(day + 1);
  });

  it('« sans réveil » dit pendant une sieste ne vaut pas pour la nuit (BV01)', () => {
    const sim = evening('depart', 'aubrune.acte3.depart');
    sim.world.minutes = 15 * 60 + 5;
    rest(sim, 0);
    act(sim, 0, { type: 'alarm_decline' });
    standUp(contextOf(sim), 0);
    wait(sim, 0.1);
    sim.world.minutes = 21 * 60;
    const day = sim.world.common.day;
    toBed(sim);
    expect(sim.world.common.day).toBe(day);
    expect(aimOf(sim, 0)).toMatchObject({ verb: 'Réveil pour le train' });
  });

  it('les deux répondent au même pas: le réveil reste mis, dans tous les ordres (BV06)', () => {
    for (const [a, b] of [
      ['act', 'act'],
      ['act', 'alarm_decline'],
      ['alarm_decline', 'act'],
    ] as const) {
      const sim = evening('depart', 'aubrune.acte3.depart');
      const day = sim.world.common.day;
      toBed(sim);
      advance(
        sim,
        [idleInput(sim.world.tick), idleInput(sim.world.tick)],
        [
          { player: 0, intent: { type: a } },
          { player: 1, intent: { type: b } },
        ],
      );
      wait(sim, 0.1);
      expect(sim.world.common.day).toBe(day);
      expect(Math.floor(sim.world.minutes)).toBe(300);
    }
  });

  it('le double appui qui couche ne répond pas (BV03), et la nuit dit qu’elle attend (BV05)', () => {
    const sim = evening('depart', 'aubrune.acte3.depart');
    const day = sim.world.common.day;
    rest(sim, 0);
    standBy(sim, 1, 'lit-pension-2');
    wait(sim, 0.3);
    const laid = act(sim, 1, { type: 'act' });
    expect(laid).toContainEqual(expect.objectContaining({ type: 'alarm_set', answer: 'waits' }));
    act(sim, 1, { type: 'act' });
    act(sim, 1, { type: 'alarm_decline' });
    wait(sim, 0.2);
    expect(sim.world.common.day).toBe(day);
    expect(aimOf(sim, 1)?.verb).toBe('Réveil pour le train');
  });

  for (const sleeper of [0, 1] as const)
    it(`sans réponse à 5 h, le réveil sonne d’office (BV05): J${String(sleeper + 1)} seul au lit`, () => {
      const sim = evening('depart', 'aubrune.acte3.depart');
      rest(sim, sleeper);
      const day = sim.world.common.day;
      // Au lit depuis plus de `alarmLateSeconds` quand 5 h arrive.
      sim.world.minutes = 296;
      const rung = wait(sim, 9).filter((e) => e.type === 'alarm_set');
      expect(rung).toEqual([
        expect.objectContaining({ player: sleeper, answer: 'rings', minutes: 300 }),
      ]);
      expect(isLying(sim, sleeper)).toBe(false);
      expect(sim.world.common.day).toBe(day);
      expect(sim.world.minutes).toBeLessThan(302);
    });

  it('sans réponse à 5 h, les deux au lit: un seul avis, et une vraie nuit (BF02, BF04)', () => {
    const sim = evening('depart', 'aubrune.acte3.depart');
    toBed(sim);
    const day = sim.world.common.day;
    sim.world.minutes = 296;
    const events = wait(sim, 9);
    expect(events.filter((e) => e.type === 'alarm_set')).toEqual([
      expect.objectContaining({ answer: 'both', minutes: 300 }),
    ]);
    // Le fondu et la sauvegarde d'une nuit dormie, et le sommeil du lit.
    expect(events).toContainEqual({ type: 'day_started', day, slept: true });
    for (const p of [0, 1] as const) {
      expect(isLying(sim, p)).toBe(false);
      expect(sim.world.players[p].needs.sleep).toBeGreaterThan(80);
    }
    expect(sim.world.common.day).toBe(day);
    expect(sim.world.minutes).toBeLessThan(302);
  });

  it('qui a dit « sans réveil » se relève: son refus part avec lui, l’autre dort encore (BV01)', () => {
    const sim = evening('depart', 'aubrune.acte3.depart');
    rest(sim, 0);
    rest(sim, 1);
    sim.world.minutes = 14 * 60;
    act(sim, 0, { type: 'alarm_decline' });
    standUp(contextOf(sim), 0);
    wait(sim, 0.1);
    expect(isLying(sim, 1)).toBe(true);
    expect(alarmAnswer({ content, world: sim.world })).toBeNull();
  });

  for (const refuser of [0, 1] as const)
    it(`J${String(refuser + 1)} a refusé des heures plus tôt: la question se repose à qui se couche (BF01)`, () => {
      const sim = evening('depart', 'aubrune.acte3.depart');
      const other = refuser === 0 ? 1 : 0;
      const day = sim.world.common.day;
      rest(sim, refuser);
      act(sim, refuser, { type: 'alarm_decline' });
      wait(sim, 5);
      standBy(sim, other, `lit-pension-${String(other + 1)}`);
      wait(sim, 0.3);
      expect(act(sim, other, { type: 'act' })).toContainEqual(
        expect.objectContaining({ type: 'alarm_set', answer: 'waits' }),
      );
      wait(sim, 0.7);
      expect(sim.world.common.day).toBe(day);
      act(sim, other, { type: 'act' });
      wait(sim, 0.1);
      expect(Math.floor(sim.world.minutes)).toBe(300);
      expect(sim.world.common.day).toBe(day);
    });

  it('veiller jusqu’à 5 h 04 reste une nuit blanche, même si le réveil sonne ensuite (BF05)', () => {
    const sim = evening('depart', 'aubrune.acte3.depart');
    sim.world.minutes = 304;
    rest(sim, 0);
    wait(sim, STORY.alarmLateSeconds + 1);
    expect(isLying(sim, 0)).toBe(false);
    sim.world.minutes = 359.9;
    wait(sim, 1);
    expect(recall(sim.world, playerFactKey(RULES.memories.sleeplessKey, 0))).not.toBeNull();
  });

  it('« sans réveil » dit: rien ne sonne à 5 h, le train passe', () => {
    const sim = evening('depart', 'aubrune.acte3.depart');
    rest(sim, 0);
    act(sim, 0, { type: 'alarm_decline' });
    sim.world.minutes = 299.9;
    expect(wait(sim, 1).some((e) => e.type === 'alarm_set')).toBe(false);
    expect(isLying(sim, 0)).toBe(true);
  });

  it('couché à 5 h 04 sans répondre: la question se pose, puis il sonne avant 5 h 12, une fois', () => {
    const sim = evening('depart', 'aubrune.acte3.depart');
    sim.world.minutes = 304;
    rest(sim, 0);
    expect(aimOf(sim, 0)?.verb).toBe('Réveil pour le train');
    const rung = wait(sim, STORY.alarmLateSeconds + 1).filter((e) => e.type === 'alarm_set');
    expect(rung).toEqual([expect.objectContaining({ player: 0, answer: 'rings' })]);
    expect(sim.world.minutes).toBeLessThan(312);
    // Recouché après la sonnerie: c'est choisi, il ne sonne plus.
    rest(sim, 0);
    expect(wait(sim, 1).some((e) => e.type === 'alarm_set')).toBe(false);
    expect(isLying(sim, 0)).toBe(true);
  });

  it('aucune étape n’attend le train: ni question, ni sonnerie', () => {
    const sim = evening('depart', 'aubrune.acte3.depart');
    const line = sim.world.progress.quests[ACT_3];
    if (line !== undefined) line.done = true;
    rest(sim, 0);
    expect(aimOf(sim, 0)).toBeNull();
    sim.world.minutes = 299.9;
    expect(wait(sim, 30).some((e) => e.type === 'alarm_set')).toBe(false);
    expect(isLying(sim, 0)).toBe(true);
  });

  it('sans scène au choix, un lit ne propose aucun réveil', () => {
    const sim = evening('veillee', 'aubrune.acte3.veillee');
    lieDown(sim, 0, 'lit-pension-1');
    expect(aimOf(sim, 0)).toBeNull();
  });

  it('l’aube qui suit n’est pas une nuit blanche', () => {
    const sim = evening('veillee', 'aubrune.acte3.veillee');
    toBed(sim);
    sim.world.minutes = 359.9;
    wait(sim, 1);
    for (const p of [0, 1] as const)
      expect(recall(sim.world, playerFactKey(RULES.memories.sleeplessKey, p))).toBeNull();
  });

  it('sans scène attendue, ou une fois vue, la nuit mène à 6 h du lendemain', () => {
    const sim = evening('veillee', 'aubrune.acte3.rien');
    delete sim.world.progress.memory['aubrune.acte3.veillee'];
    const line = sim.world.progress.quests[ACT_3];
    if (line !== undefined) line.done = true;
    const day = sim.world.common.day;
    toBed(sim);
    expect(sim.world.common.day).toBe(day + 1);
    expect(Math.floor(sim.world.minutes)).toBe(6 * 60);
  });

  it('la première nuit à la maison dort jusqu’au bout: la sonnerie réveille d’elle-même', () => {
    const sim = aubruneAt(content, {
      [ACT_1]: stepsOf(ACT_1).slice(0, stepsOf(ACT_1).indexOf('premiere-nuit')),
    });
    openStep(sim, 'aubrune.acte1.premiere-nuit');
    sim.world.minutes = 21 * 60;
    const day = sim.world.common.day;
    toBed(sim);
    expect(sim.world.common.day).toBe(day + 1);
    wait(sim, 0.5);
    readScenes(sim);
    wait(sim, 0.5);
    expect(passed(sim, ACT_1)).toContain('premiere-nuit');
  });
});
