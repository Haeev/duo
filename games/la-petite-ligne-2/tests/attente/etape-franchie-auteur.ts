// CJ01 et CJ05 (revue du lot C): ROUGE tant que `stepActor` (`simulation/quetes/moteur.ts`) donne au
// joueur 0 toute étape à condition commune. Hors de la suite rapide (pas de `.test.ts`): à renommer
// en `tests/etape-franchie-auteur.test.ts` avec la correction du moteur (retirer un `../` aux imports).
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../../src/donnees/schemas/communs';
import { stepLine } from '../../src/interface/etape-franchie';
import type { GameEvent } from '../../src/simulation/noyau/evenements';
import type { Sim } from '../../src/simulation/noyau/pas';
import { remember } from '../../src/simulation/regles/memoire';
import { AUBRUNE, afterStory, aubruneContent, talk } from '../aides-fetes';
import { act, contextOf, wait } from '../aides-l3';
import { visitObject } from '../aides-visite';

const content = aubruneContent();
const QUEST = 'le-train-de-5h12';

/** L'acte 1 où il ne reste que cette étape à franchir (et ce qui la suit). */
function at(step: string): Sim {
  const sim = afterStory(content, []);
  const quest = sim.world.progress.quests[QUEST];
  if (quest?.passed === undefined) throw new Error(QUEST);
  quest.done = false;
  quest.passed = quest.passed.filter((id) => id !== step);
  const field = sim.world.places[AUBRUNE]?.objects.potager?.field;
  if (field !== undefined) field.cells = field.cells.map(() => null);
  sim.world.minutes = 660;
  wait(sim, 0.5);
  expect(quest.passed).not.toContain(step);
  return sim;
}

function hold(sim: Sim, player: PlayerIndex, item: string, count: number): void {
  const me = sim.world.players[player];
  me.toolbar.fill(null);
  me.toolbar[0] = { item, count };
  me.selected = 0;
}

/** Chacun lit l'événement que la simulation a vraiment émis: l'autre a la ligne, pas l'auteur. */
function expectLine(
  sim: Sim,
  events: readonly GameEvent[],
  step: string,
  author: PlayerIndex,
): void {
  const done = events.filter((e) => e.type === 'quest_step_done' && e.step === step);
  expect(done, step).toHaveLength(1);
  const [event] = done;
  if (event?.type !== 'quest_step_done') throw new Error(step);
  const other: PlayerIndex = author === 0 ? 1 : 0;
  expect(stepLine(sim.world, content, other, event), `${step}, l'autre`).not.toBeNull();
  expect(stepLine(sim.world, content, author, event), `${step}, l'auteur`).toBeNull();
}

describe('« Étape franchie »: la ligne va à celui qui n’a pas agi', () => {
  for (const author of [0, 1] as const) {
    it(`semis des radis par le joueur ${String(author)}`, () => {
      const sim = at('potager');
      // Le même joueur bêche puis sème, comme en jeu.
      hold(sim, author, 'beche', 1);
      visitObject(sim, author, 'potager');
      const tilled = (): boolean =>
        (sim.world.places[AUBRUNE]?.objects.potager?.field?.cells ?? []).some((c) => c !== null);
      for (let i = 0; i < 12 && !tilled(); i++) {
        act(sim, author, { type: 'act' });
        wait(sim, 1.6);
      }
      expect(tilled()).toBe(true);
      hold(sim, author, 'graines-radis', 3);
      const events = [...act(sim, author, { type: 'act' }), ...wait(sim, 3)];
      expect(events.some((e) => e.type === 'plot_changed' && e.player === author)).toBe(true);
      expectLine(sim, events, 'potager', author);
    });

    it(`œufs vendus à Odette par le joueur ${String(author)}`, () => {
      const sim = at('vente-odette');
      Reflect.deleteProperty(sim.world.progress.memory, 'aubrune.acte1.vendu-odette');
      remember(contextOf(sim), 'aubrune.acte1.vente-odette', 'ouvert', 'duo');
      hold(sim, author, 'oeuf', 3);
      const events: GameEvent[] = [];
      const seen = talk(sim, author, 'odette', 'vendre', undefined, events);
      expect(seen[0]).toContain('odette-vente');
      expectLine(sim, events, 'vente-odette', author);
    });
  }
});
