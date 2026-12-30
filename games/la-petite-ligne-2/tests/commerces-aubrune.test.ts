// Commerces d'Aubrune et maison du garde (docs/jeux/jeu-1/refonte/economie-aubrune.md): chaque
// commerce s'ouvre, vend chaque article et rachète chaque objet de sa liste; aucune boucle
// d'argent (acheter puis revendre, cuisiner puis revendre, fabriquer puis revendre), au pire des
// bonus (besoin du jour, amitié, repas); la maison se paie aux prix du cahier.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import type { ShopDef } from '../src/donnees/schemas/commerce';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { DATA_SCHEMA, type ReadonlyWorld } from '../src/etat/monde';
import { createHost } from '../src/reseau/hote';
import { createGuest } from '../src/reseau/invite';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { nearShop } from '../src/simulation/commerces';
import { basePrice, dailyNeed, isOpen, offerFor } from '../src/simulation/commerces/prix';
import { SHOP_TUNING } from '../src/simulation/commerces/reglages';
import { calendarOf, occursOn } from '../src/simulation/monde/calendrier';
import { idleInput } from '../src/simulation/noyau/entrees';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { applyEffect } from '../src/simulation/regles/effets';
import { forget, recall, remember } from '../src/simulation/regles/memoire';
import { RULES } from '../src/simulation/regles/reglages';
import { addItem, countItem } from '../src/simulation/sac/inventaire';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { visit, visitObject } from './aides-visite';
import { MEMBERS, newSim } from './aides';
import { createVirtualLink, memoryLog } from './aides-reseau';

type Json = Record<string, unknown>;

const AUBRUNE = 'aubrune';
const HOUSE = 'maison-du-garde';
/** Commerces livrés, et le meuble comptoir de ceux qui en ont un dans leur boutique. */
const SHOPS: Readonly<Record<string, string | null>> = {
  'epicerie-ferrand': 'comptoir-epicerie',
  'fournil-pradel': 'comptoir-fournil',
  'cafe-de-la-halte': 'comptoir-cafe',
  'mercerie-merigot': 'comptoir-mercerie',
  'forge-cazals': 'ratelier-de-la-forge',
  'menuiserie-cornu': null,
  'cour-des-delmas': null,
};
/** Faits d'histoire qui font venir les commerçants et ouvrent les articles verrouillés. */
const STORY: readonly (readonly [string, string | boolean])[] = [
  ['aubrune.acte1.besaces', 'fait'],
  ['aubrune.acte1.arrosoirs', true],
  ['aubrune.acte2.train', true],
  ['aubrune.maison.rechaud', true],
  ['aubrune.acte3.train2', true],
  ['aubrune.acte3.repas', 'ouvert'],
  ['aubrune.verrou.v3', true],
];

const content: Content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Json };
  settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
});

function aubrune(): PlaceContent {
  const place = content.places[AUBRUNE];
  if (place === undefined) throw new Error('Aubrune absent');
  return place;
}

function refusals(events: Sim['events']): string[] {
  return events.flatMap((e) => (e.type === 'refused' ? [`${e.reason} (${String(e.target)})`] : []));
}

/** Une partie à Aubrune à 10 h, l'histoire assez avancée pour que tout le monde soit là. */
function lateGame(): Sim {
  const sim = newSim(content);
  wait(sim, 0.2);
  for (const [key, value] of STORY) remember(contextOf(sim), key, value, 'duo');
  wait(sim, 1);
  sim.world.minutes = 600;
  return sim;
}

/** Pose le joueur devant le comptoir du commerce, ou à côté du commerçant s'il vend dehors. */
function goTo(sim: Sim, player: PlayerIndex, shop: ShopDef): void {
  const counter = SHOPS[shop.id];
  if (counter === null || counter === undefined) {
    const keeper = sim.world.places[AUBRUNE]?.villagers[shop.keeper];
    if (keeper === undefined) throw new Error(`commerçant ${shop.keeper} absent`);
    visit(sim, player, shop.keeper);
    return;
  }
  const prop = aubrune().map.objects.find((o) => o.type === counter);
  if (prop === undefined) throw new Error(`comptoir ${counter} absent de la carte`);
  // Comme un joueur: par la porte de la boutique, puis devant le comptoir, qui est sa cible.
  visitObject(sim, player, prop.id);
}

