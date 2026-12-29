// Audit du 28 décembre, C12 et C46: un don d'histoire se donne une fois, quel que soit l'ordre des
// appuis des deux joueurs, et il ne se perd pas.
import { describe, expect, it } from 'vitest';
import { journal } from '../src/simulation/quetes/lecture';
import { countHeld } from '../src/simulation/regles/conditions';
import { DIALOGUES } from '../src/simulation/dialogues/reglages';
import { recall, remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import type { Sim } from '../src/simulation/noyau/pas';
import { act, contextOf, wait } from './aides-l3';
import {
  ACT_1,
  aubruneAt,
  aubruneContent,
  moveTo,
  open,
  openStep,
  passed,
  readOn,
  readScenes,
} from './aides-suites-aubrune';

const content = aubruneContent();
const LETTERS = 'les-lettres-en-retard';

const GIFTS = [
  { step: 'souper', option: 'merci', item: 'soupe-aux-herbes', count: 2 },
  { step: 'graines', option: 'prendre', item: 'graines-radis', count: 6 },
  { step: 'poules', option: 'oui', item: 'oeuf', count: 6 },
] as const;

function before(step: string): Sim {
  const steps = content.places.aubrune?.quests[ACT_1]?.chapters[0]?.steps.map((s) => s.id) ?? [];
  const sim = aubruneAt(content, {
    [ACT_1]: steps.filter((id) => id !== step && id !== 'reponse'),
  });
  openStep(sim, `aubrune.acte1.${step}`);
  wait(sim, 0.3);
  return sim;
}

const held = (sim: Sim, item: string): number =>
  sim.world.players.reduce((n, p) => n + countHeld(p, item), 0);

describe('dons d’Odette', () => {
  for (const { step, option, item, count } of GIFTS) {
    it(`${item}: fermer juste après le choix ne redonne rien, et l’étape passe`, () => {
      const sim = before(step);
      for (let i = 0; i < 3; i++) {
        open(sim, 0, 'odette');
        readOn(sim, 0);
        act(sim, 0, { type: 'talk_choose', option });
        act(sim, 0, { type: 'talk_close' });
        wait(sim, 0.3);
      }
      expect(held(sim, item)).toBe(count);
      expect(passed(sim, ACT_1)).toContain(step);
    });

    for (const order of [
      [0, 1],
      [1, 0],
    ] as const)
      it(`${item}: à deux devant elle (J${String(order[0] + 1)} d’abord), un seul don`, () => {
        const sim = before(step);
        for (const p of order) {
          expect(open(sim, p, 'odette')).toBe(`odette-${step}`);
          readOn(sim, p);
        }
        for (const p of order) act(sim, p, { type: 'talk_choose', option });
        expect(held(sim, item)).toBe(count);
        // Le second a une réponse (BP03), et n'est pas laissé devant une page morte.
        // Au souper, Odette dit où est son bol: elle a sa propre réplique.
        expect(sim.world.players[order[1]].talk?.node).toBe(
          step === 'souper' ? 'deja' : DIALOGUES.alreadyDone.node,
        );
        act(sim, order[1], { type: 'talk_next' });
        expect(sim.world.players[order[1]].talk).toBeNull();
      });
  }
});

describe('les pommes de la veillée', () => {
  function festival(): Sim {
    const quest = 'la-veillee-d-hiver';
    const steps =
      content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ??
      [];
    const sim = aubruneAt(content, { [quest]: steps.slice(0, steps.indexOf('pommes')) });
    remember(contextOf(sim), 'aubrune.acte3.fini', true, 'duo');
    sim.world.common.day = 55;
    sim.world.minutes = 11 * 60;
    wait(sim, 0.3);
    readScenes(sim);
    openStep(sim, 'aubrune.premier-train.pommes');
    return sim;
  }
  const apples = (sim: Sim): number[] => sim.world.players.map((p) => countHeld(p, 'pomme'));
  function eat(sim: Sim): void {
    for (const p of sim.world.players)
      for (const slots of [p.toolbar, p.bag?.slots ?? []])
        slots.forEach((s, i) => {
          if (s?.item === 'pomme') slots[i] = null;
        });
  }

  it('deux par joueur, puis un seul secours s’ils les ont mangées', () => {
    const sim = festival();
    // Tous les deux devant elle, puis fermer et rouvrir.
    for (const p of [0, 1] as const) expect(open(sim, p, 'odette')).toBe('odette-pommes');
    expect(apples(sim)).toEqual([2, 2]);
    for (const p of [0, 1] as const) act(sim, p, { type: 'talk_close' });
    for (const p of [0, 1] as const) {
      expect(open(sim, p, 'odette')).not.toMatch(/^odette-pommes/);
      act(sim, p, { type: 'talk_close' });
    }
    expect(apples(sim)).toEqual([2, 2]);
    eat(sim);
    for (const p of [0, 1] as const) {
      expect(open(sim, p, 'odette')).toBe('odette-pommes-secours');
      act(sim, p, { type: 'talk_close' });
    }
    expect(apples(sim)).toEqual([2, 2]);
    eat(sim);
    open(sim, 0, 'odette');
    expect(apples(sim)).toEqual([0, 0]);
  });

  it('une pomme cuite déjà en poche ne prive pas du premier don (BS05)', () => {
    const sim = festival();
    giveItem(contextOf(sim), 0, 'pomme-cuite', 1);
    expect(open(sim, 0, 'odette')).toBe('odette-pommes');
    expect(countHeld(sim.world.players[0], 'pomme')).toBe(2);
  });

  it('une seule pomme cuite en poche ne prive pas du secours: Colette en veut deux', () => {
    const sim = festival();
    open(sim, 0, 'odette');
    act(sim, 0, { type: 'talk_close' });
    eat(sim);
    giveItem(contextOf(sim), 0, 'pomme-cuite', 1);
    expect(open(sim, 0, 'odette')).toBe('odette-pommes-secours');
  });
});

describe('les clarinettes d’Armand (C46, BS21)', () => {
  it('à deux sur les pages du don: une chacun, pas deux, et la conversation ne revient plus', () => {
    const steps = content.places.aubrune?.quests[ACT_1]?.chapters[0]?.steps.map((s) => s.id) ?? [];
    const sim = aubruneAt(content, { [ACT_1]: steps });
    sim.world.progress.bonds.armand = 900;
    for (const p of [0, 1] as const)
      remember(contextOf(sim), `dialogues.aubrune.armand-secret-squelette.j${String(p)}`, true, p);
    wait(sim, 0.2);
    const dialogue = content.places.aubrune?.dialogues.find(
      (d) => d.id === 'armand-secret-redactions',
    );
    expect(dialogue).toBeDefined();
    const place = content.places.aubrune;
    if (dialogue === undefined || place === undefined) throw new Error('armand');
    // Les deux lisent jusqu'à la page d'avant le don, puis tournent la page l'un après l'autre.
    for (const p of [0, 1] as const) {
      moveTo(sim, p, 'pl');
      sim.world.players[p].talk = { villager: 'armand', dialogue: dialogue.id, node: 'etui-2' };
    }
    for (const p of [0, 1] as const) act(sim, p, { type: 'talk_next' });
    expect(sim.world.players.map((p) => countHeld(p, 'clarinette'))).toEqual([1, 1]);
    expect(sim.world.players[1].talk?.node).toBe(DIALOGUES.alreadyDone.node);
    act(sim, 1, { type: 'talk_next' });
    expect(sim.world.players[1].talk).toBeNull();
    expect(recall(sim.world, `dialogues.aubrune.${dialogue.id}.j1`)?.v).toBe(true);
  });
});

describe('reprise d’une partie 0.24.0 fermée entre le don et la fin de l’étape', () => {
  it('les poules déjà là: l’étape passe, sans un œuf de plus', () => {
    const sim = before('poules');
    giveItem(contextOf(sim), 0, 'oeuf', 6);
    remember(contextOf(sim), 'aubrune.poules.nombre', 2, 'duo');
    wait(sim, 0.3);
    expect(passed(sim, ACT_1)).toContain('poules');
    expect(held(sim, 'oeuf')).toBe(6);
  });

  for (const { step, option, item, count } of GIFTS.slice(0, 2))
    it(`${item} déjà en poche: un dernier don, puis c’est fermé`, () => {
      const sim = before(step);
      giveItem(contextOf(sim), 0, item, count);
      for (let i = 0; i < 3; i++) {
        open(sim, 0, 'odette');
        readOn(sim, 0);
        act(sim, 0, { type: 'talk_choose', option });
        act(sim, 0, { type: 'talk_close' });
        wait(sim, 0.3);
      }
      expect(held(sim, item)).toBe(2 * count);
      expect(passed(sim, ACT_1)).toContain(step);
    });
});

describe('le livre de cuisine de Colette', () => {
  function eggs(): Sim {
    const steps =
      content.places.aubrune?.quests[LETTERS]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ??
      [];
    const sim = aubruneAt(content, { [LETTERS]: steps.slice(0, steps.indexOf('oeufs')) });
    openStep(sim, 'aubrune.lettres.oeufs');
    moveTo(sim, 0, 'pl');
    return sim;
  }

  it('fermé dès la première réplique, le livre est quand même reçu, une fois', () => {
    const sim = eggs();
    giveItem(contextOf(sim), 0, 'oeuf', 2);
    open(sim, 0, 'colette');
    wait(sim, 0.4);
    act(sim, 0, { type: 'talk_close' });
    wait(sim, 0.3);
    expect(passed(sim, LETTERS)).toContain('oeufs');
    expect(held(sim, 'livre-de-cuisine')).toBe(1);
    open(sim, 1, 'colette');
    wait(sim, 0.4);
    expect(held(sim, 'livre-de-cuisine')).toBe(1);
  });

  it('poches pleines: ni œufs pris ni livre perdu, l’étape attend la place', () => {
    const sim = eggs();
    giveItem(contextOf(sim), 0, 'oeuf', 3);
    const me = sim.world.players[0];
    for (const slots of [me.toolbar, me.bag?.slots ?? []])
      slots.forEach((s, i) => {
        slots[i] = s ?? { item: 'marteau', count: 1 };
      });
    open(sim, 0, 'colette');
    wait(sim, 0.4);
    expect(passed(sim, LETTERS)).not.toContain('oeufs');
    expect(countHeld(me, 'oeuf')).toBe(3);
    const at = me.toolbar.findIndex((s) => s?.item === 'marteau');
    me.toolbar[at] = null;
    wait(sim, 0.4);
    expect(passed(sim, LETTERS)).toContain('oeufs');
    expect(countHeld(me, 'livre-de-cuisine')).toBe(1);
  });
});

describe('les trois œufs d’Achille (BR15)', () => {
  const text = (dialogue: string): string =>
    JSON.stringify(content.places.aubrune?.dialogues.find((d) => d.id === dialogue));
  const objective = (sim: Sim): string | undefined =>
    journal(sim.world, content, 0)
      .find((q) => q.quest === ACT_1)
      ?.steps.at(0)?.objective;

  it('Odette et le carnet disent d’en garder trois', () => {
    expect(text('odette-poules')).toMatch(/trois à garder pour Achille/);
    expect(objective(before('vente-odette'))).toMatch(/trois œufs à Odette.*trois autres/);
    expect(objective(before('vente-achille'))).toMatch(/trois œufs/);
  });

  it('J2 en a mangé un: Achille n’achète pas deux œufs, et le troisième retrouvé suffit', () => {
    const sim = before('vente-achille');
    const sell = (): void => {
      open(sim, 1, 'achille');
      readOn(sim, 1);
      act(sim, 1, { type: 'talk_choose', option: 'vendre' });
      act(sim, 1, { type: 'talk_close' });
      wait(sim, 0.3);
    };
    giveItem(contextOf(sim), 1, 'oeuf', 2);
    sell();
    expect(held(sim, 'oeuf')).toBe(2);
    expect(passed(sim, ACT_1)).not.toContain('vente-achille');
    giveItem(contextOf(sim), 1, 'oeuf', 1);
    sell();
    expect(held(sim, 'oeuf')).toBe(0);
    expect(passed(sim, ACT_1)).toContain('vente-achille');
  });
});
