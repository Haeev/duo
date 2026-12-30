// Question 72 du client, « La règle douce: écouter oui, donner ou recevoir non » (cahier 4.4): sale,
// toute étape où l'on écoute se franchit; toute remise et tout don sont refusés par l'habitant, qui
// dit pourquoi, et se font une fois lavé. Lu dans les suites d'Aubrune: une étape de plus est vue.
import { describe, expect, it } from 'vitest';

import type { DialogueDef } from '../src/donnees/schemas/dialogue';
import { SEASONS } from '../src/donnees/schemas/temps';
import type { QuestLineDef, QuestStepDef } from '../src/donnees/schemas/quete';
import { onceKey, startTalk, talkView } from '../src/simulation/dialogues/conversation';
import { endsWithExchange, givesAfterTalk } from '../src/simulation/dialogues/proprete';
import { DIALOGUES } from '../src/simulation/dialogues/reglages';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import { act, contextOf, wait } from './aides-l3';
import { aubruneAt, aubruneContent } from './aides-suites-aubrune';

const content = aubruneContent();
const place = content.places.aubrune;
if (place === undefined) throw new Error('aubrune');
const steps = Object.values(place.quests).flatMap((line) =>
  line.chapters.flatMap((c) =>
    c.steps.map((step) => ({ line, step, name: `${line.id}.${step.id}` })),
  ),
);
const dialogueOf = (id: string): DialogueDef => {
  const found = place.dialogues.find((d) => d.id === id);
  if (found === undefined) throw new Error(id);
  return found;
};
const tooDirty = (villager: string): string =>
  place.villagers.find((v) => v.id === villager)?.tooDirty ?? '';

const starts = new Map<string, Sim>();
/** L'acte 1 l'après-midi du deuxième jour: la première nuit n'est pas passée. */
const DAY_TWO = (place.quests['le-train-de-5h12']?.chapters ?? [])
  .flatMap((c) => c.steps.map((s) => s.id))
  .reduce<string[]>((ids, id) => (ids.at(-1) === 'souper' ? ids : [...ids, id]), []);

/** Une partie où cette étape vient de s'ouvrir; J1 est sale, ou propre. */
function opened(line: QuestLineDef, step: QuestStepDef, hygiene: number): Sim {
  const all = line.chapters.flatMap((c) => c.steps.map((s) => s.id));
  // Une partie par suite, recopiée pour chaque étape: la fabriquer coûte bien plus que la jouer.
  const start =
    starts.get(line.id) ??
    aubruneAt(content, {
      [line.id]: [],
      // Une suite d'un moment (`until`): la nuit à la pension, qui la range, est encore devant.
      ...(line.until === undefined ? {} : { 'le-train-de-5h12': DAY_TWO }),
    });
  starts.set(line.id, start);
  const sim = createSim(content, structuredClone(start.world));
  const before = all.slice(0, all.indexOf(step.id));
  const quest = sim.world.progress.quests[line.id];
  if (quest === undefined) throw new Error(line.id);
  quest.passed = before;
  for (const s of line.chapters.flatMap((c) => c.steps))
    for (const e of before.includes(s.id) ? s.onDone : [])
      if (e.type === 'remember') remember(contextOf(sim), e.key, e.value, 'duo');
  for (const e of step.onStart)
    if (e.type === 'remember') remember(contextOf(sim), e.key, e.value, 'duo');
  // Basile a prêté ses outils le premier jour: cette réplique, dite une fois, est derrière eux.
  for (const p of [0, 1] as const)
    remember(contextOf(sim), onceKey('aubrune', dialogueOf('basile-outils'), p), true, p);
  // Ce que l'étape demande en plus d'une parole ou d'une remise: une pièce refaite, une fête commencée.
  for (const c of step.done) {
    if (c.type === 'remembered') remember(contextOf(sim), c.key, c.equals ?? true, 'duo');
    if (c.type !== 'event_is') continue;
    const event = content.time.events.aubrune?.find((e) => c.events.includes(e.id));
    if (event?.when.type !== 'date') throw new Error(step.id);
    remember(contextOf(sim), 'aubrune.acte3.fini', true, 'duo');
    sim.world.common.day = SEASONS.indexOf(event.when.season) * 14 + event.when.day;
    sim.world.minutes = event.hours.from + 30;
  }
  sim.world.players[0].needs.hygiene = hygiene;
  act(sim, 0);
  return sim;
}

/** Parle jusqu'au bout, premier choix à chaque fois; rend ce qu'on a lu. */
function read(sim: Sim, villager: string, chosen?: DialogueDef): string[] {
  expect(startTalk(contextOf(sim), 0, villager, chosen)).toBe(true);
  const said: string[] = [];
  for (let i = 0; i < 24 && talkView(content, sim.world, 0) !== null; i++) {
    const view = talkView(content, sim.world, 0);
    if (view === null) break;
    if (view.text !== null) said.push(view.text);
    wait(sim, 0.3);
    const option = view.options.at(-1)?.id === DIALOGUES.shopOffer.leave ? 1 : 0;
    const id = view.options[option]?.id;
    act(sim, 0, id === undefined ? { type: 'talk_next' } : { type: 'talk_choose', option: id });
  }
  return said;
}

