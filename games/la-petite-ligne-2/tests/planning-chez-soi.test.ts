// La nuit chez soi, dans un logis sans intérieur visitable (poste `indoors`): un habitant factice
// (le facteur du gabarit) rentre dans sa maisonnette, n'est plus dehors à minuit, ressort au matin
// sur le pas de sa porte. Tests courts, graine fixe.
import { fileURLToPath } from 'node:url';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { ContentError, loadContent, type Content } from '../src/donnees/charger';
import { WorldSchema } from '../src/etat/monde';
import { SLICE_SCHEMAS } from '../src/reseau/canaux';
import { currentPlace, sliceMessage } from '../src/reseau/tranches';
import { hasSomethingFor, villagerView } from '../src/simulation/habitants/lecture';
import { doorstepOf } from '../src/simulation/habitants/planning';
import { VILLAGERS } from '../src/simulation/habitants/reglages';
import { createWorld } from '../src/simulation/noyau/monde';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { plan } from '../outils/nouveau';
import { wait } from './aides-l3';
import { dataFiles, MEMBERS, SEED } from './aides';

type Json = Record<string, unknown>;
const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));

/** La gare d'essai, une maisonnette sans intérieur (porte à l'ouest), le facteur qui y dort. */
function files(edit?: (life: Json) => void): Record<string, Json> {
  const all = dataFiles() as Record<string, Json>;
  for (const file of plan(TEMPLATE_DIR, 'habitant', 'facteur', 'essai-gare'))
    all[file.path] = file.value;
  const map = all['lieux/essai-gare/carte.json'];
  if (map === undefined) throw new Error('carte absente');
  map.buildings = {
    maisonnette: {
      name: 'la maisonnette du facteur',
      rect: { x: 26, y: 18, w: 4, h: 4 },
      door: { x: 26, y: 20 },
      interior: null,
    },
  };
  const life = all['lieux/essai-gare/habitants/facteur.json']?.life as Json;
  life.home = 'maisonnette';
  for (const entry of life.schedule as Json[])
    if (entry.activity === 'dormir') entry.at = { indoors: 'maisonnette' };
  edit?.(life);
  return all;
}

function simAt(content: Content, minutes: number): Sim {
  const world = createWorld(content, SEED, MEMBERS);
  world.minutes = minutes;
  world.players[0].body = { x: 17, y: 18, facing: 0, speed: 0 };
  world.players[1].body = { x: 23, y: 18, facing: 0, speed: 0 };
  return createSim(content, world);
}

function facteur(sim: Sim): NonNullable<ReturnType<typeof currentPlace>['villagers'][string]> {
  const state = currentPlace(sim.world).villagers.facteur;
  if (state === undefined) throw new Error('facteur absent');
  return state;
}

describe('la nuit chez soi, logis sans intérieur', () => {
  const content = loadContent(files());
  const place = content.places['essai-gare'];
  if (place === undefined) throw new Error('lieu absent');
  const step = doorstepOf(place, 'maisonnette');

  it('le pas de la porte est devant la façade ouest, tourné vers la porte', () => {
    expect(step).toMatchObject({ x: 26 - VILLAGERS.doorstep, y: 20 });
    expect(Math.cos(step?.facing ?? Math.PI)).toBeCloseTo(1);
  });

  it("à minuit, il n'est pas dehors: rentré, porte close, ni dessiné ni visable", () => {
    const sim = simAt(content, 23 * 60 + 59);
    wait(sim, 0.2);
    sim.world.minutes = 0;
    wait(sim, 1);
    const life = facteur(sim).life;
    expect(life).toMatchObject({ presence: 'inside', activity: 'dormir', pose: 'stand' });
    expect(facteur(sim).body).toMatchObject(VILLAGERS.offstage);
    expect(villagerView(sim, 'facteur')?.visible).toBe(false);
    expect(hasSomethingFor(sim, 'facteur', 0)).toBe(false);
    // L'état rentré tient dans la sauvegarde et dans la tranche « lieu » envoyée à l'invité.
    expect(v.is(WorldSchema, sim.world)).toBe(true);
    expect(v.is(SLICE_SCHEMAS.place, sliceMessage(sim.world, 'place'))).toBe(true);
  });

  it('le soir, il marche jusqu’à sa porte et rentre; au matin, il ressort sur le pas de la porte', () => {
    const sim = simAt(content, 20 * 60 + 29);
    wait(sim, 0.2);
    expect(facteur(sim).life?.presence).toBe('here');
    sim.world.minutes = 20 * 60 + 30;
    wait(sim, 1);
    expect(facteur(sim).life).toMatchObject({ presence: 'here', pose: 'walk' });
    wait(sim, 15);
    expect(facteur(sim).life?.presence).toBe('inside');

    // Au matin, il ressort: on le suit pas à pas, il apparaît sur le pas de sa porte.
    sim.world.minutes = 7 * 60;
    let ticks = 0;
    while (facteur(sim).life?.presence === 'inside' && ticks < 120) {
      wait(sim, 1 / 30);
      ticks++;
    }
    const out = facteur(sim);
    expect(out.life?.presence).toBe('here');
    expect(villagerView(sim, 'facteur')?.visible).toBe(true);
    expect(Math.hypot(out.body.x - (step?.x ?? 0), out.body.y - (step?.y ?? 0))).toBeLessThan(0.3);
  });

  it('refuse un bâtiment inconnu, et une nuit dans un autre bâtiment que chez lui', () => {
    const problems = (edit: (life: Json) => void): string => {
      try {
        loadContent(files(edit));
      } catch (error) {
        if (error instanceof ContentError) return error.problems.join('\n');
        throw error;
      }
      return '';
    };
    expect(
      problems((life) => {
        for (const e of life.schedule as Json[])
          if (e.activity === 'dormir') e.at = { indoors: 'chateau' };
      }),
    ).toContain('bâtiment « chateau » absent de la carte');
    expect(
      problems((life) => {
        life.home = 'guichet';
      }),
    ).toContain('il doit être chez lui');
  });
});
