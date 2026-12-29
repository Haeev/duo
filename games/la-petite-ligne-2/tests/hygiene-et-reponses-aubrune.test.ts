// Hygiène basse: tout échange d'histoire est refusé, même atteint sans une page de plus (BZ03), et un
// achat payé reste servi (cahier 4.4). Au second devant un échange déjà fait, une réponse vraie (BZ02).
import { describe, expect, it } from 'vitest';
import type { DialogueDef, DialogueNode } from '../src/donnees/schemas/dialogue';
import type { Condition } from '../src/donnees/schemas/regles';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { exchanges, talkView } from '../src/simulation/dialogues/conversation';
import { idleInput } from '../src/simulation/noyau/entrees';
import { step as advance, type Sim } from '../src/simulation/noyau/pas';
import { decisionOffer } from '../src/simulation/quetes/lecture';
import { toldLines, type ToldStory } from '../src/simulation/quetes/recits';
import { forget, remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import { act, contextOf } from './aides-l3';
import { aubruneAt, aubruneContent } from './aides-suites-aubrune';

const content = aubruneContent();
const dialogues = content.places.aubrune?.dialogues ?? [];

/** Les blocs d'effets atteints depuis `from` sans une page de plus, tous les cas confondus. */
function silent(dialogue: DialogueDef, from: string | null, seen = new Set<string>()) {
  const found: Extract<DialogueNode, { kind: 'effects' }>[] = [];
  if (from === null || seen.has(from)) return found;
  seen.add(from);
  const node = dialogue.nodes[from];
  if (node?.kind === 'effects') found.push(node, ...silent(dialogue, node.next, seen));
  if (node?.kind === 'branch')
    for (const next of [...node.cases.map((c) => c.next), node.otherwise])
      found.push(...silent(dialogue, next, seen));
  return found;
}

const hidden = dialogues.flatMap((dialogue) =>
  Object.entries(dialogue.nodes).flatMap(([id, node]) =>
    node.kind !== 'choice'
      ? []
      : node.options.flatMap((option) => {
          const blocks = silent(dialogue, option.next).filter((b) => exchanges(b.effects));
          if (blocks.length === 0) return [];
          const story = blocks.some((b) =>
            b.effects.some((e) => e.type === 'remember' || e.type === 'bump'),
          );
          return [{ dialogue, id, option: option.id, story }];
        }),
  ),
);

function atChoice(dialogue: DialogueDef, id: string, hygiene: number): Sim {
  const sim = aubruneAt(content, {});
  sim.world.players[0].needs.hygiene = hygiene;
  sim.world.players[0].money = 5000;
  advance(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], []);
  sim.world.players[0].talk = { villager: dialogue.villager, dialogue: dialogue.id, node: id };
  return sim;
}

describe('hygiène et échange sans page de plus', () => {
  it('le relevé compte les dons d’Odette et d’Achille, et les achats des commerçants', () => {
    const of = (story: boolean) =>
      hidden
        .filter((h) => h.story === story)
        .map((h) => h.dialogue.id)
        .sort();
    expect(of(true)).toEqual(['achille-truite-secours', 'odette-graines']);
    expect(of(false)).toEqual([
      'achille-boutique',
      'basile-boutique',
      'colette-boutique',
      'margot-boutique',
      'odette-boutique',
      'rosalie-confiture',
      'solange-boutique',
    ]);
  });

  for (const { dialogue, id, option, story } of hidden)
    it(`${dialogue.id}, ${option}: ${story ? 'refusé tant qu’on est sale' : 'servi quand même'}`, () => {
      const pick = (sim: Sim): string[] => {
        const intent = { type: 'talk_choose', option } as const;
        advance(
          sim,
          [idleInput(sim.world.tick), idleInput(sim.world.tick)],
          [{ player: 0, intent }],
        );
        return sim.events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));
      };
      const fails = (sim: Sim) =>
        talkView(content, sim.world, 0)?.options.find((o) => o.id === option)?.fails;
      const dirty = atChoice(dialogue, id, 5);
      expect(fails(dirty)).toBe(story ? 'hygiene' : null);
      expect(pick(dirty).includes('too-dirty')).toBe(story);
      const clean = atChoice(dialogue, id, 90);
      expect(fails(clean)).toBeNull();
      expect(pick(clean)).not.toContain('too-dirty');
    });
});

