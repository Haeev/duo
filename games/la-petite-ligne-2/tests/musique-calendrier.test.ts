// Calendrier commun des silences (relecture du temps 3: IE01, IE03, IE04): tiré de l'heure de
// session et de la graine de la partie, donc le même sur les deux machines.
import { createRandom } from '@duo/sdk';
import { describe, expect, it } from 'vitest';
import { Silences, silenceAt } from '../src/audio/musique/rythme';
import { loadMusicTable } from '../src/audio/musique/table';

const table = loadMusicTable();
const SESSION = 1_798_000_000; // une heure de session réelle (s): l'horloge du système
const BOX = [
  ['normal', 64],
  ['normal', 80],
  ['rare', 60],
  ['long', 80],
] as const;

/** Suit un air pendant `seconds`, par pas de `dt`: les silences et les plages de jeu entières. */
function follow(
  pacing: string,
  loop: number,
  seconds: number,
  dt: number,
  seed = 7,
): { quiet: number[]; play: number[]; backAt: number[] } {
  const rhythm = table.pacings[pacing];
  if (rhythm === undefined || rhythm === null) throw new Error(pacing);
  const silences = new Silences(seed, 0);
  const out = { quiet: [] as number[], play: [] as number[], backAt: [] as number[] };
  let state: boolean | null = null;
  let since = SESSION;
  let whole = false;
  for (let t = SESSION; t < SESSION + seconds; t += dt) {
    const quiet = silences.quiet(pacing, rhythm, t, t % loop);
    if (quiet === state) continue;
    if (state !== null && whole) (state ? out.quiet : out.play).push(t - since);
    if (state === true) out.backAt.push(t % loop);
    whole = state !== null;
    state = quiet;
    since = t;
  }
  return out;
}

describe('calendrier commun des silences', () => {
  it.each(BOX)(
    'rythme %s, boucle de %d s: silences et plages de jeu tiennent dans leurs bornes',
    (pacing, loop) => {
      const range = table.pacings[pacing];
      if (range === undefined || range === null) throw new Error(pacing);
      const { quiet, play } = follow(pacing, loop, 6 * 3600, 0.5);
      expect(quiet.length).toBeGreaterThan(30);
      const [low, high] = range.quietSeconds;
      expect(Math.min(...quiet)).toBeGreaterThanOrEqual(low - 0.5);
      expect(Math.max(...quiet)).toBeLessThanOrEqual(high + 0.5);
      const [least, most] = range.playSeconds;
      expect(Math.min(...play)).toBeGreaterThanOrEqual(least - 0.5);
      expect(Math.max(...play)).toBeLessThanOrEqual(most + 0.5);
    },
  );

  it("l'air revient à son début quand la plage le permet, jamais plus tard que sa borne", () => {
    const { quiet, backAt } = follow('normal', 64, 6 * 3600, 0.5);
    const late = quiet.filter((q) => q >= 99.5).length;
    const atStart = backAt.filter((p) => p < 1).length;
    expect(atStart).toBeGreaterThan(backAt.length / 2);
    expect(atStart + late).toBeGreaterThanOrEqual(backAt.length - 1);
  });

  it('deux machines, images irrégulières et mêmes heures: les mêmes silences', () => {
    const rhythm = table.pacings.normal;
    if (rhythm === undefined || rhythm === null) throw new Error('normal');
    const seedOf = (): number => createRandom(99).int(0, 2 ** 31);
    const [mac, pc] = [new Silences(seedOf(), 0), new Silences(seedOf(), 0)];
    const jitter = createRandom(5);
    let apart = 0;
    let quiet = 0;
    for (let t = SESSION; t < SESSION + 3600; t += 0.5) {
      // Le PC saccade: ses tics tombent à côté, jusqu'à une demi-seconde plus tard.
      const late = t + jitter.float(0, 0.5);
      const a = mac.quiet('normal', rhythm, t, t % 64);
      if (a) quiet += 1;
      if (a !== pc.quiet('normal', rhythm, late, late % 64)) apart += 1;
    }
    expect(quiet).toBeGreaterThan(1000);
    // Au plus un tic d'écart à chaque bord de silence.
    expect(apart).toBeLessThanOrEqual(30);
  });

  it('deux parties ont des silences différents, et le rythme sans silence ne se tait pas', () => {
    const one = follow('long', 80, 3 * 3600, 1, 1);
    const two = follow('long', 80, 3 * 3600, 1, 2);
    expect(one.play).not.toEqual(two.play);
    const silences = new Silences(3, 0);
    for (let t = 0; t < 1000; t++) expect(silences.quiet('steady', null, t, 0)).toBe(false);
  });

  it('une soirée s’ouvre sur une plage de jeu entière', () => {
    const rhythm = table.pacings.long;
    if (rhythm === undefined || rhythm === null) throw new Error('long');
    for (let seed = 0; seed < 50; seed++) {
      let first = 0;
      while (silenceAt(rhythm, seed, first, 'opening') === null) first += 1;
      expect(first).toBeGreaterThanOrEqual(rhythm.playSeconds[0] - 1);
      expect(first).toBeLessThanOrEqual(rhythm.playSeconds[1] + 1);
    }
  });

  it('un silence écarté (on arrive dans un lieu) ne revient pas, le suivant oui', () => {
    const rhythm = table.pacings.normal;
    if (rhythm === undefined || rhythm === null) throw new Error('normal');
    const silences = new Silences(7, 60);
    let t = SESSION;
    while (!silences.quiet('normal', rhythm, t, 30)) t += 1;
    silences.arrive();
    const start = t;
    while (!silences.quiet('normal', rhythm, t, 30)) t += 1;
    expect(t - start).toBeGreaterThan(rhythm.playSeconds[0]);
    // Arrivé juste avant un silence, on entend quand même la musique du lieu.
    while (silences.quiet('normal', rhythm, t, 64)) t += 1;
    let next = t;
    while (silenceAt(rhythm, 7, next) === null) next += 1;
    silences.arrive();
    expect(silences.quiet('normal', rhythm, next - 10, 30)).toBe(false);
    expect(silences.quiet('normal', rhythm, next + 1, 30)).toBe(false);
  });
});
