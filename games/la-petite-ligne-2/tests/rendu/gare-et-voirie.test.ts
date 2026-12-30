// Hautefonte, ce qui dit « grande ville » (lot H0k): façade de gare choisie par le gabarit
// (arcades, porche, étages sans balcons, marquise, fronton à horloge et nom peint), rails de tram
// noyés dans la chaussée, mobilier de ville livré par sa chaîne de modèles. Tout se déclare en
// données: un exemplaire factice suffit à le faire paraître.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DECOR_MANIFEST } from '../../src/rendu/lieu/decors-manifeste';
import { CityGround, type CityGroundSource } from '../../src/rendu/lieu/bords-de-ville';
import { RELIEF_SETTINGS } from '../../src/rendu/lieu/reglages-relief';
import { CITY_SETTINGS, FACADE_LOOKS } from '../../src/rendu/lieu/reglages-immeubles';
import { TILE_SETTINGS, type GroundLook } from '../../src/rendu/lieu/reglages-tuiles';
import { laidTracks } from '../../src/rendu/lieu/aiguillages';
import { cityShape, placeSigns } from '../../src/rendu/lieu/immeubles-ville';
import { type BoxItem, railPieces, sleepersOf } from '../../src/rendu/lieu/terrain-rendu';
import { trackLayout } from '../../src/rendu/lieu/aiguillages';
import { openHautefonte } from '../aides-hautefonte';
import { fautesImmeuble, formeVille } from '../../outils/lieu/immeubles';

const PAQUET = fileURLToPath(new URL('../../', import.meta.url));

describe('façade de gare', () => {
  const rect = { x: 0, y: 0, w: 31, h: 14 };
  const door = { x: 16, y: 14 };
  const form = {
    levels: 4,
    cornice: 13.8,
    roof: 'zinc' as const,
    facades: ['pierre-grise' as const],
    ground: 'gare' as const,
  };

  it('le gabarit « rdc »: « gare » et son « enseigne » passent dans la carte; une enseigne seule est refusée', () => {
    const gabarit = {
      base: 'immeuble',
      niveaux: 4,
      corniche: 13.8,
      rdc: 'gare',
      enseigne: 'GARE CENTRALE',
    };
    expect(fautesImmeuble(gabarit)).toEqual([]);
    expect(formeVille(gabarit)?.forme).toMatchObject({ ground: 'gare', sign: 'GARE CENTRALE' });
    expect(fautesImmeuble({ ...gabarit, rdc: 'edifice' }).join()).toContain('enseigne');
    expect(fautesImmeuble({ ...gabarit, enseigne: 'gare en minuscules' }).join()).toContain(
      'enseigne',
    );
  });

  it('une gare nommée: lots de gare, fronton au droit de la porte sur la corniche, marquise devant le porche', () => {
    const signs = ['GARE CENTRALE', 'GARE DU NORD'];
    const shape = cityShape(
      'gare',
      rect,
      door,
      { ...form, sign: 'GARE DU NORD' },
      CITY_SETTINGS,
      TILE_SETTINGS,
      signs,
    );
    const facades = shape.facades ?? [];
    const lots = facades.filter((q) => q.fronton === undefined);
    expect(lots.length).toBe(4);
    for (const q of lots) expect(q.station).toBe(true);
    const fronton = facades.filter((q) => q.fronton !== undefined);
    expect(fronton.length).toBe(1);
    const f = fronton[0];
    if (f?.fronton === undefined) throw new Error('fronton absent');
    expect(f.fronton.sign).toBe(1);
    expect(f.bottom).toBe(13.8);
    expect(f.nz).toBe(1);
    expect((f.x0 + f.x1) / 2).toBeCloseTo(door.x, 6);
    expect(f.x1 - f.x0).toBeCloseTo(CITY_SETTINGS.station.fronton.width, 6);
    // La marquise est devant la façade de la porte (au sud de l'emprise), sous le bandeau.
    const marquise = shape.walls.filter((w) => w.z > rect.y + rect.h + 0.5);
    expect(marquise.length).toBeGreaterThan(4);
    for (const w of marquise) {
      expect(w.base + w.h).toBeLessThanOrEqual(CITY_SETTINGS.groundFloor);
      expect(Math.abs(w.x - door.x)).toBeLessThan(FACADE_LOOKS['pierre-grise'].bay * 1.2);
    }
  });

  it('une aile sans enseigne: arcades et marquise, pas de fronton (une seule horloge par gare)', () => {
    const shape = cityShape('aile', rect, door, form, CITY_SETTINGS, TILE_SETTINGS, [
      'GARE CENTRALE',
    ]);
    expect((shape.facades ?? []).some((q) => q.fronton !== undefined)).toBe(false);
    expect(shape.walls.some((w) => w.z > rect.y + rect.h + 0.5)).toBe(true);
  });

  it('les noms peints du lieu: triés, sans doublon, autant que de colonnes de l’atlas', () => {
    const building = (sign: string | undefined) => ({
      name: 'g',
      rect,
      door,
      interior: null,
      form: { ...form, ...(sign === undefined ? {} : { sign }) },
    });
    expect(
      placeSigns({
        buildings: {
          a: building('GARE B'),
          b: building('GARE A'),
          c: building('GARE B'),
          d: building(undefined),
        },
      }),
    ).toEqual(['GARE A', 'GARE B']);
  });
});

