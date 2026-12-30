// `{manque}` dans une réplique: ce qu'il manque à qui parle pour payer l'échange du dialogue. Un
// dialogue factice suffit: aucun code à toucher pour qu'un autre habitant demande un prix.
import { describe, expect, it } from 'vitest';

import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createGuest } from '../src/reseau/invite';
import { createHost } from '../src/reseau/hote';
import { priceOf, startTalk, talkView } from '../src/simulation/dialogues/conversation';
import { idleInput } from '../src/simulation/noyau/entrees';
import { addItem } from '../src/simulation/sac/inventaire';
import type { Sim } from '../src/simulation/noyau/pas';
import { gameContent, MEMBERS } from './aides';
import { act, contentWith, contextOf } from './aides-l3';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { quietAubrune } from './aides-scenes';
import { visit } from './aides-visite';

const refusal = 'Il te manque {manque}. Le pot t’attend.';
const pay = { type: 'take_money', amount: 200 };
const bread = { type: 'give_item', item: 'pain', count: 1 };

function selling(effects: readonly object[], option = 'Non.'): Content {
  return contentWith((files) => {
    const settings = files['commun/reglages.json'] as { start: object };
    settings.start = { ...settings.start, place: 'aubrune' };
    const line = (text: string): object => ({ kind: 'line', speaker: 'odette', text, next: null });
    const pick = (id: string, text: string): object => ({
      id,
      text,
      when: [],
      effects: [],
      next: id === 'oui' ? 'payer' : null,
    });
    files['lieux/aubrune/dialogues/essai-manque.json'] = {
      schema: 1,
      id: 'essai-manque',
      villager: 'odette',
      priority: 99,
      when: [],
      once: null,
      start: 'choix',
      nodes: {
        choix: { kind: 'choice', options: [pick('oui', 'Je prends un pot.'), pick('non', option)] },
        payer: { kind: 'effects', effects, next: 'merci', otherwise: 'refus' },
        merci: line('Merci.'),
        refus: line(refusal),
      },
    };
  });
}

/** Demande le pot avec cette bourse; rend la réplique que lit ce joueur. */
function ask(sim: Sim, player: PlayerIndex, money: number): string {
  sim.world.players[player].money = money;
  visit(sim, player, 'odette');
  expect(startTalk(contextOf(sim), player, 'odette')).toBe(true);
  act(sim, player, { type: 'talk_choose', option: 'oui' });
  return said(sim.content, sim.world, player);
}

function said(content: Content, world: Sim['world'], player: PlayerIndex): string {
  return (talkView(content, world, player)?.text ?? '').replaceAll('\u00a0', ' ');
}

