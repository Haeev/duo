// Réglages gardés d'une partie à l'autre par Duo (audit d'Aubrune, C26): `duo.storage`, et non le
// stockage de la page, que Duo efface à la fin de chaque partie.
import type { GameStorage } from '@duo/sdk';
import { describe, expect, it } from 'vitest';
import { loadMusicTable } from '../src/audio/musique/table';
import { loadTables } from '../src/audio/table';
import { RUN_HINT } from '../src/interface/astuce-course';
import { DEFAULT_UI_SETTINGS } from '../src/interface/carnet/lectures';
import { loadUiSettings, saveUiSettings, SETTINGS_MEMORY } from '../src/interface/carnet/memoire';
import { DECO_UI } from '../src/interface/deco/reglages';
import {
  graphicsStorageOn,
  MACHINE_SETTINGS,
  machineStorage,
} from '../src/plateforme/reglages-machine';
import {
  DEFAULT_GRAPHICS_OPTIONS,
  loadGraphicsOptions,
  saveGraphicsOptions,
} from '../src/rendu/options';

/** Un stockage en table: celui de Duo (`durable`), ou celui d'une page. */
function stored(entries: Record<string, string> = {}, durable = true): GameStorage {
  const table = new Map(Object.entries(entries));
  return {
    durable,
    getItem: (key) => table.get(key) ?? null,
    setItem: (key, value) => void table.set(key, value),
    removeItem: (key) => void table.delete(key),
  };
}

const refusing: GameStorage = {
  durable: true,
  getItem: () => {
    throw new Error('refusé');
  },
  setItem: () => {
    throw new RangeError('trop gros');
  },
  removeItem: () => undefined,
};

describe('réglages gardés par Duo', () => {
  it("retrouve la qualité graphique et le carnet à la partie d'après, page effacée", () => {
    const duo = stored();
    const evening = machineStorage(duo, stored());
    const low = { ...DEFAULT_GRAPHICS_OPTIONS, preset: 'low' as const };
    saveGraphicsOptions(graphicsStorageOn(evening), low);
    saveUiSettings(evening, { ...DEFAULT_UI_SETTINGS, scale: 'large' });

    const next = machineStorage(duo, stored());
    expect(loadGraphicsOptions(graphicsStorageOn(next))).toEqual(low);
    expect(loadUiSettings(next, DEFAULT_UI_SETTINGS).scale).toBe('large');
  });

  it('rend les options graphiques par défaut, absentes, abîmées ou refusées', () => {
    for (const storage of [
      stored(),
      stored({ [MACHINE_SETTINGS.graphicsKey]: '{pas du json' }),
      stored({ [MACHINE_SETTINGS.graphicsKey]: '{"preset":"ultra","custom":3}' }),
      refusing,
    ]) {
      const memory = graphicsStorageOn(machineStorage(storage, null));
      expect(loadGraphicsOptions(memory)).toEqual(DEFAULT_GRAPHICS_OPTIONS);
      expect(() => {
        saveGraphicsOptions(memory, DEFAULT_GRAPHICS_OPTIONS);
      }).not.toThrow();
    }
  });

  it('reprend une fois ce que la page gardait, sans recouvrir ce que Duo garde déjà', () => {
    const page = stored({
      [SETTINGS_MEMORY.storageKey]: '{"scale":"xlarge"}',
      [RUN_HINT.storageKey]: 'vu',
      'autre-chose': 'x',
    });
    const duo = stored({ [RUN_HINT.storageKey]: 'garde' });
    const machine = machineStorage(duo, page);
    expect(loadUiSettings(machine, DEFAULT_UI_SETTINGS).scale).toBe('xlarge');
    expect(duo.getItem(RUN_HINT.storageKey)).toBe('garde');
    expect(duo.getItem('autre-chose')).toBeNull();
    expect(page.getItem(SETTINGS_MEMORY.storageKey)).toBeNull();
  });

  it('laisse la page tranquille quand Duo ne garde rien, et survit à un stockage qui refuse', () => {
    const page = stored({ [SETTINGS_MEMORY.storageKey]: '{"scale":"large"}' });
    machineStorage(stored({}, false), page);
    expect(page.getItem(SETTINGS_MEMORY.storageKey)).not.toBeNull();
    expect(() => machineStorage(refusing, page)).not.toThrow();
    expect(page.getItem(SETTINGS_MEMORY.storageKey)).not.toBeNull();
    expect(() => machineStorage(stored(), refusing)).not.toThrow();
  });

  it('connaît chaque clé de réglages du jeu, sans doublon', () => {
    expect(new Set([MACHINE_SETTINGS.graphicsKey, ...MACHINE_SETTINGS.pageKeys]).size).toBe(
      MACHINE_SETTINGS.pageKeys.length + 1,
    );
    expect(MACHINE_SETTINGS.pageKeys).toEqual(
      expect.arrayContaining([
        SETTINGS_MEMORY.storageKey,
        RUN_HINT.storageKey,
        DECO_UI.welcomeKey,
        loadTables().tuning.storageKey,
        loadMusicTable().storageKey,
      ]),
    );
  });
});
