// C21 et C59 de l'audit du 28 décembre 2026: plat en main et sans cible, la touche d'action mange
// (cahier 5, CA-09); le ventre plein, rien n'est consommé et la raison s'écrit.
import { describe, expect, it } from 'vitest';
import { eatPrompt } from '../src/interface/manger';
import { refusalText, TEXTS } from '../src/interface/textes';
import { aimOf } from '../src/simulation/briques/visee';
import { eatRefusal } from '../src/simulation/besoins/manger';
import { gestureSpot } from '../src/simulation/scenes/attente';
import { RULES } from '../src/simulation/regles/reglages';
import type { Sim } from '../src/simulation/noyau/pas';
import { gameContent, newSim } from './aides';
import { act, wait } from './aides-l3';
import { put, SOUTH } from './aides-noyau';

const content = gameContent();
const AT_BAR = { area: 'toolbar', index: 0 } as const;

/** Un plat en main au milieu de rien (aucune cible), cette faim. */
function holding(item: string, hunger: number, count = 2): Sim {
  const sim = newSim(content);
  const me = sim.world.players[0];
  me.toolbar[0] = { item, count };
  me.selected = 0;
  let free = false;
  for (let x = 10; x < 40 && !free; x += 1) {
    put(sim, 0, x + 0.5, 21.5, SOUTH);
    free = aimOf(sim, 0) === null;
  }
  expect(free, 'une place sans cible').toBe(true);
  me.needs.hunger = hunger;
  wait(sim, 0.1);
  return sim;
}

describe('C21: la touche d’action mange le plat en main', () => {
  it('affamé à 0, sans cible: le pain se mange et la bulle l’annonce avant l’appui', () => {
    const sim = holding('pain', 0);
    expect(sim.world.players[0].tiers.hunger).toBe('blocked');
    expect(eatPrompt(content, sim.world, 0, 'Espace')).toMatchObject({
      key: 'Espace',
      verb: TEXTS.prompt.eat,
      refusal: null,
    });
    expect(act(sim, 0, { type: 'act' })).toContainEqual({ type: 'ate', player: 0, item: 'pain' });
    expect(sim.world.players[0].toolbar[0]).toEqual({ item: 'pain', count: 1 });
    expect(sim.world.players[0].needs.hunger).toBeGreaterThan(20);
  });

  it('une cible passe avant: l’arbre refuse, le pain reste', () => {
    const sim = holding('pain', 0);
    put(sim, 0, 3.5, 35.4, SOUTH);
    wait(sim, 0.1);
    expect(aimOf(sim, 0)?.id).toBe('chene');
    expect(act(sim, 0, { type: 'act' }).some((e) => e.type === 'ate')).toBe(false);
    expect(sim.world.players[0].toolbar[0]?.count).toBe(2);
  });

  it('mains vides, outil en main ou assis: la touche ne mange rien', () => {
    const sim = holding('pain', 20);
    sim.world.players[0].selected = null;
    expect(act(sim, 0, { type: 'act' }).some((e) => e.type === 'ate')).toBe(false);
    sim.world.players[0].selected = 0;
    sim.world.players[0].toolbar[0] = { item: 'hache', count: 1 };
    expect(act(sim, 0, { type: 'act' }).some((e) => e.type === 'ate')).toBe(false);
    expect(eatPrompt(content, sim.world, 0, 'Espace')).toBeNull();
    sim.world.players[0].toolbar[0] = { item: 'pain', count: 1 };
    const objects = sim.world.places[sim.world.common.place]?.objects ?? {};
    const seats = Object.values(objects).find((o) => o.sit !== undefined)?.sit;
    if (seats === undefined) throw new Error('aucun siège');
    seats[0] = 0;
    expect(eatPrompt(content, sim.world, 0, 'Espace')).toBeNull();
    expect(act(sim, 0, { type: 'act' }).some((e) => e.type === 'ate')).toBe(false);
  });

  it('manger est immédiat: ni geste à revérifier, ni plat perdu pendant celui d’une brique', () => {
    const sim = holding('pain', 20);
    const events = act(sim, 0, { type: 'act' });
    expect(events.map((e) => e.type)).toContain('ate');
    expect(events.some((e) => e.type === 'refused' || e.type === 'gesture_started')).toBe(false);
    // Un geste en cours (dont le clip peut être refusé à sa fin): la touche ne mange pas.
    sim.world.players[0].gesture = {
      clip: 'sow',
      target: 'potager',
      until: sim.world.tick + 30,
      long: false,
    };
    expect(act(sim, 0, { type: 'act' }).some((e) => e.type === 'ate')).toBe(false);
    expect(sim.world.players[0].toolbar[0]?.count).toBe(1);
  });

  it('un geste de scène garde la touche; une attente de lieu ne prive pas de manger', () => {
    const place = Object.values(content.places).find((p) =>
      Object.values(p.scenes).some((s) =>
        s.beats.some((b) => b.do === 'await' && b.parts.some((part) => part.gesture)),
      ),
    );
    if (place === undefined) throw new Error('aucune scène à geste');
    const find = (gesture: boolean): { id: string; beat: number } => {
      for (const s of Object.values(place.scenes)) {
        const beat = s.beats.findIndex(
          (b) => b.do === 'await' && b.parts.some((p) => p.gesture !== undefined) === gesture,
        );
        if (beat >= 0) return { id: s.id, beat };
      }
      throw new Error('attente');
    };
    for (const gesture of [true, false]) {
      const sim = holding('pain', 20);
      sim.world.common.story = {
        tracked: [null, null],
        queue: [],
        scene: {
          ...find(gesture),
          place: place.def.id,
          since: sim.world.tick,
          roleA: 0,
          read: [false, false],
          parts: [false, false],
          camera: null,
          fade: 'clear',
        },
      };
      const { scene } = sim.world.common.story;
      const spot = scene === null ? null : gestureSpot(sim, scene, 'a', 0);
      const at = place.map.points[spot?.point ?? ''];
      if (gesture && at !== undefined) put(sim, 0, at.x, at.y, SOUTH);
      expect(eatPrompt(content, sim.world, 0, 'Espace') === null, String(gesture)).toBe(gesture);
    }
  });
});

