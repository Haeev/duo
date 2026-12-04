// Gestes d'activité (`donnees/commun/gestes/`, `rendu/personnages/activites.ts`): l'état « en train de
// X » (ligne à l'eau, préparation, coups à l'établi, air joué, place à bord, geste de brique) déclenche
// le geste X avec l'outil Y, et un geste factice ajouté par les seules données paraît sans toucher au
// moteur. Les deux machines lisent les mêmes sources: l'état partagé et les événements de l'hôte.
import { describe, expect, it } from 'vitest';
import type { Content } from '../../src/donnees/charger';
import type { WorldState } from '../../src/etat/monde';
import type { FishingLine } from '../../src/etat/peche';
import {
  type Activity,
  ActivityWatch,
  GestureIndex,
  type RideView,
} from '../../src/rendu/personnages/activites';
import { HELD_MANIFEST } from '../../src/rendu/personnages/outils-en-main';
import { createPlaceState, createWorld } from '../../src/simulation/noyau/monde';
import type { GameEvent } from '../../src/simulation/noyau/evenements';
import { gameContent, MEMBERS } from '../aides';
import { contentWith } from '../aides-l3';

const content = gameContent();
const index = new GestureIndex(content.gestures);

/** Aubrune à midi, les deux joueurs debout, mains vides. */
function aubrune(c: Content = content): WorldState {
  const world = createWorld(c, 7, MEMBERS);
  const place = c.places.aubrune;
  if (place === undefined) throw new Error('aubrune absent');
  world.common.place = 'aubrune';
  world.places.aubrune = createPlaceState(c, place);
  world.tick = 3000;
  return world;
}

function inHand(world: WorldState, item: string): void {
  world.players[0].toolbar[0] = { item, count: 1 };
  world.players[0].selected = 0;
}

function line(world: WorldState, patch: Partial<FishingLine> = {}): FishingLine {
  return {
    spot: 'etang',
    x: 1,
    y: 1,
    stanceX: 0,
    stanceY: 0,
    shadow: '1-0',
    catch: 'gardon',
    seed: 1,
    tick: world.tick,
    approach: 3,
    help: 1,
    hooked: false,
    ...patch,
  };
}

function fishing(world: WorldState, lines: [FishingLine | null, FishingLine | null]): void {
  const place = world.places.aubrune;
  if (place === undefined) throw new Error('aubrune absent');
  place.fishing = { seed: 1, taken: [], lines };
}

/** Le geste joué et l'outil montré pour le joueur 0 (et l'instant imposé du clip). */
function shown(
  watch: ActivityWatch,
  world: WorldState,
  ride: RideView | null = null,
  c: Content = content,
  idx: GestureIndex = index,
): { clip: string; tool: string | null; at: number | null } | null {
  const doing: Activity | null = watch.of(c, world, 0, ride);
  const gesture = doing === null ? null : idx.find(doing);
  if (doing === null || gesture === null) return null;
  return { clip: gesture.clip, tool: gesture.tool?.model ?? null, at: doing.at };
}

function event(watch: ActivityWatch, world: WorldState, e: GameEvent): void {
  watch.observe(content, world, e);
}

