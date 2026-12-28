// Repas à deux sur le vrai contenu d'Aubrune (audit du 2026-12-28, C11, C55, C61): part abandonnée,
// ingrédients du premier, martelage.
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { dishTakesScreen, waitAfter, type WaitState } from '../src/interface/cuisine/attente';
import { cookingOf } from '../src/simulation/cuisine/index';
import { botAct, createMinigame } from '../src/simulation/cuisine/minijeu';
import { partOf } from '../src/simulation/cuisine/recettes';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { addItem, countItem, removeItem } from '../src/simulation/sac/inventaire';
import { act, contentWith, wait } from './aides-l3';
import { newSim } from './aides';

type Json = Record<string, unknown>;

const MEAL = 'pot-au-feu-du-dimanche';
/** Les deux postes de chaque cuisine, et la case où l'on se tient devant. */
const CAFE = { plan: 'cafe-plan', stove: 'cafe-cuisiniere' } as const;
const HOME = { plan: 'maison-plan', stove: 'maison-cuisiniere' } as const;

function aubrune(edit: (files: Record<string, Json>) => void = () => undefined): Content {
  return contentWith((files) => {
    const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
    settings.start.place = 'aubrune';
    edit(files);
  });
}

const content = aubrune();

function give(sim: Sim, player: PlayerIndex, item: string, count: number): void {
  addItem(sim.content, sim.world.players[player], item, count);
}

function take(sim: Sim, player: PlayerIndex, item: string, count: number): void {
  removeItem(sim.world.players[player], item, count);
}

function kitchenSim(c: Content = content): Sim {
  const sim = newSim(c);
  sim.world.progress.memory[`cuisine.recette.${MEAL}`] = { v: 0, by: 'duo', day: 1 };
  give(sim, 0, 'carotte', 2);
  give(sim, 0, 'poireau', 1);
  give(sim, 1, 'boeuf', 1);
  give(sim, 1, 'pomme-de-terre', 2);
  return sim;
}

function standAt(sim: Sim, player: PlayerIndex, station: string): void {
  const object =
    sim.content.places.aubrune?.map.objects.find((o) => o.id === station) ??
    sim.world.places.aubrune?.placed.find((o) => o.id === station);
  if (object === undefined) throw new Error(`poste ${station}`);
  Object.assign(sim.world.players[player].body, { x: object.x, y: object.y + 1 });
}

function start(sim: Sim, player: PlayerIndex, station: string, recipe = MEAL): GameEvent[] {
  standAt(sim, player, station);
  return act(sim, player, { type: 'cook_start', target: station, recipe });
}

function refusals(events: readonly GameEvent[]): string[] {
  return events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));
}

function startedPart(events: readonly GameEvent[]): number | string {
  const found = events.find((e) => e.type === 'cook_started');
  return found?.type === 'cook_started' ? found.part : `refus ${refusals(events).join()}`;
}

/** Joue la part en cours jusqu'au bout au rythme du mini-jeu. */
function play(sim: Sim, player: PlayerIndex): GameEvent[] {
  const session = cookingOf(sim.world, player);
  if (session === null) throw new Error('aucune part en cours');
  const recipe = sim.content.recipes[session.recipe];
  const def = recipe === undefined ? null : partOf(recipe, session.part);
  if (def === null) throw new Error('part inconnue');
  const game = createMinigame({
    steps: def.steps.slice(session.grades.length),
    seed: 3,
    windowScale: 1,
  });
  const events: GameEvent[] = [];
  for (let i = 0; i < 60 * 60 && !game.view().finished; i++) {
    botAct(game);
    const grade = game.update(SIM_DT);
    events.push(
      ...(grade === null ? wait(sim, SIM_DT) : act(sim, player, { type: 'cook_step', grade })),
    );
  }
  return events;
}

/** Une part lancée puis finie. */
function cookPart(sim: Sim, player: PlayerIndex, station: string, recipe = MEAL): GameEvent[] {
  const events = start(sim, player, station, recipe);
  expect(cookingOf(sim.world, player), refusals(events).join()).not.toBeNull();
  return play(sim, player);
}

function dishes(events: readonly GameEvent[]): GameEvent[] {
  return events.filter((e) => e.type === 'dish_cooked');
}

const stock = (sim: Sim): number[] => [
  countItem(sim.world.players[0], 'carotte'),
  countItem(sim.world.players[0], 'poireau'),
  countItem(sim.world.players[1], 'boeuf'),
  countItem(sim.world.players[1], 'pomme-de-terre'),
];

