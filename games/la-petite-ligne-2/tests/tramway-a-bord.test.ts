// À bord du tramway: ce qui ne se perd pas (objets, cadeaux, appuis, pièces) et ce que fait la rame
// quand autre chose arrive pendant le trajet. Les trajets eux-mêmes: `tramway.test.ts`.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { Sim } from '../src/simulation/noyau/pas';
import { postureOf } from '../src/simulation/briques/postures';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { applyEffects } from '../src/simulation/regles/effets';
import { remember } from '../src/simulation/regles/memoire';
import { equipBag } from '../src/simulation/sac/actions';
import { countItem } from '../src/simulation/sac/inventaire';
import {
  awayOf,
  rideLine,
  rideNow,
  shelterRame,
  sightsOf,
} from '../src/simulation/tramway/lecture';
import { noteMemories } from '../src/simulation/regles/souvenirs';
import { STREET_BRICKS } from '../src/simulation/rue/briques';
import { act, contextOf, wait } from './aides-l3';
import { put } from './aides-noyau';
import { HAUTEFONTE } from './aides-hautefonte';
import { atDoor, byStop, inTown, tramContent, until } from './aides-tram';

let content: Content;
beforeAll(async () => {
  content = await tramContent();
}, 60_000);
const h = (hours: number, minutes = 0): number => hours * 60 + minutes;

function board(sim: Sim, player: PlayerIndex): void {
  atDoor(sim, player, player);
  wait(sim, 0.1);
  const events = act(sim, player, { type: 'act' });
  expect(events).toContainEqual(expect.objectContaining({ type: 'tram_boarded', player }));
}
const has = (sim: Sim, p: PlayerIndex, item: string): number =>
  countItem(sim.world.players[p], item);
const ground = (sim: Sim) => sim.world.places[HAUTEFONTE]?.ground ?? [];
const slot = (index: number) => ({ area: 'toolbar', index }) as const;
/** Plus une case libre: ce qu'on donne déborde. */
function fill(sim: Sim, player: PlayerIndex): void {
  const me = sim.world.players[player];
  for (const slots of [me.toolbar, me.bag?.slots ?? []])
    slots.forEach((_, i) => (slots[i] = { item: 'filet', count: 1 }));
}

describe('ce qu’on a sur soi, à bord', () => {
  it.each([h(10, 8), h(10, 25)])(
    'poser est refusé (minute %i): le sac garde tout, rien au sol',
    (minutes) => {
      const sim = inTown(content, h(10, 5));
      sim.world.players[0].toolbar[0] = { item: 'tartine', count: 2 };
      board(sim, 0);
      until(sim, minutes);
      const events = act(sim, 0, { type: 'drop', from: slot(0) });
      expect(events).toContainEqual(expect.objectContaining({ reason: 'tram-drop', player: 0 }));
      expect(has(sim, 0, 'tartine')).toBe(2);
      expect(ground(sim)).toEqual([]);
    },
  );

  it('un cadeau qui déborde se pose à l’arrêt où l’on descendra, à portée de main', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0);
    until(sim, h(10, 25));
    fill(sim, 0);
    applyEffects(contextOf(sim), 0, [{ type: 'give_item', item: 'pomme', count: 3 }]);
    const [left] = ground(sim);
    expect(left?.stack).toMatchObject({ item: 'pomme', count: 3 });
    const stop = byStop(content, 0, 0);
    expect(Math.hypot((left?.x ?? 0) - stop.x, (left?.y ?? 0) - stop.y)).toBeLessThan(0.1);
    put(sim, 1, stop.x, stop.y, 0);
    act(sim, 1, { type: 'pick_up', ground: left?.id ?? -1 });
    expect(has(sim, 1, 'pomme')).toBe(3);
  });

  it('changer de sac à bord ne laisse rien tomber', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0);
    until(sim, h(10, 25));
    const [small, big] = [...content.bags.bags].sort((a, b) => a.slots - b.slots);
    if (small === undefined || big === undefined) throw new Error('deux sacs');
    equipBag(contextOf(sim), 0, small.id);
    fill(sim, 0);
    const item = Object.values(content.items).find((i) => i.bag === big.id);
    if (item === undefined) throw new Error('objet du grand sac');
    const me = sim.world.players[0];
    me.toolbar[0] = { item: item.id, count: 1 };
    act(sim, 0, { type: 'equip_bag', from: slot(0) });
    expect(me.bag?.id).toBe(big.id);
    expect(ground(sim)).toEqual([]);
  });

  it('entre deux quartiers, on ne donne rien à qui est resté dans la rue', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0);
    until(sim, h(10, 25));
    const { x, y } = sim.world.players[0].body;
    Object.assign(sim.world.players[1].body, { x, y });
    sim.world.players[1].toolbar[0] = { item: 'tartine', count: 1 };
    expect(act(sim, 1, { type: 'give_stack', from: slot(0) })).toContainEqual(
      expect.objectContaining({ reason: 'too-far' }),
    );
    expect(has(sim, 1, 'tartine')).toBe(1);
  });

  it('payé en pièces, redescendu avant le départ: elles reviennent', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0);
    expect(rideNow(sim, 0)?.ride.paid).toBe('cash');
    expect(sim.world.players[0].money).toBe(450);
    wait(sim, 0.6);
    act(sim, 0, { type: 'act' });
    expect(rideNow(sim, 0)).toBeNull();
    expect(sim.world.players[0].money).toBe(500);
  });
});

