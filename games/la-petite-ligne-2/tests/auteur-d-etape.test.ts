// Contrôle du 28 décembre (CJ01, CJ05): « Étape franchie » dit qui a vraiment fait l'étape, l'invité
// comme l'hôte, avec l'événement émis par la simulation; une étape commune n'a pas d'auteur.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { stepLine, type StepDone } from '../src/interface/etape-franchie';
import type { Sim } from '../src/simulation/noyau/pas';
import { stepActor } from '../src/simulation/quetes/moteur';
import { deliveredBy, deliveryKey } from '../src/simulation/quetes/faits';
import { countAccepted, removeAccepted } from '../src/simulation/regles/belle-qualite';
import { evaluateAll } from '../src/simulation/regles/conditions';
import { talkView } from '../src/simulation/dialogues/conversation';
import { forget, remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { CELLS, hold, workCell } from './aides-potager';
import { faceObject, strikeUntilHarvested } from './aides-geste';
import {
  ACT_1,
  ACT_2,
  aubruneAt,
  aubruneContent,
  moveTo,
  open,
  openStep,
  passed,
  readOn,
} from './aides-suites-aubrune';

const content = aubruneContent();
const LETTERS = 'les-lettres-en-retard';

/** L'acte 1 avant cette étape, ouverte; les autres étapes ouvertes sont passées. */
function before(step: string): Sim {
  const steps = content.places.aubrune?.quests[ACT_1]?.chapters[0]?.steps.map((s) => s.id) ?? [];
  const sim = aubruneAt(content, {
    [ACT_1]: steps.filter((id) => id !== step && id !== 'reponse'),
  });
  openStep(sim, `aubrune.acte1.${step}`);
  wait(sim, 0.3);
  return sim;
}

/** Joue `play` et rend l'auteur annoncé de l'étape; `shared`: les deux y ont mis la main. */
function doer(
  sim: Sim,
  quest: string,
  step: string,
  play: () => void,
  shared = false,
): PlayerIndex | null {
  const seen: StepDone[] = [];
  // La liste est la même d'un pas à l'autre (vidée à chaque pas): on écoute ce qui y entre.
  sim.events.push = (...events) => {
    for (const e of events)
      if (e.type === 'quest_step_done' && e.quest === quest && e.step === step) seen.push(e);
    return Array.prototype.push.apply(sim.events, events);
  };
  play();
  wait(sim, 0.5);
  expect(seen).toHaveLength(1);
  const [event] = seen;
  if (event === undefined) throw new Error(step);
  expect(event.shared === true).toBe(shared);
  // La ligne part chez l'autre, jamais chez l'auteur seul; faite à deux ou sans auteur, chez les deux.
  for (const me of [0, 1] as const)
    expect(stepLine(sim.world, content, me, event) === null).toBe(event.by === me && !shared);
  return event.by;
}

describe('l’auteur d’une étape', () => {
  for (const player of [0, 1] as const) {
    const who = `J${String(player + 1)}`;

    it(`${who} arrache les dernières ronces`, () => {
      const sim = before('debroussailler');
      const other: PlayerIndex = player === 0 ? 1 : 0;
      const by = doer(
        sim,
        ACT_1,
        'debroussailler',
        () => {
          for (const [p, id] of [
            [other, 'ronces-maison-1'],
            [player, 'ronces-maison-2'],
          ] as const) {
            hold(sim, 'beche', 1, p);
            faceObject(sim, p, id);
            strikeUntilHarvested(sim, p, id);
          }
        },
        true,
      );
      expect(by).toBe(player);
    });

    it(`${who} sème la sixième case`, () => {
      const sim = before('potager');
      const other: PlayerIndex = player === 0 ? 1 : 0;
      const by = doer(
        sim,
        ACT_1,
        'potager',
        () => {
          CELLS.forEach(([c, r], i) => {
            const p = i === CELLS.length - 1 ? player : other;
            hold(sim, 'beche', 1, p);
            workCell(sim, c, r, 2, p);
            hold(sim, 'graines-radis', 1, p);
            workCell(sim, c, r, 1, p);
          });
        },
        true,
      );
      expect(by).toBe(player);
    });

    it(`${who} vend les œufs à Odette`, () => {
      const sim = before('vente-odette');
      giveItem(contextOf(sim), player, 'oeuf', 3);
      const by = doer(sim, ACT_1, 'vente-odette', () => {
        open(sim, player, 'odette');
        readOn(sim, player);
        act(sim, player, { type: 'talk_choose', option: 'vendre' });
      });
      expect(by).toBe(player);
    });

    it(`${who} remet les œufs que l’autre a promis à Colette, et c’est retenu`, () => {
      const steps = content.places.aubrune?.quests[LETTERS]?.chapters.flatMap((c) =>
        c.steps.map((s) => s.id),
      );
      const all = steps ?? [];
      const sim = aubruneAt(content, { [LETTERS]: all.slice(0, all.indexOf('oeufs')) });
      openStep(sim, 'aubrune.lettres.oeufs');
      const other: PlayerIndex = player === 0 ? 1 : 0;
      open(sim, other, 'colette');
      act(sim, other, { type: 'talk_close' });
      expect(deliveredBy(sim.world, LETTERS, 'oeufs')).toBeNull();
      giveItem(contextOf(sim), player, 'oeuf', 2);
      const by = doer(sim, LETTERS, 'oeufs', () => {
        open(sim, player, 'colette');
      });
      expect(by).toBe(player);
      expect(deliveredBy(sim.world, LETTERS, 'oeufs')).toBe(player);
    });
  }

  /** L'acte 2 devant Mado: trois pierres et deux bûches pour la hache. */
  function atForge(): Sim {
    const steps = content.places.aubrune?.quests[ACT_2]?.chapters.flatMap((c) => c.steps) ?? [];
    const at = steps.findIndex((s) => s.id === 'hache-forgee');
    const sim = aubruneAt(content, { [ACT_2]: steps.slice(0, at).map((s) => s.id) });
    openStep(sim, 'aubrune.acte2.hache-forgee');
    return sim;
  }

  for (const [title, first, second] of [
    ['l’un les pierres, l’autre les bûches', ['pierre'], ['buche']],
    ['chacun tout', ['pierre', 'buche'], ['pierre', 'buche']],
  ] as const)
    it(`remise à deux au même pas (${title}): le duo, un seul événement (CN04)`, () => {
      const sim = atForge();
      const by = doer(sim, ACT_2, 'hache-forgee', () => {
        const give = (p: PlayerIndex, items: readonly string[]): void => {
          for (const item of items) giveItem(contextOf(sim), p, item, item === 'pierre' ? 3 : 2);
        };
        for (const p of [0, 1] as const) open(sim, p, 'mado');
        give(0, first);
        give(1, second);
      });
      expect(by).toBeNull();
      expect(deliveredBy(sim.world, ACT_2, 'hache-forgee')).toBe('duo');
      // Les deux lisent la réponse de Mado, plus la demande (BW02).
      for (const p of [0, 1] as const) {
        const talk = sim.world.players[p].talk;
        expect(talk).toMatchObject({ villager: 'mado', dialogue: 'mado-forge' });
        expect(talk?.node).toBe('a1');
      }
      expect(sim.world.progress.memory[deliveryKey(ACT_2, 'hache-forgee')]?.v).toBe(true);
    });

  for (const owner of [0, 1] as const)
    it(`remise à deux, la hache à J${String(owner + 1)}: Mado la lui reprend et la lui rend reforgée (BW02)`, () => {
      const sim = atForge();
      const held = (p: PlayerIndex, item: string): number =>
        countAccepted(sim.content, sim.world.players[p], item);
      const other = owner === 0 ? 1 : 0;
      for (const p of [0, 1] as const)
        removeAccepted(sim.content, sim.world.players[p], 'hache', held(p, 'hache'));
      giveItem(contextOf(sim), owner, 'hache', 1);
      for (const p of [0, 1] as const) open(sim, p, 'mado');
      giveItem(contextOf(sim), 0, 'pierre', 3);
      giveItem(contextOf(sim), 1, 'buche', 2);
      wait(sim, 0.5);
      expect(passed(sim, ACT_2)).toContain('hache-forgee');
      expect([held(owner, 'hache'), held(owner, 'hache-forgee')]).toEqual([0, 1]);
      expect([held(other, 'hache'), held(other, 'hache-forgee')]).toEqual([0, 0]);
      // Chacun lit ce qui est vrai pour lui: la sienne est faite, ou reste à faire (BG02).
      for (const p of [0, 1] as const) act(sim, p, { type: 'talk_next' });
      expect(sim.world.players[owner].talk?.node).toBe('a2');
      expect(sim.world.players[other].talk?.node).toBe('sans-hache');
    });

  it.each([
    ['jamais passé chez Basile', false, 0, 'sans-hache'],
    ['les outils de Basile déjà reçus, puis perdus', true, 0, 'autre-achat'],
    ['une hache déjà forgée', true, 1, 'autre-forgee'],
  ] as const)('Mado dit où trouver une hache: %s (BM04)', (_, received, forged, node) => {
    const sim = atForge();
    for (const p of [0, 1] as const)
      while (removeAccepted(sim.content, sim.world.players[p], 'hache', 1));
    giveItem(contextOf(sim), 0, 'hache', 1);
    forget(contextOf(sim), 'aubrune.acte1.outils-recus.j1');
    if (received) remember(contextOf(sim), 'aubrune.acte1.outils-recus.j1', true, 1);
    if (forged > 0) giveItem(contextOf(sim), 1, 'hache-forgee', forged);
    for (const p of [0, 1] as const) open(sim, p, 'mado');
    giveItem(contextOf(sim), 0, 'pierre', 3);
    giveItem(contextOf(sim), 1, 'buche', 2);
    wait(sim, 0.5);
    expect(passed(sim, ACT_2)).toContain('hache-forgee');
    act(sim, 1, { type: 'talk_next' });
    expect(sim.world.players[1].talk?.node).toBe(node);
  });

  it.each([
    ['n’a pas sa hache forgée', 0],
    ['l’a déjà', 1],
  ] as const)(
    'Mado, au premier servi quand l’autre %s: « s’il lui manque », sans rien réclamer (BQ04)',
    (_, forged) => {
      const sim = atForge();
      if (forged > 0) giveItem(contextOf(sim), 1, 'hache-forgee', forged);
      while (removeAccepted(sim.content, sim.world.players[0], 'hache', 1));
      giveItem(contextOf(sim), 0, 'hache', 1);
      open(sim, 0, 'mado');
      giveItem(contextOf(sim), 0, 'pierre', 3);
      giveItem(contextOf(sim), 0, 'buche', 2);
      wait(sim, 0.5);
      act(sim, 0, { type: 'talk_next' });
      // La même phrase dans les deux cas: Mado ne sait pas ce que l'autre a sur lui.
      expect(talkView(sim.content, sim.world, 0)?.text).toBe(
        "Voilà la tienne. S'il manque la sienne à ta moitié, qu'elle m'apporte une hache, trois pierres et deux bûches.",
      );
    },
  );

  it('hache forgée au coffre: Mado ne parle d’arrosoir à personne (CB03)', () => {
    const sim = atForge();
    remember(contextOf(sim), 'aubrune.acte2.hache-forgee', 'fait', 'duo');
    for (const p of [0, 1] as const)
      while (removeAccepted(sim.content, sim.world.players[p], 'hache-forgee', 1));
    const chest = Object.values(sim.world.places.aubrune?.objects ?? {}).find((o) => o.store);
    if (chest?.store === undefined) throw new Error('coffre');
    chest.store[0] = { item: 'hache-forgee', count: 1 };
    const plan = content.places.aubrune?.dialogues.find((d) => d.id === 'mado-plan-arrosoir');
    if (plan === undefined) throw new Error('mado-plan-arrosoir');
    const opens = (): boolean[] =>
      ([0, 1] as const).map((actor) =>
        evaluateAll({ world: sim.world, content, actor }, plan.when),
      );
    expect(opens()).toEqual([false, false]);
    // La même hache en poche: elle en parle, à qui la porte.
    chest.store[0] = null;
    giveItem(contextOf(sim), 0, 'hache-forgee', 1);
    expect(opens()).toEqual([true, false]);
  });

  it('Mado ne parle d’arrosoir qu’à qui a sa hache forgée (BP02)', () => {
    const sim = atForge();
    remember(contextOf(sim), 'aubrune.acte2.hache-forgee', 'fait', 'duo');
    giveItem(contextOf(sim), 0, 'hache-forgee', 1);
    const plan = content.places.aubrune?.dialogues.find((d) => d.id === 'mado-plan-arrosoir');
    const opens = ([0, 1] as const).map((actor) =>
      evaluateAll({ world: sim.world, content, actor }, plan?.when ?? []),
    );
    expect(opens).toEqual([true, false]);
  });

  it('un don après un geste commun: chacun son jour, et toujours à qui a la place (BW02)', () => {
    const steps = content.places.aubrune?.quests[LETTERS]?.chapters.flatMap((c) => c.steps) ?? [];
    const back = steps.find((step) => step.id === 'retour');
    if (back === undefined) throw new Error('retour');
    const sim = aubruneAt(content, {});
    const look = { world: sim.world, content };
    sim.world.common.day = 7;
    expect(stepActor(look, back, null)).toBe(0);
    sim.world.common.day = 8;
    expect(stepActor(look, back, null)).toBe(1);
    // Les poches de celui dont c'est le tour débordent: à l'autre.
    while (giveItem(contextOf(sim), 1, 'pierre', 1) > 0);
    expect(stepActor(look, back, null)).toBe(0);
    // L'auteur, s'il y en a un, garde son don.
    expect(stepActor(look, back, 1)).toBe(1);
  });

  it('à qui a la place: les dons partagés de la même étape comptent aussi (BG03)', () => {
    const steps =
      content.places.aubrune?.quests['la-robe-et-la-cloche']?.chapters.flatMap((c) => c.steps) ??
      [];
    const cast = steps.find((step) => step.id === 'coulee');
    if (cast === undefined) throw new Error('coulee');
    const sim = aubruneAt(content, {});
    const look = { world: sim.world, content };
    sim.world.common.day = 8;
    expect(stepActor(look, cast, null)).toBe(1);
    // Une seule case libre: les griffes y vont, le cadre n'a plus de place.
    while (giveItem(contextOf(sim), 1, 'pierre', 1) > 0);
    const slot = sim.world.players[1].toolbar.findIndex((stack) => stack?.item === 'pierre');
    sim.world.players[1].toolbar[slot] = null;
    expect(stepActor(look, cast, null)).toBe(0);
  });

  it('Mado ne redemande pas ce que l’autre a déjà sur lui (BI03)', () => {
    for (const [extra, node] of [
      [0, 'autre'],
      [3, 'autre-pret'],
    ] as const) {
      const sim = atForge();
      for (const p of [0, 1] as const)
        if (countAccepted(sim.content, sim.world.players[p], 'hache') === 0)
          giveItem(contextOf(sim), p, 'hache', 1);
      for (const p of [0, 1] as const) open(sim, p, 'mado');
      giveItem(contextOf(sim), 0, 'pierre', 3);
      giveItem(contextOf(sim), 1, 'buche', 2);
      wait(sim, 0.5);
      const other = countAccepted(sim.content, sim.world.players[0], 'hache-forgee') === 1 ? 1 : 0;
      if (extra > 0) {
        giveItem(contextOf(sim), other, 'pierre', 3);
        giveItem(contextOf(sim), other, 'buche', 2);
      }
      act(sim, other, { type: 'talk_next' });
      expect(sim.world.players[other].talk?.node).toBe(node);
    }
  });

  it('chacun ses objets, un seul devant Mado: rien ne passe', () => {
    const sim = atForge();
    giveItem(contextOf(sim), 0, 'pierre', 3);
    giveItem(contextOf(sim), 1, 'buche', 2);
    open(sim, 0, 'mado');
    wait(sim, 0.5);
    expect(passed(sim, ACT_2)).not.toContain('hache-forgee');
  });

  for (const player of [0, 1] as const)
    it(`J${String(player + 1)} remet, l’autre remplit le reste de l’étape: l’auteur`, () => {
      // Étape d'essai: une remise à Mado, et quelqu'un sur la place.
      const mixed = contentWith((files) => {
        const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
        settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
        const line = files[`lieux/aubrune/quetes/${ACT_2}.json`] as unknown as {
          chapters: { steps: { id: string; done: unknown[] }[] }[];
        };
        for (const step of line.chapters.flatMap((c) => c.steps))
          if (step.id === 'hache-forgee')
            step.done.push({ type: 'reach', point: 'pl', radius: 4, who: 'one' });
      });
      const steps = mixed.places.aubrune?.quests[ACT_2]?.chapters.flatMap((c) => c.steps) ?? [];
      const at = steps.findIndex((s) => s.id === 'hache-forgee');
      const sim = aubruneAt(mixed, { [ACT_2]: steps.slice(0, at).map((s) => s.id) });
      openStep(sim, 'aubrune.acte2.hache-forgee');
      const other: PlayerIndex = player === 0 ? 1 : 0;
      const by = doer(sim, ACT_2, 'hache-forgee', () => {
        moveTo(sim, other, 'pl');
        open(sim, player, 'mado');
        giveItem(contextOf(sim), player, 'pierre', 3);
        giveItem(contextOf(sim), player, 'buche', 2);
      });
      expect(by).toBe(player);
      expect(deliveredBy(sim.world, ACT_2, 'hache-forgee')).toBe(player);
    });

  it('une nuit passée n’est le geste de personne', () => {
    const sim = before('nuit-pension');
    sim.world.common.day += 1;
    expect(doer(sim, ACT_1, 'nuit-pension', () => undefined)).toBeNull();
  });
});
