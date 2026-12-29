// La tête du tunnel ne se traverse nulle part: piédroits et murs en aile dehors (KB02, KD01), pieds
// de l'arc dedans (KB03). À la reprise, une pile restée sous un obstacle neuf est dégagée (KD02).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bodyCollides, isBlockedCell } from '../src/simulation/noyau/grille';
import { currentBlockers } from '../src/simulation/noyau/obstacles';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { newSim } from './aides';
import { contentWith } from './aides-l3';
import { run } from './aides-noyau';

const CONTENT = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});
const PLACE = CONTENT.places.aubrune;
if (PLACE === undefined) throw new Error('Aubrune absente');
const { radius } = CONTENT.settings.movement;

function partie(): Sim {
  const sim = newSim(CONTENT);
  if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
  for (const id of ['v4', 'v8', 'v10'])
    sim.world.progress.memory[`aubrune.verrou.${id}`] = { v: true, by: 'duo', day: 1 };
  return sim;
}

/** Un rectangle de pierre au sol: centre, demi-côtés, cap (rotation autour de la verticale). */
interface Pierre {
  readonly nom: string;
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
  readonly cap: number;
}
/**
 * La maçonnerie du portail au sol, comme `amenagements.py` (sorte « portail ») la dessine, posée
 * comme `along-rail` la pose: au repère, l'axe z vers le début du dernier tronçon de voie.
 */
function maconnerie(): Pierre[] {
  const tete = { x: 362, y: 50.5 };
  const cap = Math.atan2(356 - 362, 70 - 52);
  const place = (x: number, z: number): { x: number; y: number } => ({
    x: tete.x + x * Math.cos(cap) + z * Math.sin(cap),
    y: tete.y - x * Math.sin(cap) + z * Math.cos(cap),
  });
  return [-1, 1].flatMap((cote) => {
    const nom = cote < 0 ? 'ouest' : 'est';
    // Piédroit: de 2,3 à 5 m de l'axe, 0,9 m d'épaisseur. Aile: 0,6 x 3 m, pivot au bout, 0,5 rad.
    const tourne = cote * 0.5;
    const pivot = { x: cote * 5.25, z: 0.45 };
    const milieu = place(pivot.x + 1.5 * Math.sin(tourne), pivot.z + 1.5 * Math.cos(tourne));
    return [
      { nom: `piédroit ${nom}`, ...place(cote * 3.65, 0), dx: 1.35, dy: 0.45, cap },
      { nom: `aile ${nom}`, ...milieu, dx: 0.3, dy: 1.5, cap: cap + tourne },
    ];
  });
}
/** Distance de (x, y) à cette pierre (0: dedans). */
function ecart(p: Pierre, x: number, y: number): number {
  const [ex, ey] = [x - p.x, y - p.y];
  const u = ex * Math.cos(p.cap) - ey * Math.sin(p.cap);
  const v = ex * Math.sin(p.cap) + ey * Math.cos(p.cap);
  return Math.hypot(Math.max(0, Math.abs(u) - p.dx), Math.max(0, Math.abs(v) - p.dy));
}

describe('dehors', () => {
  const b = currentBlockers(CONTENT, partie().world);
  if (b === null) throw new Error('obstacles absents');

  it('KD01: aucun corps ne tient dans les piédroits ni dans les deux murs en aile', () => {
    const libres = new Set<string>();
    for (let i = 0; i <= 400; i++)
      for (let j = 0; j <= 240; j++) {
        const [x, y] = [352 + i / 20, 47 + j / 20];
        for (const p of maconnerie())
          if (ecart(p, x, y) < radius - 1e-3 && !bodyCollides(b, x, y, radius))
            libres.add(`${p.nom}: (${String(Math.floor(x))}; ${String(Math.floor(y))})`);
      }
    expect([...libres]).toEqual([]);
  });

  it('KD01: qui va plein est devant la tête s’arrête contre l’aile, sans entrer dans la pierre', () => {
    for (const y of [52.5, 53.5, 54, 54.5, 55.3]) {
      const sim = partie();
      sim.world.players[0].body = { x: 363.5, y, facing: 0, speed: 0 };
      run(sim, 4, { moveX: 1 });
      const { body } = sim.world.players[0];
      expect(Math.min(...maconnerie().map((p) => ecart(p, body.x, body.y)))).toBeGreaterThanOrEqual(
        radius - 1e-3,
      );
      expect(body.x, `y ${String(y)}`).toBeLessThan(367);
    }
  });
});

