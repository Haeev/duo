// Prototype du relief en étages (ADR 0028) sur la vraie carte de Combe-Veilleuse, fabriquée depuis
// son plan: altitudes (critère 2), montée (3), habitants (4), même grille des deux côtés (8).
import { beforeAll, describe, expect, it } from 'vitest';
import type { PlaceContent } from '../src/donnees/charger';
import { type AltitudeField, altitudeOf } from '../src/donnees/schemas/altitude-champ';
import { VILLAGERS } from '../src/simulation/habitants/reglages';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import { idleInput } from '../src/simulation/noyau/entrees';
import { createPlaceState } from '../src/simulation/noyau/monde';
import { step } from '../src/simulation/noyau/pas';
import { createPredictor } from '../src/simulation/noyau/prediction';
import { findRoute } from '../src/simulation/habitants/chemins';
import { type Blockers, reachableCells } from '../src/simulation/noyau/grille';
import { walkStep } from '../src/simulation/noyau/deplacement';
import { stairFactor } from '../src/simulation/noyau/marches';
import { STAIRS } from '../src/simulation/noyau/reglages-marches';
import { carteDuLieu, controlerArbres } from '../outils/coherence';
import { assisesDe, calculerEtages, type Assise } from '../outils/lieu/etages';
import { newSim } from './aides';
import { buildCombe, COMBE, type Combe } from './aides-combe';
import { put } from './aides-noyau';

let combe: Combe;
let field: AltitudeField;
let blockers: Blockers;

/** Cases que la carte bloque (le décor posé ne compte pas ici). */
function wallsOf({ map }: PlaceContent): Blockers {
  const fixed = new Uint8Array(map.width * map.height);
  for (const r of map.blocked)
    for (let y = r.y; y < r.y + r.h; y++)
      fixed.fill(1, y * map.width + r.x, y * map.width + r.x + r.w);
  return { width: map.width, height: map.height, fixed, props: new Uint8Array(fixed.length) };
}

/** Un habitant d'essai: au quai le matin, à la placette dès midi. */
const WALKER = {
  schema: 1,
  id: 'marcheur',
  name: 'Marcheur d’essai',
  temper: 'chatty',
  look: null,
  stands: 'quai',
  voice: 'low',
  life: {
    home: 'quai',
    schedule: [
      { from: 0, to: 720, at: { point: 'quai' }, activity: 'attendre', gesture: null },
      { from: 720, to: 0, at: { point: 'placette' }, activity: 'attendre', gesture: null },
    ],
    greeting: 'joy',
    reactions: [],
    gifts: { loved: [], liked: [], disliked: [] },
    arrives: null,
    leaves: null,
  },
};

beforeAll(async () => {
  combe = await buildCombe({ [`lieux/${COMBE}/habitants/marcheur.json`]: WALKER });
  const read = altitudeOf(combe.place.map);
  if (read === null) throw new Error('carte sans altitude');
  field = read;
  blockers = wallsOf(combe.place);
});

describe('la carte de Combe-Veilleuse', () => {
  it('se fabrique et se charge sans faute, fermée au jeu', () => {
    expect(combe.made.rapport.erreurs).toEqual([]);
    expect(combe.place.def.open).toBe(false);
  });

  it('porte les altitudes du plan, et deux lectures donnent la même grille', () => {
    expect(field.standAt(73, 209)).toBe(0);
    for (let x = 53; x < 146; x += 3)
      expect(Math.abs(field.standAt(x, 153) - (8 + ((x - 52) / 94) * 6.4))).toBeLessThan(0.05);
    expect(field.standAt(42, 165.9)).toBeCloseTo(8, 2);
    const text = combe.made.fichiers.get('carte.json') ?? '';
    const guest = altitudeOf(JSON.parse(text) as PlaceContent['map']);
    expect(guest?.fingerprint()).toBe(field.fingerprint());
  });
});

