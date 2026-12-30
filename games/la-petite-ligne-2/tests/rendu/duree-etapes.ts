/**
 * Durée des étapes de fabrication des tuiles d'un grand lieu, contre la limite d'une image. Les
 * durées sont ramenées à la vitesse de la machine par un travail étalon, et chaque étape garde son
 * meilleur temps de plusieurs passages (ni compilation ni ramassage de la mémoire). Les passages
 * d'une tuile ne se suivent pas: toutes les tuiles une fois, l'étalon, puis on recommence. Une
 * machine occupée un moment ne ralentit ainsi qu'un passage, pas les six. Et le temps passé à
 * attendre un processeur pris par un autre programme ne compte pas (`stopwatch`).
 */
import { openSync, readSync } from 'node:fs';
import { BufferAttribute, BufferGeometry } from 'three';
import { expect } from 'vitest';
import { boundsSteps, drain } from '../../src/rendu/lieu/etapes';
import type { TiledPlace } from '../../src/rendu/lieu/grand-lieu';
import { TILE_SETTINGS } from '../../src/rendu/lieu/reglages-tuiles';
import { buildTile, type TileKit } from '../../src/rendu/lieu/tuile';

const PASSES = 6;
/** Durée du travail étalon (ms) sur la machine où la limite a été vérifiée (2026-12-28). */
const REFERENCE_MS = 3.4;

export function cloud(count: number): BufferGeometry {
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

/** Compteurs de l'ordonnanceur pour ce fil (Linux); absents ailleurs: l'horloge seule. */
const scheduler = ((): number | null => {
  try {
    return openSync('/proc/thread-self/schedstat', 'r');
  } catch {
    return null;
  }
})();
const line = Buffer.alloc(96);

/** Temps (ms) que ce fil a passé, depuis son départ, prêt à tourner mais sans processeur. */
function waited(): number {
  if (scheduler === null) return 0;
  const read = readSync(scheduler, line, 0, line.length, 0);
  return Number(line.toString('latin1', 0, read).split(' ')[1]) / 1e6;
}

/** Durée d'un travail (ms): `net`, ce que l'essai juge, et `clock`, l'horloge brute. */
interface Elapsed {
  readonly net: number;
  readonly clock: number;
}

/**
 * Durée (ms) d'un travail, attentes d'un processeur retirées. Les compteurs se lisent à l'intérieur
 * des deux heures: une attente mal placée allonge la durée, jamais ne la raccourcit.
 */
function stopwatch(): () => Elapsed {
  const started = performance.now();
  const before = waited();
  return () => {
    const after = waited();
    const clock = performance.now() - started;
    return { net: clock - (after - before), clock };
  };
}

function standard(geometry: BufferGeometry): number {
  let best = Infinity;
  for (let i = 0; i < 8; i++) {
    const elapsed = stopwatch();
    drain(boundsSteps(geometry));
    best = Math.min(best, elapsed().net);
  }
  return best;
}

/** Aucune étape de ces tuiles ne dépasse à elle seule la limite d'une image. */
export function expectShortSteps(place: TiledPlace, tiles: readonly number[]): void {
  const { kit } = place as unknown as { kit: TileKit };
  const work = cloud(200_000);
  let speed = standard(work);
  const best = new Map(tiles.map((tile) => [tile, [] as Elapsed[]]));
  const passes = new Map(tiles.map((tile) => [tile, [] as number[]]));
  for (let pass = 0; pass < PASSES; pass++) {
    for (const tile of tiles) time(kit, tile, best.get(tile) ?? [], passes.get(tile) ?? []);
    speed = Math.min(speed, standard(work));
  }
  const limit = TILE_SETTINGS.ring.buildMsPerFrame * Math.max(1, speed / REFERENCE_MS);
  const long: string[] = [];
  for (const tile of tiles) {
    // Une étape vue une seule fois serait jugée à froid, compilation comprise.
    expect(
      passes.get(tile)?.every((count) => count === PASSES),
      `tuile ${String(tile)}: chaque étape à chaque passage`,
    ).toBe(true);
    best.get(tile)?.forEach(({ net, clock }, step) => {
      if (net > limit)
        long.push(
          `tuile ${String(tile)}, étape ${String(step)}: ${net.toFixed(1)} net, ${clock.toFixed(1)} à l’horloge`,
        );
    });
  }
  expect(long, `limite ${limit.toFixed(1)} ms`).toEqual([]);
}

/** Un passage: la tuile fabriquée une fois, la durée de chaque étape gardée si c'est la meilleure. */
function time(kit: TileKit, tile: number, best: Elapsed[], passes: number[]): void {
  const work = buildTile(anew(kit, tile), tile);
  for (let step = 0; ; step++) {
    const elapsed = stopwatch();
    const result = work.next();
    const spent = elapsed();
    if (spent.net < (best[step]?.net ?? Infinity)) best[step] = spent;
    passes[step] = (passes[step] ?? 0) + 1;
    if (result.done !== true) continue;
    result.value.dispose();
    return;
  }
}
