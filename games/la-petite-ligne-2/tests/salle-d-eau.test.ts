// Salle d'eau de la maison du garde (plan de fin d'Aubrune, 3.3): proposée par Basile une fois la
// cuisine faite, payée à l'ardoise de chantier (120 €, 2 planches, 6 pierres), une douche qui remet
// l'hygiène à 100 en 3 s, et le savon parfumé de la mercerie qui porte le bonus « Soigné » à 1,25
// tant que l'hygiène reste dans son palier.
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { HousingState } from '../src/etat/logement';
import { modifiersOf } from '../src/simulation/besoins/jauges';
import { scentOf } from '../src/simulation/besoins/parfum';
import type { Sim } from '../src/simulation/noyau/pas';
import { applyEffect } from '../src/simulation/regles/effets';
import { remember } from '../src/simulation/regles/memoire';
import { addItem, countItem } from '../src/simulation/sac/inventaire';
import { newSim } from './aides';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { visitObject } from './aides-visite';

const HOUSE = 'maison-du-garde';
const ROOM = 'salle-d-eau';
const SITE = 'maison-chantier-salle-d-eau';
const SHOWER = 'maison-douche';
const SHOP = 'mercerie-merigot';

const content: Content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});

function housing(sim: Sim): HousingState {
  const state = sim.world.places.aubrune?.housing?.[HOUSE];
  if (state === undefined) throw new Error('maison absente');
  return state;
}

function refusals(events: Sim['events']): string[] {
  return events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));
}

/** Aubrune à 10 h, la salle et la cuisine faites (pièce restaurée, fait retenu comme le moteur). */
function kitchenDone(): Sim {
  const sim = newSim(content);
  wait(sim, 0.2);
  for (const id of ['salle', 'cuisine']) {
    const room = housing(sim).rooms[id];
    if (room === undefined) throw new Error(`pièce absente: ${id}`);
    room.state = 'restored';
    remember(contextOf(sim), `aubrune.${HOUSE}.${id}`, 'restored', 'duo');
  }
  wait(sim, 0.1);
  return sim;
}

/** Salle d'eau faite, sans passer par le chantier (pour la douche et le savon). */
function showerReady(): Sim {
  const sim = kitchenDone();
  const room = housing(sim).rooms[ROOM];
  if (room === undefined) throw new Error('salle d’eau absente');
  room.state = 'restored';
  remember(contextOf(sim), `aubrune.${HOUSE}.${ROOM}`, 'restored', 'duo');
  wait(sim, 0.1);
  return sim;
}

/** Douche complète du joueur 0, depuis une hygiène à 0. Rend l'hygiène à 2,9 s et à 3,1 s. */
function shower(sim: Sim): [number, number] {
  visitObject(sim, 0, SHOWER);
  const me = sim.world.players[0];
  me.needs.hygiene = 0;
  expect(act(sim, 0, { type: 'act' })).toContainEqual({
    type: 'gesture_started',
    player: 0,
    clip: 'wash',
    target: SHOWER,
  });
  wait(sim, 2.9);
  const early = me.needs.hygiene;
  wait(sim, 0.2);
  const done = me.needs.hygiene;
  wait(sim, 0.5);
  return [early, done];
}

