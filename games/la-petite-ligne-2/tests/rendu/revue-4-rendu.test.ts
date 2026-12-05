// Retouches de rendu de la revue visuelle n° 4 d'Aubrune (2026-12-05): fond de la porte de la
// forge (silhouettes de l'atelier), éclairage pris d'un coup après un saut du temps (N2), pièces
// sans lumière tant qu'on n'y entre pas (N3), éclats et noeuds des textures (N4), clair de lune
// (N5). Logique pure et sources des nuanceurs, sans WebGL.
import { describe, expect, it } from 'vitest';
import type { PlaceContent } from '../../src/donnees/charger';
import { ambianceAt, gameAmbiances } from '../../src/rendu/encre/ambiances';
import { createInkUniforms, InkMaterial } from '../../src/rendu/encre/matiere';
import { INK_SETTINGS } from '../../src/rendu/encre/reglages';
import { fadeStep, isRoomUnlit } from '../../src/rendu/lieu/eclairage';
import { contentWith, wait } from '../aides-l3';
import { newSim } from '../aides';

const AUBRUNE = 'aubrune';
const content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
});

function place(): PlaceContent {
  const found = content.places[AUBRUNE];
  if (found === undefined) throw new Error('Aubrune absente');
  return found;
}

describe('fond de la porte de la forge', () => {
  const R = INK_SETTINGS.fire.hearthRoom;
  // Repère de la baie: profondeur comptée depuis le fond de baie, le fond de l'atelier à `far`.
  const far = R.reveal + R.depth;
  const hearth = { y: R.hearthHeight, d: far - R.hearthOut };

  it('pose le foyer, la hotte et l’enclume là où ils sont dans l’atelier', () => {
    // Le foyer: contre le fond, sous le point du feu (ses braises sur le dessus).
    expect(far - R.mass.back).toBeLessThan(hearth.d);
    expect(R.mass.y[1]).toBeLessThan(hearth.y);
    expect(R.mass.back).toBeLessThanOrEqual(R.mass.depth + 1e-6);
    // La hotte: au-dessus des flammes, jusqu'au plafond, plus étroite en haut.
    expect(R.hood.y[0]).toBeGreaterThan(hearth.y + R.flameAbove);
    expect(R.hood.y[1]).toBeLessThanOrEqual(R.ceiling);
    expect(R.hood.narrow).toBeLessThan(R.hood.halfWidth);
    // L'enclume: entre le feu et la porte, dans la pièce, sur un billot plus étroit.
    const anvilFront = far - R.anvil.back;
    expect(anvilFront).toBeGreaterThan(R.reveal);
    expect(anvilFront + R.anvil.depth).toBeLessThan(far - R.mass.back);
    expect(Math.abs(R.anvil.u) + R.anvil.halfWidth).toBeLessThan(R.halfWidth);
    expect(R.anvil.foot[1]).toBeLessThan(R.anvil.halfWidth);
  });

  it('ne lit aucune texture de plus: tout se calcule sur les points du fond de baie', () => {
    const shader = new InkMaterial(createInkUniforms()).fragmentShader;
    const start = shader.indexOf('float roomBox(');
    const end = shader.indexOf('\n}\n', shader.indexOf('vec3 hearthRoom('));
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const body = shader.slice(start, end);
    expect(body).not.toMatch(/texture(Lod|Grad)?\s*\(|texelFetch\s*\(/);
    // Trois masses peintes, et deux qui portent ombre au sol.
    expect(body.match(/roomBox\(q0/g)?.length).toBe(3);
    expect(body.match(/roomBlocked\(q, flame/g)?.length).toBe(2);
  });
});

describe('éclairage des bâtiments après un saut du temps (N2)', () => {
  it('fond de proche en proche, mais prend son état d’un coup après un saut', () => {
    const dt = 1 / 30;
    expect(fadeStep(Number.NaN, 600, dt)).toBe(dt);
    expect(fadeStep(600, 600, dt)).toBe(dt);
    expect(fadeStep(600, 601, dt)).toBe(dt);
    // De midi à 21 h (l'Atelier, un réveil): plus de forge qui rougeoie sans sa flaque.
    expect(fadeStep(720, 1260, dt)).toBe(Number.POSITIVE_INFINITY);
    // Un réveil (dodo) le soir: la minute continue bondit du soir au lendemain de l'aube.
    expect(fadeStep(1260, 1440 + 0, dt)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('pièces sans lumière (N3)', () => {
  const FLOOR = 'aubrune.maison-du-garde.etage';

  it('l’étage de la maison du garde reste éteint tant qu’il n’est ni bâti ni ouvert', () => {
    const sim = newSim(content);
    wait(sim, 1 / 30);
    const look = { content, world: sim.world };
    expect(isRoomUnlit(look, place(), 'maison-etage')).toBe(true);
    // Les pièces où l'on entre gardent leurs lampes.
    expect(isRoomUnlit(look, place(), 'maison-rdc')).toBe(false);
    expect(isRoomUnlit(look, place(), 'forge')).toBe(false);
    expect(isRoomUnlit(look, place(), 'cafe')).toBe(false);
  });

  it('s’éclaire une fois l’étage rebâti et l’escalier ouvert', () => {
    const sim = newSim(content);
    wait(sim, 1 / 30);
    sim.world.progress.memory[FLOOR] = { v: true, by: 'duo', day: 1 };
    const rooms = sim.world.places[AUBRUNE]?.housing?.['maison-du-garde']?.rooms;
    const floor = rooms?.etage;
    if (floor === undefined) throw new Error('étage absent du logement');
    floor.state = 'restored';
    expect(isRoomUnlit({ content, world: sim.world }, place(), 'maison-etage')).toBe(false);
  });
});

describe('clair de lune du dehors (N5)', () => {
  const book = gameAmbiances();
  const night = ambianceAt(book, {
    sheet: null,
    minutes: 23 * 60,
    indoor: 0,
    weather: null,
    room: false,
  });
  const luminance = (c: readonly number[]): number =>
    0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
  const lstar = (y: number): number => 116 * Math.cbrt(Math.max(y, 0)) - 16;

  it('la lune éclaire moitié moins, le chemin se lit encore, les flaques dominent', () => {
    const moon = lstar(luminance(night.lit));
    const shade = lstar(luminance(night.shade));
    // Avant la revue n° 4: lune à L* 75,3 contre 53,5 à l'ombre (écart de 21,8).
    expect(moon - shade).toBeLessThan(21.8 * 0.65);
    expect(moon - shade).toBeGreaterThan(9);
    // Une flaque de réverbère (teinte des lampes ajoutée au ton d'ombre) reste bien plus claire.
    const pool = night.shade.map((c, i) => c + (night.lampColor[i] ?? 0) * night.lamps);
    expect(lstar(luminance(pool)) - moon).toBeGreaterThan(20);
  });
});
