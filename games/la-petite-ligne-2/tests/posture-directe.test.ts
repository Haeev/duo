// `postureOf` ne reparcourt plus tout le lieu: elle garde la liste des meubles à places. Elle doit
// rendre exactement ce que rendait le parcours complet, recopié ici, dans une partie jouée.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createHost } from '../src/reseau/hote';
import { createGuest } from '../src/reseau/invite';
import { postureOf, settle, standUp, type Posture } from '../src/simulation/briques/postures';
import { idleInput } from '../src/simulation/noyau/entrees';
import { findProp, type ReadPlace } from '../src/simulation/noyau/obstacles';
import { step, type Sim } from '../src/simulation/noyau/pas';
import { gameContent, MEMBERS, newSim } from './aides';
import { HAUTEFONTE, openHautefonte, resumed, throughArrival } from './aides-hautefonte';
import { act, contextOf, wait } from './aides-l3';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { aubruneContent, AUBRUNE, quietAubrune, reopen } from './aides-scenes';

/** Le parcours d'avant, tel quel: la référence. */
function parcours(place: ReadPlace, player: PlayerIndex): Posture | null {
  for (const object in place.objects) {
    const states = place.objects[object];
    if (states === undefined) continue;
    for (const kind of ['sit', 'sleep'] as const) {
      const seat = states[kind]?.indexOf(player) ?? -1;
      if (seat >= 0) return { object, kind, seat };
    }
  }
  return null;
}

/** Les deux joueurs, dans chaque lieu connu de la partie. */
function pareil(places: Readonly<Record<string, ReadPlace | undefined>>): void {
  for (const place of Object.values(places)) {
    if (place === undefined) continue;
    for (const player of [0, 1] as const)
      expect(postureOf(place, player)).toEqual(parcours(place, player));
  }
}

/** Assoit ou couche sur des meubles du lieu, relève, et compare à chaque geste. */
function jouer(sim: Sim, lieu: string): number {
  const place = sim.world.places[lieu];
  const content = sim.content.places[lieu];
  if (place === undefined || content === undefined) throw new Error(lieu);
  sim.world.common.place = lieu;
  let joues = 0;
  for (const [id, states] of Object.entries(place.objects)) {
    for (const kind of ['sit', 'sleep'] as const) {
      const seats = states[kind];
      const prop = seats === undefined ? null : findProp(content, place, id);
      const def = prop === null ? undefined : sim.content.props[prop.type];
      if (seats === undefined || prop === null || def === undefined || joues >= 12) continue;
      const player = (joues % 2) as PlayerIndex;
      standUp(contextOf(sim), player);
      pareil(sim.world.places);
      settle(contextOf(sim), player, prop, def, seats, seats.length - 1);
      expect(postureOf(place, player)).toEqual({ object: id, kind, seat: seats.length - 1 });
      pareil(sim.world.places);
      joues++;
    }
  }
  return joues;
}

