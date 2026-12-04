// Rayon tournant des commerces (`rotating` d'une fiche de commerce, `rotatingToday` de
// `simulation/commerces/prix.ts`; règle: docs/jeux/jeu-1/refonte/draisine-et-rayon.md): sept jours
// simulés à Aubrune, un rayon jamais vide qui change chaque jour, un article du jour acheté par
// l'intention ordinaire, le même rayon chez l'invité, un commerce factice tiré du gabarit, et les
// refus du chargement. Tests courts, graine fixe.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { shopModel } from '../src/interface/boutique/modele';
import { rotatingToday } from '../src/simulation/commerces/prix';
import { calendarOf } from '../src/simulation/monde/calendrier';
import { applyEffect } from '../src/simulation/regles/effets';
import { remember } from '../src/simulation/regles/memoire';
import { countItem } from '../src/simulation/sac/inventaire';
import { plan } from '../outils/nouveau';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { visit } from './aides-visite';
import { newSim } from './aides';

type Json = Record<string, unknown>;
const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));

function aubrune(edit?: (files: Record<string, Json>) => void): Content {
  return contentWith((files) => {
    const settings = files['commun/reglages.json'] as { start: Json };
    settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
    edit?.(files);
  });
}

const content = aubrune();
const shops = Object.values(content.places.aubrune?.shops ?? {});

describe('rayon tournant: Aubrune', () => {
  it('sept jours simulés: chaque commerce a son rayon du jour, jamais vide, qui change chaque jour', () => {
    expect(shops.length).toBe(7);
    const sim = newSim(content);
    const seen = new Map<string, string[]>();
    for (let day = 1; day <= 7; day++) {
      // Un vrai passage de jour: l'aube, puis 10 h.
      sim.world.common.day = day;
      sim.world.minutes = 600;
      wait(sim, 0.1);
      for (const shop of shops) {
        const shelf = shop.rotating;
        expect(shelf, `${shop.id}: rayon tournant`).toBeDefined();
        const today = rotatingToday(sim, shop).map((line) => line.item);
        expect(today.length, `${shop.id}, jour ${String(day)}`).toBe(shelf?.count);
        expect(new Set(today).size).toBe(today.length);
        for (const item of today) expect(shop.sells.some((l) => l.item === item)).toBe(false);
        const before = seen.get(shop.id);
        if (before !== undefined)
          expect(today, `${shop.id}: même rayon au jour ${String(day)}`).not.toEqual(before);
        seen.set(shop.id, today);
      }
    }
    // Toute l'année: jamais vide, et l'assortiment suit la saison.
    const winter = Array.from({ length: 56 }, (_, i) => i + 1).find(
      (day) => calendarOf(content, day).season === 'winter',
    );
    for (let day = 1; day <= 56; day++) {
      sim.world.common.day = day;
      for (const shop of shops) expect(rotatingToday(sim, shop).length).toBe(shop.rotating?.count);
    }
    const cafe = content.places.aubrune?.shops['cafe-de-la-halte'];
    if (cafe === undefined || winter === undefined) throw new Error('café ou hiver absent');
    sim.world.common.day = winter;
    expect(rotatingToday(sim, cafe).map((l) => l.item)).not.toContain('bouquet');
  });

  it('un article du jour s’achète comme un autre, en tête de la boutique, avec son stock du jour', () => {
    // L'histoire assez avancée pour que les commerçants soient là (comme tests/commerces-aubrune).
    const sim = newSim(content);
    wait(sim, 0.2);
    for (const [key, value] of [
      ['aubrune.acte1.besaces', 'fait'],
      ['aubrune.acte2.train', true],
      ['aubrune.acte3.train2', true],
      ['aubrune.verrou.v3', true],
    ] as const)
      remember(contextOf(sim), key, value, 'duo');
    wait(sim, 1);
    sim.world.minutes = 600;
    const shop = content.places.aubrune?.shops['cour-des-delmas'];
    if (shop === undefined) throw new Error('cour absente');
    visit(sim, 0, shop.keeper);
    applyEffect(contextOf(sim), 0, { type: 'open_shop', shop: shop.id });
    const [line] = rotatingToday(sim, shop);
    if (line === undefined) throw new Error('rayon vide');
    const me = sim.world.players[0];
    me.money = 10_000;
    const model = shopModel(content, sim.world, 0, {
      shop: shop.id,
      tab: 'buy',
      focus: 0,
      quantity: 1,
      chest: false,
    });
    expect(model?.tiles[0]).toMatchObject({ item: line.item, daily: shop.rotating?.name });
    expect(model?.tiles.at(-1)?.daily ?? null).toBeNull();
    const events = act(sim, 0, {
      type: 'shop_buy',
      shop: shop.id,
      item: line.item,
      count: 1,
      chest: false,
    });
    expect(events.filter((e) => e.type === 'refused')).toEqual([]);
    expect(countItem(me, line.item)).toBe(1);
    expect(me.money).toBe(10_000 - line.price);
    // Le lendemain, un autre rayon: l'article d'hier n'y est plus, il est refusé.
    sim.world.common.day += 1;
    const gone = rotatingToday(sim, shop).every((l) => l.item !== line.item);
    if (gone)
      expect(
        act(sim, 0, { type: 'shop_buy', shop: shop.id, item: line.item, count: 1, chest: false }),
      ).toContainEqual(expect.objectContaining({ type: 'refused', reason: 'not-sold' }));
  });

  it('l’invité voit le même rayon: il ne dépend que de la graine, du jour et de la fiche', () => {
    const sim = newSim(content);
    sim.world.common.day = 9;
    const guest = structuredClone(sim.world);
    guest.rng = [1, 2, 3, 4];
    for (const shop of shops)
      expect(rotatingToday({ content, world: guest }, shop)).toEqual(rotatingToday(sim, shop));
  });
});

