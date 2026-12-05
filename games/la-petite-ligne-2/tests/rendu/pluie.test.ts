// Temps de pluie (revue du 2026-12-05): sous la pluie, la lumière est couverte (ombres portées
// effacées, tons resserrés, plus froids et moins saturés), le sol est mouillé, et le temps passe
// de clair à pluie sans saut. Tout est donnée (`ambiances.json`) et réglage typé.
import { describe, expect, it } from 'vitest';
import {
  ambianceAt,
  gameAmbiances,
  WeatherFade,
  weatherLook,
  type Ambiance,
} from '../../src/rendu/encre/ambiances';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';

const book = gameAmbiances();
const at = (
  weather: string | null,
  minutes = 660,
  from?: string | null,
  share?: number,
): Ambiance =>
  ambianceAt(book, {
    sheet: 'aubrune-printemps',
    minutes,
    indoor: 0,
    weather,
    ...(from === undefined ? {} : { weatherFrom: from, weatherShare: share ?? 1 }),
  });
const luma = (c: readonly number[]): number =>
  (c[0] ?? 0) * 0.3 + (c[1] ?? 0) * 0.59 + (c[2] ?? 0) * 0.11;

describe('temps de pluie', () => {
  it('à 11 h, la pluie efface les ombres portées et resserre les tons sans assombrir le jeu', () => {
    const clear = at('clear');
    const rain = at('rain');
    // Pas de carte d'ombre du soleil: aucune ombre portée nette, une passe de moins.
    expect(clear.sunShadow).toBe(1);
    expect(rain.sunShadow).toBe(0);
    // Soleil atténué: le ton clair baisse, l'écart entre clair et ombre se resserre.
    expect(luma(rain.lit)).toBeLessThan(luma(clear.lit) - 0.05);
    expect(luma(rain.lit) - luma(rain.shade)).toBeLessThan(
      (luma(clear.lit) - luma(clear.shade)) * 0.6,
    );
    // Pas lugubre: le ton clair reste au-dessus de 0,8.
    expect(luma(rain.lit)).toBeGreaterThan(0.8);
    // Plus froid et moins saturé.
    expect(rain.lit[2] / rain.lit[0]).toBeGreaterThan(clear.lit[2] / clear.lit[0]);
    expect(rain.saturation).toBeLessThan(clear.saturation);
    // La teinte du livre n'est pas touchée (tableaux propres).
    expect(at('clear').lit).toEqual(clear.lit);
  });

  it('à 18 h, le soleil doré ne perce pas: lumière moins chaude, noirs et vignette allégés', () => {
    const clear = at('clear', 1080);
    const rain = at('rain', 1080);
    expect(rain.lit[2] / rain.lit[0]).toBeGreaterThan(clear.lit[2] / clear.lit[0] + 0.05);
    expect(rain.blackFill).toBeLessThan(clear.blackFill);
    expect(rain.vignette).toBeLessThan(clear.vignette);
  });

  it('orage plus sombre que pluie, neige et brouillard sans ombre nette non plus', () => {
    expect(luma(at('storm').lit)).toBeLessThan(luma(at('rain').lit));
    expect(at('snow').sunShadow).toBe(0);
    expect(at('overcast').sunShadow).toBeLessThan(0.5);
    expect(at('mist').sunShadow).toBeLessThan(0.5);
    // Pas de lucioles dans une nuit de pluie.
    expect(at('clear', 1320).particles).toBe('lucioles');
    expect(at('rain', 1320).particles).toBe('aucune');
  });

  it('dans une pièce à fenêtres, pas de nappe de soleil sous la pluie; un lieu clos ne change pas', () => {
    const room = (weather: string): Ambiance =>
      ambianceAt(book, {
        sheet: 'aubrune-printemps',
        minutes: 660,
        indoor: 1,
        weather,
        room: true,
      });
    expect(room('clear').sunShadow).toBe(1);
    expect(room('rain').sunShadow).toBe(0);
    expect(room('mist').mist).toBe(room('clear').mist);
    const closed = (weather: string): Ambiance =>
      ambianceAt(book, { sheet: 'aubrune-printemps', minutes: 660, indoor: 1, weather });
    expect(closed('rain').lit).toEqual(closed('clear').lit);
  });

  it('le sol mouillé fonce nettement', () => {
    const wet = weatherLook(book, 'aubrune-printemps', 'rain').surfaces.wet;
    expect(wet).toBeGreaterThanOrEqual(0.8);
    expect(1 - (1 - INK_SETTINGS.seasons.wetShade) * wet).toBeLessThan(0.8);
  });

  it('le passage de clair à pluie est continu: lumière, sol mouillé et pluie montent ensemble', () => {
    const fade = new WeatherFade({ seconds: 8, snapMinutes: 20 });
    fade.step('clear', 0, 660, false);
    let previous = at('clear').sunShadow;
    let wet = 0;
    let drops = 0;
    for (let i = 0; i < 20; i += 1) {
      fade.step('rain', 0.5, 660 + i * 0.01, false);
      const a = at(fade.to, 660, fade.from, fade.share);
      const look = weatherLook(book, 'aubrune-printemps', fade.to, fade.from, fade.share);
      // Aucun saut d'une image à l'autre (une demi-seconde: 1/16 du chemin).
      expect(Math.abs(a.sunShadow - previous)).toBeLessThan(0.1);
      expect(look.surfaces.wet).toBeGreaterThanOrEqual(wet);
      expect(look.precipitation?.count ?? 0).toBeGreaterThanOrEqual(drops);
      previous = a.sunShadow;
      wet = look.surfaces.wet;
      drops = look.precipitation?.count ?? 0;
    }
    expect(fade.share).toBe(1);
    expect(previous).toBe(0);
  });

  it('un saut du temps ou une vue imposée prend la météo d’un coup', () => {
    const fade = new WeatherFade({ seconds: 8, snapMinutes: 20 });
    fade.step('clear', 0, 600, false);
    fade.step('rain', 0.1, 600.1, true);
    expect(fade.share).toBe(1);
    fade.step('clear', 0.1, 700, false);
    expect(fade.share).toBe(1);
    expect(fade.from).toBe('clear');
    // Retour à la météo d'avant en plein fondu: on repart d'où l'on en était.
    fade.step('rain', 2, 700.1, false);
    const half = fade.share;
    fade.step('clear', 0, 700.2, false);
    expect(fade.share).toBeCloseTo(1 - half);
  });
});
