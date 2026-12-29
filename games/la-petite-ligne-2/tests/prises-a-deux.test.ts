// Un habitant qui prend un objet pour le duo ne le prend qu'une fois, même quand les deux joueurs
// lisent la même réplique et la passent au même pas (BG01). Joué sur tous les dialogues d'Aubrune.
import { describe, expect, it } from 'vitest';
import type { DialogueDef } from '../src/donnees/schemas/dialogue';
import type { Condition } from '../src/donnees/schemas/regles';
import { startTalk } from '../src/simulation/dialogues/conversation';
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
    });
});