describe('dedans', () => {
  it('KB03: les pieds de l’arc, dans le modèle livré, ne sortent de la paroi que de 3 cm', () => {
    const glb = readFileSync(
      new URL('../assets/commun/decors/aubrune-mobilier.glb', import.meta.url),
    );
    const entete = glb.readUInt32LE(12);
    const json = JSON.parse(glb.subarray(20, 20 + entete).toString('utf8')) as {
      nodes: { name?: string; mesh?: number }[];
      meshes: { primitives: { attributes: { POSITION: number } }[] }[];
      accessors: { bufferView: number; byteOffset?: number; count: number }[];
      bufferViews: { byteOffset?: number; byteStride?: number }[];
    };
    const node = json.nodes.find((n) => n.name === 'tunnel-mouth');
    const pieds: number[] = [];
    for (const { attributes } of json.meshes[node?.mesh ?? -1]?.primitives ?? []) {
      const acc = json.accessors[attributes.POSITION];
      const vue = json.bufferViews[acc?.bufferView ?? -1];
      if (acc === undefined || vue === undefined) throw new Error('sommets absents');
      const debut = 20 + entete + 8 + (vue.byteOffset ?? 0) + (acc.byteOffset ?? 0);
      for (let i = 0; i < acc.count; i++) {
        const o = debut + i * (vue.byteStride ?? 12);
        // Au-dessus du seuil (2,5 cm): il ne reste que les pieds.
        if (glb.readFloatLE(o + 4) > 0.03) pieds.push(Math.abs(glb.readFloatLE(o)));
      }
    }
    expect(pieds.length).toBeGreaterThan(20);
    // Galerie de 5 m: la paroi est à 2,5 m de l'axe.
    expect(2.5 - Math.min(...pieds)).toBeLessThanOrEqual(0.031);
  });
});

describe('KD02: une pile restée sous un obstacle neuf, à la reprise', () => {
  const reprise = (x: number, y: number): { x: number; y: number } => {
    const avant = partie();
    const place = avant.world.places.aubrune;
    if (place === undefined) throw new Error('état d’Aubrune absent');
    place.ground.push({ id: 901, stack: { item: 'bois', count: 1 }, x, y });
    const pile = createSim(CONTENT, avant.world).world.places.aubrune?.ground[0];
    if (pile === undefined) throw new Error('pile absente');
    return pile;
  };
  const b = currentBlockers(CONTENT, partie().world);
  if (b === null) throw new Error('obstacles absents');

  it('sous le rocher de la tête: à la case libre la plus proche', () => {
    for (const [x, y] of [
      [364.5, 50.5],
      [367.4, 53.5],
    ] as const) {
      expect(isBlockedCell(b, Math.floor(x), Math.floor(y))).toBe(true);
      const pile = reprise(x, y);
      expect(isBlockedCell(b, Math.floor(pile.x), Math.floor(pile.y))).toBe(false);
      expect(Math.hypot(pile.x - x, pile.y - y)).toBeLessThan(3);
    }
  });

  it('sur du sol libre, ou sur un meuble à portée de main: elle ne bouge pas', () => {
    expect(reprise(362, 53)).toMatchObject({ x: 362, y: 53 });
    // Le cœur de muret du portillon: solide, mais on le touche des deux côtés.
    expect(reprise(142.5, 124.5)).toMatchObject({ x: 142.5, y: 124.5 });
  });
});
