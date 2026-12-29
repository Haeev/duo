// Hygiène basse: tout échange d'histoire est refusé, même atteint sans une page de plus (BZ03), et un
// achat payé reste servi (cahier 4.4). Au second devant un échange déjà fait, une réponse vraie (BZ02).
import { describe, expect, it } from 'vitest';
import type { DialogueDef, DialogueNode } from '../src/donnees/schemas/dialogue';
import type { Condition } from '../src/donnees/schemas/regles';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { exchanges, talkView } from '../src/simulation/dialogues/conversation';
import { DIALOGUES } from '../src/simulation/dialogues/reglages';
import { idleInput } from '../src/simulation/noyau/entrees';
import { step as advance, type Sim } from '../src/simulation/noyau/pas';
import { decisionOffer } from '../src/simulation/quetes/lecture';
import { toldLines, type ToldStory } from '../src/simulation/quetes/recits';
import { forget, remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import { act, contextOf } from './aides-l3';
import { aubruneAt, aubruneContent, open, talk } from './aides-suites-aubrune';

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

/** L'échange d'histoire se trouve derrière une simple réplique: aucune option pour prévenir. */
const behindLine = dialogues.flatMap((dialogue) =>
  Object.entries(dialogue.nodes).flatMap(([id, node]) =>
    node.kind === 'line' &&
    silent(dialogue, node.next).some(
      (b) => exchanges(b.effects) && b.effects.some((e) => e.type === 'remember'),
    )
      ? [{ dialogue, id }]
      : [],
  ),
);

describe('hygiène et échange derrière une simple réplique (CG02)', () => {
  /** Ce que le dialogue exige est vrai, rien de ce qu'il donne n'est encore pris; J1 est sale. */
  function before(dialogue: DialogueDef, id: string): Sim {
    const sim = atChoice(dialogue, id, 5);
    const ctx = contextOf(sim);
    const facts = (cs: readonly Condition[]): void => {
      for (const c of cs) {
        if (opening(c)) remember(ctx, c.key, c.equals ?? true, 'duo');
        if (c.type === 'not' && 'key' in c.condition) forget(ctx, c.condition.key);
        if (c.type === 'item_in_bag') giveItem(ctx, 0, c.item, c.count);
      }
    };
    facts(dialogue.when);
    // Derrière un embranchement, l'échange n'arrive que si son cas est vrai.
    const at = dialogue.nodes[id];
    const next = at?.kind === 'line' ? dialogue.nodes[at.next ?? ''] : undefined;
    if (next?.kind === 'branch' && next.otherwise === null) facts(next.cases[0]?.when ?? []);
    for (const node of Object.values(dialogue.nodes))
      if (node.kind === 'effects')
        for (const e of node.effects)
          if (e.type === 'remember' && !dialogue.when.some((c) => 'key' in c && c.key === e.key))
            forget(ctx, e.key);
    giveItem(ctx, 0, 'constat-du-kepi', 1);
    return sim;
  }
  const pockets = (sim: Sim): string =>
    JSON.stringify(sim.world.players.map((p) => [p.toolbar, p.bag, p.money]));

  it('le relevé des échanges sans option', () => {
    expect(behindLine.map((b) => b.dialogue.id).sort()).toEqual([
      'armand-clarinette',
      'armand-secret-redactions',
      'basile-outils-encore',
      'bruit-ambroise-dementi',
      'bruit-firmin-constat',
      'bruit-honorine-dementi',
      'firmin-radis-merci',
      'firmin-radis-sinon-pommes',
      'margot-legumes',
      'odette-graines-encore',
    ]);
  });

  for (const { dialogue, id } of behindLine)
    it(`${dialogue.id}: rien ne change de main, et l’habitant dit où se laver`, () => {
      const sim = before(dialogue, id);
      const held = pockets(sim);
      expect(act(sim, 0, { type: 'talk_next' })).toContainEqual(
        expect.objectContaining({ type: 'refused', player: 0, reason: 'too-dirty' }),
      );
      expect(pockets(sim)).toBe(held);
      expect(talkView(content, sim.world, 0)?.text).toMatch(/pompe/i);
      act(sim, 0, { type: 'talk_next' });
      expect(sim.world.players[0].talk).toBeNull();
      // Lavé, le même échange se fait.
      const clean = before(dialogue, id);
      clean.world.players[0].needs.hygiene = 90;
      act(clean, 0);
      act(clean, 0, { type: 'talk_next' });
      expect(clean.world.players[0].talk?.node).not.toBe(DIALOGUES.tooDirty.node);
      expect(pockets(clean)).not.toBe(held);
    });

  it('chaque habitant qui échange dit où se laver', () => {
    const speakers = new Set(
      dialogues
        .filter((d) =>
          Object.values(d.nodes).some((n) => n.kind === 'effects' && exchanges(n.effects)),
        )
        .map((d) => d.villager),
    );
    for (const who of speakers) {
      const line = dialogues.find((d) => d.id === `${who}-hygiene`);
      const first = line?.nodes[line.start];
      expect(first?.kind === 'line' ? first.text : who, who).toMatch(/pompe/i);
    }
  });

  it.each([
    ['bruit-firmin-constat', 'n1', undefined],
    ['odette-souper', 'choix', 'merci'],
    ['odette-graines', undefined, undefined],
  ] as const)(
    '%s déjà pris par l’autre: le second, sale, n’est pas envoyé se laver',
    (id, at, pick) => {
      const dialogue = dialogues.find((d) => d.id === id);
      if (dialogue === undefined) throw new Error(id);
      const choice = Object.entries(dialogue.nodes).find(
        ([, n]) =>
          n.kind === 'choice' && n.options.some((o) => silent(dialogue, o.next).length > 0),
      );
      const node = at ?? choice?.[0] ?? '';
      const sim = before(dialogue, node);
      // J2, propre, passe le premier.
      sim.world.players[0].talk = null;
      sim.world.players[1].talk = { villager: dialogue.villager, dialogue: id, node };
      const options = talkView(content, sim.world, 1)?.options ?? [];
      const option = pick ?? options[0]?.id;
      const intent =
        option === undefined
          ? ({ type: 'talk_next' } as const)
          : ({ type: 'talk_choose', option } as const);
      act(sim, 1, intent);
      sim.world.players[0].talk = { villager: dialogue.villager, dialogue: id, node };
      expect(talkView(content, sim.world, 0)?.options.map((o) => o.fails) ?? []).not.toContain(
        'hygiene',
      );
      expect(act(sim, 0, intent)).not.toContainEqual(
        expect.objectContaining({ reason: 'too-dirty' }),
      );
    },
  );
});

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

describe('répliques vraies pour qui les entend', () => {
  it('Margot sert les deux paniers: le second ne s’entend pas demander si l’autre passera (CB04)', () => {
    const sim = aubruneAt(content, {});
    remember(contextOf(sim), 'aubrune.soupe.legumes', 'ouvert', 'duo');
    for (const p of [0, 1] as const) talk(sim, p, 'margot');
    for (const p of [0, 1] as const) {
      expect(open(sim, p, 'margot')).toBe('margot-legumes');
      act(sim, p, { type: 'talk_next' });
      expect(talkView(content, sim.world, p)?.text).toBe(
        'Une carotte, un poireau, une pomme de terre: de quoi faire une marmite. Un panier par paire de bras: ta moitié a droit au sien.',
      );
      act(sim, p, { type: 'talk_close' });
    }
  });

  it('Marthe ne fixe pas le soir du guet: l’objectif le dit, fête ou non (CG04)', () => {
    const said = Object.values(dialogues.find((d) => d.id === 'marthe-robe')?.nodes ?? {}).map(
      (n) => (n.kind === 'line' ? n.text : ''),
    );
    expect(said.join(' ')).toMatch(/Veille avec ta moitié, sur le parvis/);
    expect(said.join(' ')).not.toMatch(/ce soir|demain/i);
  });
});

describe('relecture: ce que chacun a entendu, ni plus ni moins (CG03)', () => {
  const told = (id: string, quest: string, step: string): ToldStory => ({
    place: 'aubrune',
    quest,
    step,
    kind: 'talk',
    id,
    title: '',
    heard: [true, true],
  });
  const read = (sim: Sim, p: PlayerIndex, story: ToldStory): string =>
    JSON.stringify(toldLines(sim.world, content, p, story));

  it('Margot: celui qui avait déjà ses légumes ne relit pas le panier de l’autre', () => {
    const sim = aubruneAt(content, {});
    const ctx = contextOf(sim);
    remember(ctx, 'aubrune.soupe.legumes', 'ouvert', 'duo');
    for (const item of ['carotte', 'poireau', 'pomme-de-terre']) giveItem(ctx, 0, item, 1);
    // Son cadeau passe d'abord, une fois à chacun.
    for (const p of [0, 1] as const) talk(sim, p, 'margot');
    expect(talk(sim, 0, 'margot')).toEqual(['margot-legumes#a1']);
    expect(talk(sim, 1, 'margot')).toContain('margot-legumes#n3');
    const story = told('margot-legumes', 'la-guerre-de-la-soupe', 'legumes');
    expect(read(sim, 0, story)).toContain('tu as tout sur toi');
    expect(read(sim, 0, story)).not.toMatch(/Pour Honorine|Un panier par paire/);
    expect(read(sim, 1, story)).toMatch(/Pour Honorine.*Un panier par paire/);
    expect(read(sim, 1, story)).not.toContain('tu as tout sur toi');
  });

  it('Odette: J1 a eu ses graines un jour, J2 les siennes le lendemain, chacun les relit', () => {
    const sim = aubruneAt(content, {});
    const ctx = contextOf(sim);
    remember(ctx, 'aubrune.acte1.potager', 'ouvert', 'duo');
    forget(ctx, 'aubrune.acte1.graines-redonnees');
    remember(ctx, 'aubrune.acte1.graines', true, 'duo');
    const story = told('odette-graines-encore', 'le-train-de-5h12', 'potager');
    for (const p of [0, 1] as const) {
      sim.world.common.day += 2;
      expect(talk(sim, p, 'odette').join()).toContain('odette-graines-encore#n1');
    }
    for (const p of [0, 1] as const)
      expect(read(sim, p, story)).toMatch(/trois graines de plus.*(Repasse demain|sème ça)/);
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