describe('la posture rendue est celle du parcours complet', () => {
  let ville: Content;
  beforeAll(async () => {
    ville = await openHautefonte();
  }, 120_000);

  it('à Aubrune: s’asseoir, se coucher, se lever, reprendre la sauvegarde', () => {
    const sim = quietAubrune(aubruneContent());
    pareil(sim.world.places);
    expect(jouer(sim, AUBRUNE)).toBe(12);
    const repris = reopen(sim);
    pareil(repris.world.places);
    expect(jouer(repris, AUBRUNE)).toBe(12);
    standUp(contextOf(repris), 0);
    standUp(contextOf(repris), 1);
    pareil(repris.world.places);
  });

  it('à Hautefonte: montée depuis Aubrune (changer de lieu), assis, relevé, sauvegarde', () => {
    const sim = resumed(throughArrival(ville));
    expect(Object.keys(sim.world.places)).toEqual(expect.arrayContaining([AUBRUNE, HAUTEFONTE]));
    pareil(sim.world.places);
    expect(jouer(sim, HAUTEFONTE)).toBe(12);
    const repris = resumed(sim);
    pareil(repris.world.places);
    expect(jouer(repris, HAUTEFONTE)).toBe(12);
  }, 120_000);

  it('un meuble posé en cours de partie est vu, et son rangement aussi', () => {
    const PLACE = 'essai-gare';
    const HOUSE = 'maison-essai';
    const sim = newSim(gameContent());
    wait(sim, 1 / 30);
    const house = sim.world.places[PLACE]?.housing?.[HOUSE];
    if (house === undefined) throw new Error('logement absent');
    for (const room of Object.values(house.rooms)) room.state = 'restored';
    sim.world.players[0].body = { x: 29.5, y: 11, facing: 0, speed: 0 };
    pareil(sim.world.places);
    act(sim, 0, { type: 'deco_mode', housing: HOUSE, on: true });
    act(sim, 0, {
      type: 'deco_take',
      housing: HOUSE,
      prop: 'chaise-essai',
      x: 29.5,
      y: 9.5,
      rotation: 0,
    });
    act(sim, 0, { type: 'deco_drop', housing: HOUSE });
    const place = sim.world.places[PLACE];
    const content = sim.content.places[PLACE];
    const chaise = place?.placed.find((p) => p.type === 'chaise-essai');
    if (place === undefined || content === undefined || chaise === undefined)
      throw new Error('chaise non posée');
    const prop = findProp(content, place, chaise.id);
    const def = sim.content.props[chaise.type];
    const seats = place.objects[chaise.id]?.sit;
    if (prop === null || def === undefined || seats === undefined) throw new Error('sans place');
    settle(contextOf(sim), 1, prop, def, seats, 0);
    expect(postureOf(place, 1)).toEqual({ object: chaise.id, kind: 'sit', seat: 0 });
    pareil(sim.world.places);
    standUp(contextOf(sim), 1);
    act(sim, 0, { type: 'deco_store', housing: HOUSE, prop: chaise.id });
    expect(place.objects[chaise.id]).toBeUndefined();
    pareil(sim.world.places);
  });

  it('chez l’invité, puis chez un invité qui quitte et revient', () => {
    const content = gameContent();
    const sim = newSim(content);
    const clock = { now: 0 };
    const link = createVirtualLink(
      { latencyMs: 20, jitterMs: 5, lossPercent: 0 },
      11,
      () => clock.now,
    );
    const host = createHost(sim, link.host, memoryLog(), 0, { advance: step });
    const join = () => createGuest(content, link.guest, MEMBERS[1].id, { now: () => clock.now });
    let guest = join();
    let seq = 0;
    const tourner = (n: number): void => {
      for (let i = 0; i < n; i++) {
        clock.now += 1000 / 30;
        link.deliver(clock.now);
        host.step(idleInput(0));
        guest.step(idleInput((seq += 1)));
        link.deliver(clock.now);
      }
    };
    tourner(40);
    const place = sim.world.places['essai-gare'];
    const siege = Object.entries(place?.objects ?? {}).find(([, o]) => o.sit !== undefined);
    if (siege?.[1].sit === undefined) throw new Error('aucun siège');
    const vu = (): ReadPlace => {
      const seen = guest.world()?.places['essai-gare'];
      if (seen === undefined) throw new Error('invité sans lieu');
      return seen;
    };
    const assis = { object: siege[0], kind: 'sit', seat: 0 };
    // Une lecture avant qu'on s'assoie: la liste gardée ne doit pas figer la réponse.
    expect(postureOf(vu(), 1)).toBeNull();
    siege[1].sit[0] = 1;
    sim.revisions.place += 1;
    tourner(60);
    expect(postureOf(vu(), 1)).toEqual(assis);
    pareil({ vu: vu() });
    guest.dispose();
    guest = join();
    host.resume();
    tourner(90);
    expect(postureOf(vu(), 1)).toEqual(assis);
    pareil({ vu: vu() });
    guest.dispose();
    host.dispose();
  });
});
