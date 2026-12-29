// Curseur « Volume » du carnet: il règle le volume général du son du jeu (`src/main.ts`), et la
// musique doit le suivre comme les effets (audit d'Aubrune, C28).
import { describe, expect, it } from 'vitest';
import { createAudioEngine, type AudioEngineOptions } from '../src/audio/moteur';
import { createMusicDirector } from '../src/audio/musique/regie';
import { loadMusicTable } from '../src/audio/musique/table';
import { loadTables } from '../src/audio/table';
import { fakeAudio, fakeLoad, fakeRandom, type FakeAudio } from './aides-regie';

const view = {
  content: { places: {} },
  localIndex: () => 0,
  world: () => null,
  aim: () => null,
  onEvent: () => () => undefined,
} as unknown as AudioEngineOptions['view'];

const engineOn = (
  { host }: FakeAudio,
  storage: Storage | null = null,
): ReturnType<typeof createAudioEngine> =>
  createAudioEngine({
    host,
    view,
    tables: loadTables(),
    assetUrl: (file) => `/${file}`,
    random: fakeRandom,
    cameraYaw: () => 0,
    storage,
    load: fakeLoad,
  });

const directorOn = ({ host }: FakeAudio): ReturnType<typeof createMusicDirector> =>
  createMusicDirector({
    host,
    view,
    table: loadMusicTable(),
    assetUrl: (file) => `/${file}`,
    random: fakeRandom,
    sessionNow: () => 0,
    load: fakeLoad,
  });

/** Niveau de la musique à l'entrée du bus de la plateforme. */
const musicLevel = (audio: FakeAudio): number => {
  const [level, ...others] = audio.into('music');
  expect(others).toEqual([]);
  return level?.gain.value ?? Number.NaN;
};

const db = (gain: number): number => 20 * Math.log10(gain);

describe('volume du carnet et musique', () => {
  it('coupe la musique à 0 %, et la rend quand on remonte', () => {
    const audio = fakeAudio();
    const sound = engineOn(audio);
    directorOn(audio);
    const before = musicLevel(audio);
    expect(before).toBeGreaterThan(0);
    sound.setSettings({ master: 0 });
    expect(musicLevel(audio)).toBe(0);
    sound.setSettings({ master: loadTables().tuning.defaults.master });
    expect(musicLevel(audio)).toBeCloseTo(before);
  });

  it('baisse la musique dans la même proportion que les effets', () => {
    const audio = fakeAudio();
    const sound = engineOn(audio);
    directorOn(audio);
    sound.setSettings({ master: 0.8 });
    const music = musicLevel(audio);
    const effects = audio.into('effects').map((n) => n.gain.value);
    sound.setSettings({ master: 0.2 });
    expect(musicLevel(audio)).toBeCloseTo(music / 4);
    audio.into('effects').forEach((n, i) => {
      expect(n.gain.value).toBeCloseTo((effects[i] ?? 0) / 4);
    });
  });

  it('applique dès le départ le volume gardé, dans les deux ordres de création', () => {
    const kept = {
      getItem: () => JSON.stringify({ ...loadTables().tuning.defaults, master: 0, muted: false }),
      setItem: () => undefined,
    } as unknown as Storage;
    const soundFirst = fakeAudio();
    engineOn(soundFirst, kept);
    directorOn(soundFirst);
    expect(musicLevel(soundFirst)).toBe(0);
    const musicFirst = fakeAudio();
    directorOn(musicFirst);
    engineOn(musicFirst, kept);
    expect(musicLevel(musicFirst)).toBe(0);
  });

  it("garde au volume d'origine l'équilibre d'avant entre musique et effets", () => {
    const audio = fakeAudio();
    engineOn(audio);
    directorOn(audio);
    // Réglage livré jusqu'au 2026-12-28: 0,8 à -6 dB.
    expect(Math.abs(db(musicLevel(audio)) - (db(0.8) - 6))).toBeLessThan(0.1);
  });

  it("ne mêle pas deux sorties audio, et n'écoute plus une régie arrêtée", () => {
    const [a, b] = [fakeAudio(), fakeAudio()];
    const sound = engineOn(a);
    const stopped = directorOn(a);
    directorOn(b);
    const other = musicLevel(b);
    stopped.dispose();
    const last = musicLevel(a);
    sound.setSettings({ master: 0 });
    expect(musicLevel(b)).toBe(other);
    expect(musicLevel(a)).toBe(last);
  });
});