describe('rails de tram noyés dans la chaussée', () => {
  const map = {
    width: 32,
    height: 32,
    rails: [
      {
        id: 'tram',
        points: [
          [4, 2],
          [4, 30],
        ] as [number, number][],
        embedded: true,
      },
      {
        id: 'train',
        points: [
          [20, 2],
          [20, 30],
        ] as [number, number][],
      },
    ],
  };

  it('à fleur du pavé, avec leur gorge, sans traverses ni lit; plaques de loin en loin', () => {
    const e = TILE_SETTINGS.rail.embedded;
    const pieces = railPieces(map, 0);
    const tram = pieces.filter((p) => p.x < 10);
    const train = pieces.filter((p) => p.x > 10);
    expect(tram.length).toBeGreaterThan(0);
    for (const p of tram) {
      expect(p.base).toBe(0);
      expect(p.h).toBeLessThanOrEqual(e.head);
    }
    expect(tram.filter((p) => p.color === e.groove.color).length).toBe(tram.length / 2);
    for (const p of train) expect(p.base).toBe(TILE_SETTINGS.rail.sleeper.h);
    const boxes: BoxItem[] = [];
    sleepersOf(map, 0, TILE_SETTINGS, boxes);
    const tramBoxes = boxes.filter((b) => b.x < 10);
    expect(tramBoxes.length).toBeGreaterThan(0);
    for (const b of tramBoxes) expect(b.color).toBe(e.plate.color);
    expect(
      boxes.filter((b) => b.x > 10 && b.color === TILE_SETTINGS.rail.sleeperColor).length,
    ).toBeGreaterThan(20);
    expect(laidTracks(map).map((t) => t.embedded)).toEqual([true, false]);
  });

  it('un chemin qui court le long de la chaussée (la voie du tram) n’y peint pas de passage piéton', () => {
    const rows = [
      'TRRRRRT',
      'TRRRRRT',
      'TRRRRRT',
      'TRRRRRT',
      'TRRRRRT',
      'TRRRRRT',
      'TRRRRRT',
      'TRRRRRT',
      'TRRRRRT',
      'TTTTTTT',
    ];
    const names: Record<string, string> = { T: 'trottoir', R: 'route' };
    const at = (x: number, y: number): string | null => {
      const c = rows[y]?.[x];
      return c === undefined ? null : (names[c] ?? null);
    };
    const looks = new Map<string, GroundLook>();
    const source: CityGroundSource = {
      width: 7,
      height: rows.length,
      nameAt: at,
      lookAt: (x, y) => {
        const n = at(x, y);
        if (n === null) return null;
        const look = looks.get(n) ?? { color: n, surface: 'pave' };
        looks.set(n, look);
        return look;
      },
      profileAt: (x, y) => {
        const n = at(x, y);
        return n === null ? null : (RELIEF_SETTINGS.profiles[n] ?? null);
      },
    };
    const lengthwise = {
      graph: {
        nodes: { a: { x: 3.5, y: -0.5 }, b: { x: 3.5, y: 9.5 } },
        edges: [{ a: 'a', b: 'b', kind: 'rue' as const, lock: null }],
      },
    };
    const city = new CityGround(
      source,
      lengthwise,
      RELIEF_SETTINGS.city,
      RELIEF_SETTINGS.platformSteps,
    );
    const bands = city
      .stones({ x0: 0, y0: 0, x1: 7, y1: 10 }, 0.05)
      .filter((s) => s.color === RELIEF_SETTINGS.city.crossing.color);
    expect(bands).toEqual([]);
  });
});

