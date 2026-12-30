// Hygiène basse: tout échange d'histoire est refusé, même atteint sans une page de plus (BZ03), et un
// achat payé reste servi (cahier 4.4). Au second devant un échange déjà fait, une réponse vraie (BZ02).
import { describe, expect, it } from 'vitest';
import type { DialogueDef, DialogueNode } from '../src/donnees/schemas/dialogue';
import type { Condition, Effect } from '../src/donnees/schemas/regles';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import {
  exchanges,
  heardKey,
  startTalk,
  storyExchange,
  talkView,
} from '../src/simulation/dialogues/conversation';
import { DIALOGUES } from '../src/simulation/dialogues/reglages';
import { idleInput } from '../src/simulation/noyau/entrees';
import { step as advance, type Sim } from '../src/simulation/noyau/pas';
import { decisionOffer } from '../src/simulation/quetes/lecture';
import { missedBy, toldLines, toldStories, type ToldStory } from '../src/simulation/quetes/recits';
import { forget, recall, remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import { act, contextOf, wait } from './aides-l3';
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
    expect(of(true)).toEqual(['achille-truite-secours', 'basile-mesures', 'odette-graines']);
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

/** Tout bloc qui donne ou prend, hors achat payé (AB03), relu ici sans la règle du moteur. */
const givesOrTakes = (effects: readonly Effect[]): boolean =>
  effects.some((e) => ['give_item', 'take_item', 'give_bag'].includes(e.type)) &&
  !effects.some((e) => e.type === 'take_money');

/** L'échange d'histoire se trouve derrière une simple réplique: aucune option pour prévenir. */
const behindLine = dialogues.flatMap((dialogue) =>
  Object.entries(dialogue.nodes).flatMap(([id, node]) =>
    node.kind === 'line' && silent(dialogue, node.next).some((b) => givesOrTakes(b.effects))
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
    // Un constat à porter chez qui le lit; rien chez qui en redonne, et pas de sac chez Solange.
    if (dialogue.id.endsWith('-dementi')) giveItem(ctx, 0, 'constat-du-kepi', 1);
    if (dialogue.id === 'solange-besaces-encore') sim.world.players[0].bag = null;
    return sim;
  }
  const pockets = (sim: Sim): string =>
    JSON.stringify(sim.world.players.map((p) => [p.toolbar, p.bag, p.money]));

  it('le relevé des échanges sans option', () => {
    expect(behindLine.map((b) => b.dialogue.id).sort()).toEqual([
      'achille-canne-fine',
      'achille-lecon',
      'achille-reponse-ambroise',
      'achille-reponse-firmin',
      'armand-clarinette',
      'armand-secret-redactions',
      'basile-outils-encore',
      'berthe-brioche',
      'berthe-farine',
      'bruit-ambroise-dementi',
      'bruit-firmin-constat',
      'bruit-firmin-constat-encore',
      'bruit-honorine-dementi',
      'colette-legumes-du-repas',
      'colette-tarte',
      'firmin-radis-merci',
      'firmin-radis-sinon-pommes',
      'jeanne-pari-gagne',
      'lucie-veille',
      'mado-hache-moitie',
      'margot-legumes',
      'odette-graines-encore',
      'rosalie-lettre',
      'solange-besaces-encore',
      'solange-sac-a-dos',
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

describe('un échange refusé n’est pas une conversation entendue (AA02, AB04)', () => {
  it.each([
    ['sale', 5, false],
    ['poches pleines', 90, true],
  ] as const)(
    'Firmin, %s: refusé, puis l’autre signe: le récit est à l’autre seul',
    (_, clean, full) => {
      const sim = aubruneAt(content, {});
      const ctx = contextOf(sim);
      const id = 'bruit-firmin-constat';
      remember(ctx, 'aubrune.bruit.firmin-constat', 'ouvert', 'duo');
      forget(ctx, 'aubrune.bruit.firmin-constat-dit');
      const [first] = sim.world.players;
      first.needs.hygiene = clean;
      act(sim, 0);
      const [toolbar, bag] = [structuredClone(first.toolbar), structuredClone(first.bag)];
      const dialogue = dialogues.find((d) => d.id === id);
      if (dialogue === undefined) throw new Error(id);
      const heard = (p: PlayerIndex) => recall(sim.world, heardKey('aubrune', dialogue, p));
      expect(startTalk(ctx, 0, 'firmin', dialogue)).toBe(true);
      if (full) while (giveItem(ctx, 0, 'pierre', 1) > 0);
      expect(heard(0)).not.toBeNull();
      act(sim, 0, { type: 'talk_next' });
      act(sim, 0, { type: 'talk_close' });
      expect(heard(0)).toBeNull();
      Object.assign(first, { toolbar, bag });
      expect(startTalk(ctx, 1, 'firmin', dialogue)).toBe(true);
      act(sim, 1, { type: 'talk_next' });
      expect(heard(1)).not.toBeNull();
      expect(heard(0)).toBeNull();
    },
  );

  it('un don reçu un autre jour reste entendu après un refus', () => {
    const sim = aubruneAt(content, {});
    const ctx = contextOf(sim);
    remember(ctx, 'aubrune.acte1.potager', 'ouvert', 'duo');
    forget(ctx, 'aubrune.acte1.graines-redonnees');
    remember(ctx, 'aubrune.acte1.graines', true, 'duo');
    const dialogue = dialogues.find((d) => d.id === 'odette-graines-encore');
    if (dialogue === undefined) throw new Error('odette-graines-encore');
    const key = heardKey('aubrune', dialogue, 0);
    remember(ctx, key, 1, 0);
    const day = sim.world.common.day;
    sim.world.common.day += 2;
    sim.world.players[0].needs.hygiene = 5;
    act(sim, 0);
    expect(startTalk(ctx, 0, 'odette', dialogue)).toBe(true);
    act(sim, 0, { type: 'talk_next' });
    expect(sim.world.players[0].talk?.node).toBe(DIALOGUES.tooDirty.node);
    expect(recall(sim.world, key)).toMatchObject({ v: 1, day });
  });
});

describe('ce qu’un joueur sale peut encore faire (AD03, AD04)', () => {
  it('Honorine, « recolle »: répondre n’est pas un échange, l’étape se franchit', () => {
    const quest = 'faire-connaissance';
    const steps =
      content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ??
      [];
    const sim = aubruneAt(content, { [quest]: steps.slice(0, steps.indexOf('recolle')) });
    remember(contextOf(sim), 'aubrune.voisins.recolle', 'ouvert', 'duo');
    sim.world.players[0].needs.hygiene = 5;
    act(sim, 0);
    const dialogue = dialogues.find((d) => d.id === 'honorine-recolle');
    if (dialogue === undefined) throw new Error('honorine-recolle');
    expect(startTalk(contextOf(sim), 0, 'honorine', dialogue)).toBe(true);
    for (let i = 0; i < 8 && talkView(content, sim.world, 0)?.options.length === 0; i++)
      act(sim, 0, { type: 'talk_next' });
    expect(talkView(content, sim.world, 0)?.options.map((o) => o.fails)).toEqual([null, null]);
    act(sim, 0, { type: 'talk_choose', option: 'toi' });
    expect(sim.world.progress.memory['aubrune.voisins.recolle-dit']).toBeDefined();
  });

  it.each([
    ['lucie-veille', 'ceux-qui-partent', 'lucie'],
    ['berthe-farine', 'ceux-qui-partent', 'farine'],
    ['achille-lecon', 'la-minute-d-ecart', 'lecon'],
    ['rosalie-lettre', 'la-minute-d-ecart', 'rosalie'],
    ['berthe-brioche', 'le-fantome-du-moulin', 'brioche'],
  ] as const)(
    '%s, coupé: le refus annonce la suite; au carnet, le récit est à l’autre seul (AD04, AA02)',
    (id, quest, step) => {
      const steps =
        content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ??
        [];
      const sim = aubruneAt(content, { [quest]: steps.slice(0, steps.indexOf(step)) });
      const ctx = contextOf(sim);
      const dialogue = dialogues.find((d) => d.id === id);
      if (dialogue === undefined) throw new Error(id);
      const listen = (p: PlayerIndex): string[] => {
        expect(startTalk(ctx, p, dialogue.villager, dialogue)).toBe(true);
        const said: string[] = [];
        for (let i = 0; i < 12 && sim.world.players[p].talk !== null; i++) {
          const view = talkView(content, sim.world, p);
          said.push(view?.text ?? '');
          // Le temps de lire: une étape `talked` se franchit réplique affichée.
          wait(sim, 0.3);
          const option = view?.options[0]?.id;
          act(
            sim,
            p,
            option === undefined ? { type: 'talk_next' } : { type: 'talk_choose', option },
          );
        }
        return said;
      };
      sim.world.players[0].needs.hygiene = 5;
      act(sim, 0);
      const refusal = content.places.aubrune?.villagers.find((v) => v.id === dialogue.villager);
      expect(refusal?.tooDirty).toMatch(/pompe/i);
      expect(listen(0).at(-1)).toBe(refusal?.tooDirty);
      expect(sim.world.progress.quests[quest]?.passed).not.toContain(step);
      const whole = listen(1);
      wait(sim, 0.5);
      expect(sim.world.progress.quests[quest]?.passed).toContain(step);
      const story = toldStories(sim.world, content, quest).find((s) => s.id === id);
      expect(story?.heard).toEqual([false, true]);
      if (story === undefined) throw new Error(id);
      const read = JSON.stringify(toldLines(sim.world, content, 0, story));
      expect(read).toContain(JSON.stringify(whole[0]).slice(1, -1));
      expect(missedBy(story, 0)).toBe(true);
    },
  );

  it('chaque refus tient dans le bandeau: 150 signes au plus, suite comprise', () => {
    const { cleanFirst, maxChars } = content.settings.dialogue;
    const speakers = new Set(
      dialogues
        .filter((d) =>
          Object.values(d.nodes).some((n) => n.kind === 'effects' && givesOrTakes(n.effects)),
        )
        .map((d) => d.villager),
    );
    for (const who of speakers) {
      const own = dialogues.find((d) => d.id === `${who}-hygiene`);
      const first = own?.nodes[own.start];
      if (first?.kind !== 'line') throw new Error(who);
      expect(`${first.text} ${cleanFirst}`.length, who).toBeLessThanOrEqual(maxChars);
    }
  });
});

describe('dons sans fait (AB03)', () => {
  const places = Object.values(content.places);
  it('chaque exception nommée existe et donne quelque chose, avec sa raison', () => {
    const all = places.flatMap((p) => p.dialogues);
    for (const [id, why] of Object.entries(DIALOGUES.givenEvenDirty)) {
      const dialogue = all.find((d) => d.id === id);
      expect(
        Object.values(dialogue?.nodes ?? {}).some(
          (n) => n.kind === 'effects' && givesOrTakes(n.effects),
        ),
        id,
      ).toBe(true);
      expect(why.length).toBeGreaterThan(20);
    }
  });

  it('hors exceptions, tout bloc qui donne ou prend est un échange d’histoire; un achat, jamais', () => {
    let free = 0;
    for (const dialogue of places.flatMap((p) => p.dialogues))
      for (const node of Object.values(dialogue.nodes)) {
        if (node.kind !== 'effects' || dialogue.id in DIALOGUES.givenEvenDirty) continue;
        if (givesOrTakes(node.effects)) {
          free += 1;
          expect(storyExchange(dialogue, node.effects), dialogue.id).toBe(true);
        } else if (!node.effects.some((e) => e.type === 'remember' || e.type === 'bump'))
          expect(storyExchange(dialogue, node.effects), dialogue.id).toBe(false);
      }
    expect(free).toBeGreaterThan(30);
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
