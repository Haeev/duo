// Revue de code du rendu du 2026-12-05, I1 (minute continue de l'éclairage, vraie horloge de la
// simulation) et I4 (`isRoomUnlit` lit la porte du dehors). Logique pure, sans WebGL.
import { describe, expect, it } from 'vitest';
import type { PlaceContent } from '../../src/donnees/charger';
import type { DoorDef } from '../../src/donnees/schemas/lieu';
import { clockMinute, fadeStep, isRoomUnlit } from '../../src/rendu/lieu/eclairage';
import { addMinutes, skipToMorning } from '../../src/simulation/noyau/horloge';
import { contentWith, contextOf, wait } from '../aides-l3';
import { newSim } from '../aides';

const DT = 1 / 30;
const content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});
const dayStart = content.settings.clock.dayStart;

function minuteOf(sim: ReturnType<typeof newSim>): number {
  return clockMinute(sim.world.minutes, sim.world.common.day, dayStart);
}

describe('minute continue de l’éclairage (I1)', () => {
  it('une journée entière à la vraie horloge ne déclenche aucun saut, minuit et 6 h compris', () => {
    const sim = newSim(content);
    const ctx = contextOf(sim);
    sim.world.minutes = 600;
    let previous = minuteOf(sim);
    let jumps = 0;
    let crossedMidnight = false;
    let crossedDawn = false;
    const day = sim.world.common.day;
    for (let i = 0; i < 2 * 1440 * 2; i++) {
      const before = sim.world.minutes;
      addMinutes(ctx, 0.5);
      if (before > sim.world.minutes && sim.world.common.day === day) crossedMidnight = true;
      if (sim.world.common.day > day) crossedDawn = true;
      const now = minuteOf(sim);
      if (fadeStep(previous, now, DT) !== DT) jumps += 1;
      previous = now;
    }
    expect(crossedMidnight).toBe(true);
    expect(crossedDawn).toBe(true);
    expect(jumps).toBe(0);
  });

  it('minuit: la minute continue avance de 1, le jour n’a pas changé', () => {
    const sim = newSim(content);
    const ctx = contextOf(sim);
    sim.world.minutes = 1439;
    const day = sim.world.common.day;
    const before = minuteOf(sim);
    addMinutes(ctx, 1);
    expect(sim.world.minutes).toBe(0);
    expect(sim.world.common.day).toBe(day);
    expect(minuteOf(sim) - before).toBe(1);
  });

  it('6 h: le jour change et la minute continue avance de 1', () => {
    const sim = newSim(content);
    const ctx = contextOf(sim);
    sim.world.minutes = dayStart - 1;
    const day = sim.world.common.day;
    const before = minuteOf(sim);
    addMinutes(ctx, 1);
    expect(sim.world.common.day).toBe(day + 1);
    expect(minuteOf(sim) - before).toBe(1);
  });

  it('dodo: le saut est vu et l’éclairage prend son état d’un coup', () => {
    for (const evening of [20 * 60, 23 * 60, 2 * 60]) {
      const sim = newSim(content);
      sim.world.minutes = evening;
      const before = minuteOf(sim);
      skipToMorning(contextOf(sim));
      expect(fadeStep(before, minuteOf(sim), DT)).toBe(Number.POSITIVE_INFINITY);
    }
  });

  it('partie rechargée: une autre heure ou un autre jour est un saut, la première image non', () => {
    const sim = newSim(content);
    const here = minuteOf(sim);
    expect(fadeStep(Number.NaN, here, DT)).toBe(DT);
    sim.world.minutes = (sim.world.minutes + 300) % 1440;
    expect(fadeStep(here, minuteOf(sim), DT)).toBe(Number.POSITIVE_INFINITY);
    sim.world.common.day += 3;
    expect(fadeStep(here, minuteOf(sim), DT)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('pièce sans lumière: la condition vient de la porte du dehors (I4)', () => {
  const KEY = 'test.entree-fermee-a-cle';
  const lock = [{ type: 'remembered', key: KEY }] as unknown as NonNullable<DoorDef['opens']>;

  function variant(outer: Partial<DoorDef>, inner: Partial<DoorDef>): PlaceContent {
    const base = content.places['aubrune'];
    if (base === undefined) throw new Error('Aubrune absente');
    const doors = { ...(base.map.doors ?? {}) };
    const outerDoor = doors['porte-cafe'];
    if (outerDoor === undefined) throw new Error('porte-cafe absente');
    doors['porte-cafe'] = { ...outerDoor, ...outer };
    const interiors = base.interiors.map((room) => {
      const innerDoor = room.doors?.['cafe-porte'];
      if (room.id !== 'cafe' || innerDoor === undefined) return room;
      return { ...room, doors: { ...room.doors, 'cafe-porte': { ...innerDoor, ...inner } } };
    });
    return { ...base, map: { ...base.map, doors }, interiors };
  }

  function look(): { content: typeof content; world: ReturnType<typeof newSim>['world'] } {
    const sim = newSim(content);
    wait(sim, DT);
    return { content, world: sim.world };
  }

  it('une entrée fermée à clé sur la porte du dehors éteint la pièce', () => {
    expect(isRoomUnlit(look(), variant({ opens: lock }, {}), 'cafe')).toBe(true);
  });

  it('la même condition sur la porte de sortie ne ferme pas l’entrée', () => {
    expect(isRoomUnlit(look(), variant({}, { opens: lock }), 'cafe')).toBe(false);
  });

  it('une entrée fermée devient ouverte quand sa condition est remplie', () => {
    const l = look();
    l.world.progress.memory[KEY] = { v: true, by: 'duo', day: 1 };
    expect(isRoomUnlit(l, variant({ opens: lock }, {}), 'cafe')).toBe(false);
  });
});
