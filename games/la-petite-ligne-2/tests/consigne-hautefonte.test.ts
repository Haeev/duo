// La consigne d'Hautefonte: Gaspard Lamalle tient le comptoir, on lui parle du côté du public, et
// la nuit il n'y est plus.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { isOffstage } from '../src/etat/habitants';
import { aimOf } from '../src/simulation/briques/visee';
import type { Sim } from '../src/simulation/noyau/pas';
import { converse, HAUTEFONTE, openHautefonte, resumed, throughArrival } from './aides-hautefonte';
import { wait } from './aides-l3';
import { put } from './aides-noyau';

const DESK = 'ville-consigne-comptoir';
/** Le jour 2 est un mardi. */
const DAY = 2;

let content: Content;
let arrived: Sim;

beforeAll(async () => {
  content = await openHautefonte();
  arrived = throughArrival(content);
}, 30_000);

/** La partie reprise à cette heure: une reprise pose chacun à son poste du moment. */
function at(hour: number): Sim {
  const sim = resumed(arrived);
  sim.world.common.day = DAY;
  sim.world.minutes = hour * 60;
  const next = resumed(sim);
  wait(next, 0.5);
  return next;
}

/** Devant le comptoir (au sud), tourné vers lui. */
function atCounter(sim: Sim): void {
  const desk = content.places[HAUTEFONTE]?.map.objects.find((o) => o.id === DESK);
  if (desk === undefined) throw new Error('comptoir absent');
  put(sim, 0, desk.x, desk.y + 1.1, -Math.PI / 2);
}

describe('la consigne', () => {
  it('à 9 h, Gaspard la tient: on lui parle par-dessus le comptoir', () => {
    const sim = at(9);
    atCounter(sim);
    expect(aimOf(sim, 0)).toMatchObject({ id: DESK, action: 'desk', refusal: null });
    expect(converse(sim, 0, '').join(' ')).toContain('Lamalle');
    expect(converse(sim, 0, '').join(' ')).toContain('onze hivers');
  });

  it('à 2 h, il dort hors champ et le comptoir le dit', () => {
    const sim = at(2);
    atCounter(sim);
    const gaspard = sim.world.places[HAUTEFONTE]?.villagers.gaspard;
    expect(isOffstage(gaspard?.life?.presence)).toBe(true);
    expect(aimOf(sim, 0)).toMatchObject({ id: DESK, refusal: 'desk-empty' });
  });
});
