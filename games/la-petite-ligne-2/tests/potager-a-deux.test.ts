// Potager à deux (audit du 28 décembre 2026, C20): chacun bêche sa case, l'avance de l'un ne
// s'efface pas quand l'autre donne un coup. Une bêche de base demande deux coups par case.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { FieldState } from '../src/donnees/schemas/recolte-briques';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { WorldSchema } from '../src/etat/monde';
import { fieldView } from '../src/simulation/cultures/potager';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { gameContent, MEMBERS, newSim } from './aides';
import { put, run, send, SOUTH } from './aides-noyau';

const content = gameContent();

function holdSpade(sim: Sim, player: PlayerIndex, item = 'beche'): void {
  const wear = content.items[item]?.tool?.durability ?? 0;
  sim.world.players[player].toolbar[0] = wear > 0 ? { item, count: 1, wear } : { item, count: 1 };
  sim.world.players[player].selected = 0;
}

function stroke(sim: Sim, player: PlayerIndex): GameEvent[] {
  return [...send(sim, player, { type: 'act' }), ...run(sim, 1.6)].filter(
    (e) => e.type === 'work_hit' && e.player === player,
  );
}

function fieldOf(sim: Sim, id = 'potager'): FieldState {
  const field = sim.world.places[sim.world.common.place]?.objects[id]?.field;
  if (field === undefined) throw new Error('potager absent');
  return field;
}

/** Les deux joueurs devant deux cases de la première rangée du potager d'essai. */
function duo(columns: readonly [number, number]): Sim {
  const sim = newSim(content);
  for (const player of [0, 1] as const) {
    holdSpade(sim, player);
    put(sim, player, 21.5 + columns[player], 33.5, SOUTH);
  }
  run(sim, 0.05);
  return sim;
}

describe('potager à deux', () => {
  it('deux joueurs, deux cases, coups alternés: deux cases bêchées en quatre coups', () => {
    const sim = duo([0, 2]);
    expect(stroke(sim, 0)[0]).toMatchObject({ done: false });
    expect(stroke(sim, 1)[0]).toMatchObject({ done: false });
    expect(stroke(sim, 0)[0]).toMatchObject({ done: true });
    expect(stroke(sim, 1)[0]).toMatchObject({ done: true });
    expect(fieldView(sim, 'potager')?.map((p) => p.cell)).toEqual([0, 2]);
    expect(fieldOf(sim).work).toBeNull();
  });

  it('deux joueurs sur la même case: leurs coups s’ajoutent, une seule case, un seul travail', () => {
    const sim = duo([1, 1]);
    expect(stroke(sim, 0)[0]).toMatchObject({ done: false });
    expect(stroke(sim, 1)[0]).toMatchObject({ done: true });
    expect(fieldView(sim, 'potager')?.map((p) => p.cell)).toEqual([1]);
    expect(fieldOf(sim).work).toBeNull();
  });

  it('une case commencée puis bêchée par le coup large de l’autre ne garde pas d’avance', () => {
    const sim = duo([2, 0]);
    stroke(sim, 0);
    expect(fieldOf(sim).work).toHaveLength(1);
    // La bêche forgée fait trois cases en ligne devant soi: tourné vers l'est depuis la case 0.
    holdSpade(sim, 1, 'beche-forgee');
    put(sim, 1, 20.6, 34.5, 0);
    run(sim, 0.05);
    stroke(sim, 1);
    expect(fieldView(sim, 'potager')?.map((p) => p.cell)).toContain(2);
    expect(fieldOf(sim).work).toBeNull();
  });

  it('deux récoltes lancées sur la même plante: une récolte, un refus, la graine reste (DR07)', () => {
    for (const late of [0, 1] as const) {
      const sim = duo([0, 0]);
      fieldOf(sim).cells = Array.from({ length: 24 }, () => null);
      fieldOf(sim).cells[0] = {
        crop: 'radis',
        growth: 99,
        watered: false,
        days: 2,
        wet: 0,
        day: sim.world.common.day,
      };
      for (const p of sim.world.players) p.toolbar[0] = { item: 'graines-radis', count: 3 };
      const first = late === 0 ? 1 : 0;
      const events = [
        ...send(sim, first, { type: 'act' }),
        ...send(sim, late, { type: 'act' }),
        ...run(sim, 1.6),
      ];
      expect(events.filter((e) => e.type === 'crop_reaped')).toHaveLength(1);
      expect(events).toContainEqual(
        expect.objectContaining({ type: 'refused', player: late, reason: 'gone' }),
      );
      expect(sim.world.players[late].toolbar[0]).toMatchObject({ count: 3 });
      expect(fieldOf(sim).cells[0]?.crop).toBeNull();
    }
  });

  it('l’avance de plusieurs cases survit à l’enregistrement', () => {
    const sim = duo([0, 2]);
    stroke(sim, 0);
    stroke(sim, 1);
    const saved = snapshotOf(sim.world);
    const read = v.parse(WorldSchema, JSON.parse(JSON.stringify(saved.data)));
    expect(read.places[read.common.place]?.objects.potager?.field?.work).toEqual(fieldOf(sim).work);
    expect(fieldOf(sim).work).toHaveLength(2);
  });

  it('une partie de la 0.24.0 avec une case commencée se charge, et un coup de plus la finit', () => {
    const file = fileURLToPath(
      new URL('./donnees/sauvegardes-0.24.0/beche-et-ombre.json', import.meta.url),
    );
    const restored = restoreWorld(
      content,
      { dataSchema: 2, data: JSON.parse(readFileSync(file, 'utf8')) as unknown },
      MEMBERS,
    );
    if (!restored.ok) throw new Error(restored.reason);
    const sim = createSim(content, restored.world);
    const work = fieldOf(sim).work;
    expect(work).toHaveLength(1);
    const cell = work?.[0]?.cell ?? -1;
    expect(stroke(sim, 0)[0]).toMatchObject({ done: true });
    expect(fieldView(sim, 'potager')?.map((p) => p.cell)).toContain(cell);
  });
});
