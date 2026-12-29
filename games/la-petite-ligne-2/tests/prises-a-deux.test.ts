// Un habitant qui prend un objet pour le duo ne le prend qu'une fois, même quand les deux joueurs
// lisent la même réplique et la passent au même pas (BG01). Joué sur tous les dialogues d'Aubrune.
import { describe, expect, it } from 'vitest';
import type { DialogueDef } from '../src/donnees/schemas/dialogue';
import type { Condition } from '../src/donnees/schemas/regles';
import { startTalk, talkView } from '../src/simulation/dialogues/conversation';
import { givesSomething } from '../src/simulation/dialogues/dons-uniques';
import { idleInput } from '../src/simulation/noyau/entrees';
import { step as advance } from '../src/simulation/noyau/pas';
import { countHeld } from '../src/simulation/regles/conditions';
import { forget, remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import { contextOf } from './aides-l3';
import { aubruneAt, aubruneContent } from './aides-suites-aubrune';

const content = aubruneContent();

interface Taking {
  readonly dialogue: DialogueDef;
  /** La réplique d'où l'on passe au bloc qui prend; `null`: il prend dès qu'on lui parle. */
  readonly line: string | null;
  readonly takes: readonly { readonly item: string; readonly count: number }[];
  /** Les faits du duo que le bloc écrit. */
  readonly keys: readonly string[];
}

/** Les blocs qui prennent sans rien rendre et le retiennent pour le duo, avec la réplique d'avant. */
function takings(): Taking[] {
  const found: Taking[] = [];
  for (const dialogue of content.places.aubrune?.dialogues ?? [])
    for (const [id, node] of Object.entries(dialogue.nodes)) {
      if (node.kind !== 'effects') continue;
      const takes = node.effects.flatMap((e) => (e.type === 'take_item' ? [e] : []));
      const keys = node.effects.flatMap((e) =>
        e.type === 'remember' && e.of === undefined ? [e.key] : [],
      );
      if (takes.length === 0 || keys.length === 0) continue;
      const leads = (to: string | null): boolean => {
        if (to === id) return true;
        const next = to === null ? undefined : dialogue.nodes[to];
        return next?.kind === 'branch' && [...next.cases.map((c) => c.next)].some(leads);
      };
      const line = Object.entries(dialogue.nodes).find(
        ([, n]) => n.kind === 'line' && leads(n.next),
      )?.[0];
      if (line !== undefined || leads(dialogue.start))
        found.push({ dialogue, line: line ?? null, takes, keys });
    }
  return found;
}

const equalsFact = (c: Condition): c is Extract<Condition, { type: 'remembered' }> =>
  c.type === 'remembered' && c.equals !== undefined && c.of === undefined;

describe('prises à deux', () => {
  const all = takings();

  it('le lieu en compte plusieurs, dont les deux témoins du képi', () => {
    expect(all.length).toBeGreaterThanOrEqual(15);
    const ids = all.map((t) => t.dialogue.id);
    expect(ids).toEqual(expect.arrayContaining(['bruit-ambroise-dementi', 'firmin-oeufs-merci']));
  });

  for (const { dialogue, line, takes, keys } of all)
    it(`${dialogue.id}, ${line ?? 'dès l’ouverture'}: une seule poche se vide`, () => {
      const sim = aubruneAt(content, {});
      const ctx = contextOf(sim);
      for (const key of keys) forget(ctx, key);
      for (const c of dialogue.when.filter(equalsFact))
        remember(ctx, c.key, c.equals ?? true, 'duo');
      for (const p of [0, 1] as const) {
        for (const { item, count } of takes) giveItem(ctx, p, item, count);
        if (line !== null)
          sim.world.players[p].talk = {
            villager: dialogue.villager,
            dialogue: dialogue.id,
            node: line,
          };
      }
      const held = (): number[] =>
        takes.map(({ item }) =>
          sim.world.players.reduce((n, player) => n + countHeld(player, item), 0),
        );
      const before = held();
      if (line === null)
        for (const p of [0, 1] as const) startTalk(ctx, p, dialogue.villager, dialogue);
      else {
        const next = (player: 0 | 1) => ({ player, intent: { type: 'talk_next' } as const });
        advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], [next(0), next(1)]);
      }
      expect(held()).toEqual(takes.map(({ count }, i) => (before[i] ?? 0) - count));
      // Le second a une réponse, jamais une conversation qui se ferme sans un mot (BP03).
      expect(sim.events.filter((e) => e.type === 'refused')).toEqual([]);
    });
});

/** Les dons faits une fois pour le duo: le bloc donne, et un fait du duo le ferme. */
function gifts() {
  return (content.places.aubrune?.dialogues ?? []).flatMap((dialogue) => {
    if (dialogue.once !== null) return [];
    return Object.entries(dialogue.nodes).flatMap(([id, node]) => {
      if (node.kind !== 'effects' || !givesSomething(node.effects)) return [];
      const keys = node.effects.flatMap((e) =>
        e.type === 'remember' && e.of === undefined ? [e.key] : [],
      );
      const given = node.effects.flatMap((e) => (e.type === 'give_item' ? [e] : []));
      return keys.length === 0 || given.length === 0 ? [] : [{ dialogue, id, keys, given }];
    });
  });
}