describe('C59: manger le ventre plein ne détruit plus le plat', () => {
  for (const intent of [{ type: 'eat', from: AT_BAR } as const, { type: 'act' } as const])
    it(`« ${intent.type} » à faim pleine: refusé avec sa raison, le plat reste`, () => {
      const sim = holding('gratin', 100);
      const events = act(sim, 0, intent);
      expect(events).toContainEqual({
        type: 'refused',
        player: 0,
        reason: 'not-hungry',
        target: null,
      });
      expect(sim.world.players[0].toolbar[0]).toEqual({ item: 'gratin', count: 2 });
      expect(refusalText('not-hungry')).not.toBe(TEXTS.refusalDefault);
      expect(eatPrompt(content, sim.world, 0, 'Espace')).toBeNull();
    });

  it('ventre et souffle pleins, un renfort déjà actif ne se remange pas avant la moitié', () => {
    for (const item of ['omelette', 'soupe-de-legumes', 'tarte-aux-pommes']) {
      const sim = holding(item, 100, 3);
      const me = sim.world.players[0];
      me.stamina = 1;
      const eats = (): boolean => act(sim, 0, { type: 'act' }).some((e) => e.type === 'ate');
      expect(eats(), item).toBe(true);
      me.stamina = 2;
      expect(eatPrompt(content, sim.world, 0, 'Espace'), item).toBeNull();
      expect(eats(), item).toBe(false);
      expect(me.toolbar[0]?.count, item).toBe(2);
      // Le renfort touche à sa fin: un plat de plus sert de nouveau.
      for (const boost of [me.staminaMods.capacity, me.staminaMods.recovery])
        if (boost !== null) boost.until = sim.world.tick + 30;
      expect(eats(), item).toBe(true);
    }
  });

  it('les seuils viennent des réglages: les changer change le refus', () => {
    const eating = RULES.needs.eating as {
      fullFrom: number;
      staminaGap: number;
      renewBelow: number;
    };
    const saved = { ...eating };
    try {
      const sim = holding('omelette', 60);
      const me = sim.world.players[0];
      const refused = (): string | null => eatRefusal(sim, 0, 'omelette');
      me.stamina = 1;
      expect(refused()).toBeNull();
      act(sim, 0, { type: 'act' });
      me.needs.hunger = 60;
      me.stamina = 2;
      expect(refused()).toBeNull();
      eating.fullFrom = 50;
      expect(refused()).toBe('not-hungry');
      eating.renewBelow = 1;
      expect(refused()).toBeNull();
      const bread = (): string | null => eatRefusal(sim, 0, 'pain');
      me.staminaMods.capacity = null;
      me.stamina = 0.9;
      expect(bread()).toBeNull();
      eating.staminaGap = 0.2;
      expect(bread()).toBe('not-hungry');
    } finally {
      Object.assign(eating, saved);
    }
  });

  it('un plat qui rend du souffle se mange encore, tant qu’il en manque', () => {
    const sim = holding('pain', 100);
    sim.world.players[0].stamina = 1;
    expect(act(sim, 0, { type: 'eat', from: AT_BAR }).some((e) => e.type === 'ate')).toBe(false);
    sim.world.players[0].stamina = 0.4;
    expect(act(sim, 0, { type: 'eat', from: AT_BAR }).some((e) => e.type === 'ate')).toBe(true);
  });
});
