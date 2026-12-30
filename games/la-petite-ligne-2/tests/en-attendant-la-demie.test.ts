// L'attente devant le guichet fermé (GM03): Nanou dit l'heure, l'objectif propose le café, et les mots
// croisés de Suzon se font à deux, l'un la définition, l'autre la grille. Rien n'y bloque la suite.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { sceneCardModel } from '../src/interface/histoire/modele';
import type { Sim } from '../src/simulation/noyau/pas';
import { postureOf } from '../src/simulation/briques/postures';
import { journal } from '../src/simulation/quetes/lecture';
import { recall, remember } from '../src/simulation/regles/memoire';
import { act, contextOf, wait } from './aides-l3';
import { awaiting, HAUTEFONTE, owned, QUEST, read } from './aides-hautefonte';
import { inTown, tramContent } from './aides-tram';
import { visitObject } from './aides-visite';

const ID = 'en-attendant-la-demie';
const TEA = 'tasse-de-the';
const MONDAY = 1;
const h = (hours: number, minutes = 0): number => hours * 60 + minutes;

let content: Content;
beforeAll(async () => {
  content = await tramContent();
}, 60_000);

/** L'étape du guichet ouverte, ce jour, à cette heure. */
function atGuichet(minutes: number, day = MONDAY, seed?: number): Sim {
  const sim = inTown(content, minutes);
  sim.world.common.day = day;
  if (seed !== undefined) sim.world.seed = seed;
  remember(contextOf(sim), 'hautefonte.acte1.guichet', 'ouvert', 'duo');
  return sim;
}
/** Chacun s'assied à la première table du café, comme un joueur: devant sa chaise, la touche d'action. */
function sit(sim: Sim, players: readonly PlayerIndex[] = [0, 1]): void {
  for (const p of players) {
    visitObject(sim, p, `cafe-lampisterie-chaise-1${p === 0 ? 'n' : 's'}`);
    act(sim, p, { type: 'act' });
    wait(sim, 0.6);
    const place = sim.world.places[HAUTEFONTE];
    expect(place === undefined ? null : postureOf(place, p)?.kind).toBe('sit');
  }
  wait(sim, 1);
}
const now = (sim: Sim): string | null => sim.world.common.story?.scene?.id ?? null;
const objective = (sim: Sim): string =>
  journal(sim.world, content, 0)
    .find((q) => q.quest === QUEST)
    ?.steps.map((s) => s.objective)
    .join() ?? '';

describe('avant l’ouverture du guichet', () => {
  it('l’objectif propose l’attente en semaine jusqu’à 8 h 30, puis redevient le sien', () => {
    expect(objective(atGuichet(h(7, 5)))).toContain('ouvre à 8 h 30. En attendant');
    expect(objective(atGuichet(h(8, 30)))).toContain('Présente ton ordre de mission');
    // Samedi et dimanche: les jours et les heures ordinaires, rien d'autre.
    for (const day of [6, 7]) expect(objective(atGuichet(h(7, 5), day))).toContain('Présente ton');
  });

  it.each([1, 2])('tirage %i: les mots croisés se font à deux, une erreur relance', (seed) => {
    const sim = atGuichet(h(7, 20), MONDAY, seed);
    sit(sim);
    expect(now(sim)).toBe(ID);
    const a = sim.world.common.story?.scene?.roleA ?? 0;
    const b: PlayerIndex = a === 0 ? 1 : 0;
    const heard: [string[], string[]] = [[], []];
    const note = (p: PlayerIndex): string => sceneCardModel(sim.world, content, p)?.note ?? '';
    const tea = [owned(sim, 0, TEA), owned(sim, 1, TEA)];
    const choosing = (): boolean =>
      sceneCardModel(sim.world, content, 0) !== null && awaiting(sim)();
    read(sim, choosing, [0, 1], 90, heard);
    // Chacun sa moitié: la définition à l'un, les cases à l'autre.
    expect(heard[a].join()).toContain('On y attend son tour');
    expect(heard[a].join()).not.toContain('Sept cases');
    expect(heard[b].join()).toContain('Sept cases');
    expect(heard[b].join()).not.toContain('On y attend son tour');
    // Qui a la définition n'écrit pas; un mot qui entre dans les cases ne suffit pas.
    act(sim, a, { type: 'scene_choose', option: 2 });
    act(sim, b, { type: 'scene_choose', option: 0 });
    expect(awaiting(sim)()).toBe(true);
    expect(note(a)).toContain('On y attend son tour');
    expect(note(b)).toContain("la définition n'est pas d'accord");
    act(sim, b, { type: 'scene_choose', option: 2 });
    expect(awaiting(sim)()).toBe(false);
    // On échange.
    read(sim, choosing, [0, 1], 90, heard);
    expect(heard[a].join()).toContain('Cinq cases');
    expect(heard[b].join()).toContain('entre deux heures');
    act(sim, a, { type: 'scene_choose', option: 1 });
    read(sim, () => now(sim) === null);
    expect([owned(sim, 0, TEA), owned(sim, 1, TEA)]).toEqual(tea.map((n) => n + 1));
    // Une fois par partie, et aucune étape ne l'attendait.
    expect(recall(sim.world, `scenes.${HAUTEFONTE}.${ID}`)).toBeDefined();
    wait(sim, 3);
    expect(now(sim)).toBeNull();
    expect(JSON.stringify(content.places[HAUTEFONTE]?.quests)).not.toContain(ID);
  });

  it('les deux rôles se tirent', () => {
    const drawn = [1, 2].map((seed) => {
      const sim = atGuichet(h(7, 20), MONDAY, seed);
      sit(sim);
      return sim.world.common.story?.scene?.roleA;
    });
    expect(new Set(drawn)).toEqual(new Set([0, 1]));
  });

  it('un seul assis, trop tard, le guichet fait, ou en fin de semaine: rien', () => {
    const alone = atGuichet(h(7, 20));
    sit(alone, [0]);
    expect(now(alone)).toBeNull();
    const done = atGuichet(h(7, 20));
    remember(contextOf(done), 'hautefonte.acte1.guichet', 'fait', 'duo');
    for (const sim of [atGuichet(h(8, 16)), done, atGuichet(h(7, 20), 6), atGuichet(h(7, 20), 7)]) {
      sit(sim);
      expect(now(sim)).toBeNull();
    }
  });
});
