// L'appui nommé, chez l'hôte, au-delà des meubles: le ticket du service (KG01), ce qui roule (KG02,
// KG05), ce que l'on vient d'arracher (KG04), et l'écran sans cible (KG06).
import { describe, expect, it } from 'vitest';
import { judgePress } from '../src/simulation/briques/appui';
import { offerKey } from '../src/simulation/briques/types';
import { aimOf } from '../src/simulation/briques/visee';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { offerAt, postObjects } from '../src/simulation/service/offres';
import { dishStation } from '../src/simulation/service/plats';
import { newSim } from './aides';
import { HAUTEFONTE, openHautefonte } from './aides-hautefonte';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { brasserieAt, SERVICE_ID, takeAprons } from './aides-midi';
import { put } from './aides-noyau';
import { standAt } from './aides-service';
import { atDoor, inTown, sansFoule, tramContent } from './aides-tram';

const AUBRUNE = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start = { ...settings.start, place: 'aubrune', minute: 600 };
});
function aubrune(): Sim {
  const sim = newSim(AUBRUNE);
  if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
  return sim;
}
/** Sans les saluts des passants, qui n'ont rien à voir. */
const effets = (events: readonly GameEvent[]): string[] =>
  events.map((e) => e.type).filter((type) => type !== 'villager_greeted');
const refus = (events: readonly GameEvent[]): string[] =>
  events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));

describe('KG01: le ticket décide de l’effet, la clé du service le porte', () => {
  it('l’appui parti pour un ticket ne prend pas le suivant; ailleurs l’objet suffit', async () => {
    const content = await openHautefonte(sansFoule);
    const sim = brasserieAt(content, 720, { seed: 7 });
    takeAprons(sim, 0);
    const def = content.places[HAUTEFONTE]?.services[SERVICE_ID];
    const state = sim.world.places[HAUTEFONTE]?.service;
    if (def === undefined || state === undefined) throw new Error('service absent');
    const cuisine = def.room.cook[0] ?? '';
    const plat =
      Object.values(content.recipes).find(
        (r) => r.service !== undefined && dishStation(r) === 'cook',
      )?.id ?? '';
    const ticket = (id: number): (typeof state.tickets)[number] => ({
      id,
      client: id,
      dish: plat,
      state: 'todo',
      rushed: false,
      garnished: false,
      station: null,
      until: 0,
      plain: false,
      grade: 1,
      orphan: false,
      changed: false,
    });
    state.tickets = [ticket(12), ticket(14)];
    standAt(sim, 1, cuisine);
    const vu = aimOf(sim, 1);
    expect(vu?.verb).toMatch(/12/);
    if (vu === null) throw new Error('fourneau non visé');
    // L'autre a commencé le 12: ce fourneau propose maintenant le 14.
    state.tickets = [ticket(14)];
    const verdict = judgePress(
      sim,
      1,
      { shown: 0, target: vu.id, verb: offerKey(vu) },
      aimOf(sim, 1),
    );
    expect(verdict).toMatchObject({ act: false, refusal: { reason: 'late' } });
    // La plonge, le crochet: aucune clé ne porte de numéro.
    for (const id of postObjects(def, 'cuisine')) {
      const offre = offerAt(sim, 1, id);
      if (offre === null || /\d/.test(offre.verb)) continue;
      standAt(sim, 1, id);
      const aim = aimOf(sim, 1);
      if (aim?.id === id) expect(offerKey(aim)).not.toMatch(/\d/);
    }
  });
});

describe('KG02: à bord de ce qui roule, un appui qui nomme une cible n’est pas pour la machine', () => {
  it('le second appui de « Monter » ne pompe pas', () => {
    const sim = aubrune();
    remember(contextOf(sim), 'aubrune.draisine.sortie', true, 'duo');
    put(sim, 0, 219.3, 92.5, 0);
    act(sim, 0, { type: 'act' });
    put(sim, 0, 214.9, 98.6, -Math.PI / 2);
    const monter = aimOf(sim, 0);
    expect(monter?.verb).toBe('Monter');
    if (monter === null) throw new Error('draisine non visée');
    const appui = { type: 'act', target: monter.id, verb: offerKey(monter) } as const;
    act(sim, 0, appui);
    const levier = (): unknown =>
      structuredClone(sim.world.places.aubrune?.vehicles?.draisine?.lever);
    const avant = levier();
    expect(act(sim, 0, appui).filter((e) => e.type === 'vehicle_stroke')).toEqual([]);
    expect(levier()).toEqual(avant);
    // Sans cible à l'écran, comme une fois assis: le coup part.
    expect(act(sim, 0, { type: 'act', target: null }).map((e) => e.type)).toContain(
      'vehicle_stroke',
    );
  });

  it('dans le train, il ne vote pas pour passer la scène', () => {
    const sim = aubrune();
    const { common } = sim.world;
    common.phase = 'travel';
    common.travel = {
      to: 'essai-gare',
      boarded: [true, true],
      loaded: [false, false],
      since: sim.world.tick,
    };
    act(sim, 0, { type: 'act', target: 'poteau-quai' });
    expect(common.travel.skip?.[0] ?? false).toBe(false);
    act(sim, 0, { type: 'act', target: null });
    expect(common.travel.skip?.[0]).toBe(true);
  });
});

