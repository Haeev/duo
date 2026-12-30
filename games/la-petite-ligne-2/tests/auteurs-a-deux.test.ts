// « Étape franchie à deux »: chaque coup compte (BO01), la part d'un geste survit à la sauvegarde
// (BO05, CW04), le travail d'avant l'étape ne compte pas, et une remise n'efface pas l'autre (BO03).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { DATA_SCHEMA } from '../src/etat/monde';
import { createProgressAssembler, progressParts } from '../src/reseau/progression';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import type { Content } from '../src/donnees/charger';
import type { QuestLineDef, QuestStepDef } from '../src/donnees/schemas/quete';
import type { RoomProgress } from '../src/etat/logement';
import { recipeKey } from '../src/simulation/cuisine/recettes';
import { noteBuilding, noteSpoken, noteWork } from '../src/simulation/quetes/auteurs';
import { applyEffects } from '../src/simulation/regles/effets';
import { remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import { countItem, removeItem } from '../src/simulation/sac/inventaire';
import { stepLine, type StepDone } from '../src/interface/etape-franchie';
import type { SimContext } from '../src/simulation/noyau/systemes';
import { gameContent, MEMBERS, newSim } from './aides';
import { act, contextOf, wait } from './aides-l3';
import { faceObject, strikeUntilHarvested } from './aides-geste';
import { CELLS, hold, workCell } from './aides-potager';
import { reopen } from './aides-scenes';
import {
  ACT_1,
  aubruneAt,
  aubruneContent,
  open,
  openStep,
  passed,
  talk,
} from './aides-suites-aubrune';

const content = aubruneContent();
const LEAVERS = 'ceux-qui-partent';
const BUSHES = ['ronces-maison-1', 'ronces-maison-2'] as const;
const MEAL = 'aubrune.acte3.repas';
const KITCHEN = 'aubrune.maison-du-garde.cuisine';
const SOUP = 'soupe-de-legumes';
const bagIndex = (sim: Sim, item: string): number =>
  sim.world.players[0].bag?.slots.findIndex((s) => s?.item === item) ?? -1;

function stepsOf(quest: string): string[] {
  const line = content.places.aubrune?.quests[quest];
  return line?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [];
}

/** L'acte 1 jusqu'à cette étape, ouverte. */
function at(step: string): Sim {
  const sim = aubruneAt(content, {
    [ACT_1]: stepsOf(ACT_1).filter((id) => id !== step && id !== 'reponse'),
  });
  openStep(sim, `aubrune.acte1.${step}`);
  wait(sim, 0.3);
  return sim;
}

/** Ce que l'étape annonce pendant `play`. */
function announced(sim: Sim, step: string, play: () => void): unknown[] {
  const seen: unknown[] = [];
  sim.events.push = (...events) => {
    for (const e of events)
      if (e.type === 'quest_step_done' && e.step === step)
        seen.push([e.by, e.shared === true ? 'à deux' : 'seul']);
    return Array.prototype.push.apply(sim.events, events);
  };
  play();
  wait(sim, 0.5);
  return seen;
}

function clear(sim: Sim, player: PlayerIndex, id: string, strokes?: number): number {
  hold(sim, 'beche', 1, player);
  faceObject(sim, player, id);
  return strikeUntilHarvested(sim, player, id, strokes);
}

function sow(sim: Sim, player: PlayerIndex, cells: readonly (readonly [number, number])[]): void {
  for (const [column, row] of cells) {
    hold(sim, 'beche', 1, player);
    workCell(sim, column, row, 2, player);
    hold(sim, 'graines-radis', 1, player);
    workCell(sim, column, row, 1, player);
  }
}

const workOf = (sim: Sim, quest: string) => sim.world.progress.quests[quest]?.work;

const SITE_FACT = 'essai-gare.maison-essai.salle';
const COUNT = 'essai-gare.essai.compte';
const TRIAL = 'essai-a-deux';

/** Le contenu d'essai avec une suite de plus: la salle à refaire, puis un compteur à deux. */
function trialContent(): Content {
  const base = gameContent();
  const place = base.places['essai-gare'];
  if (place === undefined) throw new Error('essai-gare');
  const step = (id: string, done: QuestStepDef['done']): QuestStepDef => ({
    id,
    objective: 'Essai.',
    target: null,
    done,
    together: false,
    onStart: [],
    onDone: [],
  });
  const quest: QuestLineDef = {
    schema: 1,
    id: TRIAL,
    kind: 'side',
    title: 'Essai',
    giver: null,
    requires: [{ type: 'remembered', key: 'essai-gare.essai.ouvre' }],
    chapters: [
      {
        id: 'un',
        title: 'Un',
        steps: [
          step('salle', [{ type: 'remembered', key: SITE_FACT, equals: 'restored' }]),
          step('compte', [{ type: 'fact_at_least', key: COUNT, value: 3 }]),
        ],
      },
    ],
  };
  const quests = { ...place.quests, [TRIAL]: quest };
  return { ...base, places: { ...base.places, 'essai-gare': { ...place, quests } } };
}

const openTrial = (sim: Sim): void => {
  remember(contextOf(sim), 'essai-gare.essai.ouvre', true, 'duo');
  wait(sim, 0.4);
  expect(sim.world.progress.quests[TRIAL]?.step).toBe('salle');
};

/** Le chantier d'essai: il reste `seconds` de marteau; `bare`: ni matériaux ni argent. */
function site(seconds: number, bare = false) {
  const sim = newSim(trialContent());
  wait(sim, 1 / 30);
  const housing = 'maison-essai';
  const state = sim.world.places['essai-gare']?.housing?.[housing];
  const def = sim.content.places['essai-gare']?.housings[housing]?.rooms.find(
    (r) => r.id === 'salle',
  );
  const stage = def?.stages.at(-1);
  if (state === undefined || def === undefined || stage === undefined) throw new Error(housing);
  const room: RoomProgress = {
    state: 'works',
    stage: def.stages.length - 1,
    delivered: bare ? {} : Object.fromEntries(stage.materials.map((m) => [m.item, m.count])),
    paid: bare ? 0 : stage.cost,
    work: bare ? 0 : Math.max(0, stage.work - seconds),
  };
  state.rooms.salle = room;
  const stand = (p: PlayerIndex): void => {
    sim.world.players[p].body = { x: 25, y: 12, facing: 0, speed: 0 };
  };
  const work = (p: PlayerIndex, on: boolean): void => {
    stand(p);
    act(sim, p, { type: 'housing_work', housing, room: 'salle', on });
  };
  const supply = (p: PlayerIndex): void => {
    stand(p);
    for (const m of stage.materials) giveItem(contextOf(sim), p, m.item, m.count);
    sim.world.common.chest = 0;
    sim.world.players[p].money = stage.cost;
    act(sim, p, { type: 'housing_supply', housing, room: 'salle' });
    act(sim, p, { type: 'housing_pay', housing, room: 'salle' });
  };
  return { sim, room, work, supply };
}

/** L'étape du repas, cuisine déjà refaite: `before`, puis J2 porte la marmite à Colette. */
function meal(before: (ctx: SimContext) => void) {
  const earlier = stepsOf(LEAVERS).slice(0, stepsOf(LEAVERS).indexOf('repas'));
  const sim = aubruneAt(content, { [LEAVERS]: earlier });
  sim.world.minutes = 660;
  const ctx = contextOf(sim);
  remember(ctx, KITCHEN, 'restored', 'duo');
  remember(ctx, MEAL, 'ouvert', 'duo');
  const events: StepDone[] = [];
  const seen = announced(sim, 'repas', () => {
    before(ctx);
    const push = sim.events.push;
    sim.events.push = (...all) => {
      for (const e of all) if (e.type === 'quest_step_done' && e.step === 'repas') events.push(e);
      return push.apply(sim.events, all);
    };
    giveItem(ctx, 1, 'pot-au-feu', 1);
    open(sim, 1, 'colette');
  });
  return { sim, seen, event: events[0] };
}

describe('l’étape faite à deux', () => {
  for (const last of [0, 1] as const) {
    const first: PlayerIndex = last === 0 ? 1 : 0;

    it(`ronces: J${String(first + 1)} commence un pied, J${String(last + 1)} finit tout (BO01)`, () => {
      const sim = at('debroussailler');
      const seen = announced(sim, 'debroussailler', () => {
        expect(clear(sim, first, BUSHES[0], 1)).toBe(1);
        expect(passed(sim, ACT_1)).not.toContain('debroussailler');
        for (const id of BUSHES) clear(sim, last, id);
      });
      expect(seen).toEqual([[last, 'à deux']]);
      expect(workOf(sim, ACT_1)).toBeUndefined();
    });

    it(`potager: J${String(first + 1)} en sème trois, on reprend la partie, J${String(last + 1)} finit (BO05)`, () => {
      const before = at('potager');
      sow(before, first, CELLS.slice(0, 3));
      expect(workOf(before, ACT_1)).toEqual({ potager: [first] });
      const sim = reopen(before);
      const seen = announced(sim, 'potager', () => {
        sow(sim, last, CELLS.slice(3));
      });
      expect(seen).toEqual([[last, 'à deux']]);
      expect(workOf(sim, ACT_1)).toBeUndefined();
    });

    it(`potager semé par J${String(first + 1)}, l’autre arrose sans effet: pas « à deux » (BO01)`, () => {
      const sim = at('potager');
      const seen = announced(sim, 'potager', () => {
        sow(sim, first, CELLS.slice(0, -1));
        const wet = (watered: boolean): void => {
          for (const plot of sim.world.places.aubrune?.objects.potager?.field?.cells ?? [])
            if (plot !== null) plot.watered = watered;
        };
        const [column, row] = CELLS[0];
        hold(sim, 'arrosoir', 1, last);
        // La case se mouille pendant son geste (l'autre, ou la pluie): il ne sert à rien.
        wet(false);
        workCell(sim, column, row, 0, last);
        act(sim, last, { type: 'act' });
        wet(true);
        wait(sim, 1.6);
        // Même un coup annoncé sans case mouillée ne compte pas.
        const stroke = {
          type: 'work_hit',
          player: last,
          target: 'potager',
          action: 'water',
          progress: 1,
          done: true,
        } as const;
        noteWork({ ...contextOf(sim), events: [stroke] });
        expect(workOf(sim, ACT_1)).toEqual({ potager: [first] });
        sow(sim, first, CELLS.slice(-1));
      });
      expect(seen).toEqual([[first, 'seul']]);
    });

    it(`partie enregistrée avant ce champ, J${String(first + 1)} en a semé trois: rien de perdu`, () => {
      const old = at('potager');
      sow(old, first, CELLS.slice(0, 3));
      const saved = JSON.parse(JSON.stringify(snapshotOf(old.world))) as {
        data: { progress: { quests: Record<string, { work?: unknown }> } };
      };
      for (const quest of Object.values(saved.data.progress.quests)) delete quest.work;
      expect(JSON.stringify(saved.data.progress.quests)).not.toContain('"work"');
      const back = restoreWorld(content, { dataSchema: DATA_SCHEMA, data: saved.data }, MEMBERS);
      if (!back.ok) throw new Error(back.reason);
      const sim = createSim(content, back.world);
      const progress = (s: Sim) =>
        Object.entries(s.world.progress.quests).map(([id, q]) => [id, q.step, q.done, q.passed]);
      expect(progress(sim)).toEqual(progress(old));
      const seen = announced(sim, 'potager', () => {
        sow(sim, last, CELLS.slice(3));
      });
      expect(seen).toEqual([[last, 'seul']]);
      expect(passed(sim, ACT_1)).toContain('potager');
    });

    it(`le travail de J${String(first + 1)} avant l’ouverture ne compte pas (CW04)`, () => {
      const sim = aubruneAt(content, {
        [ACT_1]: stepsOf(ACT_1).slice(0, stepsOf(ACT_1).indexOf('debroussailler') - 1),
      });
      wait(sim, 0.3);
      clear(sim, first, BUSHES[0]);
      expect(workOf(sim, ACT_1)).toBeUndefined();
      const state = sim.world.progress.quests[ACT_1];
      if (state === undefined) throw new Error(ACT_1);
      state.passed = stepsOf(ACT_1).filter((id) => id !== 'debroussailler' && id !== 'reponse');
      const seen = announced(sim, 'debroussailler', () => {
        clear(sim, last, BUSHES[1]);
      });
      expect(seen).toEqual([[last, 'seul']]);
    });

    it.each([
      ['pendant l’étape', 'pendant', 0, 'à deux'],
      ['plus tôt le même jour', 'avant', 0, 'seul'],
      ['des jours avant l’étape', 'avant', 3, 'seul'],
    ] as const)(
      `repas: cuisine finie par J${String(first + 1)} %s, marmite portée par J${String(last + 1)} (BO03)`,
      (_, when, days, how) => {
        const earlier = stepsOf(LEAVERS).slice(0, stepsOf(LEAVERS).indexOf('repas'));
        const sim = aubruneAt(content, { [LEAVERS]: earlier.slice(0, -1) });
        sim.world.minutes = 660;
        const ctx = contextOf(sim);
        for (const key of [KITCHEN, MEAL]) Reflect.deleteProperty(sim.world.progress.memory, key);
        const restore = (): void => {
          noteBuilding(ctx, first, KITCHEN);
          remember(ctx, KITCHEN, 'restored', 'duo');
        };
        if (when === 'avant') restore();
        sim.world.common.day += days;
        const state = sim.world.progress.quests[LEAVERS];
        if (state === undefined) throw new Error(LEAVERS);
        state.passed = earlier;
        remember(ctx, MEAL, 'ouvert', 'duo');
        if (when === 'pendant') restore();
        const seen = announced(sim, 'repas', () => {
          giveItem(ctx, last, 'pot-au-feu', 1);
          open(sim, last, 'colette');
        });
        expect(seen).toEqual([[last, how]]);
      },
    );
  }

  it.each([
    ['à deux', true, 'à deux'],
    ['par J1 seul', false, 'à deux'],
  ] as const)('repas: marmite cuisinée %s, portée par J2', (_, shared, how) => {
    const { sim, seen } = meal((ctx) => {
      noteWork({
        ...ctx,
        events: [
          {
            type: 'dish_cooked',
            player: 0,
            recipe: 'pot-au-feu',
            quality: 2,
            item: 'pot-au-feu',
            count: 1,
            first: false,
            shared,
          },
        ],
      });
      const { work } = ctx.world.progress.quests[LEAVERS] ?? {};
      expect(work).toEqual(shared ? { 'duo:pot-au-feu': [0, 1] } : { 'plat:pot-au-feu': [0] });
    });
    expect(seen).toEqual([[1, how]]);
    expect(passed(sim, LEAVERS)).toContain('repas');
  });

  /** Les deux soupes à remettre, ouvertes ensemble; `cook`: un vrai plat, dans la poche de qui l'a fait. */
  function twoSoups() {
    const quest = 'la-guerre-de-la-soupe';
    const soups = ['soupe-colette', 'soupe-odette'];
    const upTo = stepsOf(quest).slice(0, stepsOf(quest).indexOf('soupe-colette'));
    const sim = aubruneAt(content, { [quest]: upTo });
    sim.world.minutes = 660;
    for (const id of soups) openStep(sim, `aubrune.soupe.${id}`);
    wait(sim, 0.3);
    const cook = (player: PlayerIndex, shared = false): void => {
      giveItem(contextOf(sim), player, SOUP, 1);
      for (const p of shared ? ([0, 1] as const) : [player])
        noteWork({
          ...contextOf(sim),
          events: [
            {
              type: 'dish_cooked',
              player: p,
              recipe: SOUP,
              quality: 2,
              item: SOUP,
              count: 1,
              first: false,
              shared,
            },
          ],
        });
      wait(sim, 0.3);
    };
    const bring = (player: PlayerIndex, villager: 'colette' | 'odette'): unknown[] =>
      announced(sim, `soupe-${villager}`, () => {
        open(sim, player, villager);
        wait(sim, 0.5);
        act(sim, player, { type: 'talk_close' });
      });
    return { sim, quest, cook, bring };
  }

  for (const [a, b] of [
    [0, 1],
    [1, 0],
  ] as const)
    it(`deux soupes, chacun la sienne: J${String(a + 1)} puis J${String(b + 1)}, chaque avis au nom du porteur (CE01)`, () => {
      const { sim, quest, cook, bring } = twoSoups();
      cook(a);
      cook(b);
      expect(bring(a, 'colette')).toEqual([[a, 'seul']]);
      expect(bring(b, 'odette')).toEqual([[b, 'seul']]);
      expect(workOf(sim, quest)).toBeUndefined();
    });

  it('deux soupes de J1, il en porte une et J2 l’autre: seul, puis à deux (CE01)', () => {
    const { sim, cook, bring } = twoSoups();
    cook(0);
    cook(0);
    expect(bring(0, 'colette')).toEqual([[0, 'seul']]);
    expect(removeItem(sim.world.players[0], SOUP, 1)).toBe(true);
    giveItem(contextOf(sim), 1, SOUP, 1);
    expect(bring(1, 'odette')).toEqual([[1, 'à deux']]);
  });

  it('deux soupes, une chacun, le même les porte toutes les deux: seul, puis à deux (AA01)', () => {
    const { sim, cook, bring } = twoSoups();
    cook(0);
    cook(1);
    expect(bring(0, 'colette')).toEqual([[0, 'seul']]);
    expect(removeItem(sim.world.players[1], SOUP, 1)).toBe(true);
    giveItem(contextOf(sim), 0, SOUP, 1);
    expect(bring(0, 'odette')).toEqual([[0, 'à deux']]);
  });

  for (const cooks of [[0, 1], [0]] as const)
    it(`Veillée: deux pommes cuites par ${cooks.length === 2 ? 'les deux' : 'J1'}, portées par J1 (AA01)`, () => {
      const base = content.places.aubrune;
      const line = base?.quests['la-veillee-d-hiver'];
      if (base === undefined || line === undefined) throw new Error('veillée');
      // Le jour de fête n'est pas le sujet: seule la remise compte ici.
      const chapters = line.chapters.map((c) => ({
        ...c,
        steps: c.steps.map((s) => ({ ...s, done: s.done.filter((d) => d.type !== 'event_is') })),
      }));
      const winter: Content = {
        ...content,
        places: {
          ...content.places,
          aubrune: { ...base, quests: { ...base.quests, [line.id]: { ...line, chapters } } },
        },
      };
      const steps = stepsOf(line.id);
      const sim = aubruneAt(winter, { [line.id]: steps.slice(0, steps.indexOf('pommes')) });
      sim.world.minutes = 660;
      openStep(sim, 'aubrune.premier-train.pommes');
      const apple = 'pomme-cuite';
      giveItem(contextOf(sim), 0, apple, 2);
      for (const player of cooks)
        noteWork({
          ...contextOf(sim),
          events: [
            {
              type: 'dish_cooked',
              player,
              recipe: apple,
              quality: 2,
              item: apple,
              count: 1,
              first: false,
              shared: false,
            },
          ],
        });
      const seen = announced(sim, 'pommes', () => {
        open(sim, 0, 'colette');
      });
      expect(seen).toEqual([[0, cooks.length === 2 ? 'à deux' : 'seul']]);
    });

  it('une soupe faite à deux reste à deux, même si chacun en a aussi fait une (CE01)', () => {
    const { cook, bring } = twoSoups();
    cook(0);
    cook(1, true);
    expect(bring(0, 'colette')).toEqual([[0, 'à deux']]);
  });

  it('une soupe mangée par qui l’a faite ne compte plus; au coffre, elle compte encore (CE01)', () => {
    const { sim, quest, cook, bring } = twoSoups();
    cook(0);
    expect(workOf(sim, quest)).toEqual({ [`plat:${SOUP}`]: [0] });
    const slot = sim.world.players[0].toolbar.findIndex((s) => s?.item === SOUP);
    const area = slot === -1 ? 'bag' : 'toolbar';
    const index = slot === -1 ? bagIndex(sim, SOUP) : slot;
    sim.world.players[0].needs.hunger = 40;
    act(sim, 0, { type: 'eat', from: { area, index } });
    wait(sim, 2);
    expect(countItem(sim.world.players[0], SOUP)).toBe(0);
    expect(workOf(sim, quest)).toBeUndefined();
    giveItem(contextOf(sim), 1, SOUP, 1);
    expect(bring(1, 'colette')).toEqual([[1, 'seul']]);
    cook(0);
    removeItem(sim.world.players[0], SOUP, 1);
    const chest = Object.values(sim.world.places.aubrune?.objects ?? {}).find((o) => o.store);
    if (chest?.store === undefined) throw new Error('coffre');
    chest.store[0] = { item: SOUP, count: 1 };
    wait(sim, 1);
    expect(workOf(sim, quest)).toEqual({ [`plat:${SOUP}`]: [0] });
  });

  it('repas: cuisine refaite avant par J1, J2 porte la marmite: l’avis ne parle que d’elle', () => {
    const { sim, event } = meal(() => undefined);
    if (event === undefined) throw new Error('repas');
    expect(stepLine(sim.world, content, 0, event)?.text).toBe(
      `Étape franchie par ${sim.world.players[1].name}. Colette a son pot-au-feu.`,
    );
  });

  it.each([
    [0, 1],
    [1, 0],
  ] as const)(
    'chantier: J%i martèle longtemps, l’autre finit seul: à deux (BX03, BX04)',
    (long, short) => {
      const { sim, room, work } = site(6);
      openTrial(sim);
      const seen = announced(sim, 'salle', () => {
        work(long, true);
        wait(sim, 4);
        expect(workOf(sim, TRIAL)).toEqual({ salle: [long] });
        work(long, false);
        work(short, true);
        wait(sim, 4);
      });
      expect(room.state).toBe('restored');
      expect(seen).toEqual([[short, 'à deux']]);
    },
  );

  it('chantier: qui a payé et porté les matériaux compte, l’autre tient seul le marteau', () => {
    const { sim, room, work, supply } = site(0, true);
    openTrial(sim);
    const seen = announced(sim, 'salle', () => {
      supply(0);
      expect(workOf(sim, TRIAL)).toEqual({ salle: [0] });
      work(1, true);
      wait(sim, 30);
    });
    expect(room.state).toBe('restored');
    expect(seen).toEqual([[1, 'à deux']]);
  });

  it('chantier: le marteau tenu avant l’ouverture de l’étape ne compte pas', () => {
    const { sim, work } = site(6);
    work(0, true);
    wait(sim, 3);
    work(0, false);
    openTrial(sim);
    const seen = announced(sim, 'salle', () => {
      work(1, true);
      wait(sim, 6);
    });
    expect(seen).toEqual([[1, 'seul']]);
  });

  it('à deux au même marteau: une seule mise à jour de la progression, pas une par pas', () => {
    const { sim, work } = site(8);
    openTrial(sim);
    for (const p of [0, 1] as const) work(p, true);
    wait(sim, 0.2);
    const revision = sim.revisions.progress;
    wait(sim, 2);
    expect(sim.revisions.progress).toBe(revision);
    expect(workOf(sim, TRIAL)).toEqual({ salle: [0, 1] });
  });

  it.each([
    ['avant l’ouverture', 1, 'seul'],
    ['pendant l’étape', 0, 'à deux'],
  ] as const)('compteur: la part de J1 %s (CW04)', (_, before, how) => {
    const { sim } = site(6);
    const bump = { type: 'bump', key: COUNT, by: 'duo' } as const;
    const count = (p: PlayerIndex): void => {
      applyEffects(contextOf(sim), p, [bump]);
      noteSpoken(contextOf(sim), p, [bump]);
    };
    if (before > 0) count(0);
    remember(contextOf(sim), SITE_FACT, 'restored', 'duo');
    remember(contextOf(sim), 'essai-gare.essai.ouvre', true, 'duo');
    wait(sim, 0.6);
    expect(sim.world.progress.quests[TRIAL]?.step).toBe('compte');
    const seen = announced(sim, 'compte', () => {
      if (before === 0) count(0);
      count(1);
      count(1);
    });
    expect(seen).toEqual([[1, how]]);
  });
});

describe('qui a cuisiné le plat remis: une seule règle (AC01 à AC04)', () => {
  const APPLE = 'pomme-cuite';
  const EGG = 'oeuf-au-plat';
  const OPEN = {
    [SOUP]: [
      'la-guerre-de-la-soupe',
      ['aubrune.soupe.soupe-colette', 'aubrune.soupe.soupe-odette'],
    ],
    [APPLE]: ['la-veillee-d-hiver', ['aubrune.premier-train.pommes']],
  } as const;
  const FIRST = { [SOUP]: 'soupe-colette', [APPLE]: 'pommes' } as const;

  /** La veillée sans sa date: seule la remise compte ici. */
  function anyDay(): Content {
    const base = content.places.aubrune;
    const line = base?.quests['la-veillee-d-hiver'];
    if (base === undefined || line === undefined) throw new Error('veillée');
    const chapters = line.chapters.map((c) => ({
      ...c,
      steps: c.steps.map((s) => ({ ...s, done: s.done.filter((d) => d.type !== 'event_is') })),
    }));
    const quests = { ...base.quests, [line.id]: { ...line, chapters } };
    return { ...content, places: { ...content.places, aubrune: { ...base, quests } } };
  }

  /** Les étapes qui attendent ce plat, ouvertes. */
  function table(item: typeof SOUP | typeof APPLE) {
    const [quest, facts] = OPEN[item];
    const steps = stepsOf(quest);
    const sim = aubruneAt(anyDay(), { [quest]: steps.slice(0, steps.indexOf(FIRST[item])) });
    sim.world.minutes = 660;
    for (const fact of facts) openStep(sim, fact);
    wait(sim, 0.3);
    return {
      sim,
      cook: (player: PlayerIndex, count = 1, shared = false): void => {
        cooked(sim, item, player, count, shared);
      },
      /** De la main à la main. */
      give: (from: PlayerIndex, count = 1): void => {
        expect(removeItem(sim.world.players[from], item, count)).toBe(true);
        giveItem(contextOf(sim), from === 0 ? 1 : 0, item, count);
      },
      bring: (player: PlayerIndex, villager: string, step: string): unknown =>
        announced(sim, step, () => {
          open(sim, player, villager);
          wait(sim, 0.5);
          act(sim, player, { type: 'talk_close' });
        })[0],
    };
  }

  /** Un vrai plat, comme `finishDish` le rend: en poche, retenu par sa recette, puis annoncé. */
  function cooked(sim: Sim, item: string, player: PlayerIndex, count = 1, shared = false): void {
    remember(contextOf(sim), recipeKey(item), 2, shared ? 'duo' : player);
    giveItem(contextOf(sim), player, item, count);
    for (const p of shared ? ([0, 1] as const) : [player])
      noteWork({
        ...contextOf(sim),
        events: [
          {
            type: 'dish_cooked',
            player: p,
            recipe: item,
            quality: 2,
            item,
            count,
            first: false,
            shared,
          },
        ],
      });
  }

  it('1. le porteur n’en a pas cuisiné, l’autre oui: à deux', () => {
    const { cook, give, bring } = table(SOUP);
    cook(0);
    give(0);
    expect(bring(1, 'colette', 'soupe-colette')).toEqual([1, 'à deux']);
  });

  it('2. les deux en ont cuisiné, il en reste au porteur: le sien d’abord, seul', () => {
    const { cook, give, bring } = table(SOUP);
    cook(0);
    cook(1);
    give(1);
    expect(bring(0, 'colette', 'soupe-colette')).toEqual([0, 'seul']);
    expect(bring(0, 'odette', 'soupe-odette')).toEqual([0, 'à deux']);
  });

  it('3. ses deux pommes à lui, l’autre a gardé la sienne: seul (AC02)', () => {
    const { cook, bring } = table(APPLE);
    cook(0, 2);
    cook(1);
    expect(bring(0, 'colette', 'pommes')).toEqual([0, 'seul']);
  });

  it('3. deux soupes du même cuisinier, celle de l’autre n’a pas bougé: seul, seul (AC03)', () => {
    const { cook, bring } = table(SOUP);
    cook(0, 2);
    cook(1);
    expect(bring(0, 'colette', 'soupe-colette')).toEqual([0, 'seul']);
    expect(bring(0, 'odette', 'soupe-odette')).toEqual([0, 'seul']);
  });

  it.each(['mangé', 'vendu'] as const)(
    '4. le porteur a %s le sien et remet celui de l’autre: à deux (AC04)',
    (how) => {
      const { sim, cook, give, bring } = table(SOUP);
      cook(0);
      // L'autre en garde une: sans la règle, le porteur passerait pour l'avoir faite.
      cook(1, 2);
      if (how === 'mangé') {
        const { toolbar } = sim.world.players[0];
        const slot = toolbar.findIndex((s) => s?.item === SOUP);
        const from =
          slot === -1
            ? { area: 'bag' as const, index: bagIndex(sim, SOUP) }
            : { area: 'toolbar' as const, index: slot };
        sim.world.players[0].needs.hunger = 40;
        act(sim, 0, { type: 'eat', from });
        wait(sim, 2);
      } else {
        // Une vraie vente: au zinc, Colette derrière, le joueur côté salle.
        const zinc = sim.content.places.aubrune?.map.objects.find((o) => o.id === 'cafe-comptoir');
        const colette = sim.world.places.aubrune?.villagers.colette;
        if (zinc === undefined || colette?.life === undefined) throw new Error('café');
        remember(contextOf(sim), 'aubrune.acte2.train', true, 'duo');
        colette.life.presence = 'here';
        Object.assign(colette.body, { x: zinc.x, y: zinc.y - 0.6 });
        wait(sim, 2);
        Object.assign(sim.world.players[0].body, { x: zinc.x, y: zinc.y + 1 });
        const sold = act(sim, 0, {
          type: 'shop_sell',
          shop: 'cafe-de-la-halte',
          item: SOUP,
          count: 1,
        });
        expect(sold).toContainEqual(expect.objectContaining({ type: 'shop_sold', item: SOUP }));
        wait(sim, 0.3);
      }
      expect(countItem(sim.world.players[0], SOUP)).toBe(0);
      give(1);
      expect(bring(0, 'colette', 'soupe-colette')).toEqual([0, 'à deux']);
    },
  );

  it.each([
    ['cuit par J1, porté par J2', 0, false, 1, 'à deux'],
    ['cuit et porté par J2', 1, false, 1, 'seul'],
    ['cuit à deux', 0, true, 0, 'à deux'],
  ] as const)(
    '5. l’œuf de Marthe, déjà fait à l’ouverture, %s (AC01)',
    (_, cook, shared, by, how) => {
      const quest = 'la-minute-d-ecart';
      const steps = stepsOf(quest);
      const sim = aubruneAt(content, { [quest]: steps.slice(0, steps.indexOf('oeuf')) });
      sim.world.minutes = 660;
      openStep(sim, 'aubrune.acte2.oeuf');
      cooked(sim, EGG, cook, 1, shared);
      expect(workOf(sim, quest)).toBeUndefined();
      // On le montre à Honorine: l'étape de Marthe s'ouvre, l'œuf en main.
      talk(sim, cook, 'honorine', 'tiens');
      expect(passed(sim, quest)).toContain('oeuf');
      if (by !== cook) {
        removeItem(sim.world.players[cook], EGG, 1);
        giveItem(contextOf(sim), by, EGG, 1);
      }
      const seen = announced(sim, 'marthe-oeuf', () => {
        open(sim, by, 'marthe');
      });
      expect(seen).toEqual([[by, how]]);
    },
  );

  it('6. une soupe parfaite faite à deux donne deux bols: à deux, puis à deux', () => {
    const { cook, bring } = table(SOUP);
    cook(0);
    cook(0, 2, true);
    expect(bring(0, 'colette', 'soupe-colette')).toEqual([0, 'à deux']);
    expect(bring(0, 'odette', 'soupe-odette')).toEqual([0, 'à deux']);
  });
});

describe('une partie de la version 2, chantier et potager entamés', () => {
  /** La partie telle que la version 2 l'aurait écrite: ni `work` aux suites, ni `who` aux faits. */
  function fromVersion2(sim: Sim): Sim {
    const saved = JSON.parse(JSON.stringify(snapshotOf(sim.world))) as {
      data: {
        schema: number;
        progress: {
          quests: Record<string, { work?: unknown }>;
          memory: Record<string, { who?: unknown }>;
        };
      };
    };
    saved.data.schema = 2;
    for (const quest of Object.values(saved.data.progress.quests)) delete quest.work;
    for (const fact of Object.values(saved.data.progress.memory)) delete fact.who;
    const back = restoreWorld(sim.content, { dataSchema: 2, data: saved.data }, MEMBERS);
    if (!back.ok) throw new Error(back.reason);
    return createSim(sim.content, back.world);
  }

  it('la part d’avant est aux deux, jamais à celui qui finit seul', () => {
    const old = at('potager');
    sow(old, 0, CELLS.slice(0, 3));
    const sim = fromVersion2(old);
    expect(workOf(sim, ACT_1)).toEqual({ potager: [0, 1] });
    const seen = announced(sim, 'potager', () => {
      sow(sim, 0, CELLS.slice(3));
    });
    expect(seen).toEqual([[0, 'à deux']]);
  });

  it('repas: la cuisine refaite avant la migration est aux deux, la marmite portée par un seul (CC01)', () => {
    const steps = stepsOf(LEAVERS);
    const old = aubruneAt(content, { [LEAVERS]: steps.slice(0, steps.indexOf('repas')) });
    old.world.minutes = 660;
    remember(contextOf(old), MEAL, 'ouvert', 'duo');
    noteBuilding(contextOf(old), 0, KITCHEN);
    remember(contextOf(old), KITCHEN, 'restored', 'duo');
    const sim = fromVersion2(old);
    expect(workOf(sim, LEAVERS)).toEqual({ repas: [0, 1] });
    const seen = announced(sim, 'repas', () => {
      giveItem(contextOf(sim), 1, 'pot-au-feu', 1);
      open(sim, 1, 'colette');
    });
    expect(seen).toEqual([[1, 'à deux']]);
    expect(workOf(sim, LEAVERS)).toBeUndefined();
  });

  it.each([
    ['en poche', false],
    ['au coffre', true],
  ] as const)('une soupe attendue, déjà cuisinée, %s: elle est aux deux (QD03)', (_, stored) => {
    const quest = 'la-guerre-de-la-soupe';
    const steps = stepsOf(quest);
    const old = aubruneAt(content, { [quest]: steps.slice(0, steps.indexOf('soupe-colette')) });
    old.world.minutes = 660;
    for (const id of ['soupe-colette', 'soupe-odette']) openStep(old, `aubrune.soupe.${id}`);
    const chest = Object.values(old.world.places.aubrune?.objects ?? {}).find((o) => o.store);
    if (chest?.store === undefined) throw new Error('coffre');
    if (stored) chest.store[0] = { item: SOUP, count: 1 };
    else giveItem(contextOf(old), 0, SOUP, 1);
    const sim = fromVersion2(old);
    expect(workOf(sim, quest)).toEqual({ [`avant:${SOUP}`]: [0, 1] });
    if (stored) giveItem(contextOf(sim), 0, SOUP, 1);
    const seen = announced(sim, 'soupe-colette', () => {
      open(sim, 0, 'colette');
    });
    expect(seen).toEqual([[0, 'à deux']]);
  });

  it('le crédit d’avant ne vaut qu’une remise: la soupe suivante est à qui la porte (AA04)', () => {
    const quest = 'la-guerre-de-la-soupe';
    const steps = stepsOf(quest);
    const old = aubruneAt(content, { [quest]: steps.slice(0, steps.indexOf('soupe-colette')) });
    old.world.minutes = 660;
    for (const id of ['soupe-colette', 'soupe-odette']) openStep(old, `aubrune.soupe.${id}`);
    giveItem(contextOf(old), 0, SOUP, 2);
    const sim = fromVersion2(old);
    const bring = (villager: string): unknown[] =>
      announced(sim, `soupe-${villager}`, () => {
        open(sim, 0, villager);
        wait(sim, 0.5);
        act(sim, 0, { type: 'talk_close' });
      });
    expect(bring('colette')).toEqual([[0, 'à deux']]);
    expect(workOf(sim, quest)).toBeUndefined();
    expect(bring('odette')).toEqual([[0, 'seul']]);
  });

  it('refait à deux, le plat d’avant laisse sa place: jamais `avant:` et `duo:` ensemble (AA04)', () => {
    const quest = 'la-guerre-de-la-soupe';
    const steps = stepsOf(quest);
    const old = aubruneAt(content, { [quest]: steps.slice(0, steps.indexOf('soupe-colette')) });
    for (const id of ['soupe-colette', 'soupe-odette']) openStep(old, `aubrune.soupe.${id}`);
    giveItem(contextOf(old), 0, SOUP, 1);
    const sim = fromVersion2(old);
    expect(workOf(sim, quest)).toEqual({ [`avant:${SOUP}`]: [0, 1] });
    giveItem(contextOf(sim), 1, SOUP, 1);
    const cooked = { type: 'dish_cooked', recipe: SOUP, quality: 2, item: SOUP, count: 1 } as const;
    for (const player of [0, 1] as const)
      noteWork({
        ...contextOf(sim),
        events: [{ ...cooked, player, first: false, shared: true }],
      });
    expect(workOf(sim, quest)).toEqual({ [`duo:${SOUP}`]: [0, 1] });
  });

  it('à l’ouverture, une clé de plat inconnue est refusée, les trois connues passent (AA04)', () => {
    // Chez l'invité, la clé arrive entière par les morceaux de la progression.
    const host = at('potager').world.progress;
    const quest = host.quests[ACT_1];
    if (quest === undefined) throw new Error(ACT_1);
    quest.work = { [`avant:${SOUP}`]: [0, 1], [`plat:${SOUP}`]: [1] };
    const guest = createProgressAssembler();
    const got = progressParts(null, host, 1, 0, 1, 512).map((part) => guest.receive(part));
    expect(got.at(-1)?.quests[ACT_1]?.work).toEqual(quest.work);
    const open = (key: string) => {
      const sim = at('potager');
      const quest = sim.world.progress.quests[ACT_1];
      if (quest === undefined) throw new Error(ACT_1);
      quest.work = { [key]: [0, 1] };
      const data: unknown = JSON.parse(JSON.stringify(sim.world));
      return restoreWorld(content, { dataSchema: DATA_SCHEMA, data }, MEMBERS).ok;
    };
    for (const key of ['potager', `plat:${SOUP}`, `duo:${SOUP}`, `avant:${SOUP}`])
      expect(open(key), key).toBe(true);
    for (const key of [`apres:${SOUP}`, 'plat:', `plat:${'a'.repeat(41)}`, `duo:avant:${SOUP}`])
      expect(open(key), key).toBe(false);
  });

  it('un plat au nom de 40 signes: ses trois clés s’ouvrent et arrivent chez l’invité (AA06)', () => {
    const item = 'p'.repeat(40);
    const sim = at('potager');
    const quest = sim.world.progress.quests[ACT_1];
    if (quest === undefined) throw new Error(ACT_1);
    const work = { [`plat:${item}`]: [1], [`duo:${item}`]: [0, 1], [`avant:${item}`]: [0, 1] };
    Object.assign(quest, { work });
    const data: unknown = JSON.parse(JSON.stringify(sim.world));
    const back = restoreWorld(content, { dataSchema: DATA_SCHEMA, data }, MEMBERS);
    if (!back.ok) throw new Error(back.reason);
    expect(back.world.progress.quests[ACT_1]?.work).toEqual(work);
    const guest = createProgressAssembler();
    const got = progressParts(null, back.world.progress, 1, 0, 1, 512).map((p) => guest.receive(p));
    expect(got.at(-1)?.quests[ACT_1]?.work).toEqual(work);
  });

  it('le plat que le porteur vient de cuisiner passe avant celui d’une partie d’avant (QH01)', () => {
    const quest = 'la-guerre-de-la-soupe';
    const steps = stepsOf(quest);
    const old = aubruneAt(content, { [quest]: steps.slice(0, steps.indexOf('soupe-colette')) });
    old.world.minutes = 660;
    for (const id of ['soupe-colette', 'soupe-odette']) openStep(old, `aubrune.soupe.${id}`);
    giveItem(contextOf(old), 0, SOUP, 1);
    const sim = fromVersion2(old);
    giveItem(contextOf(sim), 0, SOUP, 1);
    const dish = { type: 'dish_cooked', recipe: SOUP, quality: 2, item: SOUP, count: 1 } as const;
    noteWork({
      ...contextOf(sim),
      events: [{ ...dish, player: 0, first: false, shared: false }],
    });
    const bring = (villager: string): unknown[] =>
      announced(sim, `soupe-${villager}`, () => {
        open(sim, 0, villager);
        wait(sim, 0.5);
        act(sim, 0, { type: 'talk_close' });
      });
    // La sienne d'abord, puis celle d'avant: une seule fois « à deux ».
    expect(bring('colette')).toEqual([[0, 'seul']]);
    expect(bring('odette')).toEqual([[0, 'à deux']]);
  });

  it.each([
    ['cuisiné, pas encore remis', false, 'à deux'],
    ['mangé avant de fermer', true, 'seul'],
  ] as const)('une vraie partie 0.24, l’œuf de Marthe %s (AA04)', (_, eaten, how) => {
    // `commande-pendant` (0.24.0), ramenée à l'étape de l'œuf: ses faits, ses joueurs, son heure.
    const file = new URL('./donnees/sauvegardes-0.24.0/commande-pendant.json', import.meta.url);
    const saved = JSON.parse(readFileSync(fileURLToPath(file), 'utf8')) as {
      schema: number;
      players: { toolbar: ({ item: string; count: number } | null)[] }[];
      progress: {
        memory: Record<string, { v: unknown }>;
        quests: Record<string, { step: string; chapter: string; passed: string[] }>;
      };
    };
    expect(saved.schema).toBe(2);
    const quest = 'la-minute-d-ecart';
    const egg = 'oeuf-au-plat';
    const state = saved.progress.quests[quest];
    const fact = saved.progress.memory['aubrune.acte2.marthe-oeuf'];
    if (state === undefined || fact === undefined) throw new Error(quest);
    state.passed = stepsOf(quest).slice(0, stepsOf(quest).indexOf('marthe-oeuf'));
    fact.v = 'ouvert';
    // Bob a un œuf au plat dans sa barre, tel que la 0.24.0 l'a écrit.
    const slots = saved.players[1]?.toolbar ?? [];
    const slot = slots.findIndex((s) => s?.item === egg);
    expect(slot).toBeGreaterThan(-1);
    if (eaten) slots[slot] = null;
    const back = restoreWorld(content, { dataSchema: 2, data: saved }, MEMBERS);
    if (!back.ok) throw new Error(back.reason);
    const sim = createSim(content, back.world);
    expect(workOf(sim, quest)).toEqual(eaten ? undefined : { [`avant:${egg}`]: [0, 1] });
    if (eaten) giveItem(contextOf(sim), 1, egg, 1);
    const seen = announced(sim, 'marthe-oeuf', () => {
      open(sim, 1, 'marthe');
    });
    expect(seen).toEqual([[1, how]]);
    expect(workOf(sim, quest)).toBeUndefined();
  });

  it('un objet attendu qui ne se cuisine pas n’est crédité à personne (QD03)', () => {
    const steps = stepsOf('la-guerre-de-la-soupe');
    const old = aubruneAt(content, {
      'la-guerre-de-la-soupe': steps.slice(0, steps.indexOf('truite')),
    });
    openStep(old, 'aubrune.soupe.truite');
    giveItem(contextOf(old), 0, 'truite', 1);
    expect(workOf(fromVersion2(old), 'la-guerre-de-la-soupe')).toBeUndefined();
  });

  it('rien d’entamé: rien de crédité, et aucune trace vide ne reste', () => {
    const sim = fromVersion2(at('potager'));
    expect(Object.values(sim.world.progress.quests).filter((q) => q.work !== undefined)).toEqual(
      [],
    );
  });

  it('fermée marteau en main: le chantier attend, personne ne martèle à sa place', () => {
    const { sim: old, work } = site(6);
    openTrial(old);
    work(0, true);
    wait(old, 2);
    const sim = fromVersion2(old);
    const housing = () => sim.world.places['essai-gare']?.housing?.['maison-essai'];
    const before = housing()?.rooms.salle?.work;
    expect(before).toBeGreaterThan(0);
    expect(housing()?.working).toEqual([null, null]);
    wait(sim, 2);
    expect(housing()?.rooms.salle?.work).toBe(before);
    expect(workOf(sim, TRIAL)).toEqual({ salle: [0, 1] });
  });
});
