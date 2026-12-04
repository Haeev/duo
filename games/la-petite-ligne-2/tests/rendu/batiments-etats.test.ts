// Bâtiment à états et fumée de cheminée liée à un fait (chantier « le bourg qui change »):
// un bâtiment factice déclaré en données seules (fiche, manifeste, carte) change d'état et fume
// selon la progression, sans une ligne de code; un fait qu'aucune donnée n'écrit est refusé.
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { describe, expect, it } from 'vitest';
import { PlaceBuildings } from '../../src/rendu/lieu/batiments';
import { columnArea, isSmoking, smokeBudget, smokeSources } from '../../src/rendu/lieu/fumees';
import { buildingStates, mapSignature } from '../../src/rendu/lieu/presents';
import { SMOKE_SETTINGS } from '../../src/rendu/lieu/reglages-fumees';
import { contentWith, wait } from '../aides-l3';
import { newSim } from '../aides';

type Json = Record<string, unknown>;
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
// Un fait que les données de la gare d'essai écrivent (l'agenda de sa fête).
const FACT = 'essai-gare.fete.vue';
const ASLEEP = [{ type: 'not', condition: { type: 'remembered', key: FACT } }];
const AWAKE = [{ type: 'remembered', key: FACT }];

/** La gare d'essai et une maison factice: endormie tant que `FACT` manque, sa cheminée fume après. */
function content(
  states: unknown[] = [{ when: ASLEEP, state: 'endormi' }],
): ReturnType<typeof contentWith> {
  return contentWith((files) => {
    const map = files['lieux/essai-gare/carte.json'] as Json;
    map.buildings = {
      'maison-factice': {
        name: 'la maison factice',
        rect: { x: 30, y: 30, w: 6, h: 4 },
        door: null,
        interior: null,
        states,
        smoke: { when: AWAKE, hours: [360, 1380] },
      },
    };
  });
}

function house(): Group {
  const root = new Group();
  root.name = 'maison-factice';
  const material = new MeshStandardMaterial();
  material.name = 'pierre';
  root.add(new Mesh(new BoxGeometry(2, 2, 2), material));
  return root;
}

const glazing = { x: 3, appui: 1, z: 0, largeur: 0.9, hauteur: 1.2, nx: 1, nz: 0 };
const manifest = {
  format: 'duo-batiments/1',
  lieu: 'lieu-factice',
  materiaux: ['pierre'],
  batiments: {
    'maison-factice': {
      fichier: 'maison-factice.glb',
      noeud: 'maison-factice',
      nom: 'la maison factice',
      emprise: { largeur: 6, profondeur: 4 },
      triangles: 12,
      budget: 6000,
      octets: 1000,
      hauteur: 2,
      porte: null,
      fenetres: [glazing],
      etats: {
        endormi: {
          fichier: 'maison-factice--endormi.glb',
          triangles: 12,
          fenetres: [],
          lueurs: [],
          eteint: true,
        },
      },
      fumees: [{ x: -1, y: 7.5, z: -0.5 }],
    },
  },
};