function emptyPockets(sim: Sim, player: PlayerIndex): void {
  const state = sim.world.players[player];
  state.toolbar = state.toolbar.map(() => null);
  state.selected = null;
}

/** Le plus qu'un commerçant puisse payer une unité: besoin du jour, amitié au plus haut, repas. */
function bestResale(item: string): number {
  let best = 0;
  for (const shop of Object.values(aubrune().shops)) {
    const base = basePrice(content, shop, item);
    if (base === null) continue;
    const needs =
      shop.dailyNeeds ?? shop.buys.flatMap((line) => ('item' in line ? [line.item] : []));
    const need = needs.includes(item) ? SHOP_TUNING.dailyNeedFactor : 1;
    const friend = Math.max(1, ...(shop.friendship ?? []).map((tier) => tier.factor));
    const cents = base * need * friend * RULES.needs.betterPrices;
    const step = SHOP_TUNING.priceStep;
    best = Math.max(best, Math.max(step, Math.round(cents / step) * step));
  }
  return best;
}

/** Le moins cher où l'objet s'achète, ou `null` s'il ne s'achète nulle part (récolte, pêche). */
function cheapest(item: string): number | null {
  let best: number | null = null;
  for (const shop of Object.values(aubrune().shops))
    for (const line of shop.sells)
      if (line.item === item) best = best === null ? line.price : Math.min(best, line.price);
  return best;
}

/** Coût d'achat d'une liste d'objets, ou `null` si l'un d'eux ne s'achète pas. */
function purchaseCost(parts: readonly { item: string; count: number }[]): number | null {
  let total = 0;
  for (const part of parts) {
    const unit = cheapest(part.item);
    if (unit === null) return null;
    total += unit * part.count;
  }
  return total;
}