describe('KG04: ce que l’on vient soi-même d’arracher', () => {
  it('jamais « Plus là » pour celui qui l’a arraché; l’autre l’apprend', () => {
    const sim = aubrune();
    const ronce = AUBRUNE.places.aubrune?.map.objects.find((o) => o.type === 'ronces-maison');
    if (ronce === undefined) throw new Error('ronces de la maison absentes');
    for (const p of [0, 1] as const) {
      put(sim, p, ronce.x, ronce.y + 1.1 + p * 0.05, -Math.PI / 2);
      const moi = sim.world.players[p];
      moi.toolbar[0] = { item: 'beche', count: 1 };
      moi.selected = 0;
    }
    for (let i = 0; i < 200 && aimOf(sim, 0)?.id === ronce.id; i++) {
      act(sim, 0, { type: 'act', target: ronce.id });
      wait(sim, 1.2);
    }
    expect(aimOf(sim, 0)?.id).not.toBe(ronce.id);
    expect(refus(act(sim, 0, { type: 'act', target: ronce.id }))).not.toContain('gone');
    expect(refus(act(sim, 1, { type: 'act', target: ronce.id }))).toEqual(['gone']);
  });
});

describe('KG05: la rame partie n’est dite qu’à qui l’a visée', () => {
  it('« Trop tard » pour la portière, pas pour un appui qui nomme autre chose', async () => {
    const content = await tramContent(sansFoule);
    const juste = (target: string): string[] => {
      const sim = inTown(content, 605);
      atDoor(sim, 0);
      wait(sim, 0.1);
      const rame = aimOf(sim, 0)?.id ?? '';
      expect(rame).toMatch(/^tram-/);
      while (aimOf(sim, 0)?.id === rame) wait(sim, 1 / 30);
      return refus(act(sim, 0, { type: 'act', target: target === '' ? rame : target }));
    };
    expect(juste('')).toEqual(['tram-gone']);
    expect(juste('un-habitant')).toEqual(['gone']);
  });
});

describe('KG06: l’écran ne montrait aucune cible', () => {
  const enMain = (item: string | null): Sim => {
    const sim = aubrune();
    const porte = AUBRUNE.places.aubrune?.map.doors?.['maison-rdc-porte'] ?? { x: 0, y: 0 };
    put(sim, 0, porte.x - 0.4, porte.y, 0);
    const [moi] = sim.world.players;
    if (item !== null) moi.toolbar[0] = { item, count: 1 };
    moi.selected = item === null ? null : 0;
    // L'hôte, lui, voit la porte.
    expect(aimOf(sim, 0)?.verb).toBe('Sortir');
    return sim;
  };

  it('mains vides: rien, ni action ni refus sur ce que l’hôte voit', () => {
    const sim = enMain(null);
    const avant = { ...sim.world.players[0].body };
    expect(effets(act(sim, 0, { type: 'act', target: null }))).toEqual([]);
    expect(sim.world.players[0].body).toEqual(avant);
  });

  it('l’appui sert l’objet tenu en main, et lui seul: le filet part, la porte reste', () => {
    const sim = enMain('filet');
    const { x } = sim.world.players[0].body;
    expect(effets(act(sim, 0, { type: 'act', target: null }))).toEqual(['net_swung']);
    expect(sim.world.players[0].body.x).toBe(x);
  });

  it('KF05: filet en main, un appui en retard et sans nom se perd: le filet ne part pas', () => {
    const sim = enMain('filet');
    const [moi] = sim.world.players;
    moi.body.facing = Math.PI;
    const place = sim.world.places.aubrune;
    place?.ground.push({
      id: 901,
      stack: { item: 'buche', count: 1 },
      x: moi.body.x - 0.5,
      y: moi.body.y,
    });
    wait(sim, 0.1);
    expect(moi.aim).toBe('sol-901');
    place?.ground.pop();
    wait(sim, 1 / 30);
    expect(moi.aim).toBeNull();
    expect(effets(act(sim, 0, { type: 'act', tick: sim.world.tick }))).toEqual([]);
  });
});
