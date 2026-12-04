// Trophées de collection: une collection complète livre le meuble déclaré par sa fiche de
// catégorie (`reward`) à l'inventaire de la maison, une seule fois, posable par le mode déco,
// sauvegardé. Une neuvième collection factice, ajoutée par les seules données, donne le sien.
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import { DATA_SCHEMA } from '../src/etat/monde';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { recordFind } from '../src/simulation/collections/registre';
import { createSim, type Sim } from '../src/simulation/noyau/pas';
import { gameContent, MEMBERS, newSim } from './aides';
import { act, contentWith, contextOf, wait } from './aides-l3';

const PLACE = 'essai-gare';
const HOUSE = 'maison-essai';
const FAKE_CATEGORY = 'jouets-factices';
const FAKE_PROP = 'trophee-factice';

type Json = Record<string, unknown>;

function withFakeCollection(files: Record<string, Json>): void {
  const book = files['commun/collections.json'];
  const entry = files['commun/carnet/fossile-d-essai.json'];
  if (book === undefined || entry === undefined) throw new Error('fiches d’essai absentes');
  (book.categories as Json[]).push({
    id: FAKE_CATEGORY,
    name: 'Jouets',
    record: null,
    reward: { prop: FAKE_PROP },
  });
  files['commun/carnet/jouet-factice.json'] = {
    ...entry,
    id: 'jouet-factice',
    category: FAKE_CATEGORY,
    source: { type: 'manual' },
  };
  files[`commun/meubles/${FAKE_PROP}.json`] = {
    schema: 1,
    id: FAKE_PROP,
    name: 'Trophée des jouets',
    model: 'stool',
    size: { w: 1, h: 1 },
    solid: true,
    placeable: true,
    series: null,
    bricks: [],
    deco: { layer: 'floor', surface: false, where: 'indoor', comfort: 1 },
  };
}

function housing(sim: Sim) {
  const state = sim.world.places[PLACE]?.housing?.[HOUSE];
  if (state === undefined) throw new Error('logement absent');
  return state;
}

function started(content: Content): Sim {
  const sim = newSim(content);
  wait(sim, 1 / 30);
  return sim;
}

describe('trophées de collection', () => {
  it('une collection finie donne son trophée une seule fois, rangé à la maison', () => {
    const content = gameContent();
    const sim = started(content);
    const ctx = contextOf(sim);
    recordFind(ctx, 0, 'fossile-d-essai');
    const granted = sim.events.filter((e) => e.type === 'trophy_granted');
    expect(granted).toEqual([
      {
        type: 'trophy_granted',
        category: 'tresors',
        place: PLACE,
        housing: HOUSE,
        prop: 'trophee-tresors',
      },
    ]);
    expect(housing(sim).stock['trophee-tresors']).toBe(1);
    // Une prise de plus, ou la même collection recomplétée: rien de plus.
    recordFind(ctx, 1, 'fossile-d-essai');
    expect(sim.events.filter((e) => e.type === 'trophy_granted')).toHaveLength(1);
    expect(housing(sim).stock['trophee-tresors']).toBe(1);
  });

  it('les 8 collections déclarent un trophée posable, distinct', () => {
    const content = gameContent();
    expect(content.book.categories).toHaveLength(8);
    const props = content.book.categories.map((c) => c.reward?.prop ?? '');
    expect(new Set(props).size).toBe(8);
    for (const id of props) {
      expect(content.props[id]?.placeable, id).toBe(true);
      expect(content.props[id]?.pourquoi, id).toBeTruthy();
    }
  });

  it('une collection factice ajoutée par les données donne son trophée, qui se pose', () => {
    const content = contentWith(withFakeCollection);
    const sim = started(content);
    recordFind(contextOf(sim), 0, 'jouet-factice');
    expect(housing(sim).stock[FAKE_PROP]).toBe(1);
    for (const room of Object.values(housing(sim).rooms)) room.state = 'restored';
    sim.world.players[0].body = { x: 29.5, y: 11, facing: 0, speed: 0 };
    act(sim, 0, { type: 'deco_mode', housing: HOUSE, on: true });
    const taken = act(sim, 0, {
      type: 'deco_take',
      housing: HOUSE,
      prop: FAKE_PROP,
      x: 28.5,
      y: 7.5,
      rotation: 0,
    });
    const dropped = act(sim, 0, { type: 'deco_drop', housing: HOUSE });
    expect([...taken, ...dropped].filter((e) => e.type === 'refused')).toEqual([]);
    expect(sim.world.places[PLACE]?.placed.some((p) => p.type === FAKE_PROP)).toBe(true);
    expect(housing(sim).stock[FAKE_PROP]).toBeUndefined();
  });

  it('l’état survit à une sauvegarde: pas de second trophée après reprise', () => {
    const content = contentWith(withFakeCollection);
    const sim = started(content);
    recordFind(contextOf(sim), 0, 'jouet-factice');
    const saved = JSON.parse(JSON.stringify(snapshotOf(sim.world, content).data)) as unknown;
    const restored = restoreWorld(content, { dataSchema: DATA_SCHEMA, data: saved }, MEMBERS);
    if (!restored.ok) throw new Error(restored.reason);
    const again = createSim(content, restored.world);
    wait(again, 1 / 30);
    expect(housing(again).stock[FAKE_PROP]).toBe(1);
    expect(again.world.progress.album?.t).toContain(FAKE_CATEGORY);
    recordFind(contextOf(again), 1, 'jouet-factice');
    expect(again.events.filter((e) => e.type === 'trophy_granted')).toHaveLength(0);
    expect(housing(again).stock[FAKE_PROP]).toBe(1);
  });
});