const passed = (sim: Sim, line: QuestLineDef, step: QuestStepDef): boolean =>
  sim.world.progress.quests[line.id]?.passed?.includes(step.id) === true;

const talkedOf = (step: QuestStepDef): string | null => {
  const [only, ...more] = step.done;
  return only?.type === 'talked' && more.length === 0 && !step.together ? only.dialogue : null;
};

describe('sale, on écoute', () => {
  const listening = steps.filter(
    ({ step }) => talkedOf(step) !== null && !endsWithExchange(place, step),
  );

  it('le relevé en compte plusieurs dizaines', () => {
    expect(listening.length).toBeGreaterThan(20);
  });

  it.each(listening)('$name se franchit sans se laver', ({ line, step }) => {
    const dialogue = dialogueOf(talkedOf(step) ?? '');
    const sim = opened(line, step, 5);
    // Un choix qui montre un objet (l'œuf au plat d'Honorine) se fait l'objet en poche.
    for (const node of Object.values(dialogue.nodes))
      if (node.kind === 'choice')
        for (const c of node.options.flatMap((o) => o.when))
          if (c.type === 'item_in_bag') giveItem(contextOf(sim), 0, c.item, c.count);
    const said = read(sim, dialogue.villager, dialogue);
    expect(passed(sim, line, step)).toBe(true);
    expect(said).not.toContain(tooDirty(dialogue.villager));
  });

  it('aucune de ces répliques ne passe derrière la remarque d’hygiène', () => {
    for (const { step, name } of steps)
      for (const c of step.done)
        if (c.type === 'talked') {
          const dialogue = dialogueOf(c.dialogue);
          const remark = dialogueOf(`${dialogue.villager}-hygiene`);
          expect(dialogue.priority, name).toBeGreaterThan(remark.priority);
        }
  });
});

describe('sale, on ne donne pas', () => {
  const handing = steps.flatMap((s) => (s.step.done.some((c) => c.type === 'deliver') ? [s] : []));

  it('le relevé des remises', () => {
    expect(handing).toHaveLength(23);
  });

  it.each(handing)('$name: refusé avec sa raison, puis pris une fois lavé', ({ line, step }) => {
    const wanted = step.done.flatMap((c) => (c.type === 'deliver' ? [c] : []));
    const villager = wanted[0]?.villager ?? '';
    const loaded = (hygiene: number): Sim => {
      const sim = opened(line, step, hygiene);
      for (const e of step.onDone)
        if (e.type === 'take_item') giveItem(contextOf(sim), 0, e.item, e.count);
      for (const c of wanted) giveItem(contextOf(sim), 0, c.item, c.count);
      return sim;
    };
    const sim = loaded(5);
    const pockets = JSON.stringify([sim.world.players[0].toolbar, sim.world.players[0].bag]);
    const said = read(sim, villager);
    expect(said.at(-1)).toBe(tooDirty(villager));
    expect(JSON.stringify([sim.world.players[0].toolbar, sim.world.players[0].bag])).toBe(pockets);
    expect(passed(sim, line, step)).toBe(false);
    // Lavé, on lui reparle, et tout se fait.
    sim.world.players[0].needs.hygiene = 90;
    act(sim, 0);
    expect(read(sim, villager)).not.toContain(tooDirty(villager));
    expect(passed(sim, line, step)).toBe(true);
  });
});

describe('sale, on ne reçoit pas', () => {
  const giving = steps.filter(({ step }) => givesAfterTalk(step));

  it('le relevé des étapes qui donnent à qui vient d’écouter', () => {
    expect(giving.map((g) => g.name).sort()).toEqual([
      'ceux-qui-partent.honorine-prix',
      'ceux-qui-partent.marthe-manque',
      'la-minute-d-ecart.rosalie',
      'les-lettres-en-retard.odette',
    ]);
  });

  it.each(giving)('$name: tout s’écoute, le don attend la toilette', ({ line, step }) => {
    const dialogue = dialogueOf(talkedOf(step) ?? '');
    const sim = opened(line, step, 5);
    const said = read(sim, dialogue.villager, dialogue);
    expect(said.length).toBeGreaterThan(1);
    expect(said.at(-1)).toBe(tooDirty(dialogue.villager));
    expect(passed(sim, line, step)).toBe(false);
    sim.world.players[0].needs.hygiene = 90;
    act(sim, 0);
    read(sim, dialogue.villager, dialogue);
    expect(passed(sim, line, step)).toBe(true);
  });
});

describe('ce que dit l’habitant', () => {
  it('chacun de ceux qui échangent a sa ligne, une seule fois, qui dit la cause et le lieu', () => {
    const lines = place.villagers.flatMap((v) => (v.tooDirty === undefined ? [] : [v.tooDirty]));
    expect(lines).toHaveLength(18);
    expect(new Set(lines).size).toBe(lines.length);
    for (const line of lines) {
      expect(line).toMatch(/pompe/i);
      expect(line).toMatch(/mains|change de main/i);
      expect(line.length).toBeLessThanOrEqual(150);
    }
    for (const { step, name } of steps)
      for (const c of step.done)
        if (c.type === 'deliver') expect(tooDirty(c.villager), name).not.toBe('');
  });
});
