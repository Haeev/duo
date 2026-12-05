// Reprise: un meuble dont le nombre de places a changé depuis la sauvegarde (revue du 2026-12-05,
// M2). Les tableaux `sit`, `sleep` et `store` sont recalés sur la donnée; les occupants restent.
import { describe, expect, it } from 'vitest';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { gameContent, MEMBERS, newSim } from './aides';

const content = gameContent();

describe('reprise: nombre de places changé', () => {
  it('recale la longueur de sit sur la donnée en gardant les occupants', () => {
    const sim = newSim(content);
    const objects = Object.entries(sim.world.places[sim.world.common.place]?.objects ?? {});
    const found = objects.find(([, s]) => (s.sit?.length ?? 0) >= 2);
    expect(found).toBeDefined();
    if (found === undefined) return;
    const [id, state] = found;
    const wanted = state.sit?.length ?? 0;
    // Sauvegardé quand le meuble n'avait qu'une place, occupée par le joueur 0.
    state.sit = [0];
    const snapshot = snapshotOf(sim.world, content);
    const loaded = {
      dataSchema: snapshot.dataSchema,
      data: JSON.parse(JSON.stringify(snapshot.data)) as unknown,
    };
    const result = restoreWorld(content, loaded, MEMBERS);
    if (!result.ok) throw new Error(result.reason);
    const sit = result.world.places[sim.world.common.place]?.objects[id]?.sit;
    expect(sit?.length).toBe(wanted);
    expect(sit?.[0]).toBe(0);
  });
});