describe('rayon tournant: gabarit et refus', () => {
  it('un commerce factice tiré du gabarit a son rayon du jour, sans une ligne de moteur', () => {
    const factice = contentWith((files) => {
      for (const file of plan(TEMPLATE_DIR, 'commerce', 'echoppe-factice', 'essai-gare'))
        files[file.path] = file.value;
    });
    const shop = factice.places['essai-gare']?.shops['echoppe-factice'];
    if (shop === undefined) throw new Error('échoppe factice absente');
    const sim = newSim(factice);
    for (let day = 1; day <= 7; day++) {
      sim.world.common.day = day;
      expect(rotatingToday(sim, shop)).toHaveLength(1);
    }
  });

  const broken =
    (edit: (rotating: Json) => void): (() => Content) =>
    () =>
      aubrune((files) => {
        const shop = files['lieux/aubrune/commerces/cafe-de-la-halte.json'] as {
          rotating: Json;
        };
        edit(shop.rotating);
      });

  it('refuse un rayon qui pourrait être vide, un objet d’histoire, un prix sous le rayon fixe ou sous le rachat', () => {
    expect(broken((r) => (r.count = 3))).toThrow(/il en faut 3/);
    expect(
      broken((r) => {
        r.lines = [{ item: 'cadre-ovale', price: 900, dailyStock: 1, seasons: ['spring'] }];
      }),
    ).toThrow(/en summer/);
    expect(
      broken((r) => (r.lines as Json[]).push({ item: 'clarinette', price: 900, dailyStock: 1 })),
    ).toThrow(/objet d'histoire/);
    expect(
      broken((r) => (r.lines as Json[]).push({ item: 'ficelle', price: 50, dailyStock: 1 })),
    ).toThrow(/moins cher qu'au rayon fixe/);
    expect(
      broken((r) =>
        (r.lines as Json[]).push({ item: 'perle-de-riviere', price: 100, dailyStock: 1 }),
      ),
    ).toThrow(/revendable|quête/);
    expect(
      broken((r) => (r.lines as Json[]).push({ item: 'oeuf', price: 900, dailyStock: 1 })),
    ).toThrow(/ingrédient/);
    expect(
      broken((r) => (r.lines as Json[]).push({ item: 'journal', price: 900, dailyStock: 1 })),
    ).toThrow(/déjà au rayon fixe/);
  });
});
