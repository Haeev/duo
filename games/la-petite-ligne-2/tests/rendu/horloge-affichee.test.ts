// L'heure affichée des rames, de la foule et de la scène du voyage (`rendu/horloge-affichee.ts`).
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import { SHOWN_CLOCK, ShownClock } from '../../src/rendu/horloge-affichee';
import { rideMoment } from '../../src/rendu/tramway/moment';
import { ramePoses, type RamePose } from '../../src/simulation/tramway/rames';
import { act, wait } from '../aides-l3';
import { HAUTEFONTE } from '../aides-hautefonte';
import { atDoor, inTown, tramContent, until } from '../aides-tram';

const RATE = 60 / 125;
const FRAME = 1 / 60;

/** Joue `seconds` à 60 images par seconde contre un état qui avance à 30 pas par seconde. */
function play(
  clock: ShownClock,
  from: number,
  seconds: number,
  speed: number,
  look: (shown: number, state: number, second: number) => void,
): number {
  let state = from;
  for (let i = 0; i < seconds * 60; i++) {
    if (i % 2 === 0) state += (RATE * speed) / 30;
    look(clock.advance(FRAME, state), state, i / 60);
  }
  return state;
}

describe('l’heure affichée', () => {
  it('avance à chaque image, même quand l’état n’a pas bougé', () => {
    const clock = new ShownClock(RATE, 1440);
    let last = clock.advance(FRAME, 600);
    const steps: number[] = [];
    play(clock, 600, 3, 1, (shown) => {
      steps.push(shown - last);
      last = shown;
    });
    const settled = steps.slice(60);
    expect(Math.min(...settled)).toBeGreaterThan(RATE * FRAME * 0.8);
    expect(Math.max(...settled)).toBeLessThan(RATE * FRAME * 1.2);
  });

  it('quand l’heure file, elle suit sans bond ni recul, à moins d’un dixième de minute', () => {
    const clock = new ShownClock(RATE, 1440);
    const state = play(clock, 600, 1, 1, () => undefined);
    let last = clock.advance(0, state);
    const most = RATE * 8 * FRAME * 2;
    const check =
      (settled: number) =>
      (shown: number, now: number, second: number): void => {
        expect(shown).toBeGreaterThanOrEqual(last);
        expect(shown - last).toBeLessThan(most);
        if (second > settled) expect(Math.abs(shown - now)).toBeLessThan(0.1);
        last = shown;
      };
    const after = play(clock, state, 4, 8, check(1));
    play(clock, after, 3, 1, check(2));
  });

  it('un saut de l’état (nuit, reprise) la recale d’un coup; minuit ne l’arrête pas', () => {
    const clock = new ShownClock(RATE, 1440);
    clock.advance(FRAME, 1439.99);
    const next = Array.from({ length: 10 }, () => clock.advance(FRAME, 0.01)).at(-1);
    expect(next).toBeLessThan(1);
    expect(clock.advance(FRAME, 0.01 + SHOWN_CLOCK.snapMinutes * 2)).toBeCloseTo(4.01, 5);
  });
});

describe('la scène du voyage', () => {
  let content: Content;
  beforeAll(async () => {
    content = await tramContent();
  }, 60_000);

  it('deux images sur un même pas de simulation donnent deux distances', () => {
    const sim = inTown(content, 605);
    atDoor(sim, 0);
    wait(sim, 0.1);
    act(sim, 0, { type: 'act' });
    until(sim, 616);
    const clock = new ShownClock(RATE, 1440);
    const pool: RamePose[] = [];
    const image = (): number => {
      const minutes = clock.advance(FRAME, sim.world.minutes);
      const count = ramePoses(content, HAUTEFONTE, minutes, pool);
      const layer = { minutes, current: () => pool.slice(0, count) };
      return rideMoment(content, sim.world, layer, 0)?.progress ?? Number.NaN;
    };
    for (let i = 0; i < 30; i++) {
      wait(sim, 1 / 30);
      const [first, second] = [image(), image()];
      if (i > 5) expect(second).toBeGreaterThan(first);
    }
  });
});