describe('redescendre avant le départ rend le prix, jamais plus', () => {
  const down = (sim: Sim): void => {
    wait(sim, 0.6);
    act(sim, 0, { type: 'act' });
    expect(rideNow(sim, 0)).toBeNull();
  };
  it('avec le badge de service: rien de pris, rien de rendu', () => {
    const sim = inTown(content, h(10, 5));
    remember(contextOf(sim), 'hautefonte.acte1.visas-complets', 'fait', 'duo');
    sim.world.players[0].toolbar[0] = { item: 'ticket-de-tramway', count: 1 };
    board(sim, 0);
    expect(rideNow(sim, 0)?.ride.paid).toBe('badge');
    down(sim);
    expect(sim.world.players[0].money).toBe(500);
    expect(has(sim, 0, 'ticket-de-tramway')).toBe(1);
  });

  it('ticket poinçonné, sac rempli depuis: le ticket revient en pièces, rien au sol', () => {
    const sim = inTown(content, h(10, 5));
    sim.world.players[0].toolbar[0] = { item: 'ticket-de-tramway', count: 1 };
    board(sim, 0);
    expect(rideNow(sim, 0)?.ride.paid).toBe('ticket');
    fill(sim, 0);
    down(sim);
    expect(sim.world.players[0].money).toBe(550);
    expect(has(sim, 0, 'ticket-de-tramway')).toBe(0);
    expect(ground(sim)).toEqual([]);
  });
});