describe('ce qu’il manque, dit par l’habitant', () => {
  const content = selling([pay, bread]);

  it('le montant juste, pour celui qui parle, coffre commun non compté', () => {
    const sim = quietAubrune(content);
    sim.world.players[1].money = 5000;
    sim.world.common.chest = 5000;
    expect(ask(sim, 0, 80)).toBe('Il te manque 1,20 €. Le pot t’attend.');
    expect(sim.world.players[0].money).toBe(80);
    // L'argent arrivé pendant qu'on lit: jamais « 0,00 € » ni un montant négatif.
    for (const money of [200, 350]) {
      sim.world.players[0].money = money;
      expect(said(content, sim.world, 0)).toBe('Le pot t’attend.');
    }
    expect(ask(quietAubrune(content), 1, 200)).toBe('Merci.');
  });

  it('le même texte chez l’hôte et chez l’invité, qui que ce soit qui parle', () => {
    for (const player of [0, 1] as const) {
      const sim = quietAubrune(content);
      const text = ask(sim, player, 80);
      let now = 0;
      const link = createVirtualLink({ latencyMs: 20, jitterMs: 0, lossPercent: 0 }, 3, () => now);
      const host = createHost(sim, link.host, memoryLog(), 0);
      const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => now });
      host.sendAll();
      for (let i = 0; i < 40; i++) {
        now += 1000 / 30;
        link.deliver(now);
        host.step(idleInput(0));
        guest.step(idleInput(i));
        link.deliver(now);
      }
      const seen = guest.world();
      if (seen === null) throw new Error('invité sans état');
      expect(text).toBe('Il te manque 1,20 €. Le pot t’attend.');
      expect(said(content, seen, player), `joueur ${String(player)}`).toBe(text);
    }
  });

  it('le chargement refuse un manque sans prix unique, ou écrit dans un choix', () => {
    expect(() => selling([bread])).toThrow(/essai-manque, nœud refus: « \{manque\} » demande un/);
    expect(() => selling([pay, { ...pay, amount: 300 }, bread])).toThrow(/demande un seul prix/);
    expect(() => selling([pay, bread], 'Il manque {manque}.')).toThrow(/que dans une réplique/);
  });

  const sellers = ['achille', 'basile', 'colette', 'margot', 'odette', 'solange'];
  const paying = gameContent().places.aubrune?.dialogues.filter((d) => priceOf(d) !== null) ?? [];

  it('chaque vente en conversation d’Aubrune dit son manque: il y en a sept', () => {
    const expected = [...sellers.map((name) => `${name}-boutique`), 'rosalie-confiture'];
    expect(paying.map((d) => d.id).sort()).toEqual(expected.sort());
  });

  it.each(paying)('$id: bourse trop maigre, puis poches pleines', (dialogue) => {
    const price = priceOf(dialogue) ?? 0;
    /** Mène la vente jusqu'à la réponse de l'habitant. */
    const answer = (money: number, full: boolean): string => {
      const shipped = selling([pay, bread]);
      const sim = quietAubrune(shipped, 700, 13);
      visit(sim, 0, dialogue.villager);
      const me = sim.world.players[0];
      me.money = money;
      if (full) while (addItem(shipped, me, 'buche', 1) === 0);
      expect(startTalk(contextOf(sim), 0, dialogue.villager, dialogue)).toBe(true);
      for (let i = 0; i < 6; i++) {
        const options = talkView(shipped, sim.world, 0)?.options ?? [];
        const buy = options.find((o) => o.id === 'offre' || o.id === 'prendre');
        if (buy !== undefined) {
          act(sim, 0, { type: 'talk_choose', option: buy.id });
          expect(me.money).toBe(money);
          return said(shipped, sim.world, 0);
        }
        act(sim, 0, { type: 'talk_next' });
      }
      throw new Error('aucune offre');
    };
    const poor = answer(price - 70, false);
    expect(poor).toMatch(/Il te manque 0,70 €\. ./);
    expect(poor).not.toMatch(/poches|place/);
    // Seule une vente qui donne un objet peut buter sur les poches: les autres se mangent sur place.
    const gives = JSON.stringify(dialogue.nodes).includes('"give_item"');
    if (!gives) return;
    const packed = answer(price, true);
    expect(packed).toMatch(/poches/);
    expect(packed).not.toMatch(/manque|sous/);
  });

  it('Rosalie sépare la bourse des poches (jour et soir)', () => {
    const rosalie = gameContent().places.aubrune?.dialogues.find(
      (d) => d.id === 'rosalie-confiture',
    );
    expect(rosalie?.nodes['v-refus']).toEqual({
      kind: 'branch',
      cases: [{ when: [{ type: 'money_at_least', amount: 200 }], next: 'poches' }],
      otherwise: 'refus',
    });
    expect(rosalie?.nodes.payer).toMatchObject({ effects: [pay, {}], otherwise: 'v-refus' });
    expect(rosalie?.nodes.refus).toMatchObject({ text: "Il te manque {manque}. Le pot t'attend." });
    expect(rosalie?.nodes.poches).toMatchObject({
      text: "Tes poches sont pleines. Le pot t'attend.",
    });
  });
});
