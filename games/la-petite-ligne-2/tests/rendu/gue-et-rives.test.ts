// Gué de dalles et rives arrondies (revue visuelle du 2026-12-04, défauts du gué et des berges):
// la nature du tablier vient du plan (planches par défaut), le gué est dessiné en pierres brutes
// sous la nappe avec une rampe de terre de chaque côté, sans rien changer à la marche; la ligne
// d'eau ne suit plus les marches de la grille, sans manger une rigole d'une case. Gabarit: un
// tablier factice ajouté par données seulement.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { planToMap } from '../../outils/plan-vers-lieu';
import { decodeTerrain } from '../../src/donnees/carte';
import { MapSchema, type MapDef } from '../../src/donnees/schemas/lieu';
import { EDGE_SETTINGS } from '../../src/rendu/lieu/reglages-lisieres';
import { RELIEF_SETTINGS, type ReliefProfile } from '../../src/rendu/lieu/reglages-relief';
import { GROUND_LOOKS, type GroundLook } from '../../src/rendu/lieu/reglages-tuiles';
import { createRelief } from '../../src/rendu/lieu/relief';
import { groundField, kindAt } from '../../src/rendu/lieu/terrain-rendu';

const PLAN = fileURLToPath(new URL('../../donnees/lieux/aubrune/plan.json', import.meta.url));
const plan = JSON.parse(readFileSync(PLAN, 'utf8')) as unknown;
const MAP = fileURLToPath(new URL('../../donnees/lieux/aubrune/carte.json', import.meta.url));
const map: MapDef = v.parse(MapSchema, JSON.parse(readFileSync(MAP, 'utf8')) as unknown);

