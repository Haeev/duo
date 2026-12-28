// Mode déco à deux (C56): on ne s'assoit ni ne se couche sur un meuble que l'autre tient, et un
// meuble occupé entre la prise et la pose ne part pas sous la personne assise.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { initialBrickStates } from '../src/etat/briques';
import { aimOf } from '../src/simulation/briques/visee';
import type { Sim } from '../src/simulation/noyau/pas';
import { newSim } from './aides';
import { act, wait } from './aides-l3';
import { NORTH, put, send } from './aides-noyau';

const PLACE = 'essai-gare';
const HOUSE = 'maison-essai';

function placeOf(sim: Sim) {
  const state = sim.world.places[PLACE];
  if (state === undefined) throw new Error('lieu');
  return state;
}

function housing(sim: Sim) {
  const state = placeOf(sim).housing?.[HOUSE];
  if (state === undefined) throw new Error('logement absent');
  return state;
}

function add(sim: Sim, type: string, x: number, y: number): string {
  const state = placeOf(sim);
  const def = sim.content.props[type];
  if (def === undefined) throw new Error('fiche');
  const id = `pose-${String(state.nextPlacedId++)}`;
  state.placed.push({ id, type, x, y, rotation: 0 });
  state.objects[id] = initialBrickStates(def.bricks);
  return id;
}

/** Le joueur 0 décore; le joueur 1 se tient au sud du meuble, tourné vers lui. */
function setup(type: string, x: number, y: number): { sim: Sim; id: string } {
  const sim = newSim();
  wait(sim, 1 / 30);
  for (const room of Object.values(housing(sim).rooms)) room.state = 'restored';
  const id = add(sim, type, x, y);
  put(sim, 0, 28.5, 11.5, NORTH);
  const depth = sim.content.props[type]?.size.h ?? 1;
  put(sim, 1, x, y + depth / 2 + 0.5, NORTH);
  act(sim, 0, { type: 'deco_mode', housing: HOUSE, on: true });
  return { sim, id };
}

function refusals(events: Sim['events']): string[] {
  return events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));
}

const drop = { type: 'deco_drop', housing: HOUSE } as const;

function grab(sim: Sim, id: string): void {
  act(sim, 0, { type: 'deco_grab', housing: HOUSE, prop: id });
}

function move(sim: Sim, x: number, y: number): void {
  act(sim, 0, { type: 'deco_move', housing: HOUSE, x, y, rotation: 0 });
}

function press(sim: Sim, player: PlayerIndex = 1): Sim['events'] {
  return [...send(sim, player, { type: 'act' }), ...wait(sim, 1)];
}

describe('meuble tenu en mode déco', () => {
  // Le lit tient dos au mur nord.
  for (const [type, kind, x, y] of [
    ['chaise-essai', 'sit', 30, 8],
    ['lit-double-essai', 'sleep', 28, 6],
  ] as const) {
    it(`${type}: refusé à l’autre tant qu’il est tenu, utilisable une fois posé`, () => {
      const { sim, id } = setup(type, x, y);
      grab(sim, id);
      expect(aimOf(sim, 1)).toMatchObject({ id, refusal: 'deco-held-by-other' });
      expect(refusals(press(sim))).toContain('deco-held-by-other');
      expect(placeOf(sim).objects[id]?.[kind]).not.toContain(1);
      move(sim, x, y);
      expect(refusals(act(sim, 0, drop))).toEqual([]);
      expect(aimOf(sim, 1)).toMatchObject({ id, refusal: null });
      press(sim);
      expect(placeOf(sim).objects[id]?.[kind]).toContain(1);
      const prop = placeOf(sim).placed.find((p) => p.id === id);
      const body = sim.world.players[1].body;
      const size = sim.content.props[type]?.size ?? { w: 0, h: 0 };
      expect(Math.abs(body.x - (prop?.x ?? 0))).toBeLessThanOrEqual(size.w / 2);
      expect(Math.abs(body.y - (prop?.y ?? 0))).toBeLessThanOrEqual(size.h / 2);
    });
  }

  it('assis pendant la prise: la pose est refusée et le meuble reste en main', () => {
    const { sim, id } = setup('chaise-essai', 30, 8);
    grab(sim, id);
    move(sim, 28.5, 10);
    const seats = placeOf(sim).objects[id]?.sit;
    if (seats !== undefined) seats[0] = 1;
    expect(refusals(act(sim, 0, drop))).toEqual(['deco-in-use']);
    expect(housing(sim).held[0]?.prop).toBe(id);
    expect(placeOf(sim).placed.find((p) => p.id === id)).toMatchObject({ x: 30, y: 8 });
  });

  it('ce qui est posé sur le meuble tenu compte aussi, à la visée comme à la pose', () => {
    const { sim, id } = setup('table-essai', 30, 8);
    // Aucun meuble à siège ne se pose sur un autre: les places sont données à l'objet posé dessus.
    const top = add(sim, 'lampe-essai', 30, 8);
    const state = placeOf(sim).objects;
    state[top] = { ...state[top], sit: [null] };
    grab(sim, id);
    move(sim, 29, 10);
    state[top] = { ...state[top], sit: [1] };
    expect(refusals(act(sim, 0, drop))).toEqual(['deco-in-use']);
    expect(placeOf(sim).placed.find((p) => p.id === top)).toMatchObject({ x: 30, y: 8 });
  });
});
