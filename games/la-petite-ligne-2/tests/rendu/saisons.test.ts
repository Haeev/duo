// Saisons et météo à l'écran (chantier 4.3): surfaces de saison et précipitations en données
// (`ambiances.json`), précipitations coupées par l'option basse, aucune lecture de texture dans
// le nuanceur des précipitations.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import ambiancesJson from '../../src/rendu/encre/ambiances.json';
import { gameAmbiances, resolveAmbiances, weatherLook } from '../../src/rendu/encre/ambiances';
import { createInkUniforms } from '../../src/rendu/encre/matiere';
import { createPrecipitations } from '../../src/rendu/encre/precipitations';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';
import { resolveProfile } from '../../src/rendu/options-graphiques';
import { DEFAULT_GRAPHICS_OPTIONS } from '../../src/rendu/options';

const places = fileURLToPath(new URL('../../donnees/lieux/', import.meta.url));

/** Identifiants d'ambiance de chaque saison des climats livrés. */
function climateSheets(): { place: string; season: string; sheet: string }[] {
  const out: { place: string; season: string; sheet: string }[] = [];
  for (const place of readdirSync(places)) {
    let raw: string;
    try {
      raw = readFileSync(`${places}${place}/climat.json`, 'utf8');
    } catch {
      continue;
    }
    const climate = JSON.parse(raw) as { seasons: Record<string, { ambience: string }> };
    for (const [season, entry] of Object.entries(climate.seasons))
      out.push({ place, season, sheet: entry.ambience });
  }
  return out;
}

describe('saisons à l’écran', () => {
  const book = gameAmbiances();

  it('chaque saison de chaque climat livré a sa fiche (plus de repli muet sur « defaut »)', () => {
    const all = climateSheets();
    expect(all.length).toBeGreaterThanOrEqual(12);
    for (const { sheet } of all) expect(book.sheets.has(sheet), sheet).toBe(true);
  });

  it('Aubrune: feuillage roux en automne, neige au sol en hiver, rien de tel au printemps', () => {
    const spring = weatherLook(book, 'aubrune-printemps', 'clear').surfaces;
    const autumn = weatherLook(book, 'aubrune-automne', 'clear').surfaces;
    const winter = weatherLook(book, 'aubrune-hiver', 'clear').surfaces;
    expect(spring.snow).toBe(0);
    expect(autumn.leaves.share).toBeGreaterThan(0.5);
    // Roux: le rouge l'emporte sur le vert dans les deux teintes du feuillage d'automne.
    for (const tint of autumn.leaves.tints) expect(tint[0]).toBeGreaterThan(tint[1]);
    expect(winter.snow).toBeGreaterThan(0);
    expect(winter.snow).toBeLessThan(1);
  });

  it('la météo relève la neige et le sol mouillé, et dit ce qui tombe', () => {
    const snowing = weatherLook(book, 'aubrune-hiver', 'snow');
    expect(snowing.surfaces.snow).toBeGreaterThan(
      weatherLook(book, 'aubrune-hiver', 'clear').surfaces.snow,
    );
    expect(snowing.precipitation?.def.shape).toBe('flake');
    const raining = weatherLook(book, 'aubrune-automne', 'rain');
    expect(raining.surfaces.wet).toBeGreaterThan(0);
    expect(raining.precipitation?.def.shape).toBe('streak');
    expect(weatherLook(book, 'aubrune-ete', 'clear').precipitation).toBeNull();
    // Le plus gros semis voulu tient dans le tampon d'instances.
    for (const weather of Object.keys(book.weather)) {
      const count = weatherLook(book, null, weather).precipitation?.count ?? 0;
      expect(count, weather).toBeLessThanOrEqual(INK_SETTINGS.precipitation.maxCount);
    }
  });

  it('gabarit: une saison, une précipitation et un temps factices s’ajoutent en données seules', () => {
    const raw = JSON.parse(JSON.stringify(ambiancesJson)) as {
      sheets: Record<string, unknown>;
      precipitations: Record<string, unknown>;
      weather: Record<string, unknown>;
    };
    raw.sheets['saison-factice'] = {
      extends: 'hiver',
      surfaces: { grass: { tint: '#ff0000', share: 1, gain: 1 } },
    };
    raw.precipitations['grele-factice'] = {
      shape: 'flake',
      count: 40,
      span: 20,
      height: 6,
      fall: 8,
      length: 0,
      width: 1,
      drift: 0,
      sway: 0,
      color: '#ffffff',
      opacity: 1,
    };
    raw.weather.grele = {
      surfaces: { snow: 0.5 },
      precipitation: { kind: 'grele-factice', share: 0.5 },
    };
    const extended = resolveAmbiances(raw);
    const look = weatherLook(extended, 'saison-factice', 'grele');
    expect(look.surfaces.grass.tint).toEqual([1, 0, 0]);
    // Le reste vient de la fiche mère (hiver), la neige du plancher du temps factice.
    expect(look.surfaces.leaves).toEqual(book.sheets.get('hiver')?.surfaces.leaves);
    expect(look.surfaces.snow).toBe(0.5);
    expect(look.precipitation?.count).toBe(20);
  });

  it('refuse une météo qui appelle une précipitation inconnue', () => {
    const raw = JSON.parse(JSON.stringify(ambiancesJson)) as { weather: Record<string, unknown> };
    raw.weather['brouillard-factice'] = { precipitation: { kind: 'inconnue', share: 1 } };
    expect(() => resolveAmbiances(raw)).toThrow(/inconnue/);
  });
});

describe('précipitations dessinées', () => {
  it('l’option basse les coupe, les autres les donnent entières', () => {
    const at = (preset: 'low' | 'medium' | 'high' | 'auto'): number =>
      resolveProfile({ ...DEFAULT_GRAPHICS_OPTIONS, preset }).precipitationShare;
    expect(at('low')).toBe(0);
    expect(at('medium')).toBe(1);
    expect(at('high')).toBe(1);
    expect(at('auto')).toBe(1);
  });

  it('un seul maillage instancié, borné, caché quand rien ne tombe, sans lecture par point', () => {
    const fall = createPrecipitations(createInkUniforms(), 100);
    const rain = gameAmbiances().precipitations.pluie;
    expect(rain).toBeDefined();
    if (rain === undefined) return;
    fall.update(rain, 500, 10, 20, 0);
    expect(fall.count()).toBe(100);
    expect(fall.mesh.visible).toBe(true);
    expect(fall.mesh.castShadow).toBe(false);
    fall.update(null, 500, 10, 20, 0);
    expect(fall.count()).toBe(0);
    expect(fall.mesh.visible).toBe(false);
    const material = fall.mesh.material as ShaderMaterial;
    // Une seule lecture par sommet (carte d'abri: où la particule touche un toit ou le sol),
    // aucune par point.
    expect(material.vertexShader.match(/texture/g)?.length).toBe(1);
    expect(material.fragmentShader).not.toMatch(/texture/);
    fall.dispose();
  });
});
