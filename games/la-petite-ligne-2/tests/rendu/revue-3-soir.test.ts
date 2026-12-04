// Intérieurs le soir, revue visuelle n° 3 d'Aubrune (2026-12-04, point 4 et défaut L5): une
// flaque chaude lisible sous chaque lampe allumée, 21 h franchement plus sombre que 18 h hors des
// flaques, aucune nappe de fenêtre après le coucher. Logique pure: la formule du nuanceur
// (`softPoolShare`) et les ambiances du jeu, sans WebGL.
import { describe, expect, it } from 'vitest';
import { ambianceAt, gameAmbiances, moonlitRoom } from '../../src/rendu/encre/ambiances';
import { placeLights } from '../../src/rendu/encre/lumieres';
import { softPoolShare } from '../../src/rendu/encre/matiere';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';
import type { SceneVolume } from '../../src/rendu/lieu/description';
import { roomPlan } from '../../src/rendu/lieu/pieces';
import { roomMoonShare } from '../../src/rendu/lumiere';
import { RENDER_SETTINGS } from '../../src/rendu/reglages';

const book = gameAmbiances();
const roomAt = (hour: number, minute = 0): ReturnType<typeof ambianceAt> =>
  ambianceAt(book, {
    sheet: null,
    minutes: hour * 60 + minute,
    indoor: 1,
    weather: null,
    room: true,
  });
const luminance = (c: readonly number[]): number =>
  0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
const lstar = (y: number): number => 116 * Math.cbrt(Math.max(y, 0)) - 16;

// Pièce factice de 10 x 7 m, une porte au sud: ses appliques sont celles du style de base.
const plan = roomPlan({ id: 'factice', at: { x: 20, y: 300 }, width: 10, height: 7 }, [
  { kind: 'wall', x: 25, y: 307, halfWidth: 0.5 },
]);

/** Part des flaques des appliques au sol en (x, z), mêlées en écran comme dans le nuanceur. */
function poolAt(x: number, z: number): number {
  let share = 0;
  for (const lamp of plan.lamps) {
    const disc = Math.sqrt(Math.max(lamp.radius ** 2 - lamp.y ** 2, 1e-4));
    const amount = softPoolShare(Math.hypot(lamp.x - x, lamp.z - z) / disc);
    share = share + amount - share * amount;
  }
  return share;
}

describe('flaques sous les lampes des pièces', () => {
  it('une applique allumée pose au sol une flaque nette, la pièce entre deux reste au ton du soir', () => {
    expect(plan.lamps.length).toBeGreaterThan(1);
    const night = roomAt(21);
    const floor = (pool: number): number =>
      lstar(luminance(night.shade) + luminance(night.lampColor) * night.lamps * pool);
    const lamp = plan.lamps[0];
    if (lamp === undefined) throw new Error('pièce sans applique');
    // Au pied de l'applique (30 cm dans la pièce): cœur plein.
    const toward = { x: 25 - lamp.x, z: 303.5 - lamp.z };
    const step = 0.3 / Math.hypot(toward.x, toward.z);
    const foot = poolAt(lamp.x + toward.x * step, lamp.z + toward.z * step);
    expect(foot).toBeGreaterThan(0.95);
    // Au milieu de la pièce, loin de toute applique: rien.
    const middle = poolAt(25, 303.5);
    expect(middle).toBeLessThan(0.05);
    // Écart de clarté lisible sans plisser les yeux: plus de 15 points de L*.
    expect(floor(foot) - floor(middle)).toBeGreaterThan(15);
    // Bord net: la flaque tombe de plein à moins d'un tiers en moins d'un mètre.
    const disc = Math.sqrt(lamp.radius ** 2 - lamp.y ** 2);
    const inner = softPoolShare(INK_SETTINGS.roomPool.core[0]);
    const outer = softPoolShare(INK_SETTINGS.roomPool.core[0] + 1 / disc);
    expect(inner).toBeCloseTo(1, 5);
    expect(outer).toBeLessThan(0.35);
  });

  it('le foyer d’un modèle à braise (four de la forge) éclaire devant sa gueule', () => {
    const four: SceneVolume = {
      id: 'forge-foyer-essai',
      model: 'four',
      x: 10.5,
      y: 20.5,
      w: 1,
      h: 1,
      rotation: 0,
      base: 0,
      height: 1.95,
      shape: 'box',
      occludes: true,
      aimable: true,
    };
    const { lamps } = placeLights([four], null);
    expect(lamps).toHaveLength(1);
    const [lamp] = lamps;
    if (lamp === undefined) throw new Error('four sans lampe');
    // Façade au sud (rotation 0): la flaque est devant, au ras du feu, et ne porte pas le verre.
    expect(lamp.z).toBeGreaterThan(four.y + 0.3);
    expect(lamp.y).toBeLessThanOrEqual(INK_SETTINGS.emberLamp.maxHeight);
    expect(lamp.glass).toBeUndefined();
  });
});

describe('18 h et 21 h', () => {
  it('hors des flaques, 21 h est franchement plus sombre que 18 h, sans devenir illisible', () => {
    const dusk = lstar(luminance(roomAt(18).shade));
    const night = lstar(luminance(roomAt(21).shade));
    expect(dusk - night).toBeGreaterThan(12);
    // On voit toujours où marcher: le fond de la nuit garde plus de 45 de L*.
    expect(night).toBeGreaterThan(45);
  });
});

describe('fenêtres après le coucher (L5)', () => {
  it('la lune n’entre plus: aucune nappe de fenêtre à 20 h 30 ni à 21 h, le soleil à 18 h', () => {
    const keys = RENDER_SETTINGS.lightKeys;
    expect(roomMoonShare(18 * 60, keys)).toBe(0);
    expect(INK_SETTINGS.roomSun.moonShare).toBeLessThanOrEqual(0.5);
    for (const [hour, minute] of [
      [20, 30],
      [21, 0],
      [23, 0],
    ] as const) {
      const ambiance = roomAt(hour, minute);
      const before = Math.abs(luminance(ambiance.lit) - luminance(ambiance.shade));
      const moon = roomMoonShare(hour * 60 + minute, keys);
      expect(moon).toBe(1);
      moonlitRoom(ambiance, moon, INK_SETTINGS.roomSun.moonShare, [0, 0, 0], [0, 0, 0]);
      const after = Math.abs(luminance(ambiance.lit) - luminance(ambiance.shade));
      // Au plus la moitié de l'écart d'avant (éteinte avec le réglage livré).
      expect(after).toBeLessThanOrEqual(before * 0.5 + 1e-9);
      expect(ambiance.sunShadow).toBeLessThanOrEqual(0.5);
    }
  });
});