describe("gestes d'activité", () => {
  it('chaque geste déclaré a son outil au manifeste des outils en main', () => {
    const gestures = Object.values(content.gestures);
    expect(gestures.length).toBeGreaterThanOrEqual(10);
    for (const g of gestures)
      if (g.tool !== null) expect(HELD_MANIFEST.models[g.tool.model], g.id).toBeDefined();
  });

  it('rien en cours: aucun geste', () => {
    expect(shown(new ActivityWatch(), aubrune())).toBeNull();
  });

  it('pêcher: lancer, attendre, ferrer, avec la canne; l’épuisette pour le partenaire', () => {
    const watch = new ActivityWatch();
    const world = aubrune();
    inHand(world, 'canne');
    fishing(world, [line(world), null]);
    expect(shown(watch, world)).toMatchObject({ clip: 'fish-cast', tool: 'held-rod' });
    world.tick += 60;
    expect(shown(watch, world)).toMatchObject({ clip: 'fish-wait', tool: 'held-rod' });
    fishing(world, [line(world, { hooked: true }), null]);
    expect(shown(watch, world)).toMatchObject({ clip: 'fish-fight', tool: 'held-rod' });
    // Pêche à deux: le joueur 0 tient l'épuisette du poisson ferré par le joueur 1.
    const pair = {
      netter: 0 as const,
      since: world.tick,
      held: 0,
      down: false,
      tired: null,
      misses: 0,
    };
    fishing(world, [null, line(world, { hooked: true, pair })]);
    expect(shown(watch, world)).toMatchObject({ clip: 'fish-net', tool: 'held-net' });
  });

  it('cuisiner: de cook_started à la fin, la cuillère; plus rien après', () => {
    const watch = new ActivityWatch();
    const world = aubrune();
    const recipe = Object.values(content.recipes).find((r) => r.steps !== undefined);
    if (recipe === undefined) throw new Error('aucune recette à étapes');
    const target = 'maison-cuisiniere';
    event(watch, world, {
      type: 'cook_started',
      player: 0,
      recipe: recipe.id,
      part: 0,
      target,
      seed: 1,
    });
    expect(shown(watch, world)).toMatchObject({ clip: 'cook-stir', tool: 'held-spoon' });
    expect(watch.of(content, world, 0, null)?.params.get('station')).toBe('kitchen');
    expect(shown(watch, world)?.clip).not.toBeUndefined();
    expect(watch.of(content, world, 1, null)).toBeNull();
    event(watch, world, { type: 'cook_cancelled', player: 0, recipe: recipe.id });
    expect(shown(watch, world)).toBeNull();
  });

  it("scier: les coups à l'établi montrent la scie, un peu après le dernier coup seulement", () => {
    const watch = new ActivityWatch();
    const world = aubrune();
    const target = 'forge-etabli';
    event(watch, world, { type: 'craft_started', player: 0, target, plan: 'p', variant: 0 });
    expect(shown(watch, world)).toBeNull();
    event(watch, world, { type: 'craft_hit', player: 0, target, plan: 'p', progress: 0.2 });
    expect(shown(watch, world)).toMatchObject({ clip: 'saw', tool: 'held-saw' });
    world.tick += 90;
    expect(shown(watch, world)).toBeNull();
  });

  it("jouer: l'air joué montre l'instrument en main (clarinette, cornet)", () => {
    for (const [item, tool] of [
      ['clarinette', 'held-clarinet'],
      ['cornet', 'held-cornet'],
    ] as const) {
      const watch = new ActivityWatch();
      const world = aubrune();
      inHand(world, item);
      event(watch, world, {
        type: 'music_started',
        target: 'kiosque',
        air: 'air',
        leader: 0,
        voices: ['solo', null],
        startTick: world.tick,
        startAtMs: 0,
      });
      expect(shown(watch, world)).toMatchObject({ clip: 'play-wind', tool });
      event(watch, world, { type: 'music_closed', player: 0, target: 'kiosque' });
      expect(shown(watch, world)).toBeNull();
    }
  });

  it('pomper la draisine: le clip suit la bascule du balancier, mains nues', () => {
    const watch = new ActivityWatch();
    const world = aubrune();
    const ride = (lever: number): RideView => ({ vehicle: 'draisine', drive: 'pump', lever });
    expect(shown(watch, world, ride(-1))).toEqual({ clip: 'pump-lever', tool: null, at: 0 });
    expect(shown(watch, world, ride(1))).toEqual({ clip: 'pump-lever', tool: null, at: 0.5 });
    expect(shown(watch, world, ride(0))?.at).toBeCloseTo(0.25);
  });

  it('pomper l’eau: se laver à la pompe joue la pompe, au baquet le geste de la brique', () => {
    const watch = new ActivityWatch();
    const world = aubrune();
    world.players[0].gesture = {
      clip: 'wash',
      target: 'pompe-de-la-place',
      until: 1e9,
      long: true,
    };
    expect(shown(watch, world)).toEqual({ clip: 'pump', tool: null, at: null });
    world.players[0].gesture = {
      clip: 'wash',
      target: 'forge-etage-baquet',
      until: 1e9,
      long: true,
    };
    expect(shown(watch, world)).toBeNull();
  });

  it('un geste factice ajouté par les seules données paraît (le plus précis passe devant)', () => {
    const fake = contentWith((files) => {
      files['commun/gestes/cuire-au-four-factice.json'] = {
        schema: 1,
        id: 'cuire-au-four-factice',
        pourquoi: 'Essai: un geste propre au four, plus précis que « cuisiner ».',
        activity: 'cook',
        match: { station: 'oven' },
        clip: 'reach',
        tool: { model: 'held-hammer', hand: 'left' },
      };
    });
    const idx = new GestureIndex(fake.gestures);
    const oven: Activity = { activity: 'cook', params: new Map([['station', 'oven']]), at: null };
    const stove: Activity = {
      activity: 'cook',
      params: new Map([['station', 'kitchen']]),
      at: null,
    };
    expect(idx.find(oven)).toMatchObject({
      clip: 'reach',
      tool: { model: 'held-hammer', hand: 'left' },
    });
    expect(idx.find(stove)?.id).toBe('cuisiner');
  });

  it('les données refusent un paramètre inconnu et deux gestes pour la même situation', () => {
    expect(() =>
      contentWith((files) => {
        files['commun/gestes/x.json'] = {
          schema: 1,
          id: 'x',
          pourquoi: 'Essai.',
          activity: 'fish',
          match: { station: 'oven' },
          clip: 'reach',
          tool: null,
        };
      }),
    ).toThrow(/paramètre inconnu/);
    expect(() =>
      contentWith((files) => {
        files['commun/gestes/y.json'] = {
          schema: 1,
          id: 'y',
          pourquoi: 'Essai.',
          activity: 'cook',
          clip: 'reach',
          tool: null,
        };
      }),
    ).toThrow(/même activité/);
  });
});