describe('commerces d’Aubrune', () => {
  it('les sept commerces sont là, chacun tenu sur une ligne de planning à ses heures', () => {
    const place = aubrune();
    expect(Object.keys(place.shops).sort()).toEqual(Object.keys(SHOPS).sort());
    for (const shop of Object.values(place.shops)) {
      const keeper = place.villagers.find((v) => v.id === shop.keeper);
      const line = keeper?.life?.schedule.find((entry) => entry.shop === shop.id);
      expect(line, shop.id).toBeDefined();
      // Ouvert exactement quand le commerçant est à son poste.
      expect({ from: line?.from, to: line?.to }, shop.id).toEqual(shop.hours);
      expect(shop.sells.length, shop.id).toBeGreaterThan(0);
      expect(shop.buys.length, shop.id).toBeGreaterThan(0);
      expect(shop.refusal, shop.id).toBeDefined();
      expect(shop.talk, shop.id).toBeDefined();
    }
  });

  it('chaque commerce s’ouvre, vend chaque article et rachète chaque objet de sa liste', () => {
    const sim = lateGame();
    const me = sim.world.players[0];
    let sold = 0;
    let bought = 0;
    for (const shop of Object.values(aubrune().shops)) {
      goTo(sim, 0, shop);
      expect(nearShop(sim.content, sim.world, shop, 0), `à portée de ${shop.id}`).toBe(true);
      expect(isOpen(shop, sim.world.minutes), shop.id).toBe(true);
      applyEffect(contextOf(sim), 0, { type: 'open_shop', shop: shop.id });
      expect(sim.events, shop.id).toContainEqual({ type: 'shop_opened', player: 0, shop: shop.id });

      for (const line of shop.sells) {
        emptyPockets(sim, 0);
        me.money = 100_000;
        const events = act(sim, 0, {
          type: 'shop_buy',
          shop: shop.id,
          item: line.item,
          count: 1,
          chest: false,
        });
        expect(refusals(events), `${shop.id} vend ${line.item}`).toEqual([]);
        expect(me.money, `${shop.id} vend ${line.item}`).toBe(100_000 - line.price);
        expect(countItem(me, line.item)).toBe(1);
        bought += 1;
      }

      for (const line of shop.buys) {
        if (!('item' in line)) throw new Error(`${shop.id}: rachat par famille, hors du contrôle`);
        emptyPockets(sim, 0);
        addItem(sim.content, me, line.item, 1);
        me.money = 0;
        // Un jour neuf par vente: le plafond du jour ne masque aucune ligne.
        sim.world.common.day += 1;
        const unit = offerFor(sim, shop, line.item, 0)?.unit;
        const events = act(sim, 0, { type: 'shop_sell', shop: shop.id, item: line.item, count: 1 });
        expect(refusals(events), `${shop.id} rachète ${line.item}`).toEqual([]);
        expect(me.money, `${shop.id} rachète ${line.item}`).toBe(unit);
        sold += 1;
      }

      // Fermé la nuit, et ce qui n'est pas de son métier est refusé.
      emptyPockets(sim, 0);
      addItem(sim.content, me, 'billet-poinconne', 1);
      expect(
        refusals(
          act(sim, 0, { type: 'shop_sell', shop: shop.id, item: 'billet-poinconne', count: 1 }),
        ),
      ).toEqual([`not-wanted (${shop.id})`]);
      sim.world.minutes = 180;
      expect(
        refusals(
          act(sim, 0, { type: 'shop_sell', shop: shop.id, item: 'billet-poinconne', count: 1 }),
        ),
      ).toEqual([`shop-closed (${shop.id})`]);
      sim.world.minutes = 600;
    }
    expect(bought).toBeGreaterThanOrEqual(20);
    expect(sold).toBeGreaterThanOrEqual(40);
  });

  it('l’arrosoir de la forge: verrouillé avant la scène d’Émile, en vente après', () => {
    const sim = newSim(content);
    wait(sim, 0.2);
    const forge = aubrune().shops['forge-cazals'];
    if (forge === undefined) throw new Error('forge absente');
    goTo(sim, 0, forge);
    sim.world.players[0].money = 10_000;
    const intent = { type: 'shop_buy', shop: forge.id, item: 'arrosoir', count: 1 } as const;
    expect(refusals(act(sim, 0, { ...intent, chest: false }))).toEqual([`locked (${forge.id})`]);
    remember(contextOf(sim), 'aubrune.acte1.arrosoirs', true, 'duo');
    expect(refusals(act(sim, 0, { ...intent, chest: false }))).toEqual([]);
  });

  it('pas assez d’argent, article verrouillé par l’histoire, plafond du jour', () => {
    const sim = newSim(content);
    wait(sim, 0.2);
    const place = aubrune();
    const odette = place.shops['epicerie-ferrand'];
    const basile = place.shops['menuiserie-cornu'];
    if (odette === undefined || basile === undefined) throw new Error('commerces absents');
    const me = sim.world.players[0];
    goTo(sim, 0, odette);
    me.money = 50;
    const buy = (item: string): string[] =>
      refusals(act(sim, 0, { type: 'shop_buy', shop: odette.id, item, count: 1, chest: false }));
    expect(buy('pomme')).toEqual([`not-enough-money (${odette.id})`]);
    me.money = 10_000;
    // Le bœuf n'arrive en rayon qu'avec le repas de l'acte 3.
    expect(buy('boeuf')).toEqual([`locked (${odette.id})`]);
    remember(contextOf(sim), 'aubrune.acte3.repas', 'ouvert', 'duo');
    expect(buy('boeuf')).toEqual([]);

    // Basile ne dépense pas plus que son plafond du jour en bûches.
    goTo(sim, 0, basile);
    emptyPockets(sim, 0);
    me.toolbar = me.toolbar.map(() => ({ item: 'buche', count: 5 }));
    me.money = 0;
    const cap = basile.dailyBuyCap ?? 0;
    for (let i = 0; i < 25; i++)
      act(sim, 0, { type: 'shop_sell', shop: basile.id, item: 'buche', count: 1 });
    expect(me.money).toBeGreaterThan(0);
    expect(me.money).toBeLessThanOrEqual(cap);
    // Au prix d'un jour ordinaire, les 25 bûches font le plafond tout juste: il lui en faut une de plus.
    expect(addItem(content, me, 'buche', 1)).toBe(0);
    expect(
      refusals(act(sim, 0, { type: 'shop_sell', shop: basile.id, item: 'buche', count: 1 })),
    ).toEqual([`shop-cap-reached (${basile.id})`]);
  });
});

