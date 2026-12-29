import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { loadContent } from '../src/donnees/charger';
import { DATA_FILES } from '../src/donnees/fichiers';
import { ambianceAt, daylightThrough, gameAmbiances } from '../src/rendu/encre/ambiances';
import { applyAmbiance, createInkUniforms, type WindowLight } from '../src/rendu/encre/matiere';
import { passageDaylight } from '../src/rendu/lieu/jour-des-passages';

const content = loadContent(DATA_FILES);
const book = gameAmbiances();
const at = (
  minutes: number,
  weather: string | null,
  room: boolean,
): ReturnType<typeof ambianceAt> =>
  ambianceAt(book, {
    sheet: null,
    minutes: room ? 0 : minutes,
    indoor: room ? 1 : 0,
    weather,
    room,
  });
const brightest = (minutes: number, weather: string | null): number =>
  Math.max(...daylightThrough(at(minutes, weather, false), at(minutes, weather, true)));

describe('la lumière du dehors par un passage ouvert (KW03)', () => {
  it('entre par la bouche du tunnel, sur sa largeur, vers le dedans', () => {
    const place = content.places.aubrune;
    if (place === undefined) throw new Error('aubrune absente');
    const [mouth, ...others] = passageDaylight(place, content.props, 'tunnel');
    expect(others).toEqual([]);
    expect(mouth).toMatchObject({ x: 220.5, z: 246, width: 4.6, nz: -1 });
    expect(mouth?.nx).toBeCloseTo(0);
    expect(mouth?.reach).toBeGreaterThanOrEqual(3);
    expect(mouth?.reach).toBeLessThanOrEqual(4);
  });

  it('ne vient que de la donnée du meuble, et d’un passage qui n’a pas de condition', () => {
    const place = content.places.aubrune;
    if (place === undefined) throw new Error('aubrune absente');
    const door = place.map.doors?.['tunnel-bouche'];
    const prop = content.props['bouche-de-tunnel'];
    if (door === undefined || prop === undefined) throw new Error('bouche absente');
    const { daylight, ...plain } = prop;
    expect(daylight).toBeDefined();
    expect(passageDaylight(place, { 'bouche-de-tunnel': plain }, 'tunnel')).toEqual([]);
    const locked = {
      ...place,
      map: {
        ...place.map,
        doors: {
          'tunnel-bouche': {
            ...door,
            opens: [{ type: 'remembered' as const, key: 'k', equals: true }],
          },
        },
      },
    };
    expect(passageDaylight(locked, content.props, 'tunnel')).toEqual([]);
  });

  it('suit l’heure et le temps: pleine le jour, bleue la nuit, presque rien par nuit d’orage', () => {
    const night = daylightThrough(at(1380, null, false), at(1380, null, true));
    expect(night[2]).toBeGreaterThan(night[0]);
    expect(brightest(600, null)).toBeGreaterThan(2 * brightest(1380, null));
    expect(brightest(1380, 'storm')).toBeLessThan(0.6 * brightest(1380, null));
    expect(Math.min(...night)).toBeGreaterThanOrEqual(0);
  });

  it('arrive au nuanceur sans allumer les fenêtres de la pièce', () => {
    const uniforms = createInkUniforms();
    const inside = at(600, null, true);
    const open: WindowLight = {
      x: 1,
      sill: 2.2,
      z: 2,
      width: 4,
      height: 2.2,
      nx: 0,
      nz: -1,
      reach: 3.5,
    };
    applyAmbiance(uniforms, inside, [], [open], [0.6, 0.5, 0.4]);
    expect(uniforms.uWinB.value[0]?.toArray()).toEqual([0, -1, -3.5, 1]);
    expect(uniforms.uWinColor.value.toArray()).toEqual([0.6, 0.5, 0.4, 1]);
    applyAmbiance(uniforms, inside, [], [open]);
    expect(uniforms.uWinColor.value.w).toBe(0);
    expect(uniforms.uSunDir.value).toBeInstanceOf(Vector3);
  });
});