describe('repas à deux abandonné (C11)', () => {
  it('abandonné au café, repris et servi à deux à la maison', () => {
    const sim = kitchenSim();
    cookPart(sim, 0, CAFE.plan);
    expect(startedPart(start(sim, 0, HOME.plan))).toBe(0);
    expect(startedPart(start(sim, 1, HOME.stove))).toBe(1);
    play(sim, 0);
    const cooked = dishes(play(sim, 1));
    expect(cooked).toHaveLength(2);
    expect(cooked[0]).toMatchObject({ item: 'pot-au-feu', shared: true });
    expect(countItem(sim.world.players[1], 'pot-au-feu')).toBe(1);
    expect(stock(sim)).toEqual([0, 0, 0, 0]);
  });

  it('poste retiré puis reposé: la recette repart de la première part', () => {
    const sim = kitchenSim();
    const place = sim.world.places.aubrune;
    if (place === undefined) throw new Error('lieu');
    const plan = { id: 'pose-a', type: 'plan-de-travail', x: 25, y: 216.5, rotation: 0 as const };
    place.placed.push(plan);
    cookPart(sim, 0, 'pose-a');
    place.placed.splice(place.placed.indexOf(plan), 1);
    place.placed.push({ ...plan, id: 'pose-b' });
    expect(startedPart(start(sim, 0, 'pose-b'))).toBe(0);
  });

  it('le lendemain, la première part de la veille est oubliée', () => {
    const sim = kitchenSim();
    cookPart(sim, 0, HOME.plan);
    sim.world.common.day += 1;
    expect(refusals(start(sim, 1, HOME.stove))).toEqual(['wrong-station']);
    expect(startedPart(start(sim, 0, HOME.plan))).toBe(0);
  });

  it('seconde part orpheline: elle ne se combine pas avec une première part faite ailleurs', () => {
    const sim = kitchenSim();
    start(sim, 0, CAFE.plan);
    start(sim, 1, CAFE.stove);
    play(sim, 1);
    act(sim, 0, { type: 'cook_cancel' });
    expect(startedPart(start(sim, 0, HOME.plan))).toBe(0);
    const events = play(sim, 0);
    expect(dishes(events)).toEqual([]);
    expect(events).toContainEqual(expect.objectContaining({ type: 'cook_part_done', part: 0 }));
    expect(stock(sim)).toEqual([2, 1, 1, 2]);
  });

  it('aller chercher quelque chose hors de la cuisine ne perd pas la part', () => {
    const sim = kitchenSim();
    cookPart(sim, 0, CAFE.plan);
    for (const player of [0, 1] as const)
      Object.assign(sim.world.players[player].body, { x: 250, y: 100 });
    wait(sim, 2);
    expect(startedPart(start(sim, 1, CAFE.stove))).toBe(1);
    expect(dishes(play(sim, 1))).toHaveLength(2);
  });

  it('un essai refusé ne détruit rien', () => {
    const sim = kitchenSim();
    cookPart(sim, 0, CAFE.plan);
    // À la maison, sans les légumes: refusé, et la part du café reste.
    expect(refusals(start(sim, 1, HOME.plan))).toEqual(['missing-ingredients']);
    expect(startedPart(start(sim, 1, CAFE.stove))).toBe(1);
  });

  it('dans la même cuisine, la première part se refait et remplace l’ancienne', () => {
    const sim = kitchenSim();
    cookPart(sim, 0, CAFE.plan);
    expect(startedPart(start(sim, 0, CAFE.plan))).toBe(0);
    // Refaite puis abandonnée: l'ancienne est toujours là.
    act(sim, 0, { type: 'cook_cancel' });
    expect(startedPart(start(sim, 0, CAFE.plan))).toBe(0);
    expect(play(sim, 0)).toContainEqual(expect.objectContaining({ type: 'cook_part_done' }));
    expect(startedPart(start(sim, 1, CAFE.stove))).toBe(1);
    expect(dishes(play(sim, 1))).toHaveLength(2);
    expect(stock(sim)).toEqual([0, 0, 0, 0]);
  });
});

