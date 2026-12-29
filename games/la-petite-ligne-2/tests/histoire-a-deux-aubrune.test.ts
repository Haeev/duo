// L'histoire d'Aubrune à deux: une partie déjà bloquée chez Honorine repart après son chargement
// (BJ01), et l'avis de la veille du train reste vrai pour chacun (BJ02).
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { contextOf, wait } from './aides-l3';
import { reopen } from './aides-scenes';
import { ACT_1, ACT_2, aubruneAt, aubruneContent, passed, talk } from './aides-suites-aubrune';

const content = aubruneContent();
const VISITS = 'faire-connaissance';

function stepsUntil(quest: string, step: string): string[] {
  const ids =
    content.places.aubrune?.quests[quest]?.chapters.flatMap((c) => c.steps.map((s) => s.id)) ?? [];
  expect(ids).toContain(step);
  return ids.slice(0, ids.indexOf(step));
}

describe('l’histoire d’Aubrune à deux', () => {
  for (const player of [0, 1] as const)
    it(`partie sauvée bloquée chez Honorine: rechargée, J${String(player + 1)} entend la fin (BJ01)`, () => {
      const stuck = aubruneAt(content, { [ACT_1]: true, [VISITS]: stepsUntil(VISITS, 'honorine') });
      stuck.world.minutes = 600;
      remember(contextOf(stuck), 'aubrune.voisins.honorine', 'ouvert', 'duo');
      // L'état d'avant la correction: le début aux deux, la fin à personne.
      const { memory } = stuck.world.progress;
      Reflect.deleteProperty(memory, 'aubrune.voisins.honorine-suite');
      remember(contextOf(stuck), 'aubrune.voisins.honorine-debut', true, 'duo');
      for (const p of [0, 1] as const)
        remember(contextOf(stuck), `aubrune.voisins.honorine-moitie.j${String(p)}`, true, p);
      wait(stuck, 0.4);
      expect(passed(stuck, VISITS)).not.toContain('honorine');

      const sim = reopen(stuck);
      wait(sim, 0.4);
      const seen: string[] = [];
      for (let i = 0; i < 8 && !seen.includes('honorine-suite#n1'); i++)
        seen.push(...talk(sim, player, 'honorine'));
      expect(seen).toContain('honorine-suite#n1');
      wait(sim, 0.4);
      expect(passed(sim, VISITS)).toContain('honorine');
    });

  /** La veille du train ouverte, chacun avec ce sommeil et cette hygiène. */
  function eve(needs: readonly (readonly [sleep: number, hygiene: number])[]): Sim {
    const sim = aubruneAt(content, { [ACT_2]: stepsUntil(ACT_2, 'veille-du-train') });
    needs.forEach(([sleep, hygiene], p) => {
      Object.assign(sim.world.players[p as PlayerIndex].needs, { sleep, hygiene });
    });
    wait(sim, 0.4);
    return sim;
  }
  const [RESTED, TIRED, CLEAN, DIRTY] = [90, 40, 80, 20];

  it.each([
    ['les deux propres et reposés', [RESTED, CLEAN], [RESTED, CLEAN], true],
    ['un seul propre et reposé', [RESTED, CLEAN], [TIRED, DIRTY], true],
    ['l’un propre, l’autre reposé', [TIRED, CLEAN], [RESTED, DIRTY], true],
    ['reposés, personne de propre', [RESTED, DIRTY], [RESTED, DIRTY], false],
  ] as const)('veille du train, %s: l’avis ne ment à personne (BJ02)', (_, one, two, done) => {
    const sim = eve([one, two]);
    expect(passed(sim, ACT_2).includes('veille-du-train')).toBe(done);
    const text = content.places.aubrune?.quests[ACT_2]?.chapters
      .flatMap((c) => c.steps)
      .find((s) => s.id === 'veille-du-train')?.doneText;
    // « À vous deux »: il y en a un de propre et un de reposé, le même ou non; à chacun de voir.
    expect(text).toBe('À vous deux, la toilette et le sommeil y sont. Et chacun\u00a0?');
    const { players } = sim.world;
    const both =
      players.some((p) => p.needs.sleep >= 80) && players.some((p) => p.needs.hygiene >= 55);
    expect(both).toBe(done);
  });
});
