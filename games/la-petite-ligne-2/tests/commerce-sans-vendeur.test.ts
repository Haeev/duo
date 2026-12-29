// Commerce sans vendeur (`unattended`): une table, un prix, un tronc. Exemplaire factice ajouté par
// le test, sans autre changement: il s'ouvre, vend, remercie par écrit, et ne parle à personne.
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { shopModel } from '../src/interface/boutique/modele';
import { aimOf } from '../src/simulation/briques/visee';
import { shopDef, shopSays, shopSaysRefusal } from '../src/simulation/commerces/prix';
import type { Sim } from '../src/simulation/noyau/pas';
import { act, contentWith } from './aides-l3';
import { newSim } from './aides';
import { put, SOUTH } from './aides-noyau';

type Json = Record<string, unknown>;
const TRUNK = {
  schema: 1,
  id: 'tronc-factice',
  name: 'Dépôt factice',
  unattended: {
    label: 'Laisse ta pièce',
    thanks: 'Merci pour la boîte.',
    noMoney: 'Il en manque.',
  },
  hours: { from: 480, to: 1140 },
  sells: [{ item: 'pomme', price: 60, dailyStock: 3 }],
  buys: [],
};

function withTrunk(shop: Record<string, unknown> = {}): Content {
  const sheet = Object.fromEntries(
    Object.entries<unknown>({ ...TRUNK, ...shop }).filter(([, value]) => value !== undefined),
  );
  return contentWith((files) => {
    files['lieux/essai-gare/commerces/tronc-factice.json'] = sheet;
    files['commun/meubles/table-factice.json'] = {
      schema: 1,
      id: 'table-factice',
      name: 'Table factice',
      model: 'table',
      series: null,
      size: { w: 1, h: 1 },
      solid: true,
      placeable: false,
      bricks: [{ brick: 'shop', shop: 'tronc-factice' }],
    };
    const map = files['lieux/essai-gare/carte.json'] as { objects: Json[] };
    map.objects.push({ id: 'table', type: 'table-factice', x: 20, y: 30, rotation: 0 });
  });
}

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

  it('suit ses heures', () => {
    expect(aimOf(atTable(300), 0)?.refusal).toBe('shop-closed');
  });

  it('le chargement refuse un tronc qui parle ou rachète, et un commerce que rien ne tient', () => {
    expect(() => withTrunk({ keeper: 'cheffe-de-gare' })).toThrow(/pas les deux/);
    expect(() => withTrunk({ buys: [{ item: 'pomme', price: 60 }] })).toThrow(/sans buys/);
    expect(() => withTrunk({ talk: { open: 'Voyons.', leave: 'Non.' } })).toThrow(/sans talk/);
    expect(() => withTrunk({ unattended: undefined })).toThrow(/ni `keeper`/);
  });
});
