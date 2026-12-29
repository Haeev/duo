// Une scène et un voyage: ce que l'un déclenche pendant que l'autre est à bord ne se perd pas. La scène
// attend la descente, même si son déclencheur ne vaut plus à ce moment-là.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { Sim } from '../src/simulation/noyau/pas';
import { recall, remember } from '../src/simulation/regles/memoire';
import { rideOf } from '../src/simulation/tramway/places';
import { act, contextOf, wait } from './aides-l3';
import { HAUTEFONTE, storyFiles } from './aides-hautefonte';
import { atDoor, inTown, tramContent } from './aides-tram';

const KEY = 'essai.declencheur';
const SCENES = Object.keys(storyFiles()).flatMap((file) => {
  const id = /\/scenes\/([^/]+)\.json$/.exec(file)?.[1];
  return id === undefined ? [] : [id];
});
const BEFORE = 10 * 60 + 5;

let real: Content;
/** Le même jeu, où chaque scène part quand `KEY` dit son nom. */
let forced: Content;
beforeAll(async () => {
  real = await tramContent();
  forced = await tramContent((files) => {
    for (const id of SCENES) {
      const file = files[`lieux/${HAUTEFONTE}/scenes/${id}.json`];
      if (file === undefined) throw new Error(id);
      const when = [{ type: 'remembered', key: KEY, equals: id }];
      file.trigger = { at: null, when, repeat: 'once' };
    }
  });
}, 120_000);

const riding = (sim: Sim): boolean => rideOf(sim.world.places[HAUTEFONTE], 0) !== null;
/** Le joueur 0 monte ou descend, devant la portière. */
function door(sim: Sim, aboard: boolean): void {
  if (aboard) atDoor(sim, 0);
  wait(sim, 0.1);
  act(sim, 0, { type: 'act' });
  expect(riding(sim)).toBe(aboard);
}
/** La scène se joue-t-elle, ou s'est-elle jouée ? */
const played = (sim: Sim, id: string): boolean =>
  sim.world.common.story?.scene?.id === id ||
  recall(sim.world, `scenes.${HAUTEFONTE}.${id}`) !== null;

describe('un déclencheur vu pendant un voyage', () => {
  it.each(SCENES)('%s: attend dans la file, et se joue à la descente', (id) => {
    const sim = inTown(forced, BEFORE);
    door(sim, true);
    remember(contextOf(sim), KEY, id, 'duo');
    wait(sim, 1.5);
    expect(played(sim, id)).toBe(false);
    expect(sim.world.common.story?.queue).toEqual([id]);
    // L'étape passe: plus rien ne la déclencherait.
    remember(contextOf(sim), KEY, 'passé', 'duo');
    // Deux joueurs côte à côte: certaines scènes les veulent ensemble.
    wait(sim, 1);
    door(sim, false);
    const { x, y } = sim.world.players[0].body;
    Object.assign(sim.world.players[1].body, { x: x + 0.8, y });
    wait(sim, 1.5);
    expect(played(sim, id)).toBe(true);
    expect(sim.world.common.story?.queue).not.toContain(id);
  });

  it('« Onze portes »: l’un au cinquième, l’autre en tram; l’étape passe, la scène n’est pas perdue', () => {
    const sim = inTown(real, BEFORE);
    door(sim, true);
    remember(contextOf(sim), 'hautefonte.acte1.escalier', 'ouvert', 'duo');
    const landing = real.places[HAUTEFONTE]?.map.points['palier-cinquieme'];
    if (landing === undefined) throw new Error('palier');
    Object.assign(sim.world.players[1].body, { x: landing.x, y: landing.y });
    wait(sim, 1.5);
    expect(played(sim, 'onze-portes')).toBe(false);
    remember(contextOf(sim), 'hautefonte.acte1.escalier', 'fait', 'duo');
    wait(sim, 1);
    door(sim, false);
    wait(sim, 1.5);
    expect(played(sim, 'onze-portes')).toBe(true);
    // Les rôles sont ceux qu'elle aurait eus sans le voyage.
    const calm = inTown(real, BEFORE);
    remember(contextOf(calm), 'hautefonte.acte1.escalier', 'ouvert', 'duo');
    Object.assign(calm.world.players[1].body, { x: landing.x, y: landing.y });
    wait(calm, 1.5);
    expect(calm.world.common.story?.scene?.id).toBe('onze-portes');
    expect(sim.world.common.story?.scene?.roleA).toBe(calm.world.common.story?.scene?.roleA);
  });
});
