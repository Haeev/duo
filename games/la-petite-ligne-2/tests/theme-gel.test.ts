/**
 * Une image qui dure (ombres à préparer, disque lent) n'est pas une pause de Duo: l'autre machine, elle,
 * a continué, et a joué le thème d'arrivée à l'heure dite. L'annoncer de nouveau le ferait entendre
 * deux fois dans la pièce (JQ01, le défaut VQ01 par un autre chemin).
 */
import { describe, expect, it } from 'vitest';
import musique from '../src/audio/musique/donnees/musique.json';
import { loadMusicTable } from '../src/audio/musique/table';
import { HostTheme } from '../src/simulation/ambiance/theme';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { bindSessionClock } from '../src/simulation/noyau/heure-session';
import { gameContent, newSim } from './aides';
import { cutBench, type CutBench } from './aides-coupure';
import { ears, type Ears } from './aides-oreille';
import { machine } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const THEME = table.jingles['arrivee-aubrune']?.file ?? '';
const FRAME = 1 / SIM_HZ;
const SESSION_MS = 1_798_000_000_000;

interface Pair {
  readonly bench: CutBench;
  readonly ears: readonly [Ears, Ears];
  now(): number;
  told(): number | undefined;
  live(seconds: number): Promise<void>;
  /** La machine `who` ne rend plus la main pendant ce temps; l'autre continue. */
  freeze(who: 0 | 1, seconds: number): Promise<void>;
  /** Avance jusqu'à ce que l'heure du thème soit annoncée. */
  announced(): Promise<number>;
}

/** Une partie qui s'ouvre au quai de la gare d'essai, sur deux machines éclairées. */
async function pair(): Promise<Pair> {
  const sim = newSim(content);
  const { world } = sim;
  Object.assign(world.common, { place: 'essai-gare', phase: 'day', weather: 'clear', day: 3 });
  world.minutes = 10 * 60;
  const clock = { extra: 0, read: (): number => 0 };
  const now = (): number => SESSION_MS + clock.extra + clock.read();
  bindSessionClock(world, now);
  const bench = cutBench(sim);
  clock.read = () => bench.now();
  const paused = (): boolean => bench.paused();
  // Comme en jeu: l'image ne vient qu'une fois l'état du lieu reçu.
  const picture = { lit: false };
  const lit = (): boolean => picture.lit;
  const host = await ears(content, () => world, { local: 0, now, paused, lit });
  const guest = await ears(content, () => bench.guest().world(), { local: 1, now, paused, lit });
  const both = [host, guest] as const;
  const made: Pair = {
    bench,
    ears: both,
    now: () => now() / 1000,
    told: () => world.places[world.common.place]?.theme,
    async live(seconds) {
      for (let i = 0; i < Math.round(seconds * SIM_HZ); i++) {
        if (bench.paused()) clock.extra += 1000 / SIM_HZ;
        else bench.step();
        for (const ear of both) await ear.frame();
      }
    },
    async freeze(who, seconds) {
      for (let i = 0; i < Math.round(seconds * SIM_HZ); i++) {
        clock.extra += 1000 / SIM_HZ;
        await both[who === 0 ? 1 : 0].frame();
      }
      await both[who].frame(seconds);
    },
    async announced() {
      for (let i = 0; i < 5 * SIM_HZ && !((made.told() ?? 0) > 0); i++) await made.live(FRAME);
      return made.told() ?? 0;
    },
  };
  await made.live(4 * FRAME);
  picture.lit = true;
  return made;
}

const themes = (one: Pair): readonly number[] => one.ears.map((ear) => ear.heard(THEME).length);

