// « Étape franchie à deux »: chaque coup compte (BO01), la part d'un geste survit à la sauvegarde
// (BO05, CW04), le travail d'avant l'étape ne compte pas, et une remise n'efface pas l'autre (BO03).
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { DATA_SCHEMA } from '../src/etat/monde';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { remember, signFact } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import { MEMBERS, newSim } from './aides';
import { act, contextOf, wait } from './aides-l3';
import { faceObject, strikeUntilHarvested } from './aides-geste';
import { CELLS, hold, workCell } from './aides-potager';
import { reopen } from './aides-scenes';
import { ACT_1, aubruneAt, aubruneContent, open, openStep, passed } from './aides-suites-aubrune';

const content = aubruneContent();
const LEAVERS = 'ceux-qui-partent';
const BUSHES = ['ronces-maison-1', 'ronces-maison-2'] as const;
const KITCHEN = 'aubrune.maison-du-garde.cuisine';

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
      ['pendant l’étape', 0, 'à deux'],
      ['des jours avant l’étape', 3, 'seul'],
    ] as const)(
      `repas: cuisine finie par J${String(first + 1)} %s, marmite portée par J${String(last + 1)} (BO03)`,
      (_, days, how) => {
        const sim = aubruneAt(content, {
          [LEAVERS]: stepsOf(LEAVERS).slice(0, stepsOf(LEAVERS).indexOf('repas')),
        });
        sim.world.minutes = 660;
        const ctx = contextOf(sim);
        Reflect.deleteProperty(sim.world.progress.memory, KITCHEN);
        remember(ctx, KITCHEN, 'restored', 'duo');
        signFact(ctx, KITCHEN, first);
        sim.world.common.day += days;
        remember(ctx, 'aubrune.acte3.repas', 'ouvert', 'duo');
        const seen = announced(sim, 'repas', () => {
          giveItem(ctx, last, 'pot-au-feu', 1);
          open(sim, last, 'colette');
        });
        expect(seen).toEqual([[last, how]]);
      },
    );
  }

  it.each([
    [[0], 0],
    [[1], 1],
    [[0, 1], 'duo'],
  ] as const)('la cuisine refaite garde qui tenait le marteau: %j (BO03)', (workers, who) => {
    const sim = newSim();
    wait(sim, 1 / 30);
    const housing = 'maison-essai';
    const state = sim.world.places['essai-gare']?.housing?.[housing];
    const room = sim.content.places['essai-gare']?.housings[housing]?.rooms.find(
      (r) => r.id === 'salle',
    );
    const stage = room?.stages.at(-1);
    if (state === undefined || room === undefined || stage === undefined) throw new Error(housing);
    state.rooms.salle = {
      state: 'works',
      stage: room.stages.length - 1,
      delivered: Object.fromEntries(stage.materials.map((m) => [m.item, m.count])),
      paid: stage.cost,
      work: Math.max(0, stage.work - 1),
    };
    for (const p of workers) {
      sim.world.players[p].body = { x: 25, y: 12, facing: 0, speed: 0 };
      act(sim, p, { type: 'housing_work', housing, room: 'salle', on: true });
    }
    wait(sim, 2);
    expect(state.rooms.salle.state).toBe('restored');
    expect(sim.world.progress.memory['essai-gare.maison-essai.salle']?.who).toBe(who);
  });
});
