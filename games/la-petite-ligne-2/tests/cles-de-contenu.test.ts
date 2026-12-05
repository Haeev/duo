// Clés de contenu nommées comme des propriétés d'objet (`constructor`, `toString`, `__proto__`):
// une pièce portée sous ce nom ne doit ni faire planter la simulation, ni passer la validation.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { Look } from '../src/donnees/schemas/personnage';
import type { Condition } from '../src/donnees/schemas/regles';
import { evaluate } from '../src/simulation/regles/conditions';
import { lockedPieceOf } from '../src/simulation/regles/recompenses';
import { contentWith } from './aides-l3';
import { newSim } from './aides';

const content = contentWith(() => undefined);
// `IdSchema` n'accepte que des minuscules: `constructor` est le seul nom d'Object.prototype permis.
const NAMES = ['constructor'];

describe('clés de contenu proches du prototype', () => {
  it.each(NAMES)('une pièce « %s » portée ne plante ni la condition ni le déblocage', (name) => {
    const sim = newSim(content);
    sim.world.players[0].look = {
      shape: 'adult-f-medium',
      skin: 0,
      pieces: [{ slot: 'hat', id: name, colors: [] }],
    };
    const actor: PlayerIndex = 0;
    const ctx = { world: sim.world, content, actor };
    const tag: Condition = { type: 'wears_tag', tag: 'mercerie' };
    const piece: Condition = { type: 'wears_piece', pieces: ['hat-cap'] };
    expect(() => evaluate(ctx, tag)).not.toThrow();
    expect(evaluate(ctx, tag)).toBe(false);
    expect(evaluate(ctx, piece)).toBe(false);
    const look: Look = {
      shape: 'adult-f-medium',
      skin: 0,
      pieces: [{ slot: 'hat', id: name, colors: [] }],
    };
    expect(() => lockedPieceOf(sim.world, content.pieces, look, 0)).not.toThrow();
  });

  it.each(NAMES)('la validation refuse une condition qui cite la pièce « %s »', (name) => {
    const load = (): unknown =>
      contentWith((files) => {
        files['lieux/aubrune/dialogues/odette-cle-test.json'] = {
          schema: 1,
          id: 'odette-cle-test',
          villager: 'odette',
          priority: 40,
          when: [{ type: 'wears_piece', pieces: [name] }],
          once: 'player',
          start: 's',
          nodes: {
            s: { kind: 'line', speaker: 'odette', text: 'Essai.', emote: null, next: null },
          },
        };
      });
    expect(load).toThrow(`pièce de tenue inconnue « ${name} »`);
  });
});
