// Fêtes d'Aubrune (cahier 4.7 et 6.3, `ecriture-fetes.md`): les quatre fêtes de saison et la
// veillée du quai, jouées par la simulation (ouverture au calendrier, présence des habitants,
// scènes à deux rôles, répliques en tournante, décision à deux, récompense, retour l'an suivant).
import { describe, expect, it, vi } from 'vitest';
import { calendarOf } from '../src/simulation/monde/calendrier';
import { remember } from '../src/simulation/regles/memoire';
import { contextOf, wait } from './aides-l3';

import {
  AUBRUNE,
  YEAR,
  LONG_DASHES,
  FEAST_PRIORITY,
  QUESTS,
  RESIDENTS,
  EVERYONE,
  FEASTS,
  content,
  placeOf,
  both,
  fact,
  dayOf,
  decisionOf,
  aubrune,
  dayAt,
  waitUntil,
  talk,
  playScene,
  carry,
  count,
  present,
  distance,
  hears,
  threeLines,
  linesOf,
} from './aides-fetes-jouees';

// Délai propre à ce fichier: une fête entière jouée de bout en bout dure 10 à 15 s seul et dépasse le garde-temps de
// 20 s dès que la machine est chargée. Le garde-temps reste entier pour le reste de la suite.
vi.setConfig({ testTimeout: 90_000 });