describe('salle d’eau de la maison du garde', () => {
  it('Basile en donne le devis une fois la cuisine faite', () => {
    const devis = content.places.aubrune?.dialogues.find(
      (d) => d.id === 'basile-devis-salle-d-eau',
    );
    expect(devis?.when).toContainEqual({ type: 'remembered', key: `aubrune.${HOUSE}.cuisine` });
    const writes = Object.values(devis?.nodes ?? {}).flatMap((node) =>
      node.kind === 'effects' ? node.effects : [],
    );
    expect(writes).toContainEqual(
      expect.objectContaining({ type: 'remember', key: 'aubrune.maison.salle-d-eau' }),
    );
    const room = content.places.aubrune?.housings[HOUSE]?.rooms.find((r) => r.id === ROOM);
    expect(room?.requires).toEqual(['cuisine']);
    expect(room?.stages[0]?.cost).toBe(12_000);
  });

  it('se paie à l’ardoise avec 120 € et les matériaux; sans le devis ou sans l’argent, refus propre', () => {
    const sim = kitchenDone();
    const me = sim.world.players[0];
    visitObject(sim, 0, SITE);
    const pay = (): string[] =>
      refusals(act(sim, 0, { type: 'housing_pay', housing: HOUSE, room: ROOM }));
    // Pas encore de devis de Basile.
    me.money = 12_000;
    expect(pay()).toEqual(['room-story-not-yet']);
    remember(contextOf(sim), 'aubrune.maison.salle-d-eau', true, 'duo');

    addItem(sim.content, me, 'planche', 2);
    addItem(sim.content, me, 'pierre', 6);
    act(sim, 0, { type: 'housing_supply', housing: HOUSE, room: ROOM });
    expect(housing(sim).rooms[ROOM]?.delivered).toEqual({ planche: 2, pierre: 6 });

    // Un centime de moins: rien n'est pris.
    sim.world.common.chest = 0;
    sim.world.players[1].money = 0;
    me.money = 11_999;
    expect(pay()).toEqual(['not-enough-money']);
    expect(me.money).toBe(11_999);
    expect(housing(sim).rooms[ROOM]?.paid).toBe(0);

    me.money = 12_000;
    expect(pay()).toEqual([]);
    expect(me.money).toBe(0);
    act(sim, 0, { type: 'housing_work', housing: HOUSE, room: ROOM, on: true });
    wait(sim, 24.2);
    expect(housing(sim).rooms[ROOM]?.state).toBe('restored');
    expect(sim.world.progress.memory[`aubrune.${HOUSE}.${ROOM}`]?.v).toBe('restored');
  });

  it('la douche remet l’hygiène à 100 en 3 s; sans savon, le bonus Soigné reste à 1,2', () => {
    const sim = showerReady();
    const [early, done] = shower(sim);
    expect(early).toBeLessThan(100);
    // La jauge s'use aussi pendant le geste (1 point par minute): 99,95, affiché 100.
    expect(Math.round(done)).toBe(100);
    expect(sim.world.players[0].tiers.hygiene).toBe('bonus');
    expect(scentOf(sim.world, 0)).toBeNull();
    expect(modifiersOf(sim.content, sim.world, 0).bond).toBeCloseTo(1.2, 5);
  });

  it('le savon de la mercerie, usé à la douche, porte le bonus Soigné à 1,25 tant que l’hygiène tient', () => {
    const sim = showerReady();
    const me = sim.world.players[0];
    const counter = sim.content.places.aubrune?.map.objects.find(
      (o) => o.type === 'comptoir-mercerie',
    );
    if (counter === undefined) throw new Error('comptoir de la mercerie absent');
    visitObject(sim, 0, counter.id);
    applyEffect(contextOf(sim), 0, { type: 'open_shop', shop: SHOP });
    me.money = 1_000;
    const bought = act(sim, 0, {
      type: 'shop_buy',
      shop: SHOP,
      item: 'savon-parfume',
      count: 1,
      chest: false,
    });
    expect(refusals(bought)).toEqual([]);
    expect(me.money).toBe(1_000 - 150);
    expect(countItem(me, 'savon-parfume')).toBe(1);

    shower(sim);
    expect(countItem(me, 'savon-parfume')).toBe(0);
    expect(scentOf(sim.world, 0)).toBe(1.25);
    expect(modifiersOf(sim.content, sim.world, 0).bond).toBeCloseTo(1.25, 5);
    // L'autre joueur, qui ne s'est pas lavé au savon, n'en profite pas.
    expect(scentOf(sim.world, 1)).toBeNull();

    // Sous le palier « Soigné », le parfum s'en va.
    me.needs.hygiene = 40;
    wait(sim, 0.1);
    expect(scentOf(sim.world, 0)).toBeNull();
    expect(modifiersOf(sim.content, sim.world, 0).bond).toBeCloseTo(1, 5);
  });

  it('une partie commencée avant la salle d’eau la reçoit, pas encore bâtie, chantier jouable', () => {
    const sim = kitchenDone();
    const state = housing(sim);
    state.rooms = Object.fromEntries(Object.entries(state.rooms).filter(([id]) => id !== ROOM));
    wait(sim, 0.1);
    expect(housing(sim).rooms[ROOM]?.state).toBe('absent');
  });
});