describe('gué de dalles', () => {
  it('prend la nature de tablier choisie par le plan, sans changer la marche', () => {
    // L'outil du plan peint tout ouvrage en planches; l'assemblage (`pnpm lieu`) donne au gué la
    // nature de sa clé `tablier` (5 x 9 cases). Les autres ouvrages restent en bois.
    const tool = v.parse(
      MapSchema,
      JSON.parse(JSON.stringify(planToMap(plan, { place: 'aubrune', annex: 48 }).map)),
    );
    const count = (m: MapDef, name: string): number => {
      const code = m.terrain?.legend.indexOf(name) ?? -1;
      return decodeTerrain(m)?.filter((c) => c === code).length ?? 0;
    };
    const at = (m: MapDef, x: number, y: number): string | undefined =>
      m.terrain?.legend[decodeTerrain(m)?.[y * m.width + x] ?? 0];
    expect(at(tool, 182, 135)).toBe('ouvrage');
    // Depuis les verrous (2026-12-05), le gué de 5 x 9 cases a sa partie sous le verrou V3 (5 x
    // 7) en `gue-emporte`: le même gué, aux mêmes pierres, avec sa brèche tant que V3 est fermé.
    // Avant les verrous, ses 45 cases étaient toutes en `gue`.
    // 2026-12-05 (revue de publication, I1): l'emprise de V3 est la brèche elle-même (5 x 3, rangs
    // 134 à 136): 15 cases en `gue-emporte` au lieu de 35, les rangs 133 et 137 à 139 gardent leurs
    // pierres et se marchent.
    expect(at(map, 182, 132)).toBe('gue');
    expect(at(map, 182, 133)).toBe('gue');
    expect(at(map, 182, 135)).toBe('gue-emporte');
    expect(at(map, 182, 137)).toBe('gue');
    expect(count(map, 'gue') + count(map, 'gue-emporte')).toBe(45);
    expect(count(map, 'gue-emporte')).toBe(15);
    expect(count(map, 'ouvrage')).toBeGreaterThan(0);
    // La passerelle des Jardins garde ses poutres sans planches sous le verrou V9 (`passerelle-nue`).
    const deck = ['ouvrage', 'gue', 'gue-emporte', 'passerelle-nue'];
    expect(deck.reduce((sum, name) => sum + count(map, name), 0)).toBe(count(tool, 'ouvrage'));
    // On traverse comme avant: les mêmes cases bloquées, case pour case.
    expect(JSON.stringify(map.blocked)).toBe(JSON.stringify(tool.blocked));
  });

  it('se dessine en pierres brutes sous la nappe, avec une rampe de terre de chaque côté', () => {
    const field = groundField(map);
    // Le milieu du gué est sous le verrou V3 (`gue-emporte`, voir plus haut); ses abords non.
    expect(kindAt(field, 182.5, 131.5)).toBe('gue');
    expect(kindAt(field, 182.5, 135.5)).toBe('gue-emporte');
    // La route ne tombe plus dans l'eau: deux mètres de rampe de terre, puis les pavés.
    expect(kindAt(field, 182.5, 130.5)).toBe('rampe-de-gue');
    expect(kindAt(field, 182.5, 129.5)).toBe('rampe-de-gue');
    expect(kindAt(field, 182.5, 128.5)).toBe('route');
    expect(kindAt(field, 182.5, 140.5)).toBe('rampe-de-gue');
    expect(kindAt(field, 182.5, 142.5)).toBe('route');
    const relief = createRelief(field, map);
    const water = RELIEF_SETTINGS.water.level;
    // Le dessus des pierres affleure l'eau; la rampe descend des pavés jusqu'à elles sans marche.
    expect(relief.heightAt(182.5, 135.5)).toBeGreaterThan(water);
    expect(relief.heightAt(182.5, 135.5)).toBeLessThan(water + 0.08);
    let previous = relief.heightAt(182.5, 128.95);
    for (let y = 129; y <= 131; y += 0.05) {
      const h = relief.heightAt(182.5, y);
      expect(h).toBeLessThanOrEqual(previous + 0.01);
      expect(Math.abs(h - previous)).toBeLessThan(0.05);
      previous = h;
    }
    // Pierres brutes (un pied irrégulier), l'eau passe entre elles (joints au-dessous de l'eau).
    const stones = relief.slabs({ x0: 180, y0: 131, x1: 185, y1: 140 });
    expect(stones.length).toBeGreaterThan(25);
    expect(stones.every((s) => s.outline !== undefined && s.bottom < water)).toBe(true);
    // Aucun mur droit au bord du gué: sa marche part du fond, sous l'eau.
    const riser = relief.riser(180, 135, 2);
    expect(riser === null || riser.near < water).toBe(true);
  });

  it('gabarit: un tablier factice et ses abords, par données seulement', () => {
    const runs: number[] = [];
    // 10 x 10: de l'eau en bande (rangées 3 à 6), une route nord-sud au milieu, un tablier dessus.
    for (let y = 0; y < 10; y++)
      if (y >= 3 && y <= 6) runs.push(1, 4, 3, 2, 1, 4);
      else runs.push(0, 4, 2, 2, 0, 4);
    const small = {
      width: 10,
      height: 10,
      terrain: { legend: ['herbe', 'eau', 'route', 'tablier-factice'], runs },
    };
    const table: Readonly<Record<string, GroundLook>> = {
      ...GROUND_LOOKS,
      'tablier-factice': {
        color: '#999999',
        surface: 'pave',
        ford: true,
        approach: { nature: 'abord-factice', cells: 1, over: ['route'] },
      },
      'abord-factice': { color: '#886644', surface: 'terre' },
    };
    const field = groundField(small, undefined, table);
    expect(kindAt(field, 4.5, 4.5)).toBe('tablier-factice');
    expect(kindAt(field, 4.5, 2.5)).toBe('abord-factice');
    expect(kindAt(field, 4.5, 1.5)).toBe('route');
    expect(kindAt(field, 4.5, 7.5)).toBe('abord-factice');
    const profile: ReliefProfile = {
      ...(RELIEF_SETTINGS.profiles.gue ?? RELIEF_SETTINGS.profiles.route),
      pourquoi: 'exemplaire factice du test',
    } as ReliefProfile;
    const settings = {
      ...RELIEF_SETTINGS,
      profiles: { ...RELIEF_SETTINGS.profiles, 'tablier-factice': profile },
    };
    const relief = createRelief(field, small, settings, { ...EDGE_SETTINGS, pairs: [] });
    expect(relief.heightAt(4.5, 4.5)).toBeCloseTo(profile.level, 1);
    expect(relief.slabs({ x0: 4, y0: 3, x1: 6, y1: 7 }).length).toBeGreaterThan(4);
  });
});