const opening = (c: Condition): c is Extract<Condition, { type: 'remembered' }> =>
  c.type === 'remembered' && c.equals !== undefined && c.of === undefined;

describe('réponse au second', () => {
  /** Les deux devant la même page, puis le même geste au même pas. */
  function together(id: string, node: string, option?: string): Sim {
    const dialogue = dialogues.find((d) => d.id === id);
    if (dialogue === undefined) throw new Error(id);
    const sim = aubruneAt(content, {});
    const ctx = contextOf(sim);
    for (const c of dialogue.when) {
      if (opening(c)) remember(ctx, c.key, c.equals ?? true, 'duo');
      if (c.type === 'not' && c.condition.type === 'remembered') forget(ctx, c.condition.key);
    }
    for (const p of [0, 1] as const) {
      giveItem(ctx, p, 'constat-du-kepi', 1);
      sim.world.players[p].talk = { villager: dialogue.villager, dialogue: id, node };
    }
    const intent =
      option === undefined
        ? ({ type: 'talk_next' } as const)
        : ({ type: 'talk_choose', option } as const);
    advance(
      sim,
      [idleInput(sim.world.tick), idleInput(sim.world.tick)],
      [
        { player: 0, intent },
        { player: 1, intent },
      ],
    );
    return sim;
  }
  const said = (sim: Sim, p: PlayerIndex) => talkView(content, sim.world, p)?.text;

  it.each([
    ['bruit-ambroise-dementi', 'n1', undefined, /Garde le tien pour qui doute encore/],
    ['bruit-honorine-dementi', 'n1', undefined, /Garde le tien pour qui ne l'a pas encore lu/],
    ['odette-souper', 'choix', 'merci', /Réclame-lui le tien/],
    ['odette-souper', 'choix2', 'merci', /Réclame-lui le tien/],
  ] as const)(
    '%s, %s: dit ce qui lui reste, et le carnet le redit (BZ02, CB01)',
    (id, node, option, text) => {
      const sim = together(id, node, option);
      expect(said(sim, 1)).toMatch(text);
      expect(said(sim, 0)).not.toMatch(text);
      const story: ToldStory = {
        place: 'aubrune',
        quest: id === 'odette-souper' ? 'le-train-de-5h12' : 'faire-connaissance',
        step: id === 'odette-souper' ? 'souper' : id,
        kind: 'talk',
        id,
        title: '',
        heard: [true, true],
      };
      const read = (p: PlayerIndex) => JSON.stringify(toldLines(sim.world, content, p, story));
      expect(read(1)).toMatch(text);
      expect(read(0)).not.toMatch(text);
      act(sim, 1, { type: 'talk_next' });
      expect(sim.world.players[1].talk).toBeNull();
    },
  );

  it('au carnet, jamais une réplique de Mado qui dépend des poches d’alors (BP05)', () => {
    const sim = aubruneAt(content, {});
    remember(contextOf(sim), 'aubrune.acte2.hache-recue', true, 0);
    remember(contextOf(sim), 'aubrune.acte2.hache-recue.j0', true, 0);
    const story: ToldStory = {
      place: 'aubrune',
      quest: 'la-minute-d-ecart',
      step: 'hache-forgee',
      kind: 'talk',
      id: 'mado-forge',
      title: '',
      heard: [false, true],
    };
    const read = JSON.stringify(toldLines(sim.world, content, 1, story));
    expect(read).toContain('Cling');
    expect(read).not.toMatch(/Celle-là est à ta moitié|J'en vends/);
  });
});

describe('rappel d’une décision', () => {
  it('aucun choix livré n’est cité avec ses propres guillemets autour (DE02)', () => {
    const place = content.places.aubrune;
    if (place === undefined) throw new Error('aubrune');
    const seen = Object.values(place.quests)
      .flatMap((q) => q.chapters.flatMap((c) => c.steps))
      .flatMap(({ decision }) =>
        decision === undefined
          ? []
          : decision.options.map((o) => decisionOffer(place, decision.id, o)?.text ?? ''),
      );
    expect(seen.length).toBeGreaterThanOrEqual(10);
    expect(seen).not.toContain('');
    expect(seen).toContain("À l'heure, ou presque");
    expect(seen.filter((t) => /^«|»$|[.!]$/.test(t))).toEqual([]);
  });
});
