// L'écran de livraison ne se ferme pas sans un mot quand le guichet ferme (BA04, BE01).
import { beforeEach, describe, expect, it } from 'vitest';
import { createOrderScreen } from '../src/interface/commande/ecran';
import { askedKey, deliveredKey, dueKey, mailKey } from '../src/simulation/commandes/lecture';
import { ORDERS } from '../src/simulation/commandes/reglages';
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

  /** L'écran un instant après la fermeture (14 h 40, un jour de fête: la commande suivante est tirée). */
  function closing(day: number, end: number, before?: (sim: Sim) => void) {
    const { sim, screen } = delivering(day, end - 6);
    before?.(sim);
    screen.frame(sim.world, 0, 10);
    sim.world.minutes = end + 0.1;
    wait(sim, 1.2);
    screen.frame(sim.world, 0, 1000);
    return { sim, screen };
  }
  const ask = (sim: Sim, line: string, asked: number, delivered: number): void => {
    remember(contextOf(sim), askedKey(AUBRUNE, line), asked, 'duo');
    remember(contextOf(sim), deliveredKey(AUBRUNE, line), delivered, 'duo');
  };

  it.each([
    [6, 876],
    [13, 880],
  ])(
    'jour %d: l’en-tête dit que c’est fini, rien ne propose de livrer (BL01, BK03)',
    (day, end) => {
      const { sim, screen } = closing(day, end, (s) => {
        ask(s, 'radis', 4, 1);
      });
      expect(shown('.lpl-order-due')).toBe('Livraison finie pour aujourd’hui');
      expect(shown('.lpl-order-row__asked')).toMatch(/1 sur 4/);
      expect(page.body.querySelector('.lpl-order-row__state--go')).toBeNull();
      expect(shown('.lpl-order-keys')).not.toMatch(/livrer/i);
      expect(shown('.lpl-order-flash')).toMatch(/Le reste attendra/);
      // Une touche, et le refus de l'hôte en retard, n'effacent pas l'explication (BK04).
      for (const key of ['KeyT', 'Space', 'ArrowDown']) screen.key(key, 1100);
      screen.onEvent({ type: 'refused', player: 0, reason: 'order-closed', target: null }, 0, 1200);
      screen.frame(sim.world, 0, 1300);
      expect(shown('.lpl-order-flash')).toMatch(/Le reste attendra/);
      screen.dispose();
    },
  );

  it('tout est livré: rien « n’attendra » (BL02)', () => {
    const { screen } = closing(6, 876, (s) => {
      ask(s, 'radis', 4, 4);
    });
    expect(shown('.lpl-order-flash')).toMatch(/Tout est livré/);
    expect(shown('.lpl-order-flash')).not.toMatch(/attendra/);
    screen.dispose();
  });

  it('une lettre ouverte se lit jusqu’au bout, puis l’écran s’explique et se ferme (BK05)', () => {
    const letter = 'compagnie-la-halte-rouvre';
    const { sim, screen } = delivering(6, 870);
    remember(contextOf(sim), mailKey(AUBRUNE, letter), ORDERS.mailTaken, 'duo');
    screen.frame(sim.world, 0, 10);
    screen.onEvent({ type: 'mail_taken', player: 0, place: AUBRUNE, letters: [letter] }, 0, 20);
    sim.world.minutes = 876.1;
    screen.frame(sim.world, 0, 1000);
    screen.frame(sim.world, 0, 60_000);
    expect(screen.isOpen()).toBe(true);
    expect(page.body.querySelector('.lpl-order-letter')).not.toBeNull();
    screen.key('Backspace', 60_100);
    screen.frame(sim.world, 0, 60_200);
    expect(screen.isOpen()).toBe(true);
    expect(page.body.querySelector('.lpl-order-letter')).toBeNull();
    expect(shown('.lpl-order-flash')).toMatch(/ne prend plus la commande/);
    screen.frame(sim.world, 0, 64_000);
    expect(screen.isOpen()).toBe(false);
    screen.dispose();
  });

  it('le samedi ordinaire, l’en-tête dit aussi le départ de 14 h 40 (BL05)', () => {
    const { sim, screen } = delivering(6, 800);
    screen.frame(sim.world, 0, 10);
    expect(shown('.lpl-order-due')).toMatch(/avant 14\sh\s36.*le train part à 14\sh\s40/);
    screen.dispose();
  });
});