describe('rives arrondies', () => {
  const water: GroundLook = { color: '#4d8aa0', surface: 'eau', water: true };
  const grass: GroundLook = { color: '#8fae5b', surface: 'herbe' };
  const table = { ...GROUND_LOOKS, eau: water, herbe: grass };
  const level = RELIEF_SETTINGS.water.level;
  const rows = (fill: (x: number, y: number) => boolean, size: number): number[] => {
    const runs: number[] = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) runs.push(fill(x, y) ? 1 : 0, 1);
    return runs;
  };
  /** Où la ligne d'eau coupe la normale à la diagonale x + 3y = c au point de départ (m). */
  function crossing(relief: ReturnType<typeof createRelief>, x: number, y: number): number {
    const n = [1 / Math.hypot(1, 3), 3 / Math.hypot(1, 3)] as const;
    let s = -0.9;
    while (s < 0.9 && relief.heightAt(x + n[0] * s, y + n[1] * s) > level) s += 0.01;
    return s;
  }

  it('effacent les marches d’une rive en biais, à moins d’une demi-case de la grille', () => {
    // Une rive en escalier de trois cases sur une (x + 3y < 40: terre), sans ondulation.
    const size = 24;
    const small = {
      width: size,
      height: size,
      terrain: { legend: ['herbe', 'eau'], runs: rows((x, y) => x + 3 * y >= 40, size) },
    };
    const field = groundField(small, undefined, table);
    const calm = { ...EDGE_SETTINGS, waves: [] };
    const round = createRelief(field, small, RELIEF_SETTINGS, calm);
    const still = createRelief(
      field,
      small,
      {
        ...RELIEF_SETTINGS,
        bank: { ...RELIEF_SETTINGS.bank, round: { ...RELIEF_SETTINGS.bank.round, reach: 0 } },
      },
      calm,
    );
    // Le long de la rive, l'écart de la ligne d'eau à sa droite moyenne: il fond de moitié.
    const spread = (relief: typeof round): number => {
      const values: number[] = [];
      for (let t = 6; t < 16; t += 0.1) values.push(crossing(relief, t, (40 - t) / 3));
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      return Math.max(...values.map((value) => Math.abs(value - mean)));
    };
    expect(spread(round)).toBeLessThan(spread(still) * 0.6);
    // Jamais loin des cases: la terre reste où l'on marche, à une demi-case près.
    for (let t = 6; t < 16; t += 0.37) {
      const x = t;
      const y = (40 - t) / 3;
      expect(Math.abs(crossing(round, x, y) - crossing(still, x, y))).toBeLessThan(0.5);
    }
  });

  it('ne mangent pas une rigole d’une case de large', () => {
    const size = 16;
    const small = {
      width: size,
      height: size,
      terrain: { legend: ['herbe', 'eau'], runs: rows((x) => x === 8, size) },
    };
    const relief = createRelief(groundField(small, undefined, table), small);
    for (let y = 3; y < 13; y += 0.25) {
      expect(relief.heightAt(8.5, y)).toBeLessThan(level);
      expect(relief.heightAt(8.15, y)).toBeLessThan(level + 0.01);
      expect(relief.heightAt(6.5, y)).toBeGreaterThan(level);
    }
  });
});