describe('repas à deux: les ingrédients des deux (C55)', () => {
  it('le premier a donné un ingrédient: la seconde part est refusée avant de se jouer', () => {
    const sim = kitchenSim();
    cookPart(sim, 0, CAFE.plan);
    take(sim, 0, 'carotte', 2);
    expect(refusals(start(sim, 1, CAFE.stove))).toEqual(['other-missing-item']);
    expect(cookingOf(sim.world, 1)).toBeNull();
    give(sim, 0, 'carotte', 2);
    expect(startedPart(start(sim, 1, CAFE.stove))).toBe(1);
  });

  it('échec à la fin: les deux parts restent, le plat se sert ensuite sans rejouer', () => {
    const sim = kitchenSim();
    cookPart(sim, 0, CAFE.plan);
    start(sim, 1, CAFE.stove);
    take(sim, 0, 'carotte', 1);
    const failed = play(sim, 1);
    expect(refusals(failed)).toEqual(['other-missing-item', 'missing-ingredients']);
    expect(failed).toContainEqual(expect.objectContaining({ type: 'cook_cancelled', player: 1 }));
    expect(dishes(failed)).toEqual([]);
    expect(stock(sim)).toEqual([1, 1, 1, 2]);
    expect(refusals(start(sim, 1, CAFE.stove))).toEqual(['other-missing-item']);
    expect(refusals(start(sim, 0, CAFE.plan))).toEqual(['missing-ingredients']);
    give(sim, 0, 'carotte', 1);
    const served = start(sim, 0, CAFE.plan);
    expect(dishes(served)).toHaveLength(2);
    expect(cookingOf(sim.world, 0)).toBeNull();
    expect(stock(sim)).toEqual([0, 0, 0, 0]);
  });

  it('le même joueur aux deux parts: la somme des deux est contrôlée', () => {
    const sim = newSim(
      aubrune((files) => {
        files['commun/recettes/duo-factice.json'] = {
          schema: 1,
          id: 'duo-factice',
          name: 'Duo factice',
          station: 'counter',
          inputs: [{ item: 'oeuf', count: 1 }],
          output: { item: 'pot-au-feu', count: 1 },
          seconds: 16,
          known: 'start',
          steps: [{ kind: 'season', count: 4 }],
          second: {
            station: 'kitchen',
            inputs: [{ item: 'oeuf', count: 1 }],
            steps: [{ kind: 'heat', count: 4 }],
          },
        };
      }),
    );
    give(sim, 0, 'oeuf', 1);
    cookPart(sim, 0, CAFE.plan, 'duo-factice');
    expect(refusals(start(sim, 0, CAFE.stove, 'duo-factice'))).toEqual(['missing-ingredients']);
    give(sim, 0, 'oeuf', 1);
    start(sim, 0, CAFE.stove, 'duo-factice');
    take(sim, 0, 'oeuf', 1);
    const failed = play(sim, 0);
    expect(refusals(failed)).toEqual(['missing-ingredients']);
    expect(countItem(sim.world.players[0], 'oeuf')).toBe(1);
  });
});

