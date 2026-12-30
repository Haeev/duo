// Midi pile juste après un voyage: l'appui donné au noir pendant le trajet ne prend pas de tablier à
// l'arrivée, et ne fait rien dans un service qui s'ouvre. Un appui neuf, lui, marche.
import { beforeAll, expect, it } from 'vitest';
import type { GameAction } from '../src/actions';
import type { Content } from '../src/donnees/charger';
import { createControls } from '../src/entrees/commandes';
import type { GameView } from '../src/session';
import { aimOf } from '../src/simulation/briques/visee';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { Sim } from '../src/simulation/noyau/pas';
import { serviceOf } from '../src/simulation/service/lecture';
import { openHautefonte } from './aides-hautefonte';
import { act } from './aides-l3';
import { brasserieAt, HOOKS, takeAprons } from './aides-midi';
import { standAt } from './aides-service';

let content: Content;
beforeAll(async () => {
  content = await openHautefonte();
}, 30_000);

/** Les vraies commandes du joueur 0, reliées à la vraie partie. */
function player(sim: Sim) {
  const pressed = new Set<GameAction>();
  const screen = { veiled: false, time: 0 };
  const sent: Intent[] = [];
  const view = {
    content: sim.content,
    world: () => sim.world,
    localIndex: () => 0,
    aim: () => aimOf(sim, 0),
    send: (intent: Intent) => sent.push(intent),
  } as unknown as GameView;
  const controls = createControls({
    input: {
      isDown: () => false,
      wasPressed: (action: GameAction) => pressed.delete(action),
      pointer: { right: false, movementX: 0, wheel: 0 },
    } as never,
    view,
    veiled: () => screen.veiled,
    now: () => screen.time,
  });
  return {
    screen,
    press: () => pressed.add('act'),
    /** Un pas des commandes, puis ce qu'elles envoient joué par l'hôte. */
    play() {
      controls.step();
      const intents = sent.splice(0);
      for (const intent of intents) act(sim, 0, intent);
      return intents.map((i) => i.type);
    },
  };
}

it('au crochet: l’appui du voyage ne prend pas le tablier, l’appui neuf le prend', () => {
  const sim = brasserieAt(content, 720);
  standAt(sim, 0, HOOKS.salle);
  expect(aimOf(sim, 0)?.id).toBe(HOOKS.salle);
  const { common } = sim.world;
  const me = player(sim);
  common.phase = 'travel';
  me.screen.veiled = true;
  me.press();
  expect(me.play()).toEqual([]);
  // Arrivés, une demi-seconde plus tard: l'appui est encore frais, mais il visait le trajet.
  common.phase = 'day';
  me.screen.time = 500;
  me.screen.veiled = false;
  expect([me.play(), me.play()]).toEqual([[], []]);
  expect(serviceOf(sim)).toBeNull();
  me.press();
  expect(me.play()).toEqual(['act']);
  expect(serviceOf(sim)?.state.posts[0]).toBe('salle');
});

it('service à peine ouvert: l’appui d’un autre lieu ne commence aucun travail', () => {
  const sim = brasserieAt(content, 720);
  const me = player(sim);
  const { common } = sim.world;
  const town = common.place;
  common.place = 'aubrune';
  me.screen.veiled = true;
  me.press();
  me.play();
  common.place = town;
  takeAprons(sim);
  standAt(sim, 0, content.places[town]?.services['midi-pile']?.room.tables[0]?.table ?? '');
  expect(aimOf(sim, 0)?.action).toBe('service');
  me.screen.time = 500;
  me.screen.veiled = false;
  expect([me.play(), me.play()]).toEqual([[], []]);
  expect(serviceOf(sim)?.state.work[0]).toBeNull();
});
