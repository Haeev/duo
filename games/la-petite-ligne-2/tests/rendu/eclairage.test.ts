// Foyers de lumière de la nuit: allumage des lampes du dehors, bâtiments éclairés d'après les
// données (commerces, plannings, fiches), et meubles bas jamais estompés devant un personnage.
import { describe, expect, it } from 'vitest';
import type { PlaceContent } from '../../src/donnees/charger';
import { towardCamera } from '../../src/rendu/camera';
import { lampPower } from '../../src/rendu/encre/matiere';
import { hostOf, lampPhase } from '../../src/rendu/encre/lumieres';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';
import {
  buildingLights,
  gameLightSheets,
  type LightSheets,
  lightSheets,
} from '../../src/rendu/lieu/eclairage';
import { Occlusion } from '../../src/rendu/occultation';
import { RENDER_SETTINGS } from '../../src/rendu/reglages';
import { contentWith } from '../aides-l3';
import { newSim } from '../aides';

const AUBRUNE = 'aubrune';
const content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
});
const sim = newSim(content);

function place(): PlaceContent {
  const found = content.places[AUBRUNE];
  if (found === undefined) throw new Error('Aubrune absente');
  return found;
}

function litAt(minute: number, sheets: LightSheets = gameLightSheets(AUBRUNE)): number {
  sim.world.minutes = minute;
  const lit = buildingLights({ content, world: sim.world }, place(), sheets);
  return [...lit.values()].filter((l) => l.ground > 0 || l.upper > 0).length;
}

describe('lampes du dehors', () => {
  it('s’allument l’une après l’autre à la tombée du jour, toutes la nuit, aucune le jour', () => {
    const s = INK_SETTINGS.lamps;
    const early = { phase: 0 };
    const late = { phase: 1 };
    expect(lampPower(0, early)).toBe(0);
    expect(lampPower(s.from, early)).toBe(0);
    const dusk = s.from + s.ramp;
    expect(lampPower(dusk, early)).toBeCloseTo(1);
    expect(lampPower(dusk, late)).toBe(0);
    expect(lampPower(1, late)).toBe(1);
    // Une lanterne de porte suit le bâtiment qui la porte.
    expect(lampPower(1, { phase: 0, share: 0.25 })).toBeCloseTo(0.25);
    // Le rang est stable et propre à chaque lampe.
    expect(lampPhase('reverbere-quai-1')).toBe(lampPhase('reverbere-quai-1'));
    expect(lampPhase('reverbere-quai-1')).not.toBe(lampPhase('reverbere-quai-2'));
  });

  it('une lampe contre une façade est portée par ce bâtiment', () => {
    const hosts = [{ id: 'cafe', x: 10, y: 10, w: 6, h: 4 }];
    expect(hostOf(16.2, 12, hosts)).toBe('cafe');
    expect(hostOf(18, 12, hosts)).toBeUndefined();
  });
});

describe('bâtiments éclairés de l’intérieur', () => {
  it('le bourg s’éclaire le soir, en garde peu en pleine nuit, mais jamais aucun', () => {
    const evening = litAt(21 * 60);
    const deep = litAt(3 * 60);
    expect(evening).toBeGreaterThan(3);
    expect(deep).toBeGreaterThan(0);
    expect(deep).toBeLessThan(evening);
  });

  it('une fiche factice avec des plages s’allume sans autre changement (gabarit)', () => {
    const files = {
      'lieux/aubrune/batiments/factice.json': {
        id: 'factice',
        niveaux: 2,
        eclairage: [{ de: 1200, a: 60, niveau: 'tout', pourquoi: 'veillée de la maison factice' }],
      },
    };
    const sheets = lightSheets(files).get(AUBRUNE);
    if (sheets === undefined) throw new Error('fiche factice non lue');
    sim.world.minutes = 23 * 60;
    const night = buildingLights({ content, world: sim.world }, place(), sheets);
    expect(night.get('factice')).toEqual({ ground: 1, upper: 1 });
    sim.world.minutes = 12 * 60;
    const noon = buildingLights({ content, world: sim.world }, place(), sheets);
    expect(noon.has('factice')).toBe(false);
  });
});

