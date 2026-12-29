// L'appui nommé, chez l'hôte: refusé, il ne fait rien d'autre (KF05); en service, la cible nommée se
// cherche comme ailleurs (KF08).
import { describe, expect, it } from 'vitest';
import { aimOf } from '../src/simulation/briques/visee';
import type { Sim } from '../src/simulation/noyau/pas';
import { postObjects } from '../src/simulation/service/offres';
import { newSim } from './aides';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { act, contentWith } from './aides-l3';
import { brasserieAt, SERVICE_ID, takeAprons } from './aides-midi';

describe('KF05: filet ou appareil photo en main', () => {
  const partie = (outil: string): Sim => {
    const sim = newSim(contentWith(() => undefined));
    const [moi] = sim.world.players;
    moi.toolbar[0] = { item: outil, count: 1 };
    moi.selected = 0;
    moi.body = { x: 30, y: 30, facing: 0, speed: 0 };
    expect(aimOf(sim, 0)).toBeNull();
    return sim;
  };

  it.each(['filet', 'appareil-photo'])('%s: un appui refusé ne le fait pas partir', (outil) => {
    const refuse = partie(outil);
    const events = act(refuse, 0, { type: 'act', target: 'sol-901' });
    expect(events.map((e) => e.type)).toEqual(['refused']);
    expect(refuse.world.players[0].gesture).toBeNull();
    // Sans cible nommée, la touche sert l'outil, comme avant.
    const sert = partie(outil);
    const effets = act(sert, 0, { type: 'act' });
    expect(effets.length + (sert.world.players[0].gesture === null ? 0 : 1)).toBeGreaterThan(0);
  });
});

describe('KF08: en service de restaurant', () => {
  it('le meuble nommé se vise dès qu’il est à portée, même si un autre passe devant', async () => {
    const content = await openHautefonte();
    const sim = brasserieAt(content, 720, { seed: 7 });
    takeAprons(sim, 0);
    const def = content.places[HAUTEFONTE]?.services[SERVICE_ID];
    if (def === undefined) throw new Error('service absent');
    const { body } = sim.world.players[1];
    const place = content.places[HAUTEFONTE];
    let autres = 0;
    for (const id of postObjects(def, 'cuisine')) {
      const o = place?.map.objects.find((m) => m.id === id);
      if (o === undefined) continue;
      for (const [dx, dy, facing] of [
        [0, 1.2, -Math.PI / 2],
        [0.6, 1.2, -Math.PI / 2],
        [-0.6, 1.2, -Math.PI / 2],
        [1.2, 0, Math.PI],
        [-1.2, 0, 0],
        [0, -1.2, Math.PI / 2],
      ] as const) {
        Object.assign(body, { x: o.x + dx, y: o.y + dy, facing });
        const devant = aimOf(sim, 1);
        const nomme = aimOf(sim, 1, undefined, id);
        expect([id, null]).toContain(nomme?.id ?? null);
        if (devant?.id === id) expect(nomme).toEqual(devant);
        else if (nomme !== null) autres += 1;
      }
    }
    expect(autres).toBeGreaterThan(0);
  });
});
