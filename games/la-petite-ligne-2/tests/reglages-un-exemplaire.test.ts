// Un seul exemplaire de chaque réglage gardé, et seulement ce que le joueur a changé (relecture du
// temps 3: IF03, IF04, IF07).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createAudioEngine, type AudioEngineOptions } from '../src/audio/moteur';
import { loadSettings } from '../src/audio/reglages';
import { loadTables } from '../src/audio/table';
import { DEFAULT_UI_SETTINGS } from '../src/interface/carnet/lectures';
import { loadUiSettings, saveUiSettings, SETTINGS_MEMORY } from '../src/interface/carnet/memoire';
import { fakeAudio, fakeLoad, fakeRandom } from './aides-regie';

function stored(): Pick<Storage, 'getItem' | 'setItem'> & { readonly table: Map<string, string> } {
  const table = new Map<string, string>();
  return {
    table,
    getItem: (key) => table.get(key) ?? null,
    setItem: (key, value) => void table.set(key, value),
  };
}

describe('réglages gardés', () => {
  it("le volume choisi ne fige pas les niveaux d'origine des autres sons (IF03)", () => {
    const storage = stored();
    const tables = loadTables();
    const engine = createAudioEngine({
      host: fakeAudio().host,
      view: {
        content: { places: {} },
        onEvent: () => () => undefined,
      } as unknown as AudioEngineOptions['view'],
      tables,
      assetUrl: (file) => `/${file}`,
      random: fakeRandom,
      cameraYaw: () => 0,
      storage,
      load: fakeLoad,
    });
    engine.setSettings({ master: 0.3 });
    engine.dispose();
    // Une version suivante du jeu rééquilibre ses sons: le joueur en profite, à son volume.
    const later = {
      ...tables.tuning,
      defaults: { ...tables.tuning.defaults, babble: 0.5, ambience: 0.6 },
    };
    expect(loadSettings(later, storage)).toMatchObject({ master: 0.3, babble: 0.5, ambience: 0.6 });
  });

  it('un volume remis à son origine reste celui-là', () => {
    const storage = stored();
    const { tuning } = loadTables();
    storage.setItem(tuning.storageKey, JSON.stringify({ master: tuning.defaults.master }));
    expect(
      loadSettings({ ...tuning, defaults: { ...tuning.defaults, master: 0.1 } }, storage).master,
    ).toBe(tuning.defaults.master);
  });

  it('le volume ne se garde pas en double dans les réglages du carnet (IF07)', () => {
    const storage = stored();
    saveUiSettings(storage, { ...DEFAULT_UI_SETTINGS, volume: 30, scale: 'large' });
    const text = storage.table.get(SETTINGS_MEMORY.storageKey) ?? '';
    expect(text).not.toMatch(/volume/);
    expect(loadUiSettings(storage, DEFAULT_UI_SETTINGS)).toEqual({
      ...DEFAULT_UI_SETTINGS,
      scale: 'large',
    });
  });
});

describe('le vrai jeu donne son stockage (IF04)', () => {
  // `main.ts` ne se lance pas dans Node: on lit ses trois appels. Un `null`, un oubli ou le stockage
  // de la page y feraient perdre des réglages à chaque partie, sans que rien d'autre ne rougisse.
  const MAIN = readFileSync(join(import.meta.dirname, '../src/main.ts'), 'utf8');

  it('ce stockage est celui de Duo', () => {
    expect(MAIN).toMatch(/const storage = machineStorage\(\s*duo\.storage,/);
    expect(MAIN.match(/\bstorage\b\s*=/g)).toHaveLength(1);
  });

  it.each(['createGameAudio', 'createGameMusic', 'createInterface'])('%s le reçoit', (call) => {
    const at = MAIN.indexOf(`${call}({`);
    expect(at).toBeGreaterThan(0);
    const first = MAIN.slice(at + call.length + 2).trimStart();
    expect(first.startsWith('storage,') || /^[^{}]*\n\s*storage,\n/.test(first)).toBe(true);
  });
});
