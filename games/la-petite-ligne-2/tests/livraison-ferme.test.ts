// L'écran de livraison ne se ferme pas sans un mot quand le guichet ferme (BA04, BE01).
import { beforeEach, describe, expect, it } from 'vitest';
import { createOrderScreen } from '../src/interface/commande/ecran';
import { dueKey } from '../src/simulation/commandes/lecture';
import type { Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { installDom } from './aides-dom';
import { contextOf, wait } from './aides-l3';
import { AUBRUNE, aubruneContent, both, quietAubrune } from './aides-scenes';

const content = aubruneContent();
let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});

/** Ce samedi-là, le joueur 0 à côté de Rosalie, l'écran de livraison ouvert. */
function delivering(day: number, minutes: number) {
  const sim = quietAubrune(content, 700, day, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
  both(sim, 'quai');
  wait(sim, 20);
  sim.world.minutes = minutes;
  wait(sim, 0.1);
  remember(contextOf(sim), dueKey(AUBRUNE), day, 'duo');
  beside(sim);
  const screen = createOrderScreen(
    page.body as unknown as HTMLElement,
    content,
    () => undefined,
    () => 'T',
    0,
  );
  screen.open(AUBRUNE, 0);
  return { sim, screen };
}

function beside(sim: Sim): void {
  const body = sim.world.places[AUBRUNE]?.villagers.rosalie?.body;
  if (body === undefined) throw new Error('rosalie');
  Object.assign(sim.world.players[0].body, { x: body.x + 1, y: body.y });
}

const shown = (selector: string): string => page.body.querySelector(selector)?.textContent ?? '';

describe('le guichet ferme pendant la livraison', () => {
  it.each([
    [6, 870, 876, /avant 14\sh\s36/],
    [13, 870, 880, /avant 14\sh\s40/],
  ])(
    'jour %d: l’heure est dite, puis la fermeture, puis l’écran se ferme',
    (day, at, end, hour) => {
      const { sim, screen } = delivering(day, at);
      screen.frame(sim.world, 0, 10);
      expect(shown('.lpl-order-due')).toMatch(hour);
      sim.world.minutes = end + 0.1;
      screen.frame(sim.world, 0, 1000);
      expect(screen.isOpen()).toBe(true);
      expect(shown('.lpl-order-flash')).toMatch(/ne prend plus la commande/);
      screen.frame(sim.world, 0, 4000);
      expect(screen.isOpen()).toBe(true);
      screen.frame(sim.world, 0, 4600);
      expect(screen.isOpen()).toBe(false);
      screen.dispose();
    },
  );

  it('le joueur s’éloigne: l’écran se ferme tout de suite', () => {
    const { sim, screen } = delivering(6, 800);
    screen.frame(sim.world, 0, 10);
    sim.world.players[0].body.x += 12;
    screen.frame(sim.world, 0, 1000);
    expect(screen.isOpen()).toBe(false);
    screen.dispose();
  });
});
