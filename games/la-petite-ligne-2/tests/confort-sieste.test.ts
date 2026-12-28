// Confort de la maison (audit du 28 décembre 2026, C60): chaque palier rend la sieste plus reposante
// dans un lit du logement, sans toucher à la nuit sautée (cahier 4.4: 100, faim -15, hygiène -10).
import { describe, expect, it } from 'vitest';
import { initialBrickStates } from '../src/etat/briques';
import type { Sim } from '../src/simulation/noyau/pas';
import { newSim, wait } from './aides-l3';

const HOUSE = 'maison-essai';
const NOON = 720;

/** Un lit double posé en (x, y), les joueurs dits couchés dedans, la maison à ce palier de confort. */
function inBed(level: number, at: { x: number; y: number }, sleepers: readonly (0 | 1)[]): Sim {
  const sim = newSim();
  wait(sim, 1 / 30);
  const place = sim.world.places[sim.world.common.place];
  const house = place?.housing?.[HOUSE];
  const def = sim.content.props['lit-double-essai'];
  if (place === undefined || house === undefined || def === undefined) throw new Error('maison');
  for (const room of Object.values(house.rooms)) room.state = 'restored';
  house.level = level;
  place.placed.push({ id: 'pose-900', type: def.id, ...at, rotation: 0 });
  place.objects['pose-900'] = initialBrickStates(def.bricks);
  const seats = place.objects['pose-900'].sleep;
  if (seats === undefined) throw new Error('lit sans place');
  sim.world.minutes = NOON;
  for (const p of sleepers) {
    seats[p] = p;
    sim.world.players[p].body = { ...at, facing: 0, speed: 0 };
    sim.world.players[p].needs.sleep = 20;
  }
  return sim;
}

const HOME = { x: 28, y: 6 };
const AWAY = { x: 12, y: 21 };

describe('sieste et confort de la maison', () => {
  it('une minute de sieste au lit de la maison: 6, 7, 8, 9 et 10 points selon le palier', () => {
    const gains = [0, 1, 2, 3, 4].map((level) => {
      const sim = inBed(level, HOME, [0]);
      wait(sim, 60);
      return Math.round((sim.world.players[0].needs.sleep - 20) * 100) / 100;
    });
    expect(gains).toEqual([6, 7, 8, 9, 10]);
  });

  it('dans un lit hors de la maison, le confort ne compte pas', () => {
    const sim = inBed(4, AWAY, [0]);
    wait(sim, 60);
    expect(sim.world.players[0].needs.sleep - 20).toBeCloseTo(6, 1);
  });

  it('à deux avant l’heure de la nuit, chacun en profite; jamais plus de 100', () => {
    const sim = inBed(4, HOME, [0, 1]);
    sim.world.players[1].needs.sleep = 98;
    wait(sim, 60);
    expect(sim.world.players[0].needs.sleep).toBeCloseTo(30, 1);
    expect(sim.world.players[1].needs.sleep).toBe(100);
  });

  it('la nuit sautée à deux donne la même chose au palier 0 et au palier 4', () => {
    const wake = [0, 4].map((level) => {
      const sim = inBed(level, HOME, [0, 1]);
      sim.world.minutes = 1300;
      const day = sim.world.common.day;
      for (const p of sim.world.players) Object.assign(p.needs, { hunger: 60, hygiene: 60 });
      wait(sim, 1 / 30);
      expect(sim.world.common.day).toBe(day + 1);
      return sim.world.players.map((p) => ({
        sleep: Math.round(p.needs.sleep),
        hunger: Math.round(p.needs.hunger),
        hygiene: Math.round(p.needs.hygiene),
      }));
    });
    expect(wake[0]).toEqual([
      { sleep: 100, hunger: 45, hygiene: 50 },
      { sleep: 100, hunger: 45, hygiene: 50 },
    ]);
    expect(wake[1]).toEqual(wake[0]);
  });
});
