// Retouches de rendu de la revue visuelle n° 5 d'Aubrune (2026-12-05): une seule horloge pour le
// feu de la forge, dedans et dehors (N7), foyer couvert la nuit (braise et petite flaque), tache de
// soleil sur le sol de la baie, le seul que voie la caméra du jeu (N8), globes des appliques
// éteints avec leur pièce (N9). Logique pure et sources des nuanceurs, sans WebGL.
import { Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import type { PlaceContent } from '../../src/donnees/charger';
import { placeLights } from '../../src/rendu/encre/lumieres';
import {
  createInkUniforms,
  INK_HEARTH,
  InkMaterial,
  INNER_SCALED,
} from '../../src/rendu/encre/matiere';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';
import type { SceneVolume } from '../../src/rendu/lieu/description';
import {
  buildingLights,
  gameLightSheets,
  hearthGoal,
  hearthPoolLook,
  isRoomUnlit,
  roomHearth,
} from '../../src/rendu/lieu/eclairage';
import { contentWith, wait } from '../aides-l3';
import { newSim } from '../aides';

const AUBRUNE = 'aubrune';
const content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
});
const sim = newSim(content);
const BANKED = INK_SETTINGS.buildingLights.hearthBanked;

function place(): PlaceContent {
  const found = content.places[AUBRUNE];
  if (found === undefined) throw new Error('Aubrune absente');
  return found;
}

describe('une seule horloge pour le feu de la forge (N7)', () => {
  const sheets = gameLightSheets(AUBRUNE);
  const outside = (minute: number): number => {
    sim.world.minutes = minute;
    const lights = buildingLights({ content, world: sim.world }, place(), sheets);
    return hearthGoal(lights.get('forge'), sheets.get('forge'));
  };
  const inside = (minute: number, room = 'forge'): number | null => {
    sim.world.minutes = minute;
    return roomHearth({ content, world: sim.world }, place(), sheets, room);
  };

  it('la baie vue de la rue et le foyer vu de dedans disent la même chose à la même minute', () => {
    for (const minute of [9 * 60, 12 * 60, 18 * 60, 20 * 60 + 30, 21 * 60, 3 * 60])
      expect(inside(minute)).toBe(outside(minute));
    // L'étage appartient au même bâtiment: même foyer.
    expect(inside(21 * 60, 'forge-etage')).toBe(outside(21 * 60));
  });

  it('au travail: feu plein; la nuit: braise couverte, jamais éteinte', () => {
    expect(outside(12 * 60)).toBe(1);
    expect(outside(21 * 60)).toBeCloseTo(BANKED, 6);
    expect(outside(3 * 60)).toBeCloseTo(BANKED, 6);
    expect(BANKED).toBeGreaterThan(0.1);
    expect(BANKED).toBeLessThan(0.3);
  });

  it('une pièce sans foyer garde ses braises; un bâtiment éteint n’a plus de feu', () => {
    expect(inside(21 * 60, 'cafe')).toBeNull();
    expect(hearthGoal({ ground: 0, upper: 0, hearth: 1 }, sheets.get('forge'), true)).toBe(0);
    // Sans foyer déclaré par sa fiche, rien ne couve.
    expect(hearthGoal(undefined, sheets.get('cafe'))).toBe(0);
  });
});

describe('foyer couvert: petite flaque (N7)', () => {
  const pool = gameLightSheets(AUBRUNE).get('forge')?.pool;
  if (pool === undefined || pool === null) throw new Error('flaque de la forge absente');

  it('petite tache la nuit, flaque de la fiche au travail, rien quand le feu est mort', () => {
    const night = hearthPoolLook(BANKED, pool.rayon);
    const work = hearthPoolLook(1, pool.rayon);
    expect(work).toEqual({ radius: pool.rayon, share: 1 });
    expect(night.radius).toBeLessThan(work.radius);
    expect(night.share).toBeGreaterThan(0);
    expect(night.share).toBeLessThan(1);
    expect(hearthPoolLook(0, pool.rayon).share).toBe(0);
    // Le disque au sol mord environ 1,5 m de pavé devant le nu du mur (lampe à `hauteur`,
    // `recul` dans la baie).
    const ahead = Math.sqrt(night.radius ** 2 - pool.hauteur ** 2) + pool.recul;
    expect(ahead).toBeGreaterThan(1.2);
    expect(ahead).toBeLessThan(1.8);
  });
});

describe('tache de soleil sur le sol de la baie (N8)', () => {
  const material = new InkMaterial(createInkUniforms());
  const body = material.fragmentShader.split('vec3 hearthRoom(')[1]?.split('\n}\n')[0] ?? '';

  it('se calcule sur les points du fond de baie, sans texture ni masse de plus', () => {
    expect(body).toContain('uSunDir');
    expect(body).toContain('uBayTop');
    expect(body).not.toMatch(/texture(Lod|Grad)?\s*\(|texelFetch\s*\(/);
    expect(body.match(/roomBox\(q0/g)?.length).toBe(3);
  });

  it('le linteau de la baie borne la tache: sa hauteur passe par la baie connue', () => {
    material.onBeforeRender(undefined, undefined, undefined, undefined, {
      userData: {
        [INK_HEARTH]: { value: 1, bay: { x: 265.5, z: 106, halfWidth: 1.3, sill: 0, height: 2.6 } },
      },
    });
    expect(material.uniforms.uBayTop?.value).toBe(2.6);
    expect(material.uniforms.uBay?.value).toEqual(new Vector4(265.5, 106, 1.3, 0));
  });
});

describe('globes et braises suivent leur part propre (N9)', () => {
  it('l’étage du garde est éteint, et le globe d’une applique s’éteint avec sa pièce', () => {
    const fresh = newSim(content);
    wait(fresh, 1 / 30);
    expect(isRoomUnlit({ content, world: fresh.world }, place(), 'maison-etage')).toBe(true);
    // Mode 3: le verre prend l'allumage de l'ambiance multiplié par la part de la pièce (y).
    const shader = new InkMaterial(createInkUniforms()).fragmentShader;
    expect(INNER_SCALED).toBe(3);
    expect(shader).toContain('uInner.x > 2.5 ? uFlameGlow.a * uInner.y');
    // Les vitres d'une pièce gardent la lueur de l'ambiance (le mode 3 n'y touche pas).
    expect(shader).toContain('uInner.x > 0.5 && uInner.x < 2.5 ?');
  });

  it('la lampe des braises d’un modèle porte son verre: le foyer couvert y écrit sa part', () => {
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
    const glass = new Vector4(INNER_SCALED, 1, 0, 1);
    const { lamps } = placeLights([four], null, undefined, undefined, { glassOf: () => glass });
    const [lamp] = lamps;
    expect(lamp?.embers).toBe(true);
    expect(lamp?.glass).toBe(glass);
  });
});
