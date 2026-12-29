// Suite de appui-plat-tenu: la fête au repos ne garde plus son plat (KG06), la cible qui s'éloigne ou
// le geste démenti ne font pas manger (KK02, KK07), chaque refus se dit (KK03, KK05), et l'appareil
// photo prend la rame qui part (KK06).
import { describe, expect, it } from 'vitest';
import { eatPrompt } from '../src/interface/manger';
import { refusalText } from '../src/interface/textes';
import { heldMeal } from '../src/simulation/besoins/manger';
import { aimOf } from '../src/simulation/briques/visee';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { act, wait } from './aides-l3';
import { afterStory, aubruneContent, dayAt } from './aides-fetes';
import { put } from './aides-noyau';
import { aubruneAt } from './aides-suites-aubrune';
import { atDoor, inTown, tramContent } from './aides-tram';

const content = aubruneContent();
const raisons = (events: readonly GameEvent[]): string[] =>
  events.flatMap((e) => (e.type === 'refused' ? [e.reason] : []));
function enMain(sim: Sim, item: string): void {
  const [moi] = sim.world.players;
  moi.toolbar[0] = { item, count: 2 };
  moi.selected = 0;
  moi.needs.hunger = 30;
}
const reste = (sim: Sim): number => sim.world.players[0].toolbar[0]?.count ?? 0;
/** Midi à Aubrune, sans scène, dans un coin de la friche où rien ne se vise. */
function dansLaFriche(): Sim {
  const sim = aubruneAt(content, {});
  const { story } = sim.world.common;
  if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
  sim.world.minutes = 720;
  put(sim, 0, 360.5, 90.5, 0);
  expect(aimOf(sim, 0)).toBeNull();
  return sim;
}

describe('KG06: le plat d’une fête', () => {
  it('se garde le jour dit, et se mange le reste de l’année', () => {
    const sim = afterStory(content, ['concours-de-la-soupe']);
    sim.world.progress.quests['le-concours-de-la-soupe'] = {
      chapter: 'le-concours',
      step: 'marmite',
      done: false,
      passed: ['ouverture'],
    };
    enMain(sim, 'soupe-de-legumes');
    const refus = (jour: number): string | null | undefined => {
      dayAt(sim, jour, 12 * 60);
      if (sim.world.common.story !== undefined) sim.world.common.story.scene = null;
      return heldMeal(sim, 0)?.refusal;
    };
    const jours = Array.from({ length: 56 }, (_, i) => refus(56 + i));
    expect(jours.filter((r) => r === 'quest-meal')).toHaveLength(1);
    expect(jours.filter((r) => r === null)).toHaveLength(55);
  });
});

describe('KK02, KK07: ce que l’écran montrait à l’instant', () => {
  it.each([
    ['l’écran le dit', { target: null }],
    ['il n’en dit rien', {}],
  ] as const)('la cible s’éloigne d’un joueur à l’arrêt, %s: rien n’est mangé', (_nom, dit) => {
    const sim = dansLaFriche();
    enMain(sim, 'pain');
    const { body } = sim.world.players[0];
    const pile = { id: 901, stack: { item: 'buche', count: 1 }, x: body.x + 0.7, y: body.y };
    sim.world.places.aubrune?.ground.push(pile);
    wait(sim, 0.2);
    expect(sim.world.players[0].aim).toBe('sol-901');
    pile.x += 30;
    wait(sim, 1 / SIM_HZ);
    expect(aimOf(sim, 0)).toBeNull();
    const events = act(sim, 0, { type: 'act', tick: sim.world.tick, ...dit });
    expect(reste(sim)).toBe(2);
    expect(raisons(events)).toEqual(['late']);
    // Une seconde plus tard, l'écran montre « Manger »: la touche mange.
    wait(sim, 1);
    act(sim, 0, { type: 'act', tick: sim.world.tick, target: null });
    expect(reste(sim)).toBe(1);
  });

  it('second appui pendant un geste que l’hôte n’a jamais lancé: rien n’est mangé', () => {
    const sim = dansLaFriche();
    enMain(sim, 'pain');
    wait(sim, 1);
    // L'écran de l'invité joue encore son geste: il ne nomme rien, mais date son appui.
    act(sim, 0, { type: 'act', tick: sim.world.tick });
    expect(reste(sim)).toBe(2);
  });
});

describe('KK03: le refus dit comment faire', () => {
  it('le plat attendu renvoie au sac, sans bulle « Manger »', () => {
    expect(refusalText('quest-meal')).toMatch(/sac/);
    expect(refusalText('quest-meal')).not.toBe(refusalText('story-item'));
    const sim = afterStory(content, []);
    enMain(sim, 'pain');
    expect(eatPrompt(content, sim.world, 0, 'Espace')).not.toBeNull();
  });
});

describe('KK06: la rame qui part', () => {
  it.each([
    ['appareil-photo', 'photo'],
    ['tartine', 'refus'],
  ] as const)('%s en main, sans bulle: %s', async (item, attendu) => {
    const ville = await tramContent();
    const sim = inTown(ville, 605);
    enMain(sim, item);
    atDoor(sim, 0);
    wait(sim, 0.1);
    while ((sim.world.players[0].aim ?? '').startsWith('tram-')) wait(sim, 1 / SIM_HZ);
    const events = act(sim, 0, { type: 'act', tick: sim.world.tick, target: null });
    expect(raisons(events).includes('tram-gone')).toBe(attendu === 'refus');
    expect(
      sim.world.players[0].gesture !== null || events.some((e) => e.type.startsWith('photo')),
    ).toBe(attendu === 'photo');
  });
});
