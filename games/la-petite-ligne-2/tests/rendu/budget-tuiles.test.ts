// Budget des tuiles d'Aubrune (technique 3.10), mesuré sur les vraies tuiles: vraie carte, vrais
// modèles de végétation et de bâtiments, emprises des meubles, comme le moteur les monte.
// Relevé et décisions: `docs/jeux/jeu-1/refonte/budget-tuiles-2026-12-05.md`.
import { Mesh, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { SHADOW_ONLY } from '../../src/rendu/encre/ombres';
import type { TileStats } from '../../src/rendu/lieu/grand-lieu';
import { HARVEST_LOOK } from '../../src/rendu/lieu/reglages-recoltes';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { visibleFaces } from '../../src/rendu/lieu/tuile';
import { RENDER_SETTINGS } from '../../src/rendu/reglages';
import { type AubruneTiles, buildAubrune } from './tuiles-aubrune';

/**
 * Pire tuile mesurée après allègement (2026-12-05): 64 312 triangles dessinés (tuile 37, bois de
 * la voie du poste). Le budget déclaré (`TILE_SETTINGS.budget.tileTriangles`, 50 000) n'est pas
 * atteint sans changer l'image (densité du bois hors jeu ou forme d'arbre plus légère): décision
 * en attente au manager. Cette borne ne se relève pas: elle ne peut que descendre vers le budget.
 */
const MEASURED_WORST_TRIANGLES = 64_312;

let aubrune: AubruneTiles;
let stats: TileStats;

beforeAll(async () => {
  aubrune = await buildAubrune();
  stats = aubrune.stats;
}, 20_000);

describe('budget des tuiles d’Aubrune', () => {
  it('construit les 96 tuiles', () => {
    expect(stats.loaded).toBe(96);
    expect(stats.tiles).toHaveLength(96);
  });

  it('tient chaque tuile sous le budget d’appels de dessin par passe', () => {
    const over = stats.tiles.filter((t) => t.calls > TILE_SETTINGS.budget.tileCalls);
    expect(over, JSON.stringify(over)).toEqual([]);
    // Les ombres de la végétation d'une tuile: un seul maillage, jamais dessiné.
    for (const tile of stats.tiles) expect(tile.shadowCalls).toBeLessThanOrEqual(1);
  });

  it('tient le budget en appels réels au pilote, sans dessin multiple (Direct3D 11)', () => {
    // Un dessin multiple de N exemplaires compte N: c'est ce que reçoit le pilote du PC.
    expect(HARVEST_LOOK.semis.path).toBe('fusion');
    expect(stats.vegetation).toBe('fusion');
    const over = stats.tiles.filter((t) => t.driverCalls > TILE_SETTINGS.budget.tileCalls);
    expect(over, JSON.stringify(over)).toEqual([]);
    expect(stats.worstDriverCalls).toBeLessThanOrEqual(TILE_SETTINGS.budget.tileCalls);
    for (const tile of stats.tiles) {
      expect(tile.driverCalls).toBe(tile.calls);
      expect(tile.driverShadowCalls).toBeLessThanOrEqual(1);
    }
  });

  it('ne dépasse pas la pire tuile mesurée après allègement (triangles dessinés)', () => {
    const worst = [...stats.tiles].sort((a, b) => b.triangles - a.triangles)[0];
    expect(worst?.triangles ?? 0).toBeLessThanOrEqual(MEASURED_WORST_TRIANGLES);
    expect(stats.worstTriangles).toBe(worst?.triangles);
  });

  it('compte à part les triangles qui ne portent qu’une ombre', () => {
    expect(stats.shadowTriangles).toBeGreaterThan(0);
    let shadow = 0;
    aubrune.place.root.traverse((object) => {
      if (!(object instanceof Mesh) || object.userData[SHADOW_ONLY] !== true) return;
      // Les coques des pièces portent aussi une ombre seule, hors des tuiles.
      if (object.parent?.name.startsWith('tuile-') !== true) return;
      shadow += 1;
    });
    expect(shadow).toBe(stats.shadowCalls);
    const perTile = stats.tiles.reduce((sum, t) => sum + t.shadowTriangles, 0);
    expect(Math.abs(perTile - stats.shadowTriangles)).toBeLessThan(stats.tiles.length);
  });

  it('ne retire que des faces qu’aucune caméra du jeu ne voit de face', () => {
    const pitch = HARVEST_LOOK.semis.minPitchDeg ?? null;
    expect(pitch).not.toBeNull();
    // La caméra du jeu ne descend jamais sous la plongée retenue (marge comprise).
    expect(pitch ?? 90).toBeLessThanOrEqual(RENDER_SETTINGS.camera.pitchNearDeg);
    expect(pitch ?? 90).toBeLessThanOrEqual(RENDER_SETTINGS.camera.pitchFarDeg);
    // Sur les vrais arbres semés: chaque face retirée tourne le dos à toutes les caméras du jeu,
    // quel que soit le cap; les faces gardées sont toutes là.
    for (const model of ['oak-tree', 'oak-tree-far', 'birch-tree-far', 'ash-tree-b-far'])
      checkFaces(model, pitch);
  });
});

function checkFaces(model: string, pitch: number | null): void {
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const source = aubrune.models.geometryOf(model);
  if (source === null) throw new Error(`modèle absent: ${model}`);
  const kept = visibleFaces(source, pitch);
  const index = source.index;
  const keptIndex = kept.index;
  if (index === null || keptIndex === null) throw new Error('géométrie sans index');
  const keys = new Set<string>();
  for (let i = 0; i < keptIndex.count; i += 3)
    keys.add(`${keptIndex.getX(i)}:${keptIndex.getX(i + 1)}:${keptIndex.getX(i + 2)}`);
  const points = source.getAttribute('position');
  let removed = 0;
  for (let i = 0; i < index.count; i += 3) {
    const key = `${index.getX(i)}:${index.getX(i + 1)}:${index.getX(i + 2)}`;
    if (keys.has(key)) continue;
    removed += 1;
    a.fromBufferAttribute(points, index.getX(i));
    b.fromBufferAttribute(points, index.getX(i + 1)).sub(a);
    c.fromBufferAttribute(points, index.getX(i + 2)).sub(a);
    const normal = b.cross(c).normalize();
    // Le pire cap est celui de la normale: on la regarde de face, à la plongée la plus basse.
    const low = Math.min(RENDER_SETTINGS.camera.pitchNearDeg, RENDER_SETTINGS.camera.pitchFarDeg);
    for (let step = 0; step <= 90; step += 1) {
      const deg = low + ((90 - low) * step) / 90;
      const p = (deg * Math.PI) / 180;
      const flat = Math.hypot(normal.x, normal.z);
      const facing = normal.y * Math.sin(p) + flat * Math.cos(p);
      expect(facing, `${model}, plongée ${String(deg)}`).toBeLessThanOrEqual(0);
    }
  }
  expect(removed).toBeGreaterThan(0);
  expect(keys.size + removed).toBe(index.count / 3);
}
