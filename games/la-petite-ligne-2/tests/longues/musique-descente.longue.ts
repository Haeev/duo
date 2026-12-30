// La régie de l'invité à travers une longue pause, en entier: la version courte est dans
// `tests/musique-descente.test.ts`.
import { describe, expect, it } from 'vitest';
import { bindSessionClock } from '../../src/simulation/noyau/heure-session';
import { SIM_HZ } from '../../src/simulation/noyau/constantes';
import { gameContent, newSim } from '../aides';
import { cutBench } from '../aides-coupure';
import { listenTo } from '../aides-descente';

const content = gameContent();

describe('la régie de l’invité sur l’état vraiment reçu (IM08)', () => {
  it('se tait et reprend avec celle de l’hôte, pause comprise', async () => {
    const sim = newSim(content);
    Object.assign(sim.world.common, {
      place: 'essai-gare',
      phase: 'day',
      weather: 'clear',
      day: 3,
    });
    sim.world.minutes = 15 * 60;
    const clock = { read: (): number => 0 };
    const now = (): number => 1_798_000_000_000 + clock.read();
    bindSessionClock(sim.world, now);
    const bench = cutBench(sim);
    clock.read = () => bench.now();
    const [host, guest] = [
      await listenTo(() => sim.world, now),
      await listenTo(() => bench.guest().world(), now),
    ];
    let [silent, apart, longest] = [0, 0, 0];
    const live = async (seconds: number, steps: boolean): Promise<void> => {
      for (let i = 0; i < seconds * 2; i++) {
        if (steps) bench.run(SIM_HZ / 2);
        await host.frames(0.5);
        await guest.frames(0.5);
        const [a, b] = [host, guest].map(({ director }) => director.state().quiet);
        if (a === true) silent += 0.5;
        apart = a === b ? 0 : apart + 0.5;
        longest = Math.max(longest, apart);
      }
    };
    await live(330, true);
    bench.pause();
    // Pendant la pause, la session court et la musique aussi; l'état ne bouge plus.
    const paused = bench.now();
    let extra = 0;
    clock.read = () => paused + extra;
    for (let i = 0; i < 400; i++) {
      extra += 500;
      await live(0.5, false);
    }
    expect(silent).toBeGreaterThan(60);
    expect(longest).toBeLessThanOrEqual(0.5);
    // Reprise: le banc ajoute ses propres secondes, la session ne recule pas.
    bench.back();
    const resumed = bench.now();
    clock.read = () => paused + extra + (bench.now() - resumed);
    await live(200, true);
    expect(longest).toBeLessThanOrEqual(0.5);
    host.director.dispose();
    guest.director.dispose();
  }, 60_000);
});
