// Rue de la Lampisterie (plan.md, 5.6): ce qu'on y prend gratuitement et ce qu'on commande à table
// répondent à la touche d'action, aux heures des boutiques, une fois par jour pour les deux joueurs.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content, PlaceContent } from '../src/donnees/charger';
import { promptModel } from '../src/interface/modeles';
import { aimOf } from '../src/simulation/briques/visee';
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
  ['invendus-lampisterie', ['ficelle', 'vieille-piece'], /servez-vous/],
  ['bazar-lampisterie', ['ficelle', 'bille-d-agate'], /Fins de série/],
  ['primeur-lampisterie-taches', ['pomme', 'tomate'], /pour qui veut/],
  ['librairie-malle', ['pile-de-livres'], /servez-vous/],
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

/** Ce que la bulle du second joueur dit devant ce que le premier a pris. */
function toldToSecond(sim: Sim, id: string): string | null {
  visitObject(sim, 1, id);
  const model = promptModel(content, sim.world, 1, aimOf(sim, 1), { act: 'E', board: 'E' });
  return model?.kind === 'act' ? model.refusal : null;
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
    expect(toldToSecond(sim, id)).toMatch(/demain/);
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
    // Le trou reste dessiné, retourné: la bulle ne flotte pas sur du vide.
    expect(toldToSecond(sim, id)).toMatch(/demain/);
    expect(act(sim, 1, { type: 'act' })).not.toContainEqual(
      expect.objectContaining({ type: 'harvested' }),
    );
    expect(held(sim, items)).toBe(before + 1);
  });

  it('ce qui se prend laisse son contenant, vide: jamais d’obstacle qu’on ne voit pas', () => {
    let kept = 0;
    for (const { type } of place.map.objects) {
      const prop = content.props[type];
      const brick = prop?.bricks.find((b) => b.brick === 'harvest');
      const resource = brick === undefined ? undefined : content.resources[brick.resource];
      if (prop?.solid !== true || resource === undefined || resource.respawnDays === null) continue;
      if (resource.after === 'stump') continue;
      kept++;
      expect(resource.after, type).toBe('bare');
      expect(decors.models[decors.models[prop.model]?.states?.bare ?? ''], type).toBeDefined();
    }
    expect(kept).toBeGreaterThanOrEqual(FREE.length);
  });

  it('le lendemain, l’étal est regarni', () => {
    const sim = at(12);
    visitObject(sim, 0, 'librairie-malle');
    act(sim, 0, { type: 'act' });
    wait(sim, 2);
    const before = held(sim, ['pile-de-livres']);
    sim.world.common.day = TUESDAY + 1;
    visitObject(sim, 1, 'librairie-malle');
    expect(act(sim, 1, { type: 'act' })).not.toContainEqual(
      expect.objectContaining({ type: 'refused' }),
    );
    wait(sim, 2);
    expect(held(sim, ['pile-de-livres'])).toBe(before);
    expect(sim.world.players[1].toolbar.some((x) => x?.item.includes('livres') === true)).toBe(
      true,
    );
  });

  it('chaque prise de la ville a sa phrase, et pas deux fois la même', () => {
    const texts = new Map<string, string | undefined>();
    for (const { type } of place.map.objects)
      for (const brick of content.props[type]?.bricks ?? [])
        if (brick.brick === 'harvest') {
          const resource = content.resources[brick.resource];
          if (resource !== undefined && content.props[type]?.series === 'metropole')
            texts.set(brick.resource, resource.takenText);
        }
    expect(texts.size).toBeGreaterThanOrEqual(10);
    expect([...texts].filter(([, text]) => text === undefined)).toEqual([]);
    expect(new Set(texts.values()).size).toBe(texts.size);
  });

  it.each([
    ['depot-pain-lampisterie', 'depot-de-pain'],
    ['depot-presse-lampisterie', 'depot-de-presse'],
  ])('%s vend sans personne derrière, et se rentre la nuit', (id, shop) => {
    const sim = at(10);
    visitObject(sim, 0, id);
    expect(act(sim, 0, { type: 'act' })).toContainEqual(
      expect.objectContaining({ type: 'shop_opened', player: 0, shop }),
    );
    act(sim, 0, { type: 'shop_talk', shop });
    expect(sim.world.players[0].talk).toBeNull();
    expect(presentIn(at(3), id)).toBe(false);
  });

  it('les boutiques rentrent leurs étals la nuit, la pompe reste', () => {
    const sim = at(21);
    // Ce qui se vend rentre; ce qui se donne reste jusqu'à minuit.
    const GIVEN: readonly string[] = [
      ...['fleuriste-lamp-1', 'fleuriste-lamp-2', 'invendus-lampisterie', 'mercerie-sud-bobines'],
      'librairie-malle',
    ];
    for (const [id] of FREE) expect(presentIn(sim, id), id).toBe(GIVEN.includes(id));
    const late = at(0.5);
    for (const [id] of FREE) expect(presentIn(late, id), id).toBe(false);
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
