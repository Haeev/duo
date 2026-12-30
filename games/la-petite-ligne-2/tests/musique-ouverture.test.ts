// Le thème d'arrivée au début de la partie (IK02): la boucle attend les jingles, un temps borné.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkMusicTable } from '../src/audio/musique/contenu';
import { createMusicDirector, type MusicOptions } from '../src/audio/musique/regie';
import { loadMusicTable, parseMusicTable } from '../src/audio/musique/table';
import { lotPlaces } from '../src/donnees/lots';
import { gameContent, newSim } from './aides';
import { fakeAudio, fakeLoad, fakeRandom } from './aides-regie';

const content = gameContent();
const table = loadMusicTable();
const { arrivalHoldSeconds, openingWaitSeconds } = table.timing;

/** Une partie qui commence, des fichiers qui mettent `loadMs` à se décoder. */
function opening(loadMs: number): {
  audio: ReturnType<typeof fakeAudio>;
  warn: ReturnType<typeof vi.fn<(message: string) => void>>;
  director: ReturnType<typeof createMusicDirector>;
  play: (seconds: number) => Promise<void>;
} {
  const { world } = newSim(content);
  Object.assign(world.common, { place: 'aubrune', phase: 'day', weather: 'clear', day: 3 });
  world.minutes = 10 * 60;
  const audio = fakeAudio();
  const warn = vi.fn<(message: string) => void>();
  const director = createMusicDirector({
    host: audio.host,
    view: {
      content,
      localIndex: () => 0,
      world: () => world,
      onEvent: () => () => undefined,
    } as unknown as MusicOptions['view'],
    table,
    assetUrl: (file) => `/${file}`,
    random: fakeRandom,
    warn,
    load: () =>
      new Promise((resolve) =>
        setTimeout(() => {
          resolve(fakeLoad());
        }, loadMs),
      ),
    sessionNow: () => (1_798_000_000 + audio.now()) * 1000,
  });
  return {
    audio,
    warn,
    director,
    async play(seconds) {
      for (let t = 0; t < seconds; t += 0.5) {
        audio.advance(0.5);
        director.frame(0.5);
        await vi.advanceTimersByTimeAsync(500);
      }
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('début de partie', () => {
  it('la boucle attend les fichiers, puis le thème part une fois', async () => {
    vi.useFakeTimers();
    const { audio, director, play } = opening(openingWaitSeconds * 500);
    let open = false;
    void director.readyToOpen().then(() => (open = true));
    await vi.advanceTimersByTimeAsync(openingWaitSeconds * 400);
    expect(open).toBe(false);
    await vi.advanceTimersByTimeAsync(openingWaitSeconds * 200);
    expect(open).toBe(true);
    await play(arrivalHoldSeconds - 1);
    expect(audio.starts).toHaveLength(1);
    expect(director.state().track).toBeNull();
    await play(4);
    expect(director.state().track).toBe('bourg-matin');
    director.dispose();
  });

  it('au-delà du délai, on part sans thème, et la musique n’attend pas pour rien', async () => {
    vi.useFakeTimers();
    const { audio, director, play } = opening(openingWaitSeconds * 1000 + 400);
    let open = false;
    void director.readyToOpen().then(() => (open = true));
    await vi.advanceTimersByTimeAsync(openingWaitSeconds * 1000 + 1);
    expect(open).toBe(true);
    await play(0.5);
    expect(audio.starts).toHaveLength(0);
    await play(arrivalHoldSeconds - 1);
    // Ses deux tiges, sans le thème, arrivé trop tard.
    expect(director.state().track).toBe('bourg-matin');
    expect(audio.starts).toHaveLength(2);
    director.dispose();
  });

  it('une machine trop lente est seule sans thème, puis les deux jouent ensemble (IN05)', async () => {
    vi.useFakeTimers();
    const [fast, slow] = [opening(200), opening(openingWaitSeconds * 1000 + 400)];
    for (const { director } of [fast, slow]) void director.readyToOpen();
    await vi.advanceTimersByTimeAsync(openingWaitSeconds * 1000 + 1);
    // Le journal de la machine lente le dit, pas celui de l'autre.
    expect(fast.warn).not.toHaveBeenCalled();
    expect(slow.warn.mock.calls).toEqual([[expect.stringMatching(/thèmes pas prêts après 2 s/)]]);
    await Promise.all([fast.play(1), slow.play(1)]);
    expect([fast, slow].map(({ audio }) => audio.starts.length)).toEqual([1, 0]);
    await Promise.all([fast.play(8), slow.play(8)]);
    expect([fast, slow].map(({ director }) => director.state().track)).toEqual([
      'bourg-matin',
      'bourg-matin',
    ]);
    fast.director.dispose();
    slow.director.dispose();
  });

  it('main.ts attend cette ouverture avant de lancer la boucle', () => {
    const main = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
    const wait = main.indexOf('await Promise.all([music.readyToOpen(), sound.readyToOpen()])');
    expect(wait).toBeGreaterThan(0);
    expect(wait).toBeLessThan(main.indexOf('duo.loop.start('));
  });
});

describe('un rythme à durées fixes (II05)', () => {
  it('est refusé au contrôle: il battrait comme une horloge', () => {
    const copy = structuredClone(table);
    copy.pacings.rare = { playSeconds: [120, 120], quietSeconds: [60, 60] };
    expect(checkMusicTable(parseMusicTable(copy), content, lotPlaces).join()).toMatch(
      /pacings\.rare: durées fixes/,
    );
  });
});