describe('besoin du jour', () => {
  const base = newSim(content).world;
  const sold = { v: true, by: 'duo', day: 0 } as const;
  const worldAt = (seed: number, day: number): ReadonlyWorld => ({
    ...base,
    seed,
    common: { ...base.common, day },
    progress: {
      ...base.progress,
      memory: { 'aubrune.acte1.vendu-odette': sold, 'aubrune.acte1.vendu-achille': sold },
    },
  });
  /** Les besoins de cette saison, d'après la fiche. */
  const seasonal = (shop: ShopDef, day: number): string[] => {
    const { season } = calendarOf(content, day);
    return (shop.dailyNeeds ?? []).filter(
      (item) => shop.needRules?.[item]?.seasons?.includes(season) !== false,
    );
  };
  const festive = (day: number): boolean =>
    (content.time.events[AUBRUNE] ?? []).some(
      (e) => e.closes !== undefined && occursOn(content, e, day),
    );

  it('un commerce qui en a plusieurs n’écrit jamais le même deux jours de suite, et les écrit tous', () => {
    const several = Object.values(aubrune().shops).filter((s) => (s.dailyNeeds?.length ?? 0) > 1);
    expect(several.map((s) => s.id)).toContain('menuiserie-cornu');
    for (const seed of [1, 7, 42, 2026]) {
      const sim = newSim(content, seed);
      // Les ventes d'œufs de l'histoire, faites la veille: l'œuf entre au tour.
      for (const sold of ['vendu-odette', 'vendu-achille'])
        sim.world.progress.memory[`aubrune.acte1.${sold}`] = { v: true, by: 'duo', day: 0 };
      for (const shop of several) {
        const needs = Array.from({ length: 120 }, (_, i) => {
          sim.world.common.day = i + 1;
          return dailyNeed(sim, shop);
        });
        const again = needs.slice(0, 30).filter((n, i) => i > 0 && n === needs[i - 1]);
        expect(again, `${shop.id}, graine ${String(seed)}`).toEqual([]);
        expect(new Set(needs), shop.id).toEqual(new Set(shop.dailyNeeds));
      }
    }
  });

  it('à trois besoins ou plus, chacun paraît une fois par cycle, sur 300 graines (EK04)', () => {
    // Chaque saison à son premier jour: Margot en a quatre, mais jamais plus de deux à la fois.
    const shops = Object.values(aubrune().shops).filter((s) =>
      [1, 15, 29, 43].some((day) => seasonal(s, day).length > 2),
    );
    expect(shops.map((s) => s.id).sort()).toEqual([
      'cafe-de-la-halte',
      'epicerie-ferrand',
      'fournil-pradel',
      'menuiserie-cornu',
      'mercerie-merigot',
    ]);
    const days = Array.from({ length: 112 }, (_, i) => i + 1);
    const open = days.map((day) => !festive(day));
    // Lu dans les fiches des quatre fêtes, à la main: un calendrier mal lu ne passe pas.
    expect(days.filter((day) => festive(day))).toEqual([13, 27, 41, 55, 69, 83, 97, 111]);
    for (const shop of shops) {
      const orders = new Set<string>();
      // Le tour va tant que la liste de saison est la même, sur les seuls jours ouverts.
      const lists = days.map((day) => seasonal(shop, day).join());
      const runOf = lists.map((list, i) => {
        let start = i;
        while (start > 0 && lists[start - 1] === list) start -= 1;
        return `${String(start)}:${list}`;
      });
      for (let seed = 1; seed <= 300; seed++) {
        const at = `${shop.id}, graine ${String(seed)}`;
        const listed = days.map(
          (day) => dailyNeed({ content, world: worldAt(seed, day) }, shop) ?? '',
        );
        expect(
          listed.filter((n, i) => i > 0 && n === listed[i - 1]),
          at,
        ).toEqual([]);
        // Au calendrier: la même borne, plus les jours fermés de la fenêtre, et rien de plus.
        for (const [i, list] of lists.entries()) {
          if (runOf[i] === runOf[i - 1] || list.split(',').length < 3) continue;
          const end = runOf.lastIndexOf(runOf[i] ?? '') + 1;
          for (const item of list.split(',')) {
            let window = 0;
            let closed = 0;
            let worst = 0;
            for (let d = i; d < end; d++) {
              window = listed[d] === item ? 0 : window + 1;
              closed = window === 0 ? 0 : closed + (open[d] === true ? 0 : 1);
              worst = Math.max(worst, window - closed);
            }
            expect(worst, `${at}, ${item}`).toBeLessThanOrEqual(2 * (list.split(',').length - 1));
          }
        }
        const runs = new Map(runOf.map((run) => [run, [] as string[]]));
        for (const [i, need] of listed.entries())
          if (open[i] === true) runs.get(runOf[i] ?? '')?.push(need);
        for (const [run, seen] of runs) {
          const all = (run.split(':')[1] ?? '').split(',').sort();
          if (all.length < 3) continue;
          for (let i = 0; i + all.length <= seen.length; i += all.length) {
            const cycle = seen.slice(i, i + all.length);
            expect([...cycle].sort(), at).toEqual(all);
            orders.add(cycle.join());
          }
          // Jamais plus de 2 (n - 1) jours ouverts sans un besoin: quatre sans la bûche, chez Basile.
          for (const item of all) {
            const gaps = seen
              .join()
              .split(item)
              .map((gap) => gap.split(',').filter(Boolean).length);
            expect(Math.max(...gaps), `${at}, ${item}`).toBeLessThanOrEqual(2 * (all.length - 1));
          }
        }
      }
      // L'ordre est vraiment mélangé: à trois besoins, les six ordres se voient.
      expect(orders.size, shop.id).toBeGreaterThanOrEqual(6);
    }
  });

  it('un besoin écrit deux fois est refusé au chargement (EK05)', () => {
    const load = (needs: readonly string[]): Content =>
      contentWith((files) => {
        const shop = files['lieux/aubrune/commerces/menuiserie-cornu.json'];
        if (shop === undefined) throw new Error('menuiserie-cornu');
        shop.dailyNeeds = needs;
        delete shop.needRules;
      });
    expect(() => load(['buche', 'buche', 'pierre'])).toThrow(/besoin du jour en double: buche/);
    expect(() => load(['buche', 'pierre'])).not.toThrow();
  });

  it('la même ardoise chez l’hôte et l’invité, et après une reprise en pleine journée', () => {
    const boards = (world: ReadonlyWorld): (string | null)[] =>
      Object.values(aubrune().shops).map((shop) => dailyNeed({ world, content }, shop));
    const file = new URL('./donnees/sauvegardes-0.24.0/commande-pendant.json', import.meta.url);
    const saved: unknown = JSON.parse(readFileSync(fileURLToPath(file), 'utf8'));
    const old = restoreWorld(content, { dataSchema: 2, data: saved }, MEMBERS);
    if (!old.ok) throw new Error(old.reason);
    const sim = createSim(content, old.world);
    let now = 0;
    const link = createVirtualLink({ latencyMs: 20, jitterMs: 0, lossPercent: 0 }, 3, () => now);
    const host = createHost(sim, link.host, memoryLog(), 0);
    const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => now });
    host.sendAll();
    for (const day of [5, 6, 7]) {
      sim.world.common.day = day;
      contextOf(sim).touch('common');
      const morning = boards(sim.world);
      for (let i = 0; i < 40; i++) {
        now += 1000 / 30;
        link.deliver(now);
        host.step(idleInput(0));
        guest.step(idleInput(day * 100 + i));
        link.deliver(now);
      }
      const seen = guest.world();
      if (seen === null) throw new Error('invité sans état');
      expect(seen.common.day).toBe(day);
      expect(boards(seen), `jour ${String(day)}`).toEqual(morning);
      const data: unknown = JSON.parse(JSON.stringify(snapshotOf(sim.world).data));
      const back = restoreWorld(content, { dataSchema: DATA_SCHEMA, data }, MEMBERS);
      if (!back.ok) throw new Error(back.reason);
      expect(back.world.common.day).toBe(day);
      expect(boards(back.world), `jour ${String(day)}, reprise`).toEqual(morning);
    }
  });

  it('Basile paie la bûche 1,40 € un jour ordinaire, 2,10 € le jour où il l’écrit (GA01, GA02)', () => {
    const basile = aubrune().shops['menuiserie-cornu'];
    if (basile === undefined) throw new Error('menuiserie-cornu');
    const sim = newSim(content, 7);
    const paid = new Set<string>();
    for (let day = 1; day <= 30; day++) {
      sim.world.common.day = day;
      const offer = offerFor(sim, basile, 'buche', 0);
      const written = dailyNeed(sim, basile) === 'buche';
      expect(offer?.need).toBe(written);
      expect(offer?.unit, `jour ${String(day)}`).toBe(written ? 210 : 140);
      paid.add(String(offer?.unit));
    }
    expect([...paid].sort()).toEqual(['140', '210']);
    const said = Object.values(
      aubrune().dialogues.find((d) => d.id === 'basile-boutique')?.nodes ?? {},
    );
    expect(JSON.stringify(said)).toContain('Un euro quarante');
    // Les deux prix, et tout ce qu'il rachète: ses répliques de comptoir ne parlent plus du seul bois.
    expect(JSON.stringify(said)).toContain('Deux euros dix, si l');
    for (const word of ['bûches', 'Pierre', 'bois flotté'])
      expect(JSON.stringify(said)).toContain(word);
    expect(`${basile.refusal ?? ''} ${basile.lines?.sold ?? ''}`).not.toMatch(/bois/iu);
  });
});

