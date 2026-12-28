// Audit du 28 décembre, C12 et C46: un don d'histoire se donne une fois, quel que soit l'ordre des
// appuis des deux joueurs, et il ne se perd pas.
import { describe, expect, it } from 'vitest';
import { countHeld } from '../src/simulation/regles/conditions';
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
        // Le second n'est pas laissé devant une page morte.
        expect(sim.world.players[order[1]].talk).toBeNull();
      });
  }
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
