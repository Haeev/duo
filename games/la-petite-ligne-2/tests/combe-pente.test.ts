// La pente de Combe-Veilleuse: la malle tombée et le poulailler vide se fouillent une seule fois,
// restent en place, et disent ensuite qu'il n'y a plus rien.
import { beforeAll, describe, expect, it } from 'vitest';
import { aimOf } from '../src/simulation/briques/visee';
import { absentObjects } from '../src/simulation/lieux/index';
import { createPlaceState } from '../src/simulation/noyau/monde';
import { countHeld } from '../src/simulation/regles/conditions';
import { newSim } from './aides';
import { buildCombe, COMBE, type Combe } from './aides-combe';
import { wait } from './aides-l3';
import { put, send } from './aides-noyau';

let combe: Combe;
beforeAll(async () => {
  combe = await buildCombe();
});

/** Objet posé, verbe, objet trouvé, texte une fois vide, distance au sud d'où on le fouille. */
const FINDS = [
  ['esca-malle', 'Ouvrir', 'bobine-de-fil', 'Plus rien dedans', 1],
  ['sentier-poulailler', 'Fouiller', 'grain', 'Plus un grain', 1.5],
] as const;

describe('les trouvailles de la pente', () => {
  it.each(FINDS)('%s', (id, verb, item, emptyText, reach) => {
    const { content, place } = combe;
    const object = place.map.objects.find((o) => o.id === id);
    if (object === undefined) throw new Error(`${id} n'est pas posé`);
    const sim = newSim(content);
    const { world } = sim;
    world.places[COMBE] = createPlaceState(content, place);
    world.common.place = COMBE;
    world.common.phase = 'day';
    world.common.travel = null;
    const facing = (): void => {
      put(sim, 0, object.x, object.y + reach, -Math.PI / 2);
      put(sim, 1, 73, 209, 0);
    };
    facing();
    wait(sim, 0.1);
    expect(aimOf(sim, 0)).toMatchObject({ id, verb, refusal: null });
    send(sim, 0, { type: 'act' });
    wait(sim, 2);
    expect(countHeld(world.players[0], item)).toBeGreaterThan(0);
    expect(absentObjects(sim).has(id)).toBe(false);
    facing();
    world.common.day += 30;
    wait(sim, 0.1);
    expect(aimOf(sim, 0)).toMatchObject({ id, refusal: 'not-yet-back' });
    // Le mot de la bulle, une fois l'objet vide, est celui de la fiche.
    const brick = content.props[object.type]?.bricks.find((b) => b.brick === 'harvest');
    if (brick?.brick !== 'harvest') throw new Error(`${id} ne se fouille pas`);
    expect(content.resources[brick.resource]?.takenText).toBe(emptyText);
  });
});
