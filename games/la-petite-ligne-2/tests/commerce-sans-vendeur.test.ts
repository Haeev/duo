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
import { act } from './aides-l3';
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

  it('le gabarit livré se charge tel quel, et l’analyse sait qu’on y achète dès le premier jour', () => {
    const files = trunkFiles();
    const dir = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));
    for (const file of plan(dir, 'commerce-sans-vendeur', 'tronc-du-gabarit', 'essai-gare'))
      files[file.path] = file.value;
    const content = loadContent(files);
    const place = content.places['essai-gare'];
    if (place === undefined) throw new Error('lieu absent');
    expect(place.shops['tronc-du-gabarit']?.unattended?.principle).toMatch(/tronc/);
    expect(
      new Chronologie(content, 'saisons', 112)
        .calculer()
        .jourCommerce(place, 'tronc-du-gabarit', 1),
    ).toBe(1);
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
