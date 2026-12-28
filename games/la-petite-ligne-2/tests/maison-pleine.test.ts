// La maison pleine (C14): la limite de meubles posés se dit à la sortie de l'inventaire et à la
// pose; une partie de la 0.24.0 qui la dépasse se charge, le surplus rangé à l'inventaire.
import * as v from 'valibot';
import { describe, expect, it, vi } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { PLACED_MAX } from '../src/etat/lieu';
import { WorldSchema } from '../src/etat/monde';
import { createHost } from '../src/reseau/hote';
import { createGuest } from '../src/reseau/invite';
import { createKeyedAssembler, keyedParts } from '../src/reseau/par-cles';
import { readSave } from '../src/sauvegarde/format';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { ensureHousings } from '../src/simulation/logement/etat';
import { idleInput } from '../src/simulation/noyau/entrees';
import type { Sim } from '../src/simulation/noyau/pas';
import { createSim } from '../src/simulation/noyau/pas';
import { gameContent, MEMBERS, newSim } from './aides';
import { act, wait } from './aides-l3';
import { createVirtualLink, memoryLog } from './aides-reseau';

const PLACE = 'essai-gare';
const HOUSE = 'maison-essai';
const content = gameContent();

function at(sim: Sim, player: PlayerIndex, x: number, y: number): void {
  sim.world.players[player].body = { x, y, facing: 0, speed: 0 };
}

function housing(sim: Sim) {
  const state = sim.world.places[PLACE]?.housing?.[HOUSE];
  if (state === undefined) throw new Error('logement absent');
  return state;
}

function placeOf(sim: Sim) {
  const state = sim.world.places[PLACE];
  if (state === undefined) throw new Error('lieu');
  return state;
}

/** Maison restaurée, les deux joueurs dedans en mode déco, cinq chaises en réserve. */
function decoSim(): Sim {
  const sim = newSim(content);
  wait(sim, 1 / 30);
  for (const room of Object.values(housing(sim).rooms)) room.state = 'restored';
  at(sim, 0, 29.5, 11);
  at(sim, 1, 30.5, 11);
  for (const p of [0, 1] as const) act(sim, p, { type: 'deco_mode', housing: HOUSE, on: true });
  housing(sim).stock['chaise-essai'] = 5;
  return sim;
}

/** Complète `placed` jusqu'à `total` avec des cadres loin de la maison, où rien ne gêne. */
function fill(sim: Sim, total: number): void {
  const place = placeOf(sim);
  while (place.placed.length < total) {
    const n = place.nextPlacedId++;
    place.placed.push({
      id: `pose-${String(n)}`,
      type: 'cadre-essai',
      x: 3.5,
      y: 3.5,
      rotation: 0,
    });
    place.objects[`pose-${String(n)}`] = {};
  }
}

const take = (x: number, y: number) =>
  ({ type: 'deco_take', housing: HOUSE, prop: 'chaise-essai', x, y, rotation: 0 }) as const;
const drop = { type: 'deco_drop', housing: HOUSE } as const;

function refusals(events: Sim['events']): string[] {
  return events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));
}

/** Sauvegarde, relecture, puis synchronisation chez l'invité: le nombre de meubles des deux côtés. */
function saveAndShare(sim: Sim): { host: number; guest: number } {
  const snapshot = snapshotOf(sim.world);
  const restored = restoreWorld(
    content,
    { dataSchema: snapshot.dataSchema, data: JSON.parse(JSON.stringify(snapshot.data)) as unknown },
    MEMBERS,
  );
  if (!restored.ok) throw new Error(restored.reason);
  expect(restored.notice).toBeNull();
  const loaded = createSim(content, restored.world);
  const clock = { now: 0 };
  const link = createVirtualLink(
    { latencyMs: 20, jitterMs: 0, lossPercent: 0 },
    3,
    () => clock.now,
  );
  const host = createHost(loaded, link.host, memoryLog(), 0);
  const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => clock.now });
  host.sendAll();
  for (let i = 0; i < 60; i++) {
    clock.now += 1000 / 30;
    link.deliver(clock.now);
    host.step(idleInput(0));
    guest.step(idleInput(i + 1));
    link.deliver(clock.now);
  }
  const seen = guest.world()?.places[PLACE]?.placed.length ?? -1;
  guest.dispose();
  return { host: placeOf(loaded).placed.length, guest: seen };
}

