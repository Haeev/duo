// Le lot du tramway ne se lit pas (AF08, RD05): le voyageur reste au noir, et le noir dit la vérité.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { darkText } from '../src/interface/tramway/noir';
import { createVeil, type Veil } from '../src/interface/voile';
import type { GameView } from '../src/session';
import type { Sim } from '../src/simulation/noyau/pas';
import { rideOf } from '../src/simulation/tramway/places';
import { HAUTEFONTE } from './aides-hautefonte';
import { installDom } from './aides-dom';
import { act, wait } from './aides-l3';
import { atDoor, inTown, tramContent, until } from './aides-tram';

let content: Content;
beforeAll(async () => {
  content = await tramContent();
}, 60_000);
beforeEach(() => {
  installDom();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const PREPARING = 'On prépare le décor...';
const RIDING = 'Le tram ne s’affiche pas. Le voyage continue : tu descends à la Gare à 10 h 52.';

/** Le joueur 0 dans la Ceinture de 10 h 12, le joueur 1 à pied. */
function aboard(): Sim {
  const sim = inTown(content, 10 * 60 + 5);
  atDoor(sim, 0);
  wait(sim, 0.1);
  act(sim, 0, { type: 'act' });
  expect(rideOf(sim.world.places[HAUTEFONTE], 0)).not.toBeNull();
  return sim;
}
const viewOf = (sim: Sim, player: PlayerIndex): GameView =>
  ({ content, world: () => sim.world, localIndex: () => player }) as unknown as GameView;

/** Le voile de ce joueur, et ce qu'on y lit, à l'œil et à l'oreille, après tant de secondes de noir. */
function dark(
  sim: Sim,
  player: PlayerIndex,
  read: () => Promise<{ darkText: typeof darkText }>,
  rideFailed = true,
): { veil: Veil; view: GameView; readonly after: (seconds: number) => Promise<string> } {
  const veil = createVeil(document.body, read);
  const sign = document.body.lastElementChild?.firstElementChild as HTMLElement;
  const view = viewOf(sim, player);
  return {
    veil,
    view,
    async after(seconds: number): Promise<string> {
      for (let t = 0; t < seconds; t += 0.5) {
        veil.frame(true, 0.5, view, { rideFailed });
        await Promise.resolve();
        await Promise.resolve();
      }
      veil.frame(true, 0, view, { rideFailed });
      expect(document.body.querySelector('.voile-dit')?.textContent).toBe(sign.textContent);
      return sign.textContent.replaceAll('\u00a0', ' ');
    },
  };
}

it('à bord, au bout de huit secondes: le tram ne s’affiche pas, le voyage continue, où et quand', async () => {
  const sim = aboard();
  const { veil, view, after } = dark(sim, 0, () => Promise.resolve({ darkText }));
  expect(await after(7)).toBe(PREPARING);
  expect(await after(2)).toBe(RIDING);
  // Et c'est vrai: il descend là, à cette heure.
  until(sim, 10 * 60 + 51);
  expect(rideOf(sim.world.places[HAUTEFONTE], 0)).not.toBeNull();
  expect(await after(1)).toBe(RIDING);
  until(sim, 10 * 60 + 55);
  expect(rideOf(sim.world.places[HAUTEFONTE], 0)).toBeNull();
  // L'image revenue, le mot s'en va et le compte repart de zéro.
  veil.frame(false, 0.1, view);
  expect(await after(2)).toBe(PREPARING);
});

it('à bord, une reprise lente n’est pas une panne: vingt secondes de noir, et rien de faux (GC02)', async () => {
  const read = vi.fn(() => Promise.resolve({ darkText }));
  const { after } = dark(aboard(), 0, read, false);
  for (const seconds of [2, 7, 11]) expect(await after(seconds)).toBe(PREPARING);
  expect(read).not.toHaveBeenCalled();
});

it('à pied, un long noir reste celui d’un décor qui se prépare', async () => {
  const read = vi.fn(() => Promise.resolve({ darkText }));
  expect(await dark(aboard(), 1, read).after(20)).toBe(PREPARING);
  expect(read).not.toHaveBeenCalled();
});

it('le mot lui-même ne se lit pas: il se redemande toutes les cinq secondes, pas à chaque image', async () => {
  const read = vi
    .fn(() => Promise.resolve({ darkText }))
    .mockRejectedValueOnce(new Error('lot illisible'));
  const { after } = dark(aboard(), 0, read);
  expect(await after(11)).toBe(PREPARING);
  expect(read).toHaveBeenCalledTimes(1);
  expect(await after(4)).toBe(RIDING);
  expect(read).toHaveBeenCalledTimes(2);
});