describe('bâtiment à états', () => {
  it('charge ses variantes avec le modèle de base: géométrie, baies éclairées, éteint', async () => {
    const scene = new Group();
    scene.add(house());
    const source = new PlaceBuildings(
      { '/x/lieu-factice/batiments/batiments.json': manifest },
      () => Promise.resolve({ scene } as unknown as GLTF),
      {
        '/x/lieu-factice/batiments/maison-factice.glb': 'base.glb',
        '/x/lieu-factice/batiments/maison-factice--endormi.glb': 'endormi.glb',
      },
    );
    await source.ready;
    const model = source.model('lieu-factice', 'maison-factice');
    expect(model?.windows).toHaveLength(1);
    expect(model?.dark).toBe(false);
    const asleep = model?.states.get('endormi');
    expect(asleep?.dark).toBe(true);
    expect(asleep?.windows).toEqual([]);
    expect(asleep?.geometry).not.toBe(model?.geometry);
    expect(model?.chimneys).toEqual([{ x: -1, y: 7.5, z: -0.5 }]);
  });

  it('montre le premier état dont la condition est vraie, puis le modèle de base', () => {
    const game = content();
    const sim = newSim(game);
    wait(sim, 0.1);
    const place = game.places['essai-gare'];
    if (place === undefined) throw new Error('lieu absent');
    expect(buildingStates(sim, place)).toEqual(new Map([['maison-factice', 'endormi']]));
    const before = mapSignature(sim, place, 0);
    sim.world.progress.memory[FACT] = { v: true, by: 'duo', day: 1 };
    expect(buildingStates(sim, place).size).toBe(0);
    expect(mapSignature(sim, place, 0)).not.toBe(before);
  });

  it('refuse un état ou une fumée qui cite un fait qu’aucune donnée n’écrit', () => {
    const unknown = [{ type: 'remembered', key: 'essai-gare.reserve.inventee' }];
    expect(() => content([{ when: unknown, state: 'endormi' }])).toThrow(
      /bâtiment maison-factice, état endormi: aucune donnée n'écrit le fait « essai-gare.reserve.inventee »/,
    );
  });

  // Assembleur (sans Blender): les états gardent les baies du modèle de base, une fiche factice
  // ferme ses volets, les états faux sont refusés.
  const hasNumpy = spawnSync('python3', ['-c', 'import numpy']).status === 0;
  it.skipIf(!hasNumpy && process.env.CI === undefined)(
    'l’assembleur fabrique des variantes aux mêmes baies et refuse les états faux',
    () => {
      const script = join(ROOT, 'assets-src', 'decors', 'batiments-aubrune', 'controle_etats.py');
      const sheets = join(ROOT, 'donnees', 'lieux', 'aubrune', 'batiments');
      expect(execFileSync('python3', [script, sheets], { encoding: 'utf8' }).trim()).toBe('ok');
    },
    20_000,
  );
});

describe('fumée de cheminée', () => {
  it('fume quand son fait est retenu, dans sa plage d’heures', () => {
    const game = content();
    const sim = newSim(game);
    const place = game.places['essai-gare'];
    if (place === undefined) throw new Error('lieu absent');
    const sources = smokeSources(place, [
      { id: 'maison-factice', x: 32, y: 7.5, z: 31.5 },
      { id: 'sans-fumee', x: 0, y: 7, z: 0 },
    ]);
    expect(sources.map((s) => s.building)).toEqual(['maison-factice']);
    const source = sources[0];
    if (source === undefined) throw new Error('aucune cheminée');
    expect(isSmoking(sim, source, 600)).toBe(false);
    sim.world.progress.memory[FACT] = { v: true, by: 'duo', day: 1 };
    expect(isSmoking(sim, source, 600)).toBe(true);
    expect(isSmoking(sim, source, 1400)).toBe(false);
  });

  it('tient 8 000 points et 6 cheminées au plus, en rapetissant avant d’en éteindre', () => {
    // Caméra du jeu (18 m sur 1 536 points, plongée de 50 degrés) et vue large (28 m, 40 degrés).
    const game = { ppm: 1536 / 18, horizontal: Math.cos((50 * Math.PI) / 180) };
    const wide = { ppm: 1536 / 28, horizontal: Math.cos((40 * Math.PI) / 180) };
    for (const view of [game, wide])
      for (let wanted = 1; wanted <= 9; wanted++) {
        const b = smokeBudget(wanted, view.ppm, view.horizontal);
        expect(b.pixels).toBeLessThanOrEqual(SMOKE_SETTINGS.pixelBudget);
        expect(b.count).toBeLessThanOrEqual(SMOKE_SETTINGS.maxChimneys);
        expect(b.scale).toBeGreaterThanOrEqual(SMOKE_SETTINGS.minScale);
      }
    expect(smokeBudget(1, game.ppm, game.horizontal)).toMatchObject({ count: 1, scale: 1 });
    expect(smokeBudget(3, game.ppm, game.horizontal).count).toBe(3);
    expect(smokeBudget(6, wide.ppm, wide.horizontal).count).toBe(6);
    expect(columnArea(1)).toBeGreaterThan(columnArea(0.5));
  });
});
