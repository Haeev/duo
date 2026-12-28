/** Le potager d'Aubrune par de vrais gestes: bêcher, semer, arroser, récolter une case donnée. */
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { Sim } from '../src/simulation/noyau/pas';
import { HARVEST_TUNING } from '../src/simulation/outils/reglages';
import { act, wait } from './aides-l3';

/** L'objet en main: dans la barre, à la place d'autre chose qui part au sac ou se perd. */
export function hold(sim: Sim, item: string, count = 1, player: PlayerIndex = 0): void {
  const me = sim.world.players[player];
  me.toolbar[0] = { item, count };
  me.selected = 0;
}

/** Devant la case (colonne, rangée) du potager, tourné vers elle, `strokes` appuis. */
export function workCell(
  sim: Sim,
  column: number,
  row: number,
  strokes: number,
  player: PlayerIndex = 0,
): void {
  const field = sim.content.places.aubrune?.map.objects.find((o) => o.id === 'potager');
  if (field === undefined) throw new Error('potager');
  sim.world.players[player].body = {
    x: field.x - 3 + column + 0.5 - HARVEST_TUNING.cellAhead,
    y: field.y - 2 + row + 0.5,
    facing: 0,
    speed: 0,
  };
  wait(sim, 0.1);
  for (let i = 0; i < strokes; i++) {
    act(sim, player, { type: 'act' });
    wait(sim, 1.6);
  }
}

export const CELLS = [
  [2, 1],
  [3, 1],
  [4, 1],
  [2, 2],
  [3, 2],
  [4, 2],
] as const;
