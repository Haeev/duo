// Le code de ville ne se lit qu'avec un lieu qui a des immeubles (relecture JU07), et un lot
// illisible n'empêche pas la partie de s'ouvrir.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapDef } from '../../src/donnees/schemas/lieu';

const shed = { rect: { x: 0, y: 0, w: 4, h: 4 }, door: null };
const village = { buildings: { grange: shed } } as unknown as MapDef;
const city = { buildings: { grange: shed, immeuble: { ...shed, form: {} } } } as unknown as MapDef;

beforeEach(() => {
  vi.resetModules();
  vi.restoreAllMocks();
});

describe('code de ville', () => {
  it('ne part pas pour un village, et fait attendre une ville', async () => {
    const read = vi.fn(() => ({ ATLAS_ROWS: 9 }));
    vi.doMock('../../src/rendu/lieu/facades-peintes', read);
    const { ATLAS_UNIFORM, cityCodeReady, loadCityCode } =
      await import('../../src/rendu/lieu/atlas-facades');
    expect(cityCodeReady(village)).toBe(true);
    expect(cityCodeReady(undefined)).toBe(true);
    expect(read).not.toHaveBeenCalled();
    expect(cityCodeReady(city)).toBe(false);
    await loadCityCode();
    expect(read).toHaveBeenCalledTimes(1);
    expect(cityCodeReady(city)).toBe(true);
    expect(ATLAS_UNIFORM.y).toBe(9);
  });

  it('illisible, il laisse le lieu s’ouvrir et le dit', async () => {
    vi.doMock('../../src/rendu/lieu/facades-peintes', () => {
      throw new Error('lot abîmé');
    });
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { cityCodeReady, loadCityCode } = await import('../../src/rendu/lieu/atlas-facades');
    expect(cityCodeReady(city)).toBe(false);
    await loadCityCode();
    expect(cityCodeReady(city)).toBe(true);
    expect(said).toHaveBeenCalledTimes(1);
  });
});