describe('économie d’Aubrune: aucune boucle d’argent', () => {
  const shops = Object.values(aubrune().shops);

  it('les prix restent lisibles: objets précis seulement, besoins du jour jamais en rayon', () => {
    for (const shop of shops) {
      for (const line of shop.buys)
        expect('item' in line, `${shop.id}: rachat par famille`).toBe(true);
      expect(shop.dailyNeeds, shop.id).toBeDefined();
      for (const need of shop.dailyNeeds ?? [])
        expect(
          cheapest(need),
          `${shop.id}: besoin du jour « ${need} » en vente ailleurs`,
        ).toBeNull();
    }
  });

  it('la pierre à aiguiser n’est plus vendue ni rachetée nulle part (la meule de la forge suffit)', () => {
    expect(cheapest('pierre-a-aiguiser')).toBeNull();
    for (const shop of shops)
      expect(
        shop.buys.some((line) => 'item' in line && line.item === 'pierre-a-aiguiser'),
        shop.id,
      ).toBe(false);
  });

  it('acheter puis revendre ne rapporte jamais, même au besoin du jour, entre amis et après un repas', () => {
    let checked = 0;
    for (const item of Object.keys(content.items)) {
      const price = cheapest(item);
      if (price === null) continue;
      expect(bestResale(item), `${item}: revente au-dessus du prix d'achat`).toBeLessThanOrEqual(
        price,
      );
      checked += 1;
    }
    expect(checked).toBeGreaterThanOrEqual(15);
  });

  it('cuisiner puis revendre: toutes les recettes, au meilleur résultat', () => {
    const recipes = Object.values(content.recipes);
    expect(recipes.length).toBeGreaterThanOrEqual(8);
    for (const recipe of recipes) {
      const inputs = [...recipe.inputs, ...(recipe.second?.inputs ?? [])];
      const outcomes = [recipe.output, recipe.quality?.good, recipe.quality?.perfect].flatMap(
        (o) => (o === undefined ? [] : [o]),
      );
      const revenue = Math.max(...outcomes.map((o) => bestResale(o.item) * o.count));
      const cost = purchaseCost(inputs);
      // Un ingrédient qui ne s'achète nulle part (œuf, poisson) borne la recette par la récolte.
      if (cost === null) continue;
      expect(
        revenue,
        `${recipe.id}: ${String(revenue)} pour ${String(cost)} d'achats`,
      ).toBeLessThanOrEqual(cost);
    }
  });

  it('fabriquer puis revendre: tous les plans', () => {
    const plans = Object.values(content.plans);
    expect(plans.length).toBeGreaterThanOrEqual(10);
    for (const plan of plans) {
      const made =
        plan.makes.kind === 'item'
          ? [{ item: plan.makes.item, count: plan.makes.count }]
          : plan.makes.kind === 'furniture'
            ? plan.makes.variants.map((variant) => ({ item: variant.item, count: 1 }))
            : [];
      let cost = purchaseCost(plan.materials);
      if (plan.makes.kind === 'upgrade') {
        const upgrade = content.items[plan.makes.from]?.tool?.work?.upgrade;
        if (upgrade === undefined || upgrade === null) throw new Error(`${plan.id}: amélioration`);
        made.push({ item: upgrade.to, count: 1 });
        const items = purchaseCost(upgrade.cost.items);
        cost = items === null ? null : upgrade.cost.cents + items;
      }
      const revenue = Math.max(0, ...made.map((m) => bestResale(m.item) * m.count));
      if (cost === null) {
        // Un matériau de récolte (pierre, bûche): l'objet fabriqué ne doit pas valoir un rachat.
        expect(revenue, `${plan.id}: objet fabriqué racheté`).toBe(0);
        continue;
      }
      expect(revenue, plan.id).toBeLessThanOrEqual(cost);
    }
  });

  it('rien de gratuit ne se revend: étals du décor, achats faits en dialogue', () => {
    const place = aubrune();
    // Un meuble de la carte qui donne un objet sans fin (prêt d'outils) n'alimente aucun rachat.
    for (const object of place.map.objects)
      for (const brick of content.props[object.type]?.bricks ?? [])
        if (brick.brick === 'gather' && brick.stock === null)
          expect(bestResale(brick.gives.item), `${object.id} donne ${brick.gives.item}`).toBe(0);
    // Un dialogue qui vend un objet ne le vend pas moins cher que sa meilleure revente.
    let offers = 0;
    for (const dialogue of place.dialogues)
      for (const node of Object.values(dialogue.nodes)) {
        const effects =
          node.kind === 'effects'
            ? node.effects
            : node.kind === 'choice'
              ? node.options.flatMap((o) => o.effects)
              : [];
        const paid = effects.reduce((sum, e) => sum + (e.type === 'take_money' ? e.amount : 0), 0);
        if (paid === 0) continue;
        const given = effects.reduce(
          (sum, e) => sum + (e.type === 'give_item' ? bestResale(e.item) * e.count : 0),
          0,
        );
        expect(given, `${dialogue.id}: vendu sous le prix de revente`).toBeLessThanOrEqual(paid);
        offers += 1;
      }
    expect(offers).toBeGreaterThanOrEqual(7);
  });

  it('un don répétable d’objet rachetable retient un fait qui le referme', () => {
    const open: string[] = [];
    for (const dialogue of aubrune().dialogues) {
      if (dialogue.once !== null) continue;
      const reads = JSON.stringify([
        dialogue.when,
        Object.values(dialogue.nodes).map((n) => (n.kind === 'branch' ? n.cases : [])),
      ]);
      for (const node of Object.values(dialogue.nodes)) {
        const effects =
          node.kind === 'effects'
            ? node.effects
            : node.kind === 'choice'
              ? node.options.flatMap((o) => o.effects)
              : [];
        // Payé en argent ou en objets: c'est un échange, pas un don.
        if (effects.some((e) => e.type === 'take_money' || e.type === 'take_item')) continue;
        if (!effects.some((e) => e.type === 'give_item' && bestResale(e.item) > 0)) continue;
        const closes = effects.some((e) => e.type === 'remember' && reads.includes(`"${e.key}"`));
        if (!closes) open.push(dialogue.id);
      }
    }
    expect(open).toEqual([]);
  });
});