describe('maison pleine', () => {
  it('200 meubles se sauvegardent, se rechargent et passent chez l’invité', () => {
    const sim = decoSim();
    fill(sim, PLACED_MAX);
    expect(PLACED_MAX).toBe(200);
    expect(saveAndShare(sim)).toEqual({ host: 200, guest: 200 });
  });

  it('une partie de la 0.24.0 à 205 meubles se charge: les cinq de trop vont à l’inventaire', () => {
    const sim = decoSim();
    act(sim, 0, { type: 'deco_mode', housing: HOUSE, on: false });
    act(sim, 1, { type: 'deco_mode', housing: HOUSE, on: false });
    fill(sim, 205);
    // Le tout dernier est un coffre plein: il reste posé avec ce qu'il contient.
    const place = placeOf(sim);
    const last = place.placed.at(-1);
    if (last === undefined) throw new Error('meuble');
    place.objects[last.id] = { store: [{ item: 'planche', count: 3 }] };
    expect(v.safeParse(WorldSchema, sim.world).success).toBe(false);
    const snapshot = snapshotOf(sim.world);
    const read = readSave({ dataSchema: snapshot.dataSchema, data: snapshot.data });
    if (!read.ok) throw new Error(read.reason);
    const after = read.world.places[PLACE];
    expect(after?.placed).toHaveLength(PLACED_MAX);
    const before = housing(sim).stock['cadre-essai'] ?? 0;
    expect(after?.housing?.[HOUSE]?.stock['cadre-essai']).toBe(before + 5);
    expect(after?.objects[last.id]?.store).toEqual([{ item: 'planche', count: 3 }]);
    expect(Object.keys(after?.objects ?? {})).toHaveLength(Object.keys(place.objects).length - 5);
    // Les données lues ne sont pas modifiées, et l'invité reçoit le lieu entier.
    expect(place.placed).toHaveLength(205);
    expect(saveAndShare(sim)).toEqual({ host: 200, guest: 200 });
  });

  it('surplus d’une partie 0.24.0: une table qui porte une lampe reste, ou part après elle', () => {
    for (const [others, tableStays] of [
      [205, true],
      [0, false],
    ] as const) {
      const sim = decoSim();
      for (const p of [0, 1] as const)
        act(sim, p, { type: 'deco_mode', housing: HOUSE, on: false });
      const place = placeOf(sim);
      place.placed = [];
      // La lampe, ancienne, a été déplacée sur une table posée bien après elle.
      place.placed.push({ id: 'pose-900', type: 'lampe-essai', x: 30, y: 8, rotation: 0 });
      fill(sim, others);
      // Sans autre meuble à ranger, tout le reste est un coffre plein: lampe et table partent.
      if (others === 0)
        for (let i = 0; i < 200; i++) {
          const id = `pose-${String(1000 + i)}`;
          place.placed.push({ id, type: 'cadre-essai', x: 3.5, y: 3.5, rotation: 0 });
          place.objects[id] = { store: [{ item: 'planche', count: 1 }] };
        }
      place.placed.push({ id: 'pose-901', type: 'table-essai', x: 30, y: 8, rotation: 0 });
      const snapshot = snapshotOf(sim.world);
      const restored = restoreWorld(
        content,
        { dataSchema: snapshot.dataSchema, data: structuredClone(snapshot.data) },
        MEMBERS,
      );
      if (!restored.ok) throw new Error(restored.reason);
      const after = restored.world.places[PLACE]?.placed ?? [];
      expect(after).toHaveLength(PLACED_MAX);
      const left = after.map((p) => p.id);
      expect(left.includes('pose-901'), String(others)).toBe(tableStays);
      // Une lampe posée a toujours sa table dessous.
      if (left.includes('pose-900')) expect(left).toContain('pose-901');
    }
  });

  it('un logement neuf dans un lieu plein garde ses meubles de départ à l’inventaire', () => {
    const base = content.places[PLACE];
    const def = base?.housings[HOUSE];
    if (base === undefined || def === undefined) throw new Error('maison');
    const sim = newSim(content);
    const state = placeOf(sim);
    delete state.housing;
    state.placed = [];
    fill(sim, PLACED_MAX - 1);
    const furnished = [
      { prop: 'chaise-essai', x: 29.5, y: 9.5, rotation: 0 as const },
      { prop: 'chaise-essai', x: 30.5, y: 9.5, rotation: 0 as const },
    ];
    const place = { ...base, housings: { [HOUSE]: { ...def, furnished } } };
    ensureHousings(content, sim.world.players, place, state, 1);
    expect(state.placed).toHaveLength(PLACED_MAX);
    expect(housing(sim).stock['chaise-essai']).toBe((def.stock['chaise-essai'] ?? 0) + 1);
  });

  it('le 201e est refusé à la sortie de l’inventaire, rien n’est perdu', () => {
    const sim = decoSim();
    fill(sim, PLACED_MAX);
    expect(refusals(act(sim, 0, take(29.5, 9.5)))).toEqual(['deco-house-full']);
    expect(housing(sim).held[0]).toBeNull();
    expect(housing(sim).stock['chaise-essai']).toBe(5);
  });

  it('le 201e est refusé à la pose aussi, le meuble reste en main et s’annule', () => {
    const sim = decoSim();
    fill(sim, PLACED_MAX - 1);
    act(sim, 0, take(29.5, 9.5));
    fill(sim, PLACED_MAX);
    expect(refusals(act(sim, 0, drop))).toEqual(['deco-house-full']);
    expect(placeOf(sim).placed).toHaveLength(PLACED_MAX);
    expect(housing(sim).held[0]?.type).toBe('chaise-essai');
    act(sim, 0, { type: 'deco_cancel', housing: HOUSE });
    expect(housing(sim).stock['chaise-essai']).toBe(5);
  });

  it('à 199, le meuble que l’autre tient compte déjà', () => {
    const sim = decoSim();
    fill(sim, PLACED_MAX - 1);
    expect(refusals(act(sim, 0, take(29.5, 9.5)))).toEqual([]);
    expect(refusals(act(sim, 1, take(30.5, 9.5)))).toEqual(['deco-house-full']);
    expect(refusals(act(sim, 0, drop))).toEqual([]);
    expect(placeOf(sim).placed).toHaveLength(PLACED_MAX);
    expect(refusals(act(sim, 1, take(30.5, 9.5)))).toEqual(['deco-house-full']);
  });

  it('à 200, déplacer reste permis et ranger rouvre une place', () => {
    const sim = decoSim();
    act(sim, 0, take(29.5, 9.5));
    act(sim, 0, drop);
    const chair = placeOf(sim).placed.find((p) => p.type === 'chaise-essai');
    const id = chair?.id ?? '';
    fill(sim, PLACED_MAX);
    act(sim, 0, { type: 'deco_grab', housing: HOUSE, prop: id });
    act(sim, 0, { type: 'deco_move', housing: HOUSE, x: 30.5, y: 9.5, rotation: 0 });
    expect(refusals(act(sim, 0, drop))).toEqual([]);
    expect(placeOf(sim).placed.find((p) => p.id === id)).toMatchObject({ x: 30.5 });
    expect(refusals(act(sim, 0, { type: 'deco_store', housing: HOUSE, prop: id }))).toEqual([]);
    expect(refusals(act(sim, 0, take(29.5, 9.5)))).toEqual([]);
    expect(refusals(act(sim, 0, drop))).toEqual([]);
    expect(placeOf(sim).placed).toHaveLength(PLACED_MAX);
  });
});

describe('révision refusée chez l’invité', () => {
  it('se dit dans la console avec le champ fautif, une seule fois par champ', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const assembler = createKeyedAssembler(
      v.strictObject({ items: v.record(v.string(), v.number()) }),
    );
    for (let rev = 0; rev < 3; rev++) {
      const head = { target: 'lieu', rev, baseRev: rev - 1, tick: rev };
      for (const part of keyedParts(null, { items: { abc: 'x' } }, head, 10_000).parts)
        expect(assembler.receive(part)).toBeNull();
    }
    expect(spy).toHaveBeenCalledTimes(1);
    expect(String(spy.mock.calls[0]?.[0])).toMatch(/items\.abc.*Invalid type/s);
    spy.mockRestore();
  });
});