describe('repas à deux: celui qui attend est prévenu', () => {
  /** L'écran d'attente d'un joueur, nourri de tous les événements comme en jeu. */
  function waiting(me: PlayerIndex) {
    let state: WaitState = 'wait';
    return {
      hear(events: readonly GameEvent[]): void {
        for (const event of events) if (state === 'wait') state = waitAfter(event, me, MEAL);
      },
      state: () => state,
    };
  }

  it('l’autre recommence dans une autre cuisine: la part oubliée se dit à qui attend', () => {
    const sim = kitchenSim();
    cookPart(sim, 0, CAFE.plan);
    const screen = waiting(0);
    give(sim, 1, 'carotte', 2);
    give(sim, 1, 'poireau', 1);
    screen.hear(start(sim, 1, HOME.plan));
    expect(screen.state()).toBe('lost');
  });

  it('le lendemain, ou son poste retiré: la part oubliée se dit sans que personne ne touche rien', () => {
    const sim = kitchenSim();
    cookPart(sim, 0, CAFE.plan);
    const screen = waiting(0);
    screen.hear(wait(sim, 1));
    expect(screen.state()).toBe('wait');
    sim.world.common.day += 1;
    const events = wait(sim, 1);
    screen.hear(events);
    expect(screen.state()).toBe('lost');
    expect(events.filter((e) => e.type === 'cook_cancelled')).toHaveLength(1);
  });

  it('service raté faute d’ingrédients: les deux lisent pourquoi, chacun de son côté', () => {
    const sim = kitchenSim();
    cookPart(sim, 0, CAFE.plan);
    const screen = waiting(0);
    start(sim, 1, CAFE.stove);
    take(sim, 0, 'carotte', 1);
    const failed = play(sim, 1);
    screen.hear(failed);
    expect(screen.state()).toBe('closed');
    const told = failed.flatMap((e) => (e.type === 'refused' ? [[e.player, e.reason]] : []));
    expect(told).toEqual([
      [1, 'other-missing-item'],
      [0, 'missing-ingredients'],
    ]);
  });

  it('l’autre quitte seulement sa part, ou cuisine autre chose: on attend toujours', () => {
    const sim = kitchenSim();
    sim.world.progress.memory['cuisine.recette.omelette-aux-herbes'] = { v: 0, by: 'duo', day: 1 };
    give(sim, 1, 'oeuf', 2);
    cookPart(sim, 0, CAFE.plan);
    const screen = waiting(0);
    screen.hear(start(sim, 1, CAFE.stove));
    screen.hear(act(sim, 1, { type: 'cook_cancel' }));
    screen.hear(start(sim, 1, CAFE.stove, 'omelette-aux-herbes'));
    expect(screen.state()).toBe('wait');
  });

  it('la première part finie se refait par son auteur seulement: l’autre lit « pas le bon poste »', () => {
    const sim = kitchenSim();
    cookPart(sim, 0, CAFE.plan);
    // Sans les légumes (DR05), puis avec (DR02): le plan n'est pas son poste.
    expect(refusals(start(sim, 1, CAFE.plan))).toEqual(['wrong-station']);
    give(sim, 1, 'carotte', 2);
    give(sim, 1, 'poireau', 1);
    expect(refusals(start(sim, 1, CAFE.plan))).toEqual(['wrong-station']);
    expect(startedPart(start(sim, 1, CAFE.stove))).toBe(1);
    expect(dishes(play(sim, 1))).toHaveLength(2);
  });

  it('première part relancée puis abandonnée, la seconde finie entre-temps: le plat se sert (DR04)', () => {
    for (const leave of ['cancel', 'walk'] as const) {
      const sim = kitchenSim();
      cookPart(sim, 0, CAFE.plan);
      expect(startedPart(start(sim, 0, CAFE.plan))).toBe(0);
      cookPart(sim, 1, CAFE.stove);
      if (leave === 'walk') Object.assign(sim.world.players[0].body, { x: 250, y: 100 });
      const events = leave === 'walk' ? wait(sim, 1) : act(sim, 0, { type: 'cook_cancel' });
      expect(dishes(events), leave).toHaveLength(2);
      expect(countItem(sim.world.players[1], 'pot-au-feu')).toBe(1);
      expect(stock(sim)).toEqual([0, 0, 0, 0]);
    }
  });

  it('plat servi pendant une autre préparation: le mini-jeu en cours reste à l’écran (DR06)', () => {
    expect(dishTakesScreen('omelette-aux-herbes', MEAL)).toBe(false);
    expect(dishTakesScreen(MEAL, MEAL)).toBe(true);
    expect(dishTakesScreen(null, MEAL)).toBe(true);
  });

  it('occupé à une autre recette, l’auteur d’une part oubliée garde son mini-jeu', () => {
    const sim = kitchenSim();
    sim.world.progress.memory['cuisine.recette.omelette-aux-herbes'] = { v: 0, by: 'duo', day: 1 };
    give(sim, 0, 'oeuf', 2);
    cookPart(sim, 0, CAFE.plan);
    start(sim, 0, CAFE.stove, 'omelette-aux-herbes');
    sim.world.common.day += 1;
    expect(wait(sim, 1).filter((e) => e.type === 'cook_cancelled')).toEqual([]);
    expect(cookingOf(sim.world, 0)?.recipe).toBe('omelette-aux-herbes');
  });
});

describe('cuisiner en martelant (C61)', () => {
  it('une part finie trop vite donne un plat simple, jamais un refus', () => {
    const sim = kitchenSim();
    sim.world.progress.memory['cuisine.recette.omelette-aux-herbes'] = { v: 0, by: 'duo', day: 1 };
    give(sim, 1, 'oeuf', 2);
    start(sim, 1, HOME.stove, 'omelette-aux-herbes');
    const events = [1, 2, 3].flatMap(() => act(sim, 1, { type: 'cook_step', grade: 3 }));
    expect(refusals(events)).toEqual([]);
    expect(events).toContainEqual(expect.objectContaining({ type: 'dish_cooked', quality: 1 }));
    const dish = sim.content.recipes['omelette-aux-herbes']?.output.item ?? '';
    expect(countItem(sim.world.players[1], dish)).toBeGreaterThan(0);
    expect(countItem(sim.world.players[1], 'oeuf')).toBe(0);
  });
});