describe('un gel d’image pendant l’attente du thème', () => {
  it.each([
    [0, 1.5, [1, 1]],
    [0, 2.8, [1, 1]],
    // Plus long que le thème: il est passé, l'autre l'a joué pour la pièce.
    [0, 9, [0, 1]],
    [1, 2.8, [1, 1]],
    [1, 9, [1, 0]],
  ] as const)(
    'machine %d gelée %d s: la même heure reste dite, aucun second thème',
    async (who, seconds, played) => {
      const one = await pair();
      const at = await one.announced();
      expect(at).toBeGreaterThan(one.now());
      await one.freeze(who, seconds);
      expect(themes(one)).toEqual(played);
      await one.live(FRAME);
      // Joué ou presque fini: plus jamais une autre heure.
      expect([at, undefined]).toContain(one.told());
      await one.live(12);
      expect(one.told()).toBeUndefined();
      expect(themes(one)).toEqual(played);
      for (const ear of one.ears) ear.dispose();
    },
    60_000,
  );

  it('une vraie pause au même moment: l’heure passée ne vaut plus, l’hôte en dit une autre', async () => {
    const one = await pair();
    const at = await one.announced();
    one.bench.pause();
    await one.live(4);
    expect(themes(one)).toEqual([0, 0]);
    one.bench.back();
    await one.live(FRAME);
    expect(one.told() === 0 || (one.told() ?? 0) > at).toBe(true);
    await one.live(4);
    expect(themes(one)).toEqual([1, 1]);
    for (const ear of one.ears) ear.dispose();
  }, 60_000);

  it('l’avance de l’annonce se règle dans `musique.json` (JP06)', () => {
    expect(musique.timing.themeNoticeSeconds).toBe(0.5);
    const lead = (themeNoticeSeconds: number): number => {
      const { world } = newSim(content);
      Object.assign(world.common, { place: 'essai-gare', phase: 'day' });
      const host = new HostTheme({ ...table, timing: { ...table.timing, themeNoticeSeconds } });
      const start = SESSION_MS / 1000;
      for (let t = start; t < start + 20; t += FRAME) {
        host.step(world, t);
        if (host.at !== null) return host.at - start;
      }
      return Infinity;
    };
    expect(lead(0.5)).toBeLessThanOrEqual(2);
    expect(lead(3)).toBeGreaterThanOrEqual(6);
  });
});

describe('la machine qui sort d’un gel', () => {
  /** Une régie seule, à qui l'hôte a dit l'heure `at` du thème; rend les départs après le gel. */
  async function woken(freeze: number): Promise<readonly { readonly offset: number }[]> {
    const { world } = newSim(content);
    Object.assign(world.common, { place: 'essai-gare', phase: 'day', weather: 'clear', day: 3 });
    world.minutes = 10 * 60;
    const start = SESSION_MS / 1000;
    const one = machine(content, world, 0, table, (elapsed) => start + elapsed);
    await one.director.ready();
    const place = world.places['essai-gare'];
    if (place === undefined) throw new Error('lieu');
    place.theme = start + 1;
    const frame = async (seconds: number): Promise<void> => {
      one.audio.advance(seconds);
      one.director.frame(seconds);
      await new Promise((resolve) => setImmediate(resolve));
    };
    for (let i = 0; i < 0.5 * SIM_HZ; i++) await frame(FRAME);
    expect(one.audio.starts).toEqual([]);
    await frame(freeze);
    const starts = [...one.audio.starts];
    one.director.dispose();
    return starts;
  }

  it('prend le thème en marche, là où l’autre en est', async () => {
    const [first, ...others] = await woken(2.5);
    expect(others).toEqual([]);
    expect(first?.offset).toBeCloseTo(2, 1);
  });

  it('à l’heure à une image près: depuis le début', async () => {
    const [first] = await woken(0.5 + FRAME);
    expect(first?.offset).toBe(0);
  });

  it('gelée plus longtemps que le thème: il est passé, elle ne le rejoue pas', async () => {
    const seconds = table.jingles['arrivee-aubrune']?.seconds ?? 0;
    const starts = await woken(seconds + 1);
    // Ce qui part alors est la musique du lieu, à sa place dans la boucle.
    expect(starts.filter(({ offset }) => offset === 0)).toEqual([]);
  });
});