describe('sous l’abri et par la vitre', () => {
  it('une rame à quai: « Attendre » renvoie vers elle; partie, on attend la suivante', () => {
    const sim = inTown(content, h(10, 5));
    const bench = content.places[HAUTEFONTE]?.map.objects.find((o) => o.id === 'ville-abri-arret');
    if (bench === undefined) throw new Error('abri');
    until(sim, h(10, 6));
    expect(shelterRame(sim, 'ville-abri-arret')).toBe(true);
    const refusal = STREET_BRICKS.wait?.refuse(sim, 0, { id: bench.id, states: {} } as never);
    expect(refusal).toBe('tram-here');
    until(sim, h(10, 12.5));
    expect(shelterRame(sim, 'ville-abri-arret')).toBe(false);
  });

  it('chaque tronçon a son détail: montré pendant qu’il passe, puis noté par qui était à bord', () => {
    const sim = inTown(content, h(10, 5));
    const seen = (p: PlayerIndex): boolean[] => sightsOf(sim).map((s) => s.seen[p]);
    expect(seen(0)).toEqual([false, false, false, false]);
    board(sim, 0);
    const events: ReturnType<typeof until> = [];
    const shown = new Map<string, number>();
    while (sim.world.minutes < h(10, 53)) {
      events.push(...wait(sim, 0.1));
      const now = rideNow(sim, 0);
      if (now === null) continue;
      const line = rideLine(sim, now.ride, now.view);
      const { sight } = now.view.service.calls[now.view.rank]?.leg ?? {};
      if (line === null || line.text !== sight?.text) continue;
      // C'est un voyageur qui le montre, et rien n'est encore noté.
      expect(line.speaker).toBeNull();
      expect(sightsOf(sim).find((s) => s.stop.id === now.view.stop.id)?.seen[0]).toBe(false);
      shown.set(now.view.stop.id, (shown.get(now.view.stop.id) ?? 0) + 0.1);
    }
    expect([...shown.keys()]).toEqual(['port', 'arcades', 'hauteurs', 'gare']);
    for (const seconds of shown.values()) expect(seconds).toBeGreaterThan(2.6);
    const noted = events.filter((e) => e.type === 'tram_sight');
    expect(noted.map((e) => [e.player, e.stop])).toEqual([
      [0, 'port'],
      [0, 'arcades'],
      [0, 'hauteurs'],
      [0, 'gare'],
    ]);
    expect(seen(0)).toEqual([true, true, true, true]);
    // Resté à quai, on n'a rien vu.
    expect(seen(1)).toEqual([false, false, false, false]);
    // Au quatrième, les tickets de la Compagnie, une seule fois.
    expect(events.filter((e) => e.type === 'tram_gift')).toHaveLength(1);
    expect(has(sim, 0, 'ticket-de-tramway')).toBe(2);
    expect(has(sim, 1, 'ticket-de-tramway')).toBe(0);
    until(sim, h(10, 55));
    board(sim, 0);
    const again = until(sim, h(11, 45));
    expect(again.some((e) => e.type === 'tram_sight' || e.type === 'tram_gift')).toBe(false);
  });

  it('le cadeau, sac plein: son prix en pièces, rien au sol', () => {
    const sim = inTown(content, h(10, 5));
    for (const stop of ['port', 'arcades', 'hauteurs'])
      remember(contextOf(sim), `tram.vu.${stop}.j0`, 'fait', 0);
    board(sim, 0);
    fill(sim, 0);
    const { money } = sim.world.players[0];
    const events = until(sim, h(10, 53));
    expect(events.some((e) => e.type === 'tram_gift')).toBe(true);
    expect(sim.world.players[0].money).toBe(money + 100);
    expect(ground(sim)).toEqual([]);
  });

  it('l’heure qui file ne se demande que pour un tronçon, et n’y laisse rien voir', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0);
    board(sim, 1);
    until(sim, h(10, 12.5));
    for (const p of [0, 1] as const) act(sim, p, { type: 'act' });
    const events = until(sim, h(10, 20.5));
    // À l'arrêt fermé, le vœu tombe; rien n'a été noté.
    for (const p of [0, 1] as const) expect(rideNow(sim, p)?.ride.hurry).toBe(false);
    expect(events.some((e) => e.type === 'tram_sight')).toBe(false);
    // Le tronçon suivant se fait à l'allure ordinaire: son détail se voit.
    expect(until(sim, h(10, 31)).filter((e) => e.type === 'tram_sight')).toHaveLength(2);
  });

  it('le corps gardé d’un voyageur n’est pas une promenade à deux sous la pluie', () => {
    const together = (riding: boolean): boolean => {
      const sim = inTown(content, h(10, 5));
      if (riding) board(sim, 0);
      until(sim, h(10, 16));
      // L'autre se tient là où le voyageur a laissé son corps.
      const { x, y } = sim.world.players[0].body;
      put(sim, 1, x, y, 0);
      sim.world.common.weather = 'rain';
      const before = JSON.stringify(sim.world.progress.memory);
      noteMemories(contextOf(sim));
      return JSON.stringify(sim.world.progress.memory) !== before;
    };
    expect(together(false)).toBe(true);
    expect(together(true)).toBe(false);
  });
});

describe('ce qui arrive pendant le trajet', () => {
  it('une heure ronde (les étals paraissent) ne dégage pas le voyageur, ni « me débloquer »', () => {
    const sim = inTown(content, h(7, 45));
    board(sim, 0);
    until(sim, h(7, 59));
    expect(awayOf(sim, 0)).not.toBeNull();
    const { x, y } = sim.world.players[0].body;
    const events = until(sim, h(8, 2));
    expect(events.some((e) => e.type === 'map_object_changed')).toBe(true);
    act(sim, 0, { type: 'unstick' });
    expect(events.filter((e) => e.type === 'unstuck')).toEqual([]);
    expect(sim.world.players[0].body).toMatchObject({ x, y });
  });

  it('« Monter » appuyé juste avant le départ, reçu juste après: refusé, le plat reste en main', () => {
    const sim = inTown(content, h(10, 11));
    const me = sim.world.players[0];
    me.toolbar[0] = { item: 'tartine', count: 2 };
    me.selected = 0;
    me.needs.hunger = 40;
    atDoor(sim, 0);
    until(sim, h(10, 11.95));
    const { tick } = sim.world;
    until(sim, h(10, 12.1));
    const late = act(sim, 0, { type: 'act', tick });
    expect(late).toContainEqual(expect.objectContaining({ type: 'refused', reason: 'tram-gone' }));
    expect(late.some((e) => e.type === 'ate')).toBe(false);
    expect(me.toolbar[0]).toEqual({ item: 'tartine', count: 2 });
    // Plus tard, la touche retrouve son usage: le plat se mange.
    wait(sim, 1);
    const later = act(sim, 0, { type: 'act', tick: sim.world.tick });
    expect(later.some((e) => e.type === 'refused' && e.reason === 'tram-gone')).toBe(false);
  });

  it('assis sous l’abri, l’attente suit l’autre: il monte, puis il redescend', () => {
    const sim = inTown(content, h(10, 5));
    const state = sim.world.places[HAUTEFONTE];
    if (state === undefined) throw new Error('lieu');
    const bench = content.places[HAUTEFONTE]?.map.objects.find((o) => o.id === 'ville-abri-arret');
    if (bench === undefined) throw new Error('abri');
    put(sim, 1, bench.x, bench.y, 0);
    state.objects['ville-abri-arret'] = {
      ...state.objects['ville-abri-arret'],
      wait: [null, h(10, 16)],
    };
    const at = (): unknown => state.objects['ville-abri-arret']?.wait?.[1];
    board(sim, 0);
    expect(at()).toBe(h(10, 52));
    wait(sim, 0.6);
    act(sim, 0, { type: 'act' });
    // Avancée ou reculée, l'heure changée n'est pas prise pour un passage arrivé.
    wait(sim, 0.2);
    expect(at()).toBe(h(10, 16));
  });

  it('« faire filer l’heure »: un second appui parti avant la réponse ne défait pas le premier', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0);
    until(sim, h(10, 14));
    const { tick } = sim.world;
    act(sim, 0, { type: 'act', tick });
    act(sim, 0, { type: 'act', tick });
    expect(rideNow(sim, 0)?.ride.hurry).toBe(true);
    wait(sim, 0.6);
    act(sim, 0, { type: 'act', tick: sim.world.tick });
    expect(rideNow(sim, 0)?.ride.hurry).toBe(false);
  });
});

