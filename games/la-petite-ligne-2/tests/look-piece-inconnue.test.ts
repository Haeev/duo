// `set_look`: une pièce absente du contenu chargé est refusée, une pièce connue est acceptée.
import { describe, expect, it } from 'vitest';
import { WARDROBE } from '../src/simulation/regles/recompenses';
import { act, wait } from './aides-l3';
import { newSim } from './aides';

describe('set_look et pièces', () => {
  it('refuse une pièce inconnue, accepte une pièce connue', () => {
    const sim = newSim();
    wait(sim, 0.5);
    const known = Object.values(sim.content.pieces).find(
      (piece) => !piece.tags.includes(WARDROBE.lockedTag),
    );
    if (known === undefined) throw new Error('aucune pièce libre dans le contenu');
    const look = (id: string) => ({
      shape: 'adult-f-medium',
      skin: 0,
      pieces: [{ slot: known.slot, id, colors: [] }],
    });
    const before = structuredClone(sim.world.players[0].look);

    const refused = act(sim, 0, {
      type: 'set_look',
      name: 'Essai',
      look: look('piece-qui-n-existe-pas'),
    });
    expect(refused).toContainEqual(
      expect.objectContaining({ type: 'refused', target: 'piece-qui-n-existe-pas' }),
    );
    expect(sim.world.players[0].look).toEqual(before);

    const accepted = act(sim, 0, { type: 'set_look', name: 'Essai', look: look(known.id) });
    expect(accepted.some((event) => event.type === 'refused')).toBe(false);
    expect(sim.world.players[0].look?.pieces[0]?.id).toBe(known.id);
  });
});
