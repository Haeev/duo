// L'histoire d'Aubrune à deux: une partie déjà bloquée chez Honorine repart après son chargement
// (BJ01), et l'avis de la veille du train reste vrai pour chacun (BJ02).
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { stepLine } from '../src/interface/etape-franchie';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { giveItem } from '../src/simulation/sac/actions';
import { startTalk } from '../src/simulation/dialogues/conversation';
import { cutBench } from './aides-coupure';
import { visit } from './aides-visite';
import { act, contextOf, wait } from './aides-l3';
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
    // Un propre et un reposé suffisent, le même ou non: l'avis dit à chacun ce qu'il lui reste à voir.
    expect(text).toBe('Avant le train, que chacun ait dormi et fait sa toilette.');
    const { players } = sim.world;
    const both =
      players.some((p) => p.needs.sleep >= 80) && players.some((p) => p.needs.hygiene >= 55);
    expect(both).toBe(done);
  });

  const doneEvent = (events: Sim['events'], step: string) =>
    events.find((e) => e.type === 'quest_step_done' && e.step === step);

  /** Parle jusqu'à ouvrir ce dialogue, le lit, et rend les événements. */
  function tell(sim: Sim, player: PlayerIndex, villager: string, id: string): Sim['events'] {
    const dialogue = content.places.aubrune?.dialogues.find((d) => d.id === id);
    if (dialogue === undefined) throw new Error(id);
    const events: Sim['events'] = [];
    visit(sim, player, villager);
    expect(startTalk(contextOf(sim), player, villager, dialogue)).toBe(true);
    for (let i = 0; i < 8 && sim.world.players[player].talk !== null; i++) {
      act(sim, player, { type: 'talk_next' });
      events.push(...sim.events, ...wait(sim, 0.3));
    }
    return events;
  }

  function honorineOpen(): Sim {
    const sim = aubruneAt(content, { [ACT_1]: true, [VISITS]: stepsUntil(VISITS, 'honorine') });
    sim.world.minutes = 600;
    for (const key of ['honorine-suite', 'honorine-debut'])
      Reflect.deleteProperty(sim.world.progress.memory, `aubrune.voisins.${key}`);
    remember(contextOf(sim), 'aubrune.voisins.honorine', 'ouvert', 'duo');
    return sim;
  }

  for (const last of [0, 1] as const)
    for (const saved of [false, true])
      it(`une moitié chacun, J${String(last + 1)} le dernier${saved ? ', partie reprise entre les deux' : ''}: étape faite à deux`, () => {
        const first = last === 0 ? 1 : 0;
        let sim = honorineOpen();
        expect(
          doneEvent(tell(sim, first, 'honorine', 'honorine-debut'), 'honorine'),
        ).toBeUndefined();
        if (saved) sim = reopen(sim);
        expect(doneEvent(tell(sim, last, 'honorine', 'honorine-suite'), 'honorine')).toMatchObject({
          by: last,
          shared: true,
        });
      });

  for (const last of [1, 0] as const)
    it(`en réseau, une moitié chacun, J${String(last + 1)} finit: l’hôte et l’invité lisent « à deux »`, () => {
      const sim = honorineOpen();
      const bench = cutBench(sim);
      const listen = (player: PlayerIndex, id: string): void => {
        visit(sim, player, 'honorine');
        const dialogue = content.places.aubrune?.dialogues.find((d) => d.id === id);
        expect(startTalk(contextOf(sim), player, 'honorine', dialogue)).toBe(true);
        for (let i = 0; i < 8 && sim.world.players[player].talk !== null; i++) {
          bench.step({ [player === 0 ? 'host' : 'guest']: [{ type: 'talk_next' }] });
          bench.run(10);
        }
        expect(sim.world.players[player].talk).toBeNull();
      };
      const done = (events: readonly GameEvent[]) =>
        events.flatMap((e) => (e.type === 'quest_step_done' && e.step === 'honorine' ? [e] : []));
      listen(last === 0 ? 1 : 0, 'honorine-debut');
      expect(done(bench.hostEvents)).toEqual([]);
      listen(last, 'honorine-suite');
      const sent = { type: 'quest_step_done', quest: VISITS, step: 'honorine', by: last };
      expect(done(bench.hostEvents)).toEqual([{ ...sent, shared: true }]);
      expect(done(bench.guestEvents)).toEqual([{ ...sent, shared: true }]);
      // Chacun lit l'avis sur sa machine, depuis l'événement et l'état qu'elle a reçus.
      const guestWorld = bench.guest().world();
      if (guestWorld === null) throw new Error('l’invité n’a pas d’état complet');
      const read = [
        [sim.world, 0, bench.hostEvents],
        [guestWorld, 1, bench.guestEvents],
      ] as const;
      for (const [world, me, events] of read)
        for (const event of done(events)) {
          const text = stepLine(world, content, me, event)?.text;
          expect(text?.replaceAll('\u00a0', ' ')).toMatch(
            /^Étape franchie à deux\. Honorine a donné/,
          );
        }
      expect(bench.errors()).toEqual([]);
    });

  for (const [eggs, shared] of [
    [1, true],
    [0, undefined],
  ] as const)
    it(`commande du jardin: radis de J1, œufs de J${String(eggs + 1)}`, () => {
      const sim = aubruneAt(content, { [ACT_2]: stepsUntil(ACT_2, 'commande-jardin') });
      sim.world.minutes = 600;
      for (const key of ['legumes-donnes', 'oeufs-donnes'])
        Reflect.deleteProperty(sim.world.progress.memory, `aubrune.acte2.${key}`);
      remember(contextOf(sim), 'aubrune.acte2.commande-jardin', 'ouvert', 'duo');
      expect(giveItem(contextOf(sim), 0, 'radis', 4)).toBe(4);
      tell(sim, 0, 'firmin', 'firmin-radis-merci');
      expect(giveItem(contextOf(sim), eggs, 'oeuf', 4)).toBe(4);
      const done = doneEvent(tell(sim, eggs, 'firmin', 'firmin-oeufs-merci'), 'commande-jardin');
      expect(done).toMatchObject({ by: eggs });
      expect(done?.type === 'quest_step_done' ? done.shared : null).toBe(shared);
    });
});
