// Notes de l'invité arrivées trop tard chez l'hôte, jusqu'après le mot de la fin (machine très
// lente): le décompte de l'hôte fait foi, et les deux cartes de fin montrent les mêmes nombres.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { sitIn } from '../src/simulation/musique/index';
import { createDesk, type Desk, type DeskView } from '../src/simulation/musique/poste';
import { leadMs } from '../src/simulation/musique/lecture';
import { bindSessionClock } from '../src/simulation/noyau/heure-session';
import type { Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { giveEntry } from '../src/simulation/regles/recompenses';
import { gameContent, newSim } from './aides';
import { act, contextOf, wait } from './aides-l3';

const CANON = 'air-canon-de-la-repetition';

describe('musique à deux: notes arrivées trop tard', () => {
  it('même après le mot de la fin: les deux cartes disent la même chose', () => {
    const sim = newSim(gameContent());
    let now = 10_000;
    bindSessionClock(sim.world, () => now);
    for (const p of [0, 1] as const) {
      const player = sim.world.players[p];
      Object.assign(player.body, { x: 20, y: 20 });
      player.toolbar[0] = { item: 'cornet', count: 1 };
      player.selected = 0;
    }
    giveEntry(contextOf(sim), 0, CANON);
    const sent: [Intent[], Intent[]] = [[], []];
    const desk = (me: PlayerIndex): Desk =>
      createDesk({
        content: sim.content,
        world: () => sim.world,
        local: () => me,
        send: (intent) => sent[me].push(intent),
        sessionNow: () => now,
        sound: {
          start: () => undefined,
          airNow: () => null,
          note: () => 0,
          sour: () => undefined,
          level: () => undefined,
          stop: () => undefined,
        },
      });
    const desks = [desk(0), desk(1)] as const;
    const tell = (events: readonly GameEvent[]): void => {
      for (const event of events) for (const d of desks) d.onEvent(event);
    };
    for (const p of [0, 1] as const) {
      sim.events.length = 0;
      sitIn(contextOf(sim), p, { id: 'pupitre', x: 20, y: 20 });
      tell([...sim.events]);
    }
    const score = sim.content.airs[CANON]?.score;
    if (score === undefined) throw new Error('air sans partition');
    const startAtMs = now + leadMs(score);
    tell(act(sim, 0, { type: 'music_go', air: CANON, startAtMs }));
    expect(desks[1].view().kind).toBe('play');

    // Chacun joue sa voix à l'heure; les notes de l'hôte partent, celles de l'invité traînent.
    const step = 20;
    let finished = false;
    for (let at = -500; at < score.lengthMs + 4000 && !finished; at += step) {
      now = startAtMs + at;
      for (const d of desks) {
        const view = d.view();
        if (view.kind === 'play')
          for (const note of view.mine.notes)
            if (Math.abs(note[0] - at) < step / 2) d.press(note[1], at);
        d.frame(step);
      }
      const events = act(sim, 0, ...sent[0].splice(0));
      tell(events);
      finished = events.some((e) => e.type === 'music_finished');
    }
    expect(finished).toBe(true);
    const late = sent[1].splice(0);
    expect(late.length, 'notes de l’invité encore en route').toBeGreaterThan(5);
    const card = (d: Desk): Extract<DeskView, { kind: 'result' }> => {
      const view = d.view();
      if (view.kind !== 'result') throw new Error(view.kind);
      return view;
    };
    const same = (): void => {
      const [a, b] = [card(desks[0]), card(desks[1])];
      expect(a.mine).toEqual(b.other);
      expect(a.other).toEqual(b.mine);
      expect(a.rating).toBe(b.rating);
      expect(b.mine).toMatchObject({ just: 0, near: 0 });
    };
    same();
    tell(act(sim, 1, ...late));
    tell(wait(sim, 0.5));
    same();
  });
});