describe('dons à deux', () => {
  const all = gifts();

  it('les dons du duo cités par la relecture y sont', () => {
    expect(all.map((g) => g.dialogue.id)).toEqual(
      expect.arrayContaining([
        'bruit-firmin-constat',
        'achille-truite-secours',
        'odette-graines-encore',
        'armand-clarinette',
      ]),
    );
  });

  for (const { dialogue, id, keys, given } of all)
    it(`${dialogue.id}, ${id}: donné une seule fois`, () => {
      const sim = aubruneAt(content, {});
      const ctx = contextOf(sim);
      for (const key of keys) forget(ctx, key);
      for (const c of dialogue.when.filter(equalsFact))
        remember(ctx, c.key, c.equals ?? true, 'duo');
      // Le même bloc pour les deux, comme s'ils y arrivaient au même pas.
      const straight: DialogueDef = { ...dialogue, start: id };
      const held = (): number[] =>
        given.map(({ item }) =>
          sim.world.players.reduce((n, player) => n + countHeld(player, item), 0),
        );
      const before = held();
      for (const p of [0, 1] as const) startTalk(ctx, p, dialogue.villager, straight);
      expect(held()).toEqual(
        given.map(({ count, to }, i) => (before[i] ?? 0) + count * (to === 'duo' ? 2 : 1)),
      );
      expect(talkView(content, sim.world, 1)?.text).toBeTruthy();
    });
});

describe('ventes à deux', () => {
  it('le souper d’Odette, les deux au même pas: une soupière, et une réponse au second (BP03)', () => {
    const sim = aubruneAt(content, {});
    forget(contextOf(sim), 'aubrune.acte1.soupe-servie');
    for (const p of [0, 1] as const)
      sim.world.players[p].talk = { villager: 'odette', dialogue: 'odette-souper', node: 'choix' };
    const soups = (): number[] => sim.world.players.map((p) => countHeld(p, 'soupe-aux-herbes'));
    const before = soups();
    const take = (player: 0 | 1) =>
      ({ player, intent: { type: 'talk_choose', option: 'merci' } }) as const;
    advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], [take(0), take(1)]);
    expect(soups().map((n, i) => n - (before[i] ?? 0))).toEqual([2, 0]);
    const said = content.settings.dialogue.alreadyDone;
    expect(talkView(content, sim.world, 1)?.text).toBe(said);
    const next = { player: 1, intent: { type: 'talk_next' } } as const;
    advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], [next]);
    expect(sim.world.players[1].talk).toBeNull();
  });

  for (const [villager, key] of [
    ['odette', 'aubrune.acte1.vendu-odette'],
    ['achille', 'aubrune.acte1.vendu-achille'],
  ] as const)
    it(`trois œufs à ${villager}, les deux au même pas: une vente, une réponse au second (BI02, BM05)`, () => {
      const sim = aubruneAt(content, {});
      const ctx = contextOf(sim);
      forget(ctx, key);
      const dialogue = content.places.aubrune?.dialogues.find((d) => d.id === `${villager}-vente`);
      for (const p of [0, 1] as const) {
        giveItem(ctx, p, 'oeuf', 3);
        sim.world.players[p].talk = { villager, dialogue: `${villager}-vente`, node: 'choix' };
      }
      const eggs = (): number[] => sim.world.players.map((p) => countHeld(p, 'oeuf'));
      const [before, money] = [eggs(), sim.world.players.map((p) => p.money)];
      const sell = (player: 0 | 1) =>
        ({ player, intent: { type: 'talk_choose', option: 'vendre' } }) as const;
      advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], [sell(0), sell(1)]);
      expect(eggs().map((n, i) => n - (before[i] ?? 0))).toEqual([-3, 0]);
      expect(sim.world.players.map((p, i) => p.money > (money[i] ?? 0))).toEqual([true, false]);
      expect(sim.world.players[1].talk?.node).toBe('deja');
      expect(dialogue?.nodes.deja?.kind).toBe('line');
    });

  for (const villager of ['odette', 'achille'])
    it(`trop sale pour vendre à ${villager}: goutte barrée, refus, puis la vente une fois propre (BP01)`, () => {
      const sim = aubruneAt(content, {});
      const ctx = contextOf(sim);
      const sold = `aubrune.acte1.vendu-${villager}`;
      forget(ctx, sold);
      giveItem(ctx, 0, 'oeuf', 3);
      const me = sim.world.players[0];
      const wash = (hygiene: number): void => {
        me.needs.hygiene = hygiene;
        me.talk = null;
        advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], []);
        me.talk = { villager, dialogue: `${villager}-vente`, node: 'choix' };
      };
      const sell = (): readonly string[] => {
        const intent = { type: 'talk_choose', option: 'vendre' } as const;
        advance(
          sim,
          [idleInput(sim.world.tick), idleInput(sim.world.tick)],
          [{ player: 0, intent }],
        );
        return sim.events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));
      };
      const fails = (): unknown =>
        talkView(content, sim.world, 0)?.options.find((o) => o.id === 'vendre')?.fails;
      const eggs = countHeld(me, 'oeuf');
      wash(5);
      expect(fails()).toBe('hygiene');
      expect(sell()).toEqual(['too-dirty']);
      expect(countHeld(me, 'oeuf')).toBe(eggs);
      expect(sim.world.progress.memory[sold]).toBeUndefined();
      wash(90);
      expect(fails()).toBeNull();
      expect(sell()).toEqual([]);
      expect(countHeld(me, 'oeuf')).toBe(eggs - 3);
    });
});
