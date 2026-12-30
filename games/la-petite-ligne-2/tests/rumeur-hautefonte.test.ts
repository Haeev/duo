/**
 * Hautefonte a son fond à elle: une rumeur de ville, plus basse la nuit, à la place des oiseaux et des
 * grillons d'Aubrune. Elle se charge avec la ville et s'en va avec elle: rien de plus au lancement.
 */
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { layerGains, layersHere } from '../src/audio/ambiance';
import { dbToGain } from '../src/audio/espace';
import { createAudioEngine, type AudioEngineOptions } from '../src/audio/moteur';
import { loadTables } from '../src/audio/table';
import type { Content } from '../src/donnees/charger';
import { openHautefonte } from './aides-hautefonte';
import { fakeAudio, fakeRandom } from './aides-regie';

const tables = loadTables();
let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 60_000);
const { ambience } = tables;
const RUMOUR = 'effets/rue-rumeur.ogg';
const NOON = 12 * 60;

/** Niveau demandé de chaque fichier d'ambiance, à cette minute, dans ce lieu. */
function levels(place: string, minutes: number): Readonly<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const [id, gain] of Object.entries(
    layersHere(ambience, place, layerGains(ambience, minutes, false)),
  )) {
    const layer = ambience.layers[id];
    if (layer !== undefined && gain > 1e-9)
      out[layer.file] = (out[layer.file] ?? 0) + gain * dbToGain(layer.volumeDb);
  }
  return out;
}

describe('le fond d’Hautefonte', () => {
  it('ni oiseaux ni grillons, à aucune minute; la rumeur ne s’arrête jamais, plus basse la nuit', () => {
    for (let minutes = 0; minutes < 1440; minutes++) {
      const heard = levels('hautefonte', minutes);
      expect(Object.keys(heard)).toEqual([RUMOUR]);
      expect(heard[RUMOUR]).toBeGreaterThanOrEqual(dbToGain(-28.01));
      // Le croisement du jour et de la nuit ne gonfle pas: 1,5 dB au plus au-dessus du jour.
      expect(heard[RUMOUR]).toBeLessThanOrEqual(dbToGain(-20.5));
    }
    expect(levels('hautefonte', NOON)[RUMOUR]).toBeCloseTo(dbToGain(-22), 6);
    expect(levels('hautefonte', 0)[RUMOUR]).toBeCloseTo(dbToGain(-28), 6);
  });

  it('aucun autre lieu ne l’entend', () => {
    for (const place of Object.keys(ambience.places))
      if (place !== 'hautefonte') expect(Object.keys(levels(place, NOON))).not.toContain(RUMOUR);
  });

  it('un fichier, sous le poids accordé (0,19 Mo)', () => {
    const file = fileURLToPath(new URL(`../assets/commun/son/${RUMOUR}`, import.meta.url));
    expect(statSync(file).size).toBeLessThanOrEqual(0.19 * 1024 * 1024);
  });

  it('demandée à la ville, pas au lancement; elle s’éteint et se rend au départ, puis revient', async () => {
    const state: { place: string; travel: { to: string } | null } = {
      place: 'aubrune',
      travel: null,
    };
    const audio = fakeAudio();
    const context = audio.host.context as unknown as Record<string, () => Record<string, unknown>>;
    const make = context.createBufferSource;
    if (make === undefined) throw new Error('contexte factice');
    const played: { file: string; stopped: number | null }[] = [];
    context.createBufferSource = () => {
      const node = make();
      let mine: (typeof played)[number] | null = null;
      node.start = () => {
        mine = { file: (node.buffer as { file: string }).file, stopped: null };
        played.push(mine);
      };
      node.stop = (at = audio.now()) => {
        if (mine !== null) mine.stopped = at;
      };
      return node;
    };
    const asked: string[] = [];
    const engine = createAudioEngine({
      host: audio.host,
      view: {
        content,
        localIndex: () => 0,
        world: () => ({
          minutes: NOON,
          common: { ...state, phase: state.travel === null ? 'night' : 'travel' },
          progress: { memory: {} },
          places: {},
          players: [{ body: { x: 0, y: 0 } }, { body: { x: 0, y: 0 } }],
        }),
        aim: () => null,
        onEvent: () => () => undefined,
      } as unknown as AudioEngineOptions['view'],
      tables,
      assetUrl: (file) => file,
      random: fakeRandom,
      cameraYaw: () => 0,
      now: () => audio.now() * 1000,
      load: (file) => {
        asked.push(file);
        return Promise.resolve({ file, duration: 32 } as unknown as AudioBuffer);
      },
    });
    const live = async (seconds: number): Promise<void> => {
      for (let t = 0; t < seconds; t += 0.25) {
        audio.advance(0.25);
        engine.frame(0.25);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    };
    const rumours = (): typeof played => played.filter(({ file }) => file === RUMOUR);
    await engine.ready();
    await live(2);
    expect(asked).not.toContain(RUMOUR);
    const alone = engine.stats().loaded;

    state.travel = { to: 'hautefonte' };
    await live(1);
    expect(asked.filter((file) => file === RUMOUR)).toHaveLength(1);
    Object.assign(state, { place: 'hautefonte', travel: null });
    await live(2);
    // Deux couches, le jour et la nuit, sur le même fichier.
    expect(rumours()).toHaveLength(2);

    state.place = 'aubrune';
    const left = audio.now();
    await live(1);
    expect(engine.stats().loaded).toBe(alone);
    for (const { stopped } of rumours()) {
      expect(stopped).not.toBeNull();
      // Pas coupée net: le temps du fondu.
      expect((stopped ?? 0) - left).toBeGreaterThanOrEqual(ambience.fadeSeconds);
    }
    await live(8);
    state.place = 'hautefonte';
    await live(2);
    expect(rumours()).toHaveLength(4);
    engine.dispose();
  }, 60_000);
});
