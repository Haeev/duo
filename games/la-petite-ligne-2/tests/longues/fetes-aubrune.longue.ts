// Les quatre fêtes et la veillée du quai dans le bourg entier, regardé 170 s après l'heure dite: qui
// repartirait après être arrivé s'y voit. Version courte: `tests/fetes-aubrune.test.ts`.
import { describe, expect, it } from 'vitest';
import { remember } from '../../src/simulation/regles/memoire';
import { contextOf, wait } from '../aides-l3';

import {
  YEAR,
  RESIDENTS,
  FEASTS,
  content,
  both,
  fact,
  dayOf,
  decisionOf,
  aubrune,
  dayAt,
  talk,
  playScene,
  carry,
  count,
  present,
  distance,
  hears,
  threeLines,
} from '../aides-fetes-jouees';

describe('fêtes d’Aubrune, bourg entier', () => {
  for (const feast of FEASTS)
    it(`« ${feast.event} »: ouverture, habitants, scènes à deux, activité, décision, récompense`, () => {
      const sim = aubrune(['veillee.premiere'], content);
      const Q = feast.quest;
      dayAt(sim, feast.day, 595);
      expect(dayOf(sim)).toBe('aucune');
      expect(sim.world.progress.quests[Q]).toBeUndefined();
      sim.world.minutes = 600;
      wait(sim, 2);
      expect(dayOf(sim)).toBe(feast.id);
      expect(sim.world.progress.quests[Q]?.done).toBe(false);

      // Tout le bourg s'y rend à pied, et le train du samedi amène Rosalie, qui reste.
      wait(sim, 170);
      for (const villager of [...RESIDENTS, 'rosalie']) {
        expect(present(sim, villager), villager).toBe(true);
        expect(distance(sim, villager, feast.point), villager).toBeLessThan(feast.within);
      }

      // Ouverture à deux rôles, puis l'activité et la décision à deux, à mener en parallèle.
      both(sim, feast.point);
      wait(sim, 1);
      playScene(sim, feast.opening);
      expect(sim.world.progress.quests[Q]?.passed).toContain('ouverture');
      const [items, receiver, thanks] = feast.bring;
      if (feast.supply !== null) {
        // Boutiques fermées un jour de fête: ce qu'il faut cuisiner se donne sur place.
        const [giver, gift, item] = feast.supply;
        carry(sim, 0, {});
        expect(hears(sim, giver, gift.split('#')[0] ?? '', 1)).toEqual([gift]);
        expect(count(sim, 0, item) + count(sim, 1, item), item).toBeGreaterThanOrEqual(1);
      }
      carry(sim, 0, items);
      expect(talk(sim, 0, receiver)[0]).toBe(thanks);
      for (const item of Object.keys(items)) expect(count(sim, 0, item), item).toBe(0);
      const [judge, decision, option, key] = feast.decide;
      expect(talk(sim, 1, judge, 'attendre')).toContain(`${decision}#attendre-1`);
      expect(talk(sim, 1, judge, option)).toContain(`${decision}#une-voix`);
      expect(fact(sim, key)).toBeUndefined();
      expect(talk(sim, 0, judge, option)).toEqual(
        expect.arrayContaining([`${decision}#autre`, `${decision}#fin`]),
      );
      expect(fact(sim, key)).toBe(option);
      expect(sim.world.progress.quests[Q]?.passed).toHaveLength(3);

      // Les étapes passées, on entend les trois répliques de fête en tournante. Un quart du
      // bourg par fête (toutes les fiches sont contrôlées plus haut): chacun est entendu une fois.
      const guests = [...RESIDENTS, 'rosalie'].filter((_, i) => i % 4 === FEASTS.indexOf(feast));
      expect(guests).toHaveLength(5);
      for (const villager of guests) {
        sim.world.minutes = 720;
        threeLines(sim, villager, `${villager}-fete-${feast.id}`);
      }
      // Le train du samedi repart à 14 h 40; Rosalie, elle, reste jusqu'à la fin de la fête.
      sim.world.minutes = 882;
      wait(sim, 3);
      expect(fact(sim, 'aubrune.train.en-gare')).toBe(false);
      expect(present(sim, 'rosalie')).toBe(true);

      // Clôture à deux rôles: le cadeau de l'année, et la récompense de la première fois.
      const [closingPoint, closingMinute] = feast.closingAt;
      sim.world.minutes = closingMinute;
      for (const p of [0, 1] as const) carry(sim, p, {});
      wait(sim, feast.id === 'lumignons' ? 170 : 1);
      if (feast.id === 'lumignons') {
        // La nuit, une lumière par seuil: Firmin à la barrière, Martial au cimetière, Berthe au ponton.
        expect(distance(sim, 'firmin', 'firmin-barriere')).toBeLessThan(3);
        expect(distance(sim, 'martial', 'ci')).toBeLessThan(3);
        expect(distance(sim, 'berthe', 'ponton')).toBeLessThan(3);
        expect(talk(sim, 0, 'firmin')[0]).toBe('firmin-fete-lumignons#nuit');
      }
      both(sim, closingPoint);
      wait(sim, 1);
      playScene(sim, feast.closing);
      expect(sim.world.progress.quests[Q]?.done).toBe(true);
      for (const p of [0, 1] as const) {
        expect(count(sim, p, feast.yearly), feast.yearly).toBeGreaterThanOrEqual(1);
        if (feast.first !== null)
          expect(count(sim, p, feast.first), feast.first).toBeGreaterThanOrEqual(1);
      }
      if (feast.id === 'barrieres')
        expect(fact(sim, 'cuisine.recette.omelette-aux-herbes')).toBeDefined();

      // À 5 h 12, la même nuit de jeu, le Contrôleur passe après la fête.
      remember(contextOf(sim), 'aubrune.depart.fait', true, 'duo');
      sim.world.minutes = 314;
      both(sim, 'quai');
      wait(sim, 3);
      expect(present(sim, 'anatole')).toBe(true);
      expect(hears(sim, 'anatole', `anatole-fete-${feast.id}`, 1)).toHaveLength(1);

      // Le lendemain, le bourg a rangé; l'an suivant, la fête revient avec ses scènes et son cadeau.
      dayAt(sim, feast.day + 1, 660);
      expect(dayOf(sim)).toBe('aucune');
      expect(talk(sim, 0, 'basile')[0]).not.toContain('-fete-');
      dayAt(sim, feast.day + YEAR, 660);
      expect(dayOf(sim)).toBe(feast.id);
      both(sim, feast.point);
      wait(sim, 1);
      playScene(sim, feast.opening);
      // La tradition se rejoue: la décision s'est rouverte au début de la fête, l'an dernier en mémoire.
      const { id: decided, options } = decisionOf(Q);
      const other = options.find((o) => o !== option) ?? option;
      expect(fact(sim, `decisions.${decided}`)).toBeUndefined();
      expect(fact(sim, `decisions.${decided}.precedente`)).toBe(option);
      expect(talk(sim, 1, judge, other)).toContain(`${decision}#une-voix`);
      expect(talk(sim, 0, judge, other)).toContain(`${decision}#fin`);
      expect(fact(sim, key)).toBe(other);
      expect(talk(sim, 0, judge).some((s) => s.startsWith(`${decision}#`))).toBe(false);
      for (const p of [0, 1] as const) carry(sim, p, {});
      sim.world.minutes = closingMinute;
      both(sim, closingPoint);
      wait(sim, 1);
      playScene(sim, feast.closing);
      expect(count(sim, 0, feast.yearly) + count(sim, 1, feast.yearly)).toBeGreaterThanOrEqual(2);
    });

  it('la veillée du quai: la première attend les gardes après l’acte 3, puis revient le samedi', () => {
    const sim = aubrune([], content);
    // Un mercredi, le lendemain du dénouement: Firmin invite, le quai se remplit à 18 h 30.
    dayAt(sim, 17, 1000);
    expect(talk(sim, 0, 'firmin')[0]).toBe('firmin-ce-soir#a1');
    sim.world.minutes = 1111;
    wait(sim, 2);
    expect(dayOf(sim)).toBe('premiere-veillee');
    wait(sim, 170);
    for (const villager of RESIDENTS)
      expect(distance(sim, villager, 'quai'), villager).toBeLessThan(20);
    // Les joueurs n'y vont pas: elle les attend le lendemain soir.
    dayAt(sim, 18, 1111);
    expect(dayOf(sim)).toBe('premiere-veillee');
    both(sim, 'quai');
    wait(sim, 1);
    playScene(sim, 'la-veillee-du-quai');
    expect(fact(sim, 'aubrune.veillee.premiere')).toBe(true);
    for (const p of [0, 1] as const) {
      expect(count(sim, p, 'soupe-de-legumes')).toBe(1);
      expect(count(sim, p, 'tarte-aux-pommes')).toBe(1);
    }
    for (const villager of RESIDENTS.filter((_, i) => i % 3 === 0)) {
      sim.world.minutes = 1180;
      threeLines(sim, villager, `${villager}-veillee-du-quai`);
    }
    remember(contextOf(sim), 'aubrune.depart.fait', true, 'duo');
    sim.world.minutes = 314;
    wait(sim, 3);
    expect(hears(sim, 'anatole', 'anatole-veillee-du-quai', 1)).toHaveLength(1);
    // Le soir suivant, plus de première; le samedi (jour 20), la veillée régulière et son bol.
    dayAt(sim, 19, 1111);
    expect(dayOf(sim)).toBe('aucune');
    dayAt(sim, 20, 700);
    expect(hears(sim, 'rosalie', 'rosalie-veillee-du-quai', 1)).toHaveLength(1);
    for (const p of [0, 1] as const) carry(sim, p, {});
    sim.world.minutes = 1111;
    both(sim, 'quai');
    wait(sim, 2);
    expect(dayOf(sim)).toBe('veillee');
    playScene(sim, 'le-banc-du-samedi');
    expect(count(sim, 0, 'soupe-de-legumes') + count(sim, 1, 'soupe-de-legumes')).toBe(2);
    // Un samedi de fête (jour 27, la Nuit des lumignons), la veillée laisse la place.
    dayAt(sim, 27, 660);
    sim.world.minutes = 1111;
    wait(sim, 2);
    expect(dayOf(sim)).toBe('lumignons');
  });
});