describe('mobilier de ville', () => {
  const MEUBLES = path.join(PAQUET, 'donnees', 'commun', 'meubles');
  const fiches = readdirSync(MEUBLES)
    .filter((name) => name.endsWith('.json'))
    .map(
      (name) =>
        JSON.parse(readFileSync(path.join(MEUBLES, name), 'utf8')) as {
          id: string;
          model: string;
          size: { w: number; h: number };
          series: string | null;
        },
    )
    .filter((fiche) => fiche.series === 'ville');

  // Le manifeste brut: le budget de triangles n'est pas lu par le jeu (le schéma le laisse).
  const raw = JSON.parse(
    readFileSync(path.join(PAQUET, 'assets', 'commun', 'decors', 'decors.json'), 'utf8'),
  ) as { models: Record<string, { budget?: number; triangles?: number }> };
  const BUDGETS = Object.fromEntries(
    Object.entries(raw.models).map(([id, m]) => [id, m.budget ?? 0]),
  ) as Record<string, number>;

  it('chaque fiche de la série « ville » a son modèle livré, sous son budget, dans ses cases', () => {
    expect(fiches.length).toBeGreaterThanOrEqual(11);
    for (const fiche of fiches) {
      const model = DECOR_MANIFEST.models[fiche.model];
      expect(model, fiche.id).toBeDefined();
      if (model === undefined) continue;
      // Ceux-là, un meuble d'Aubrune les montre aussi: ils se lisent au lancement (FJ01), et eux seuls.
      const commun = ['buffer-stop', 'sleeper-stack', 'market-barrow'].includes(fiche.model);
      expect(
        commun ? ['commun-voie.glb'] : ['ville-mobilier.glb', 'ville-places.glb'],
        fiche.id,
      ).toContain(model.file);
      expect(raw.models[fiche.model]?.triangles ?? Infinity).toBeLessThanOrEqual(
        BUDGETS[fiche.model] ?? 0,
      );
      expect(model.size.w).toBeLessThanOrEqual(fiche.size.w + 0.1);
      expect(model.size.d).toBeLessThanOrEqual(fiche.size.h + 0.1);
    }
  });

  it('le candélabre éclaire comme une seule lampe, le banc donne son assise', () => {
    expect(DECOR_MANIFEST.models['triple-candelabra']?.light?.radius).toBeGreaterThan(5);
    expect(DECOR_MANIFEST.models['city-bench']?.seat?.height).toBeCloseTo(0.45, 3);
  });
});

describe('plaques de fonte entre les rails du tram', () => {
  it('aucune n’est sous la file d’une autre voie, sur le vrai plan d’Hautefonte', async () => {
    const place = (await openHautefonte()).places.hautefonte;
    if (place === undefined) throw new Error('Hautefonte absente');
    const { map } = place;
    const { embedded, halfGauge } = TILE_SETTINGS.rail;
    const { paths } = trackLayout(map, TILE_SETTINGS);
    let plates = 0;
    for (let tile = 0; tile < Math.ceil(map.width / 32) * Math.ceil(map.height / 32); tile++) {
      const boxes: BoxItem[] = [];
      sleepersOf(map, tile, TILE_SETTINGS, boxes);
      for (const box of boxes) {
        if (box.color !== embedded.plate.color) continue;
        plates += 1;
        // Sa voie passe en son milieu; toute autre reste à plus d'une largeur de voie.
        const near = paths.filter((path) => path.within({ x: box.x, y: box.z }, halfGauge * 2));
        expect(near.length, `${String(box.x)}, ${String(box.z)}`).toBe(1);
      }
    }
    expect(plates).toBeGreaterThan(10);
  });
});