describe('l’histoire et la nuit attendent le voyageur', () => {
  it('une scène ne commence pas pendant un trajet; elle part à la descente', () => {
    const sim = inTown(content, h(10, 5));
    board(sim, 0);
    until(sim, h(10, 25));
    queueScene(contextOf(sim), 'le-visa-de-leonce', 0, HOOKS);
    const events = until(sim, h(10, 50));
    expect(events.some((e) => e.type === 'scene_started')).toBe(false);
    expect(sim.world.common.story?.queue).toContain('le-visa-de-leonce');
    const home = until(sim, h(10, 54.5)).map((e) => e.type);
    expect(home.indexOf('scene_started')).toBeGreaterThan(home.indexOf('tram_alighted'));
    expect(home).toContain('tram_alighted');
  });

  it('on ne se couche pas à bord, et la nuit ne saute pas tant que l’un voyage', () => {
    const sim = inTown(content, h(22, 58.5));
    const place = content.places[HAUTEFONTE];
    const bed = place?.map.objects.find((o) => o.id === 'dortoir-lit-1');
    if (bed === undefined) throw new Error('lit du dortoir');
    board(sim, 0);
    until(sim, h(23, 5));
    put(sim, 1, bed.x, bed.y + 1.6, Math.PI);
    act(sim, 1, { type: 'use_brick', target: bed.id, brick: 'sleep' });
    until(sim, h(23, 6));
    const posture = (player: PlayerIndex) => {
      const state = sim.world.places[HAUTEFONTE];
      return state === undefined ? null : postureOf(state, player);
    };
    expect(posture(1)?.kind).toBe('sleep');
    // Même au pied d'un lit, un voyageur ne s'y couche pas.
    Object.assign(sim.world.players[0].body, { x: bed.x + 1.5, y: bed.y + 1.6 });
    act(sim, 0, { type: 'use_brick', target: bed.id, brick: 'sleep' });
    expect(posture(0)).toBeNull();
    const { day } = sim.world.common;
    until(sim, h(23, 38));
    expect(sim.world.common.day).toBe(day);
    expect(rideNow(sim, 0)).not.toBeNull();
  });
});

describe('le rendez-vous tenu, poches pleines', () => {
  it('les tickets attendent une place, rien ne tombe', () => {
    const sim = inTown(content, h(16, 41));
    remember(contextOf(sim), 'rendez-vous.neuf-secondes.ouvert', true, 'duo');
    board(sim, 0);
    const tower = content.places[HAUTEFONTE]?.map.points['horloge-tour'];
    if (tower === undefined) throw new Error('tour');
    put(sim, 1, tower.x, tower.y, 0);
    fill(sim, 0);
    const events = until(sim, h(16, 50));
    expect(events).toContainEqual({ type: 'rendezvous_met', id: 'neuf-secondes' });
    expect(has(sim, 1, 'ticket-de-tramway')).toBe(2);
    expect(has(sim, 0, 'ticket-de-tramway')).toBe(0);
    expect(ground(sim)).toEqual([]);
    sim.world.players[0].toolbar[0] = null;
    wait(sim, 2);
    expect(has(sim, 0, 'ticket-de-tramway')).toBe(2);
  });
});
