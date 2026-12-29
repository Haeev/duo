// Commerce sans vendeur (`unattended`): une table, un prix, un tronc. Exemplaire factice ajouté par
// le test, sans autre changement: il s'ouvre, vend, remercie par écrit, et ne parle à personne.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Chronologie } from '../outils/analyse/chronologie';
import { loadContent, type Content } from '../src/donnees/charger';
import { shopModel } from '../src/interface/boutique/modele';
import { aimOf } from '../src/simulation/briques/visee';
import { isShopOpen } from '../src/simulation/habitants/lecture';
import { pageOfDay, shopDef, shopSays, shopSaysRefusal } from '../src/simulation/commerces/prix';
import { idleInput, type Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { step, type Sim } from '../src/simulation/noyau/pas';
import { plan } from '../outils/nouveau';
import { remember } from '../src/simulation/regles/memoire';
import { act, contextOf } from './aides-l3';
import { TRUNK, trunkFiles, type Json } from './aides-tronc';
import { newSim } from './aides';
import { put, SOUTH } from './aides-noyau';

const withTrunk = (shop: Json = {}): Content => loadContent(trunkFiles(shop));

function atTable(minutes = 600): Sim {
  const sim = newSim(withTrunk());
  sim.world.minutes = minutes;
  put(sim, 0, 20, 29.1, SOUTH);
  sim.world.players[0].money = 100;
  return sim;
}

const ui = { shop: 'tronc-factice', tab: 'sell', focus: 0, quantity: 1, chest: false } as const;

describe('commerce sans vendeur', () => {
  it('s’ouvre à la touche d’action, vend à son prix, et l’écriteau remercie', () => {
    const sim = atTable();
    expect(aimOf(sim, 0)?.id).toBe('table');
    expect(act(sim, 0, { type: 'act' })).toContainEqual(
      expect.objectContaining({ type: 'shop_opened', player: 0, shop: 'tronc-factice' }),
    );
    const buy = {
      type: 'shop_buy',
      shop: 'tronc-factice',
      item: 'pomme',
      count: 1,
      chest: false,
    } as const;
    act(sim, 0, buy);
    expect(sim.world.players[0].money).toBe(40);
    expect(act(sim, 0, buy)).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'not-enough-money' }),
    );
    const shop = shopDef(sim, 'tronc-factice');
    if (shop === null) throw new Error('commerce absent');
    expect(shopSays(shop, 'bought')).toBe('Merci pour la boîte.');
    expect(shopSaysRefusal(shop, 'not-enough-money')).toBe('Il en manque.');
  });

  it('n’a personne à qui parler: ni bulle, ni conversation, ni onglet Vendre', () => {
    const sim = atTable();
    expect(act(sim, 0, { type: 'shop_talk', shop: 'tronc-factice' })).toContainEqual(
      expect.objectContaining({ type: 'refused', player: 0, target: 'tronc-factice' }),
    );
    expect(sim.world.players[0].talk).toBeNull();
    const model = shopModel(sim.content, sim.world, 0, ui);
    expect(model).toMatchObject({ keeperName: 'Laisse ta pièce', news: false, tab: 'buy' });
    expect(model?.tiles.map((tile) => tile.name)).toHaveLength(1);
  });

  it('suit ses heures, pour l’achat comme pour une porte qui dépend de lui', () => {
    expect(aimOf(atTable(300), 0)?.refusal).toBe('shop-closed');
    expect(isShopOpen(atTable(300), 'tronc-factice')).toBe(false);
    expect(isShopOpen(atTable(600), 'tronc-factice')).toBe(true);
  });

  it('à deux: chacun a sa part, le premier arrivé ne prend pas celle de l’autre', () => {
    const sim = atTable();
    put(sim, 1, 21, 29.1, SOUTH);
    for (const player of sim.world.players) player.money = 1000;
    const buy = (count: number): Intent => ({
      type: 'shop_buy',
      shop: 'tronc-factice',
      item: 'pomme',
      count,
      chest: false,
    });
    const refusals = (events: readonly GameEvent[]): string[] =>
      events.flatMap((e) => (e.type === 'refused' ? [`${String(e.player)}:${e.reason}`] : []));
    // Trois d'un coup: plus que sa part. Puis les deux au même pas, deux chacun: le tronc est vide.
    expect(refusals(act(sim, 0, buy(3)))).toEqual(['0:share-taken']);
    step(
      sim,
      [idleInput(sim.world.tick), idleInput(sim.world.tick)],
      [
        { player: 0, intent: buy(2) },
        { player: 1, intent: buy(2) },
      ],
    );
    expect(sim.world.players.map((p) => p.money)).toEqual([880, 880]);
    expect(refusals(act(sim, 0, buy(1)))).toEqual(['0:out-of-stock']);
    const model = shopModel(sim.content, sim.world, 1, { ...ui, tab: 'buy' });
    expect(model?.detail).toMatchObject({ quantity: 0, blocked: 'out-of-stock' });
    sim.world.common.day += 1;
    expect(refusals(act(sim, 0, buy(1)))).toEqual([]);
    expect(shopModel(sim.content, sim.world, 0, { ...ui, tab: 'buy' })?.detail?.max).toBe(1);
  });

  it('sac plein: rien n’est pris, ni payé', () => {
    const sim = atTable();
    const me = sim.world.players[0];
    me.toolbar = me.toolbar.map(() => ({ item: 'journal', count: 1 }));
    if (me.bag !== null) me.bag.slots = me.bag.slots.map(() => ({ item: 'journal', count: 1 }));
    const model = shopModel(sim.content, sim.world, 0, ui);
    expect(model?.detail).toMatchObject({ quantity: 0, blocked: 'pockets-full' });
    const buy = {
      type: 'shop_buy',
      shop: 'tronc-factice',
      item: 'pomme',
      count: 1,
      chest: false,
    } as const;
    expect(act(sim, 0, buy)).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'pockets-full' }),
    );
    expect(me.money).toBe(100);
  });

  it('fermé tant que l’histoire ne l’a pas ouvert, même à ses heures', () => {
    const files = trunkFiles({
      when: [{ type: 'remembered', key: 'essai.tronc', equals: 'pose' }],
    });
    const sim = newSim(loadContent(files));
    sim.world.minutes = 600;
    put(sim, 0, 20, 29.1, SOUTH);
    sim.world.players[0].money = 100;
    const buy = {
      type: 'shop_buy',
      shop: 'tronc-factice',
      item: 'pomme',
      count: 1,
      chest: false,
    } as const;
    expect(aimOf(sim, 0)?.refusal).toBe('shop-closed');
    expect(act(sim, 0, buy)).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'shop-closed' }),
    );
    expect(sim.world.players[0].money).toBe(100);
    remember(contextOf(sim), 'essai.tronc', 'pose', 'duo');
    expect(aimOf(sim, 0)?.refusal).toBeNull();
    act(sim, 0, buy);
    expect(sim.world.players[0].money).toBe(40);
  });

  it('le gabarit livré, posé sur une table: on l’ouvre, on y achète, et l’analyse le sait', () => {
    const files = trunkFiles();
    const dir = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));
    for (const file of plan(dir, 'commerce-sans-vendeur', 'tronc-du-gabarit', 'essai-gare'))
      files[file.path] = file.value;
    const table = files['commun/meubles/table-factice.json'];
    if (table === undefined) throw new Error('table absente');
    table.bricks = [{ brick: 'shop', shop: 'tronc-du-gabarit' }];
    const content = loadContent(files);
    const place = content.places['essai-gare'];
    const shop = place?.shops['tronc-du-gabarit'];
    const [line] = shop?.sells ?? [];
    if (place === undefined || shop === undefined || line === undefined)
      throw new Error('gabarit absent');
    expect(shop.unattended?.principle).toMatch(/tronc/);
    const sim = newSim(content);
    sim.world.minutes = shop.hours.from;
    put(sim, 0, 20, 29.1, SOUTH);
    sim.world.players[0].money = line.price;
    expect(act(sim, 0, { type: 'act' })).toContainEqual(
      expect.objectContaining({ type: 'shop_opened', player: 0, shop: shop.id }),
    );
    act(sim, 0, {
      type: 'shop_buy',
      ...{ shop: shop.id, item: line.item, count: 1, chest: false },
    });
    expect(sim.world.players[0].money).toBe(0);
    expect(sim.world.players[0].toolbar).toContainEqual(
      expect.objectContaining({ item: line.item, count: 1 }),
    );
    expect(
      new Chronologie(content, 'saisons', 112).calculer().jourCommerce(place, shop.id, 1),
    ).toBe(1);
  });

  it('le chargement refuse un réassort qui ne donne pas sa part à chacun', () => {
    const sells = (dailyStock: number | null, perPlayer: number): Json => ({
      sells: [{ item: 'pomme', price: 60, dailyStock, perPlayer }],
    });
    expect(() => withTrunk(sells(3, 2))).toThrow(/tronc-factice.*pomme.*dailyStock.*4/);
    expect(() => withTrunk(sells(4, 2))).not.toThrow();
    expect(() => withTrunk(sells(null, 2))).not.toThrow();
  });

  it('le chargement refuse une part dont la clé de sauvegarde serait trop longue', () => {
    // `<objet>-j0` se garde comme un identifiant: 40 signes au plus, donc 37 pour l'objet.
    const load = (letters: number, perPlayer?: number): Content => {
      const files = trunkFiles();
      const id = 'p'.repeat(letters);
      files[`commun/objets/${id}.json`] = { ...files['commun/objets/pomme.json'], id };
      const shop = files['lieux/essai-gare/commerces/tronc-factice.json'];
      if (shop === undefined) throw new Error('tronc absent');
      const share = perPlayer === undefined ? {} : { perPlayer };
      shop.sells = [{ item: id, price: 60, dailyStock: 4, ...share }];
      return loadContent(files);
    };
    expect(() => load(38, 2)).toThrow(/tronc-factice.*perPlayer.*40/);
    expect(() => load(37, 2)).not.toThrow();
    expect(() => load(38)).not.toThrow();
  });

  it('une page à lire par jour, à tour de rôle', () => {
    const shop = withTrunk({
      unattended: { ...TRUNK.unattended, pages: ['Lundi.', 'Mardi.'] },
    }).places['essai-gare']?.shops['tronc-factice'];
    if (shop === undefined) throw new Error('commerce absent');
    expect([1, 2, 3].map((day) => pageOfDay(shop, day))).toEqual(['Lundi.', 'Mardi.', 'Lundi.']);
  });

  it('le chargement refuse un tronc qui parle ou rachète, et un commerce que rien ne tient', () => {
    expect(() => withTrunk({ keeper: 'cheffe-de-gare' })).toThrow(/pas les deux/);
    expect(() => withTrunk({ buys: [{ item: 'pomme', price: 60 }] })).toThrow(/sans buys/);
    expect(() => withTrunk({ talk: { open: 'Voyons.', leave: 'Non.' } })).toThrow(/sans talk/);
    expect(() => withTrunk({ unattended: undefined })).toThrow(/ni `keeper`/);
  });

  it('le chargement refuse un comptoir ou un étal tenu (`held`) vers un tronc: personne ne le tient', () => {
    const load = (brick: string, held?: boolean): Content => {
      const files = trunkFiles();
      const table = files['commun/meubles/table-factice.json'];
      if (table === undefined) throw new Error('table absente');
      table.bricks = [{ brick, shop: 'tronc-factice', ...(held === undefined ? {} : { held }) }];
      return loadContent(files);
    };
    expect(() => load('shop', true)).toThrow(/objet table.*« tronc-factice ».*held/);
    expect(() => load('browse', true)).toThrow(/objet table.*« tronc-factice ».*held/);
    expect(() => load('shop', false)).not.toThrow();
    expect(() => load('shop')).not.toThrow();
  });
});
