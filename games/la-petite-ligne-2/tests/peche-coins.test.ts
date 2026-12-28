// Pêche (audit du 28 décembre 2026, C58): une ombre partie dans un coin n'emporte pas celles de
// même rang des autres coins du lieu.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { WorldSchema } from '../src/etat/monde';
import * as v from 'valibot';
import { restoreWorld } from '../src/sauvegarde/sauvegarde';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { shadowsNow } from '../src/simulation/peche/lecture';
import { gameContent, MEMBERS } from './aides';
import { run } from './aides-noyau';

const content = gameContent();

/** Une partie de la 0.24.0 à Aubrune, une ombre du ponton déjà partie sous son ancien nom. */
function load(): Sim {
  const file = fileURLToPath(
    new URL('./donnees/sauvegardes-0.24.0/beche-et-ombre.json', import.meta.url),
  );
  const restored = restoreWorld(
    content,
    { dataSchema: 2, data: JSON.parse(readFileSync(file, 'utf8')) as unknown },
    MEMBERS,
  );
  if (!restored.ok) throw new Error(restored.reason);
  return createSim(content, restored.world);
}

function counts(sim: Sim): Record<string, number> {
  const spots = content.places.aubrune?.def.fishing ?? [];
  return Object.fromEntries(
    spots.map((spot) => [spot.id, shadowsNow(content, sim.world, spot).length]),
  );
}

function fishingOf(sim: Sim) {
  const fishing = sim.world.places.aubrune?.fishing;
  if (fishing === undefined) throw new Error('pêche absente');
  return fishing;
}

describe('ombres par coin de pêche', () => {
  it('chaque ombre du lieu a son identifiant à elle', () => {
    const sim = load();
    const ids = (content.places.aubrune?.def.fishing ?? []).flatMap((spot) =>
      shadowsNow(content, sim.world, spot).map((s) => s.id),
    );
    expect(ids.length).toBeGreaterThan(6);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('une ombre partie d’un coin n’en retire qu’une, dans ce coin seulement', () => {
    const spots = content.places.aubrune?.def.fishing ?? [];
    expect(spots.length).toBeGreaterThan(1);
    for (const spot of spots) {
      const sim = load();
      fishingOf(sim).taken = [];
      const before = counts(sim);
      const gone = shadowsNow(content, sim.world, spot)[0];
      if (gone === undefined) continue;
      fishingOf(sim).taken = [gone.id];
      expect(counts(sim), spot.id).toEqual({ ...before, [spot.id]: (before[spot.id] ?? 0) - 1 });
      // L'état passe le schéma (sauvegarde et réseau) et tient jusqu'à la vague suivante.
      expect(v.safeParse(WorldSchema, sim.world).success).toBe(true);
      run(sim, 0.1);
      expect(fishingOf(sim).taken).toEqual([gone.id]);
    }
  });

  it('une partie de la 0.24.0 se charge avec son ancienne ombre partie, oubliée à la vague suivante', () => {
    const sim = load();
    expect(fishingOf(sim).taken).toHaveLength(1);
    sim.world.minutes += 60;
    run(sim, 0.1);
    expect(fishingOf(sim).taken).toEqual([]);
  });
});
