// Rue de la Lampisterie (plan.md, 5.6): ce qu'on y prend gratuitement et ce qu'on commande à table
// répondent à la touche d'action, aux heures des boutiques, une fois par jour pour les deux joueurs.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import { isObjectPresent } from '../src/simulation/lieux/presents';
import type { Sim } from '../src/simulation/noyau/pas';
import { HAUTEFONTE, openHautefonte, resumed, throughArrival } from './aides-hautefonte';
import { act, wait } from './aides-l3';
import { visitObject } from './aides-visite';

const TUESDAY = 9;
/** Objet posé, ce qu'on y trouve toujours ou presque, et ce qu'il dit pour qu'on se serve. */
const FREE = [
  ['fleuriste-lamp-1', ['bleuet', 'giroflee'], /hier/],
  ['fleuriste-lamp-2', ['violette', 'pensee'], /hier/],
  ['invendus-lampisterie', ['journal', 'vieille-piece'], /servez-vous/],
  ['bazar-lampisterie', ['ficelle', 'bille-d-agate'], /Fins de série/],
  ['primeur-lampisterie-taches', ['pomme', 'tomate'], /pour qui veut/],
  ['librairie-malle', ['pile-de-livres', 'journal'], /prends-en/],
  ['mercerie-sud-bobines', ['bobine-de-fil', 'bouton-de-livree'], /pour recoudre/],
] as const;
/** Ce que la rue elle-même laisse à ramasser: rien à expliquer, et rien à rentrer le soir. */
const FOUND = [
  ['caniveau-carrefour-terminus', ['jeton-de-cantine', 'vieille-piece']],
  ['gravats-lampisterie', ['pierre', 'tesson-de-faience']],
] as const;

const decors = JSON.parse(
  readFileSync(new URL('../assets/commun/decors/decors.json', import.meta.url), 'utf8'),
) as { readonly models: Record<string, { readonly states?: Record<string, string> }> };

let content: Content;
let place: PlaceContent;
let start: Sim;

beforeAll(async () => {
  content = await openHautefonte();
  const found = content.places[HAUTEFONTE];
  if (found === undefined) throw new Error('lieu absent');
  place = found;
  start = resumed(throughArrival(content));
}, 60_000);

function at(hour: number): Sim {
  start.world.common.day = TUESDAY;
  start.world.minutes = hour * 60;
  const sim = resumed(start);
  wait(sim, 0.5);
  return sim;
}

function held(sim: Sim, items: readonly string[]): number {
  const { toolbar, bag } = sim.world.players[0];
  return [...toolbar, ...(bag?.slots ?? [])]
    .filter((slot) => slot !== null && items.includes(slot.item))
    .reduce((sum, slot) => sum + (slot?.count ?? 0), 0);
}

function presentIn(sim: Sim, id: string): boolean {
  const object = place.map.objects.find((o) => o.id === id);
  if (object === undefined) throw new Error(`absent: ${id}`);
  return isObjectPresent({ content, world: sim.world }, object);
}

describe('la rue de la Lampisterie', () => {
  it.each(FREE)('%s se prend une fois, et dit pourquoi c’est gratuit', (id, items, says) => {
    const object = place.map.objects.find((o) => o.id === id);
    if (object === undefined) throw new Error(`absent: ${id}`);
    expect(content.props[object.type]?.name).toMatch(says);
    const sim = at(12);
    const before = held(sim, items);
    visitObject(sim, 0, id);
    act(sim, 0, { type: 'act' });
    wait(sim, 2);
    expect(held(sim, items)).toBe(before + 1);
    // Une fois par jour pour les deux: le second joueur ne trouve plus rien avant le lendemain.
    visitObject(sim, 1, id);
    expect(act(sim, 1, { type: 'act' })).toContainEqual(
      expect.objectContaining({ type: 'refused', player: 1, reason: 'not-yet-back' }),
    );
  });

  it.each(FOUND)('%s se fouille une fois pour les deux', (id, items) => {
    const sim = at(12);
    const before = held(sim, items);
    visitObject(sim, 0, id);
    act(sim, 0, { type: 'act' });
    wait(sim, 2);
    expect(held(sim, items)).toBe(before + 1);
    visitObject(sim, 1, id);
    expect(act(sim, 1, { type: 'act' })).not.toContainEqual(
      expect.objectContaining({ type: 'harvested' }),
    );
    expect(held(sim, items)).toBe(before + 1);
  });

  it('la boîte à livres vidée reste sur le trottoir, planches nues', () => {
    expect(content.resources['livres-a-prendre']?.after).toBe('bare');
    const model = content.props['boite-a-livres']?.model ?? '';
    const bare = decors.models[model]?.states?.bare ?? '';
    expect(decors.models[bare]).toBeDefined();
  });

  it.each([
    ['depot-pain-lampisterie', 'boulangerie-du-terminus'],
    ['depot-presse-lampisterie', 'kiosque-de-la-gare'],
  ])('%s vend sans personne derrière', (id, shop) => {
    const sim = at(10);
    visitObject(sim, 0, id);
    expect(act(sim, 0, { type: 'act' })).toContainEqual(
      expect.objectContaining({ player: 0, shop }),
    );
  });

  it('les boutiques rentrent leurs étals la nuit, la pompe reste', () => {
    const sim = at(21);
    for (const [id] of FREE) expect(presentIn(sim, id), id).toBe(false);
    expect(presentIn(sim, 'feu-livreurs-lampisterie')).toBe(false);
    expect(presentIn(sim, 'pompe-cite-lampisterie')).toBe(true);
  });

  it('on commande à table quand le café est ouvert', () => {
    for (const id of ['cafe-lampisterie-table-1', 'cafe-lampisterie-table-2']) {
      const sim = at(12);
      visitObject(sim, 0, id);
      expect(act(sim, 0, { type: 'act' }), id).toContainEqual(
        expect.objectContaining({ player: 0, shop: 'cafe-de-la-lampisterie' }),
      );
    }
  });
});
