// La pente de Combe-Veilleuse: la malle tombée et le poulailler vide se fouillent une seule fois,
// et le même objet, vide, reste à leur place.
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

/** Objet plein, son verbe, ce qu'on y trouve, l'objet vide qui le remplace, distance au sud. */
const FINDS = [
  ['esca-malle', 'Ouvrir', 'bobine-de-fil', 'esca-malle-vide', 1],
  ['sentier-poulailler', 'Fouiller', 'grain', 'sentier-poulailler-fouille', 1.5],
] as const;

describe('les trouvailles de la pente', () => {
  it.each(FINDS)('%s', (id, verb, item, empty, reach) => {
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
    expect(absentObjects(sim).has(empty)).toBe(true);
    send(sim, 0, { type: 'act' });
    wait(sim, 2);
    expect(countHeld(world.players[0], item)).toBeGreaterThan(0);
    // Le plein a disparu, le vide est là, à la même place et du même modèle; et pour toujours.
    for (const days of [0, 30]) {
      world.common.day += days;
      wait(sim, 0.1);
      expect(absentObjects(sim).has(id)).toBe(true);
      expect(absentObjects(sim).has(empty)).toBe(false);
    }
    const left = place.map.objects.find((o) => o.id === empty);
    if (left === undefined) throw new Error(`${empty} n'est pas posé`);
    expect(left).toMatchObject({ x: object.x, y: object.y, rotation: object.rotation });
    expect(content.props[left.type]?.model).toBe(content.props[object.type]?.model);
  });
});