describe('fêtes d’Aubrune', () => {
  it('quatre fêtes au calendrier, un samedi 13 par saison, annoncées la veille, ouvertes par l’histoire', () => {
    const events = content.time.events[AUBRUNE] ?? [];
    const seasons: string[] = [];
    for (const feast of FEASTS) {
      const event = events.find((e) => e.id === feast.event);
      expect(event?.when, feast.event).toEqual({ type: 'date', season: feast.season, day: 13 });
      expect(event?.hours.from, feast.event).toBe(600);
      expect(event?.announce, feast.event).toBe(true);
      expect(JSON.stringify(event?.conditions)).toContain('aubrune.acte3.fini');
      // Rien à écrire ni à effacer: l'agenda dit la fête; les boutiques ferment pour la journée.
      expect(event?.activates.facts).toEqual([]);
      expect(event?.closes).toEqual({ shops: 'all' });
      for (const year of [0, 1]) {
        const date = calendarOf(content, feast.day + year * YEAR);
        expect([date.season, date.dayOfSeason, date.weekday], feast.event).toEqual([
          feast.season,
          13,
          'saturday',
        ]);
      }
      seasons.push(feast.season);
      // Lieu réel du plan, suite de fête ouverte par le seul fait du jour.
      expect(placeOf(content).map.points[feast.point], feast.point).toBeDefined();
      expect(placeOf(content).quests[feast.quest]?.requires).toEqual([
        { type: 'event_is', events: [feast.event], when: 'begun' },
      ]);
      expect(decisionOf(feast.quest)).toMatchObject({ reopens: [feast.event] });
    }
    expect(new Set(seasons).size).toBe(4);
    // La veillée du quai: l'autre samedi de chaque saison (le 6), jamais un jour de fête.
    const vigils = events.filter((e) => e.id.startsWith('veillee-du-quai-'));
    expect(vigils.map((e) => e.when)).toEqual(
      ['autumn', 'summer', 'winter', 'spring'].map((season) => ({ type: 'date', season, day: 6 })),
    );
    expect(calendarOf(content, 6).weekday).toBe('saturday');
    // Rien de l'histoire ni des six suites ne cite une fête: elles ne bloquent rien.
    // Une seule exception, nommée, étape par étape; toute autre citation est refusée.
    const allowed: Readonly<Record<string, string>> = {
      'la-robe-et-la-cloche/guet':
        'la Fêlée ne sonne pas un soir de fête (IK07): l’objectif le dit, le franchissement n’en dépend pas',
    };
    const cites = (value: unknown): boolean => JSON.stringify(value ?? null).includes('"event_is"');
    const used: string[] = [];
    for (const quest of QUESTS) {
      const line = placeOf(content).quests[quest];
      expect(line, quest).toBeDefined();
      const { chapters = [], ...rest } = line ?? {};
      expect(cites(rest), quest).toBe(false);
      for (const { steps, ...chapter } of chapters) {
        expect(cites(chapter), quest).toBe(false);
        for (const step of steps) {
          const id = `${quest}/${step.id}`;
          if (!Object.hasOwn(allowed, id)) expect(cites(step), id).toBe(false);
          else {
            used.push(id);
            // Le texte seul cite la fête: ni l'ouverture, ni les conditions, ni les effets.
            const { objectives, ...rules } = step;
            expect(cites(objectives), id).toBe(true);
            expect(cites(rules), id).toBe(false);
          }
        }
      }
    }
    expect(used).toEqual(Object.keys(allowed));
    // Plus de fait du jour à écrire chaque matin ni à réécrire dans les scènes.
    expect(JSON.stringify(placeOf(content)).includes('aubrune.fete.jour')).toBe(false);
  });

  it('chacun des 21 habitants a trois répliques par fête et pour la veillée, dont une sur ta moitié', () => {
    const dialogues = placeOf(content).dialogues;
    const pages: string[] = [];
    let total = 0;
    for (const villager of EVERYONE)
      for (const suffix of [...FEASTS.map((f) => `fete-${f.id}`), 'veillee-du-quai']) {
        const id = `${villager}-${suffix}`;
        const dialogue = dialogues.find((d) => d.id === id);
        expect(dialogue?.villager, id).toBe(villager);
        expect(dialogue?.priority, id).toBe(FEAST_PRIORITY);
        expect(dialogue?.once, id).toBeNull();
        const lines = linesOf(id);
        expect(lines.length, id).toBeGreaterThanOrEqual(3);
        expect(new Set(lines).size, id).toBe(lines.length);
        expect(lines.filter((t) => /ta moitié/i.test(t)).length, id).toBeGreaterThanOrEqual(1);
        pages.push(...lines);
        total += lines.length;
      }
    expect(total).toBeGreaterThanOrEqual(21 * 5 * 3);
    // La nuit des lumignons: une réplique de plus, « pour qui », pour qui pose une lumière.
    for (const villager of [...RESIDENTS, 'rosalie'])
      expect(linesOf(`${villager}-fete-lumignons`), villager).toHaveLength(4);
    for (const scene of Object.values(placeOf(content).scenes))
      for (const beat of scene.beats) if (beat.do === 'say') pages.push(beat.text);
    expect(pages.filter((t) => t.length > 150)).toEqual([]);
    expect(pages.filter((t) => LONG_DASHES.test(t))).toEqual([]);
    // Sous l'histoire et les suites: leurs étapes commencent à 52, celles de l'histoire à 60.
    const feast = dialogues.filter((d) => JSON.stringify(d.when).includes('"event_is"'));
    expect(feast.length).toBeGreaterThanOrEqual(21 * 5);
    expect(feast.filter((d) => d.priority >= 60).map((d) => d.id)).toEqual([]);
  });

  for (const feast of FEASTS)
    it(`« ${feast.event} »: ouverture, habitants, scènes à deux, activité, décision, récompense`, () => {
      const sim = aubrune(['veillee.premiere']);
      const Q = feast.quest;
      dayAt(sim, feast.day, 595);
      expect(dayOf(sim)).toBe('aucune');
      expect(sim.world.progress.quests[Q]).toBeUndefined();
      sim.world.minutes = 600;
      wait(sim, 2);
      expect(dayOf(sim)).toBe(feast.id);
      expect(sim.world.progress.quests[Q]?.done).toBe(false);

      // Tout le bourg s'y rend à pied, et le train du samedi amène Rosalie, qui reste.
      waitUntil(sim, 170, () =>
        [...RESIDENTS, 'rosalie'].every(
          (v) => present(sim, v) && distance(sim, v, feast.point) < feast.within,
        ),
      );
      for (const villager of [...RESIDENTS, 'rosalie']) {
        expect(present(sim, villager), villager).toBe(true);
        expect(distance(sim, villager, feast.point), villager).toBeLessThan(feast.within);
      }

      // Ouverture à deux rôles, puis l'activité et la décision à deux, à mener en parallèle.
      both(sim, feast.point);
      wait(sim, 1);
      playScene(sim, feast.opening);
      expect(sim.world.progress.quests[Q]?.passed).toContain('ouverture');
      // Personne n'a quitté la fête depuis l'arrivée (la version longue les y regarde à 170 s).
      for (const villager of [...RESIDENTS, 'rosalie']) {
        expect(present(sim, villager), villager).toBe(true);
        expect(distance(sim, villager, feast.point), villager).toBeLessThan(feast.within);
      }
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
      wait(sim, 1);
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

  it('la Nuit des lumignons, la nuit: une lumière par seuil, chacun à la sienne', () => {
    const sim = aubrune(['veillee.premiere']);
    dayAt(sim, 27, 660);
    remember(contextOf(sim), 'scenes.aubrune.la-cire-et-la-meche', 27, 'duo');
    sim.world.minutes = 1240;
    // Firmin à la barrière, Martial au cimetière, Berthe au ponton.
    const posts = [
      ['firmin', 'firmin-barriere'],
      ['martial', 'ci'],
      ['berthe', 'ponton'],
    ] as const;
    waitUntil(sim, 170, () => posts.every(([v, point]) => distance(sim, v, point) < 3));
    for (const [villager, point] of posts)
      expect(distance(sim, villager, point), villager).toBeLessThan(3);
    expect(talk(sim, 0, 'firmin')[0]).toBe('firmin-fete-lumignons#nuit');
  });

  it('une fête manquée ne bloque rien: sa suite attend l’an suivant, le concours attend sa suite', () => {
    const sim = aubrune(['veillee.premiere']);
    const feast = FEASTS[0];
    if (feast === undefined) throw new Error('fête');
    dayAt(sim, feast.day, 640);
    both(sim, feast.point);
    wait(sim, 1);
    playScene(sim, feast.opening);
    // Les joueurs s'en vont: ni fleurs, ni décision, ni clôture.
    both(sim, 'fc');
    dayAt(sim, feast.day + 1, 660);
    expect(dayOf(sim)).toBe('aucune');
    expect(fact(sim, 'aubrune.barrieres.lisses')).toBe('levees');
    expect(sim.world.progress.quests[feast.quest]?.done).toBe(false);
    carry(sim, 0, { coquelicot: 3 });
    expect(talk(sim, 0, 'firmin')[0]).not.toContain('bouquet');
    expect(count(sim, 0, 'coquelicot')).toBe(3);
    // L'an suivant, faute de fleurs, des radis: la suite reprend où elle en était.
    dayAt(sim, feast.day + YEAR, 640);
    carry(sim, 0, { radis: 3 });
    expect(talk(sim, 0, 'firmin')[0]).toBe('firmin-bouquet-radis#a1');
    expect(fact(sim, 'aubrune.barrieres.garniture')).toBe('radis');
    // Sans la guerre de la soupe finie, pas de concours: le fait du jour reste vide.
    const bare = aubrune(['veillee.premiere']);
    delete bare.world.progress.memory['aubrune.soupe.fini'];
    dayAt(bare, 41, 640);
    expect(dayOf(bare)).toBe('aucune');
  });

  it('la veillée du quai: la première attend les gardes après l’acte 3, puis revient le samedi', () => {
    const sim = aubrune();
    // Un mercredi, le lendemain du dénouement: Firmin invite, le quai se remplit à 18 h 30.
    dayAt(sim, 17, 1000);
    expect(talk(sim, 0, 'firmin')[0]).toBe('firmin-ce-soir#a1');
    sim.world.minutes = 1111;
    wait(sim, 2);
    expect(dayOf(sim)).toBe('premiere-veillee');
    waitUntil(sim, 170, () => RESIDENTS.every((v) => distance(sim, v, 'quai') < 20));
    for (const villager of RESIDENTS)
      expect(distance(sim, villager, 'quai'), villager).toBeLessThan(20);
    // Les joueurs n'y vont pas: elle les attend le lendemain soir.
    dayAt(sim, 18, 1111);
    expect(dayOf(sim)).toBe('premiere-veillee');
    both(sim, 'quai');
    wait(sim, 1);
    playScene(sim, 'la-veillee-du-quai');
    for (const villager of RESIDENTS)
      expect(distance(sim, villager, 'quai'), villager).toBeLessThan(20);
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
