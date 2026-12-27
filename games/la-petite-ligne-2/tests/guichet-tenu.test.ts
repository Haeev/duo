// Brique `desk` (guichet tenu): du côté du public, la touche d'action parle à l'habitant qui se
// tient derrière, hors de portée; personne derrière, elle le dit. Le guichet, son meuble et son
// habitant viennent des données: la gare d'essai en reçoit un sans une ligne de moteur.
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { TEXTS } from '../src/interface/textes';
import { aimOf } from '../src/simulation/briques/visee';
import type { Sim } from '../src/simulation/noyau/pas';
import { act, contentWith, newSim, wait } from './aides-l3';
import { put } from './aides-noyau';

type Json = Record<string, unknown>;
const DESK = 'guichet-essai';
const AT = { x: 27.5, y: 27.5 } as const;
const KEEPER = 'cheffe-de-gare';

/** Un guichet tourné de `rotation`, sur un coin libre de la gare d'essai. */
function deskContent(rotation: number): Content {
  return contentWith((files) => {
    (files['lieux/essai-gare/carte.json']?.objects as Json[]).push({
      id: DESK,
      type: 'guichet-d-accueil',
      ...AT,
      rotation,
    });
  });
}

/** L'habitante à 0,9 m derrière le plateau (côté opposé à la façade), le joueur devant. */
function stage(sim: Sim, rotation: number, keeperIn: boolean): void {
  const [fx, fy] = [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ][rotation] as [number, number];
  const keeper = sim.world.places['essai-gare']?.villagers[KEEPER];
  if (keeper === undefined) throw new Error('habitante absente');
  const back = keeperIn ? 0.9 : 5;
  keeper.body.x = AT.x - fx * back;
  keeper.body.y = AT.y - fy * back;
  put(sim, 0, AT.x + fx * 1.1, AT.y + fy * 1.1, Math.atan2(-fy, -fx));
}

describe('guichet tenu', () => {
  it.each([0, 1, 2, 3])(
    'parle à qui se tient derrière, façade tournée de %i quarts',
    (rotation) => {
      const sim = newSim(deskContent(rotation));
      wait(sim, 0.1);
      stage(sim, rotation, true);
      expect(aimOf(sim, 0)).toMatchObject({
        id: DESK,
        action: 'desk',
        verb: 'Parler',
        refusal: null,
      });
      act(sim, 0, { type: 'act' });
      expect(sim.world.players[0].talk?.villager).toBe(KEEPER);
    },
  );

  it('personne derrière, ou quelqu’un du même côté: refus écrit, pas de conversation', () => {
    const sim = newSim(deskContent(0));
    wait(sim, 0.1);
    stage(sim, 0, false);
    expect(aimOf(sim, 0)).toMatchObject({ id: DESK, refusal: 'desk-empty' });
    expect(TEXTS.refusals['desk-empty']).toBeDefined();
    const keeper = sim.world.places['essai-gare']?.villagers[KEEPER];
    if (keeper === undefined) throw new Error('habitante absente');
    // À l'autre bout du guichet, du côté du public: elle attend, elle ne le tient pas.
    keeper.body.x = AT.x - 0.9;
    keeper.body.y = AT.y + 1.4;
    put(sim, 0, AT.x + 0.9, AT.y + 1.1, -Math.PI / 2);
    expect(aimOf(sim, 0)).toMatchObject({ id: DESK, refusal: 'desk-empty' });
    act(sim, 0, { type: 'act' });
    expect(sim.world.players[0].talk).toBeNull();
  });
});
