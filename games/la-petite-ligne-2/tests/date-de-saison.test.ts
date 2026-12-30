// La date de saison en haut de l'écran, le numéro du jour au carnet (question 76, 30 décembre 2026).
import { afterEach, expect, it, vi } from 'vitest';
import { createNotebook } from '../src/interface/carnet';
import { azertyLabel } from '../src/interface/index';
import { seasonDate } from '../src/interface/modeles';
import { TEXTS } from '../src/interface/textes';
import { SEASONS } from '../src/donnees/schemas/temps';
import { newSim } from './aides';
import { installDom } from './aides-dom';
import { kitchenContent, machine } from './aides-ecrans-tardifs';
import { screenLot } from '../src/interface/ecrans-tardifs';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('chaque saison a son 1er, avec la bonne élision, et l’an neuf repart au printemps', () => {
  const { seasonDays } = kitchenContent.settings.clock;
  expect(seasonDays).toBe(14);
  const dates = [1, 2, 14, 15, 28, 29, 42, 43, 56, 57, 111].map((d) =>
    seasonDate(kitchenContent, d),
  );
  expect(dates).toEqual([
    '1er du printemps',
    '2 du printemps',
    '14 du printemps',
    '1er de l’été',
    '14 de l’été',
    '1er de l’automne',
    '14 de l’automne',
    '1er de l’hiver',
    '14 de l’hiver',
    '1er du printemps',
    '13 de l’hiver',
  ]);
  expect(Object.keys(TEXTS.clock.seasons)).toEqual([...SEASONS]);
});

it('l’horloge montre et dit la date de saison, et la change à l’aube', () => {
  installDom();
  const sim = newSim(kitchenContent);
  const m = machine(sim, 0, screenLot);
  const clock = () => m.root.querySelector('.hud-clock');
  const shown = (): string => clock()?.querySelector('.hud-clock__day')?.textContent ?? '';
  for (const [day, date] of [
    [14, '14 du printemps'],
    [15, '1er de l’été'],
    [111, '13 de l’hiver'],
  ] as const) {
    sim.world.common.day = day;
    m.frames(2);
    expect(shown()).toBe(date);
    expect(clock()?.getAttribute('aria-label')).toMatch(new RegExp(`^${date}, `, 'u'));
    expect(clock()?.textContent).not.toContain('Jour');
  }
});

it('le carnet garde le numéro du jour, à l’œil et à l’oreille', () => {
  const page = installDom();
  const { world } = newSim(kitchenContent);
  world.common.day = 111;
  const book = createNotebook(
    page.body as unknown as HTMLElement,
    kitchenContent,
    () => undefined,
    azertyLabel,
    0,
  );
  book.frame(world, 0);
  book.open(0, 'bag');
  book.frame(world, 0);
  expect(page.body.querySelector('.who__jour')?.textContent).toBe('Jour 111');
  expect(page.body.querySelector('.carnet-dit')?.textContent).toContain('Jour 111, 13 de l’hiver.');
  book.dispose();
});
