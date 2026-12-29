// Volume des effets et de la musique dans le stockage donné par `main.ts` (audit, C26).
import type { Audio } from '@duo/sdk';
import { describe, expect, it } from 'vitest';
import { createGameAudio, type GameAudioOptions } from '../src/audio/index';
import { createGameMusic } from '../src/audio/musique/index';
import { fakeAudio, fakeRandom } from './aides-regie';

const view = {
  content: { places: {} },
  localIndex: () => 0,
  world: () => null,
  aim: () => null,
  onEvent: () => () => undefined,
} as unknown as GameAudioOptions['view'];

describe('volume gardé par Duo', () => {
  it("se retrouve à la partie d'après, effets et musique", () => {
    const table = new Map<string, string>();
    const storage: GameAudioOptions['storage'] = {
      getItem: (key) => table.get(key) ?? null,
      setItem: (key, value) => void table.set(key, value),
    };
    const evening = (): {
      sound: ReturnType<typeof createGameAudio>;
      music: ReturnType<typeof createGameMusic>;
    } => {
      const audio = fakeAudio().host as unknown as Audio;
      return {
        sound: createGameAudio({ audio, view, random: fakeRandom, cameraYaw: () => 0, storage }),
        music: createGameMusic({ audio, view, random: fakeRandom, storage }),
      };
    };
    const first = evening();
    first.sound.setSettings({ master: 0.3 });
    first.music.setSettings({ music: 0.4 });
    const next = evening();
    expect(next.sound.settings().master).toBe(0.3);
    expect(next.music.settings().music).toBe(0.4);
    for (const { sound, music } of [first, next]) {
      music.dispose();
      sound.dispose();
    }
  });
});