describe('une fenêtre s’allume parce que quelqu’un est là (gabarit)', () => {
  // Un bâtiment factice de deux niveaux, en données seules: fiche (foyer, état éteint), deux
  // intérieurs (niveau 0 et 1) reliés par un escalier, un habitant et sa journée.
  const files = {
    'lieux/aubrune/batiments/factice.json': {
      id: 'factice',
      niveaux: 2,
      lumieres: {
        activites: [
          { activite: 'forger', allume: 'foyer', pourquoi: 'le foyer de la forge factice' },
        ],
      },
      etats: { endormi: { pourquoi: 'maison factice vide', eteint: true } },
    },
  };
  const sheets = lightSheets(files).get(AUBRUNE);
  const base = place();
  const [bas, haut] = ['forge', 'forge-etage'].map((id) => {
    const room = base.interiors.find((r) => r.id === id);
    if (room === undefined) throw new Error(`intérieur absent: ${id}`);
    return room;
  });
  const mado = base.villagers.find((v) => v.id === 'mado');
  if (sheets === undefined || bas === undefined || haut === undefined || mado?.life === undefined)
    throw new Error('gabarit incomplet');
  const factice: PlaceContent = {
    ...base,
    map: {
      ...base.map,
      points: {
        ...base.map.points,
        'factice-haut-p': { x: 901, y: 901 },
        'factice-bas-p': { x: 801, y: 801 },
        'factice-loin': { x: 5, y: 5 },
      },
      buildings: {
        factice: {
          name: 'la maison factice',
          rect: { x: 700, y: 700, w: 6, h: 6 },
          door: { x: 703, y: 706 },
          interior: 'factice-bas',
        },
      },
    },
    interiors: [
      {
        ...bas,
        id: 'factice-bas',
        at: { x: 800, y: 800 },
        doors: { 'factice-bas-esc': { x: 1, y: 1, facing: 0, to: 'factice-haut-esc' } },
      },
      {
        ...haut,
        id: 'factice-haut',
        level: 1,
        at: { x: 900, y: 900 },
        doors: { 'factice-haut-esc': { x: 1, y: 1, facing: 0, to: 'factice-bas-esc' } },
      },
    ],
    shops: {},
    villagers: [
      {
        ...mado,
        id: 'factice',
        life: {
          ...mado.life,
          schedule: [
            {
              from: 0,
              to: 360,
              at: { point: 'factice-haut-p' },
              activity: 'dormir',
              gesture: null,
            },
            {
              from: 360,
              to: 600,
              at: { point: 'factice-haut-p' },
              activity: 'lire',
              gesture: null,
            },
            {
              from: 600,
              to: 900,
              at: { point: 'factice-bas-p' },
              activity: 'forger',
              gesture: null,
            },
            {
              from: 900,
              to: 1200,
              at: { point: 'factice-loin' },
              activity: 'promener',
              gesture: null,
            },
            {
              from: 1200,
              to: 1440,
              at: { point: 'factice-haut-p' },
              activity: 'dormir',
              gesture: null,
            },
          ],
        },
      },
    ],
  };
  const at = (minute: number, states = new Map<string, string>()) => {
    sim.world.minutes = minute;
    return buildingLights(
      { content, world: sim.world },
      factice,
      sheets,
      undefined,
      undefined,
      states,
    ).get('factice');
  };

  it('éveillé à l’étage: l’étage; au travail en bas: le rez-de-chaussée et le foyer', () => {
    expect(at(8 * 60)).toEqual({ ground: 0, upper: 1 });
    expect(at(12 * 60)).toEqual({ ground: 1, upper: 0, hearth: 1 });
  });

  it('absent, ou endormi depuis un moment: éteint; à peine couché: la chambre', () => {
    expect(at(16 * 60)).toBeUndefined();
    expect(at(20 * 60 + 5)).toEqual({ ground: 0, upper: 1 });
    expect(at(3 * 60)).toBeUndefined();
  });

  it('bâtiment dans un état éteint: jamais allumé, même habité et au travail', () => {
    const asleep = new Map([['factice', 'endormi']]);
    expect(at(8 * 60, asleep)).toBeUndefined();
    expect(at(12 * 60, asleep)).toBeUndefined();
  });

  it('la forge d’Aubrune rougeoie quand Mado forge, pas quand elle prend l’air', () => {
    sim.world.minutes = 12 * 60;
    expect(
      buildingLights({ content, world: sim.world }, place(), gameLightSheets(AUBRUNE)).get('forge')
        ?.hearth,
    ).toBe(1);
    sim.world.minutes = 20 * 60 + 30;
    expect(
      buildingLights({ content, world: sim.world }, place(), gameLightSheets(AUBRUNE)).get('forge')
        ?.hearth,
    ).toBeUndefined();
  });
});

describe('meubles bas', () => {
  it('un comptoir plus bas que les épaules ne s’estompe pas devant un personnage', () => {
    const occlusion = new Occlusion();
    const toCamera = towardCamera({ yaw: 0, pitch: (35 * Math.PI) / 180 });
    const height = RENDER_SETTINGS.occlusion.minHeight - 0.05;
    // Posé sur une estrade de 0,5 m: déclaré (son dessus dépasse la borne au sol) mais toujours bas
    // pour un personnage debout sur l'estrade derrière lui.
    const counter = {
      id: 'comptoir',
      min: { x: 8, y: 0.5, z: 9.6 },
      max: { x: 12, y: 0.5 + height, z: 10.2 },
    };
    expect(occlusion.add(counter)).toBe(true);
    occlusion.update(1 / 60, [{ x: 10, y: 0.5, z: 9 }], toCamera);
    expect(occlusion.opacity('comptoir')).toBe(1);
    // Le même personnage au sol, plus bas que le comptoir: il est caché, le comptoir s'efface.
    occlusion.update(1 / 60, [{ x: 10, y: 0, z: 9 }], toCamera);
    expect(occlusion.isHidden('comptoir')).toBe(true);
  });
});