describe('marcher dans la pente', () => {
  it('un joueur monte l’escalier A au pas du réglage, sans toucher les côtés', () => {
    const { movement } = combe.content.settings;
    const body = { x: 42, y: 183.6, facing: 0, speed: 0 };
    const dt = 1 / 20;
    let [entered, left] = [-1, -1];
    for (let k = 0; k < 600 && left < 0; k++) {
      const before = body.y;
      const factor = stairFactor(combe.place.map, body.x, body.y);
      walkStep(blockers, body, 0, -1, false, movement, dt, factor);
      expect(body.x).toBe(42);
      // L'instant du franchissement, entre deux pas.
      const crossed = (line: number): number => (k + (before - line) / (before - body.y)) * dt;
      if (entered < 0 && body.y < 183) entered = crossed(183);
      if (body.y < 166) left = crossed(166);
    }
    const wanted = 19 / (movement.walkSpeed * STAIRS.pace);
    expect(Math.abs(left - entered - wanted)).toBeLessThan(0.2);
    expect(field.standAt(body.x, body.y)).toBeCloseTo(8, 2);
  });

  it('dans le jeu, la touche de course ne fait que monter au pas, chez l’hôte comme chez l’invité', () => {
    const { content, place } = combe;
    const sim = newSim(content);
    const { world } = sim;
    world.places[COMBE] = createPlaceState(content, place);
    world.common.place = COMBE;
    world.common.phase = 'day';
    world.common.travel = null;
    put(sim, 0, 60, 209, 0);
    put(sim, 1, 42, 186, 0);
    const ghost = { ...world.players[1].body };
    const predictor = createPredictor(content);
    const up = { ...idleInput(0), moveY: -1, run: true };
    const pace = content.settings.movement.walkSpeed * STAIRS.pace * STAIRS.plan;
    let steps = 0;
    for (let k = 0; k < 800 && world.players[1].body.y > 165; k++) {
      predictor.walk(world, 1, ghost, up);
      step(sim, [idleInput(k), up], []);
      const { body } = world.players[1];
      expect(ghost).toEqual(body);
      // Passé l'élan pris en courant: le pas des marches (12 % de plus au mieux, joueur bien reposé).
      if (body.y < 181 && body.y > 166) {
        steps += 1;
        expect(body.speed).toBeLessThanOrEqual(pace * 1.12);
      }
    }
    expect(steps).toBeGreaterThan(100);
    expect(world.players[1].body.y).toBeLessThanOrEqual(165);
  });

  it('un habitant monte les marches plus lentement que la rue, et arrive à la placette', () => {
    const { content, place } = combe;
    const sim = newSim(content);
    const { world } = sim;
    world.places[COMBE] = createPlaceState(content, place);
    world.common.place = COMBE;
    world.common.phase = 'day';
    world.common.travel = null;
    world.minutes = 600;
    put(sim, 0, 20, 221, 0);
    put(sim, 1, 22, 221, 0);
    const idle = (k: number): void => {
      step(sim, [idleInput(k), idleInput(k)], []);
    };
    for (let k = 0; k < 20; k++) idle(k);
    world.minutes = 721;
    const body = (): { x: number; y: number; speed: number } => {
      const villager = world.places[COMBE]?.villagers.marcheur;
      if (villager === undefined) throw new Error('marcheur absent');
      return villager.body;
    };
    // De loin, il n'avance pas à chaque pas: son allure se mesure d'un bout à l'autre des marches.
    let [from, to] = [-1, -1];
    let [low, high] = [0, 0];
    for (let k = 0; k < 2400 && Math.hypot(body().x - 40, body().y - 156) > 0.5; k++) {
      idle(k);
      const { y } = body();
      if (from < 0 && y < 182) [from, low] = [k, y];
      if (to < 0 && y < 168) [to, high] = [k, y];
    }
    expect(Math.hypot(body().x - 40, body().y - 156)).toBeLessThan(0.6);
    const pace = (low - high) / ((to - from) * SIM_DT);
    const wanted = VILLAGERS.walkSpeed * STAIRS.pace * STAIRS.plan;
    expect(Math.abs(pace / wanted - 1)).toBeLessThan(0.03);
  });

  it('le haut ne se rejoint que par l’escalier et la rampe', () => {
    const up = 153 * blockers.width + 97;
    expect(reachableCells(blockers, 73, 209).has(up)).toBe(true);
    // Escalier et rampe barrés d'une ligne: plus rien ne passe, ni par le talus ni par les murs.
    const props = blockers.props.slice();
    for (const x of [41, 42]) props[175 * blockers.width + x] = 1;
    for (let y = 160; y < 200; y++) props[y * blockers.width + 110] = 1;
    const cut = reachableCells({ ...blockers, props }, 73, 209);
    expect(cut.has(200 * blockers.width + 60)).toBe(true);
    expect(cut.has(up)).toBe(false);
  });

  it('un habitant va du quai à la placette par l’escalier, et par la rampe s’il est fermé', () => {
    const { content, place } = combe;
    const graph = place.map.graph;
    if (graph === undefined) throw new Error('carte sans graphe');
    // Un verrou d'essai sur l'arête des marches: le prototype n'en a pas.
    const edges = graph.edges.map((e) => (e.kind === 'escalier' ? { ...e, lock: 'essai' } : e));
    const tried = { ...place, map: { ...place.map, graph: { ...graph, edges } } };
    const state = createPlaceState(content, tried);
    const go = (closed: readonly string[]): { x: number; y: number }[] => [
      ...findRoute(content, tried, state, 73, 209, 40, 156, new Set(closed)).points,
    ];
    const long = (points: readonly { x: number; y: number }[]): number =>
      points.reduce((sum, p, k) => {
        const a = points[k - 1] ?? { x: 73, y: 209 };
        return sum + Math.hypot(p.x - a.x, p.y - a.y);
      }, 0);
    const stairs = go([]);
    expect(stairs.some((p) => p.x === 42 && p.y === 165.5)).toBe(true);
    const ramp = go(['essai']);
    expect(ramp.some((p) => p.x === 96 && p.y === 176)).toBe(true);
    expect(ramp.some((p) => p.x === 42 && p.y === 165.5)).toBe(false);
    expect(long(stairs)).toBeLessThan(100);
    expect(long(ramp)).toBeGreaterThan(200);
  });

  it('la règle des arbres voit les murs que portent les assises des bâtiments', async () => {
    const { plan, carte, fiches } = await carteDuLieu(COMBE);
    const { etages, lieu, batiments } = plan;
    if (etages === undefined) throw new Error('lieu sans étages');
    const wallsWith = (seats: readonly Assise[]): number[] =>
      calculerEtages(etages, carte.width, carte.height, lieu.taille.hauteur, seats).natures.flatMap(
        (n, i) => (n === 'mur' ? [i] : []),
      );
    const walls = wallsWith(assisesDe(batiments.batiments));
    expect([...(carte.soutenements ?? [])]).toEqual(walls);
    // Sans les assises, ces murs-là manqueraient, et un tronc y passerait sans un mot.
    const bare = new Set(wallsWith([]));
    const missed = walls.filter((i) => !bare.has(i));
    expect(missed.length).toBeGreaterThan(0);
    const [type] = [...fiches].find(([, f]) => f.model === 'linden-tree') ?? [];
    if (type === undefined) throw new Error('aucun tilleul au catalogue');
    for (const i of missed) {
      const [x, y] = [(i % carte.width) + 0.5, Math.floor(i / carte.width) + 0.5];
      const trunk = { id: 'essai', type, x, y, rotation: 0 };
      const said = controlerArbres({ ...carte, objects: [trunk] }, fiches);
      expect(said.map((d) => d.gravite)).toContain('erreur');
    }
  });

  it('le tilleul de la placette tient dans son îlot de terre, sans alerte', async () => {
    const { carte, fiches } = await carteDuLieu(COMBE);
    expect(carte.objects.some((o) => o.id === 'tilleul-de-la-placette')).toBe(true);
    expect(controlerArbres(carte, fiches)).toEqual([]);
  });
});