describe('maison du garde-barrière', () => {
  const def = aubrune().housings[HOUSE];

  it('les quatre achats du cahier: 150, 300, 450 et 800 €, dans l’ordre de la maison', () => {
    if (def === undefined) throw new Error('logement absent');
    const cost = (room: string): number =>
      (def.rooms.find((r) => r.id === room)?.stages ?? []).reduce((sum, s) => sum + s.cost, 0);
    expect(cost('cuisine')).toBe(15_000);
    expect(cost('chambre')).toBe(30_000);
    expect(cost('troisieme-piece')).toBe(45_000);
    expect(cost('etage')).toBe(80_000);
    // La salle et la cave viennent de l'histoire: du travail, pas d'argent.
    expect(cost('salle') + cost('cave')).toBe(0);
    // Chaque matériau demandé se trouve à Aubrune: récolte, ou rayon d'un commerce.
    const harvested = new Set(['buche', 'pierre']);
    for (const room of def.rooms)
      for (const stage of room.stages)
        for (const m of stage.materials)
          expect(harvested.has(m.item) || cheapest(m.item) !== null, `${room.id}: ${m.item}`).toBe(
            true,
          );
  });

  it('la cuisine attend l’histoire, puis se paie au coffre commun et se monte à deux', () => {
    const sim = newSim(content);
    wait(sim, 0.2);
    const state = (): NonNullable<
      NonNullable<Sim['world']['places'][string]>['housing']
    >[string] => {
      const housing = sim.world.places[AUBRUNE]?.housing?.[HOUSE];
      if (housing === undefined) throw new Error('logement sans état');
      return housing;
    };
    const [a, b] = sim.world.players;
    // Dans la salle, à deux pas du coin cuisine (annexe de la carte: intérieur du rez-de-chaussée),
    // sur des cases libres: un joueur posé dans l'emprise du lit en est sorti dès qu'un meuble de
    // la carte paraît (les ardoises de chantier), et se retrouve trop loin de la cuisine.
    a.body = { x: 20.5, y: 214.5, facing: 0, speed: 0 };
    b.body = { x: 21.5, y: 214.5, facing: 0, speed: 0 };
    const work = (player: PlayerIndex, room: string): string[] =>
      refusals(act(sim, player, { type: 'housing_work', housing: HOUSE, room, on: true }));

    // Avant le toit de l'acte 1, rien ne commence.
    expect(work(0, 'salle')).toEqual(['room-story-not-yet (salle)']);
    remember(contextOf(sim), 'aubrune.maison.premiere-piece', true, 'duo');
    expect(work(0, 'salle')).toEqual([]);
    expect(work(1, 'salle')).toEqual([]);
    wait(sim, 8 / 2.5 + 0.2);
    expect(state().rooms.salle?.state).toBe('restored');

    // La cuisine: l'histoire d'abord (acte 2), puis planches, pierres, 150 € et le travail.
    expect(work(0, 'cuisine')).toEqual(['room-story-not-yet (cuisine)']);
    remember(contextOf(sim), 'aubrune.maison.cuisine', true, 'duo');
    emptyPockets(sim, 0);
    emptyPockets(sim, 1);
    addItem(sim.content, a, 'planche', 4);
    addItem(sim.content, b, 'pierre', 4);
    act(sim, 0, { type: 'housing_supply', housing: HOUSE, room: 'cuisine' });
    act(sim, 1, { type: 'housing_supply', housing: HOUSE, room: 'cuisine' });
    expect(state().rooms.cuisine?.delivered).toEqual({ planche: 4, pierre: 4 });
    sim.world.common.chest = 12_000;
    a.money = 2_000;
    expect(refusals(act(sim, 0, { type: 'housing_pay', housing: HOUSE, room: 'cuisine' }))).toEqual(
      ['not-enough-money (cuisine)'],
    );
    a.money = 3_500;
    const paid = `aubrune.${HOUSE}.cuisine-payee`;
    expect(recall(sim.world, paid)).toBeNull();
    act(sim, 0, { type: 'housing_pay', housing: HOUSE, room: 'cuisine' });
    // Payée, pas encore remontée: l'objectif ne demande plus la somme (BW03).
    expect(recall(sim.world, paid)?.v).toBe(true);
    expect(recall(sim.world, `aubrune.${HOUSE}.cuisine`)).toBeNull();
    // Une partie où elle était payée avant que ce fait existe le retrouve au premier pas (BG04).
    forget(contextOf(sim), paid);
    wait(sim, 0.1);
    expect(recall(sim.world, paid)?.v).toBe(true);
    expect(sim.world.common.chest).toBe(0);
    expect(a.money).toBe(500);
    expect(work(0, 'cuisine')).toEqual([]);
    expect(work(1, 'cuisine')).toEqual([]);
    wait(sim, 20 / 2.5 + 0.2);
    expect(state().rooms.cuisine?.state).toBe('restored');
    expect(sim.world.progress.memory[`aubrune.${HOUSE}.cuisine`]?.v).toBe('restored');
    // L'étage attend la troisième pièce, qui attend la chambre.
    expect(work(0, 'etage')).toEqual(['room-needs-other (etage)']);
  });
});
