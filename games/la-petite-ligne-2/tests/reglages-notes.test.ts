// Ce que le carnet dit de ses réglages, et ce qu'un champ abîmé fait perdre (relecture du temps 2:
// ID01, ID03 à ID07).
import { describe, expect, it } from 'vitest';
import { loadSettings } from '../src/audio/reglages';
import { loadMusicSettings } from '../src/audio/musique/reglages';
import { loadMusicTable } from '../src/audio/musique/table';
import { loadTables } from '../src/audio/table';
import { DEFAULT_UI_SETTINGS } from '../src/interface/carnet/lectures';
import { loadUiSettings } from '../src/interface/carnet/memoire';
import {
  adjustSetting,
  knowsService,
  settingsModel,
  settingsAdvice,
  type SettingRowModel,
  type SettingsState,
} from '../src/interface/carnet/options';
import { DEFAULT_GRAPHICS_OPTIONS } from '../src/rendu/options';
import { serviceKey } from '../src/simulation/service/lecture';
import { SERVICE } from '../src/simulation/service/reglages';
import { gameContent, newSim } from './aides';

const state = (patch: Partial<SettingsState> = {}): SettingsState => ({
  ui: DEFAULT_UI_SETTINGS,
  gfx: DEFAULT_GRAPHICS_OPTIONS,
  ...patch,
});
function row(from: SettingsState, id: SettingRowModel['id']): SettingRowModel {
  const found = settingsModel(from).find((r) => r.id === id);
  if (found === undefined) throw new Error(id);
  return found;
}
const kept = (value: unknown): Pick<Storage, 'getItem' | 'setItem'> => ({
  getItem: () => JSON.stringify(value),
  setItem: () => undefined,
});

describe('ce que disent les réglages', () => {
  it('mouvement réduit: tout de suite pour les menus, à la prochaine partie pour le décor', () => {
    expect(row(state(), 'motion').note).toMatch(
      /menus.*vibration.*tout de suite.*prochaine partie/,
    );
  });

  it('chaque qualité dit ce qu’elle change', () => {
    const at = (preset: 'auto' | 'high' | 'low'): string | undefined =>
      row(state({ gfx: { ...DEFAULT_GRAPHICS_OPTIONS, preset } }), 'graphics').note;
    expect(at('low')).toMatch(/pluie.*neige.*fumée/);
    expect(at('high')).toMatch(/Retina.*comme Auto/);
    expect(at('auto')).toBeDefined();
  });

  it("imposé par Duo ou l'ordinateur, le mouvement réduit se lit « Oui », grisé, et dit pourquoi", () => {
    const imposed = state({ limits: { motionImposed: true, durable: true } });
    expect(row(imposed, 'motion')).toMatchObject({ value: 'Oui', ratio: 1, muted: true });
    expect(row(imposed, 'motion').note).toMatch(/Duo|ordinateur/);
    expect(row(imposed, 'shake').muted).toBe(true);
    // L'appui n'y peut rien: il ne change pas en cachette le choix du carnet.
    expect(adjustSetting(imposed, 'motion', 1)).toEqual(imposed);
    expect(row(state(), 'motion')).toMatchObject({ value: 'Non', ratio: 0 });
  });

  it('l’aide dit qu’elle joue aussi à table, une fois un service connu de la partie (GD03)', () => {
    const at = (assist: 'normal' | 'nudge' | 'big', served: boolean): string =>
      row(state({ ui: { ...DEFAULT_UI_SETTINGS, assist }, served }), 'assist').note ?? '';
    for (const assist of ['normal', 'nudge', 'big'] as const) {
      expect(at(assist, false)).not.toMatch(/client|table/u);
      expect(at(assist, false)).toMatch(/filet/u);
    }
    expect(at('normal', true)).toBe(at('normal', false));
    expect(at('nudge', true)).toMatch(/filet; .*clients patientent un quart.*pour vous deux\.$/u);
    expect(at('big', true)).toMatch(/filet; .*clients patientent moitié plus.*pour vous deux\.$/u);
    // Connu: un service mené à son terme, dans n'importe quel restaurant.
    const { world } = newSim(gameContent());
    const put = (service: string, key: string, v: number): void => {
      world.progress.memory = { [serviceKey(service, key)]: { v, by: 'duo', day: 1 } };
    };
    expect(knowsService(world)).toBe(false);
    for (const service of ['midi-pile', 'un-autre']) {
      put(service, SERVICE.memory.done, 1);
      expect(knowsService(world), service).toBe(true);
    }
    put('midi-pile', SERVICE.memory.done, 0);
    expect(knowsService(world)).toBe(false);
    put('midi-pile', SERVICE.memory.played, 3);
    expect(knowsService(world)).toBe(false);
  });

  it('un Duo qui ne garde rien se dit, avec quoi faire', () => {
    const old = state({ limits: { motionImposed: false, durable: false } });
    expect(settingsAdvice(old)).toMatch(/Mets Duo à jour/);
    expect(settingsAdvice(state({ limits: { motionImposed: false, durable: true } }))).toBeNull();
    expect(settingsAdvice(state())).toBeNull();
  });
});

describe('un champ abîmé ne fait pas perdre les autres', () => {
  it('carnet', () => {
    const back = loadUiSettings(
      kept({ volume: 9000, scale: 'large', reducedMotion: true, assist: 'big', nouveau: 1 }),
      DEFAULT_UI_SETTINGS,
    );
    expect(back).toEqual({
      ...DEFAULT_UI_SETTINGS,
      scale: 'large',
      reducedMotion: true,
      assist: 'big',
    });
  });

  it('volume des effets et de la musique', () => {
    const { tuning } = loadTables();
    // Un champ absent (ajouté depuis), un inconnu (retiré depuis), un abîmé: le volume reste.
    expect(loadSettings(tuning, kept({ master: 0.3, effects: 'fort', vieux: 1 }))).toEqual({
      ...tuning.defaults,
      master: 0.3,
      muted: false,
    });
    const table = loadMusicTable();
    expect(loadMusicSettings(table, kept({ music: 0.4, muted: 'non' }))).toEqual({
      music: 0.4,
      muted: false,
    });
    expect(loadMusicSettings(table, kept('rien')).music).toBe(table.defaults.music);
    expect(loadSettings(tuning, kept(null)).master).toBe(tuning.defaults.master);
  });
});
