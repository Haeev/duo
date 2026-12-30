// Une tuile se fabrique par étapes, et le moteur ne relit l'horloge qu'entre deux étapes (relecture
// JR04, CJ10): aucune ne doit dépasser à elle seule la limite d'une image, sur les tuiles les plus
// lourdes des deux grands lieux. Les durées sont ramenées à la vitesse de la machine par un travail
// étalon, et chaque étape garde son meilleur temps de plusieurs passages (ni compilation ni ramassage
// de la mémoire).
// Ce qu'il ne juge donc pas: en jeu, la toute première découpe d'un bâtiment se fait à froid (3,6 ms
// relevées une fois, isolée, le 2026-12-30). À regarder chez le client, touche F9, à la première
// arrivée près de la halte ou du lavoir.
import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { boundsSteps, drain, joinSteps, Numbers } from '../../src/rendu/lieu/etapes';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { buildTile, type TileKit } from '../../src/rendu/lieu/tuile';
import { gameContent } from '../aides';
import { openHautefonte } from '../aides-hautefonte';
import { buildPlace } from './tuiles-aubrune';

const PASSES = 6;
/** Durée du travail étalon (ms) sur la machine où la limite a été vérifiée (2026-12-28). */
const REFERENCE_MS = 3.4;

/** Tuiles aux plus longues étapes d'avant (lit de voie, dallages, relief, façades). */
const HEAVY = {
  aubrune: [42, 50, 66, 67],
  hautefonte: [133, 148, 150, 178, 181, 241],
} as const;

function cloud(count: number): BufferGeometry {
  const array = Float32Array.from({ length: count * 3 }, (_, i) => Math.sin(i * 12.9898) * 100);
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(array, 3));
  return geometry.setIndex([0, 1, 2]);
}

/**
 * La même tuile, ses bâtiments jamais découpés: la découpe se garde d'une fabrication à l'autre, et ses
 * étapes ne se jouaient qu'au premier passage.
 */
function anew(kit: TileKit, tile: number): TileKit {
  const models = (kit.models?.get(tile) ?? []).map((b) => ({ ...b, geometry: b.geometry.clone() }));
  return { ...kit, models: new Map([[tile, models]]) };
}

function standard(): number {
  const geometry = cloud(200_000);
  let best = Infinity;
  for (let i = 0; i < 8; i++) {
    const started = performance.now();
    drain(boundsSteps(geometry));
    best = Math.min(best, performance.now() - started);
  }
  return best;
}

describe('étapes de fabrication d’une tuile', () => {
  it.each(Object.keys(HEAVY) as (keyof typeof HEAVY)[])(
    'aucune ne dépasse la limite d’une image: %s',
    async (id) => {
      const content = id === 'aubrune' ? gameContent() : await openHautefonte();
      const { place } = await buildPlace(content, id);
      const { kit } = place as unknown as { kit: TileKit };
      const limit = TILE_SETTINGS.ring.buildMsPerFrame * Math.max(1, standard() / REFERENCE_MS);
      const long: string[] = [];
      for (const tile of HEAVY[id]) {
        const best: number[] = [];
        const passes: number[] = [];
        for (let pass = 0; pass < PASSES; pass++) {
          const work = buildTile(anew(kit, tile), tile);
          for (let step = 0; ; step++) {
            const started = performance.now();
            const result = work.next();
            best[step] = Math.min(best[step] ?? Infinity, performance.now() - started);
            passes[step] = (passes[step] ?? 0) + 1;
            if (result.done !== true) continue;
            result.value.dispose();
            break;
          }
        }
        // Une étape vue une seule fois serait jugée à froid, compilation comprise.
        expect(
          passes.every((count) => count === PASSES),
          `tuile ${String(tile)}: chaque étape à chaque passage`,
        ).toBe(true);
        best.forEach((ms, step) => {
          if (ms > limit)
            long.push(`tuile ${String(tile)}, étape ${String(step)}: ${ms.toFixed(1)}`);
        });
      }
      expect(long, `limite ${limit.toFixed(1)} ms`).toEqual([]);
    },
    20_000,
  );

  it('une liste par blocs rend les nombres qu’on y a mis', () => {
    const list = new Numbers();
    for (let i = 0; i < 100_000; i += 3) list.push(i, i + 1, i + 2);
    list.set(20_000, -1);
    const copy = drain(list.copyTo(new Uint32Array(list.length)));
    expect(copy.length).toBe(100_002);
    expect([copy[0], copy[8191], copy[8192], copy[100_001]]).toEqual([0, 8191, 8192, 100_001]);
    expect(list.at(20_000)).toBe(-1);
    expect(list.at(20_001)).toBe(20_001);
  });

  it('une petite liste reste petite, et garde ses nombres en grandissant', () => {
    const list = new Numbers();
    for (let i = 0; i < 300; i++) list.push(i);
    // Une case de mur: cinq listes de quelques centaines de nombres, pas 64 Ko chacune.
    expect(list.bytes).toBeLessThanOrEqual(4096);
    for (let i = 300; i < 9000; i++) {
      list.push(i);
      if (i % 7 === 0) expect(list.at(i - 299)).toBe(i - 299);
    }
    expect(list.bytes).toBe(2 * 8192 * 8);
    const copy = drain(list.copyTo(new Float32Array(list.length)));
    expect(copy.every((value, i) => value === i)).toBe(true);
    const small = new Numbers();
    small.push(...Array.from({ length: 256 }, (_, i) => i));
    expect([...drain(small.copyTo(new Uint32Array(256)))].at(-1)).toBe(255);
  });

  it('les bornes et la réunion par étapes sont celles de Three.js', () => {
    const [a, b] = [cloud(9_000), cloud(20_000)];
    const whole = new BufferGeometry();
    drain(joinSteps([a, b], whole));
    const same = whole.clone();
    same.computeBoundingBox();
    same.computeBoundingSphere();
    expect(whole.boundingBox).toEqual(same.boundingBox);
    expect(whole.boundingSphere?.center).toEqual(same.boundingSphere?.center);
    expect(whole.boundingSphere?.radius).toBeCloseTo(same.boundingSphere?.radius ?? 0, 6);
    expect(whole.getAttribute('position').count).toBe(29_000);
    expect([...(whole.index?.array ?? [])]).toEqual([0, 1, 2, 9_000, 9_001, 9_002]);
  });
});
