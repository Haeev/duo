// Menu « Qualité graphique » (audit d'Aubrune, C69): seulement des niveaux qui changent l'image.
// Sur le PC, Moyenne rend exactement Haute: le menu ne la propose plus.
import { describe, expect, it } from 'vitest';
import { DEFAULT_UI_SETTINGS } from '../src/interface/carnet/lectures';
import { adjustSetting, settingsModel, type SettingsState } from '../src/interface/carnet/options';
import { DEFAULT_GRAPHICS_OPTIONS, type GraphicsPreset } from '../src/rendu/options';

const at = (preset: GraphicsPreset): SettingsState => ({
  ui: DEFAULT_UI_SETTINGS,
  gfx: { ...DEFAULT_GRAPHICS_OPTIONS, preset },
});

describe('menu de la qualité graphique', () => {
  it('tourne entre Auto, Haute et Basse, dans les deux sens', () => {
    for (const [dir, order] of [
      [1, ['high', 'low', 'auto']],
      [-1, ['low', 'high', 'auto']],
    ] as const) {
      let state = at('auto');
      const seen: string[] = [];
      for (let i = 0; i < 3; i++) {
        state = adjustSetting(state, 'graphics', dir);
        seen.push(state.gfx.preset);
      }
      expect(seen).toEqual(order);
    }
  });

  it('montre encore un ancien choix « Moyenne », et en sort au premier appui', () => {
    const row = settingsModel(at('medium')).find((r) => r.id === 'graphics');
    expect(row?.value).toBe('Moyenne');
    expect(adjustSetting(at('medium'), 'graphics', 1).gfx.preset).toBe('auto');
    expect(adjustSetting(at('medium'), 'graphics', -1).gfx.preset).toBe('low');
  });
});
