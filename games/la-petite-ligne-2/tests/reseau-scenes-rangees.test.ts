// Les scènes rangées arrivent au carnet de l'invité (QF01): les deux joueurs y lisent la même
// chose, que leur dernier appel coure ou non. Vrai hôte, vrai invité, vraies fêtes d'Aubrune.
import { describe, expect, it } from 'vitest';
import type { SceneRun } from '../src/donnees/schemas/scene';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { storyOf } from '../src/simulation/quetes/faits';
import { journal, type JournalEntry } from '../src/simulation/quetes/lecture';
import { isCalling } from '../src/simulation/scenes/attente';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { cutBench, type CutBench } from './aides-coupure';
import { contextOf, wait } from './aides-l3';
import {
  alreadyPlayed,
  aubruneContent,
  both,
  playThrough,
  quietAubrune,
  sceneNow,
  stationOnly,
} from './aides-scenes';

const content = stationOnly(aubruneContent());
const VEILLEE = 55;
const LANTERN = 'la-lanterne-et-la-cloche';

/** Le soir de la veillée: « La lanterne et la cloche » attend, rangée derrière « Les leviers ». */
function shelvedLantern(): CutBench {
  const sim = quietAubrune(content, 640, VEILLEE, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
  alreadyPlayed(sim, 'l-appel-du-registre');
  both(sim, 'portail');
  sim.world.minutes = 1200;
  wait(sim, 75);
  both(sim, 'quai');
  wait(sim, 1);
  playThrough(sim, LANTERN, { until: 3 });
  // Le vote est fait: il ne reste au carnet que la clôture, celle qui attend.
  const line = content.places.aubrune?.quests['la-veillee-d-hiver'];
  const steps = line?.chapters[0]?.steps ?? [];
  const closing = steps.findIndex((s) => s.done.some((c) => 'scene' in c && c.scene === LANTERN));
  expect(closing).toBeGreaterThan(0);
  sim.world.progress.quests['la-veillee-d-hiver'] = {
    chapter: line?.chapters[0]?.id ?? '',
    step: steps[closing]?.id ?? '',
    done: false,
    passed: steps.slice(0, closing).map((s) => s.id),
  };
  const story = storyOf(sim.world);
  Object.assign(story, { paused: [story.scene], scene: null });
  queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
  expect(sceneNow(sim)?.id).toBe('les-leviers');
  return cutBench(sim, content);
}

const waiting = (bench: CutBench): SceneRun[] => bench.sim.world.common.story?.paused ?? [];

/** Ce que chaque machine écrit au carnet de ce joueur. */
function bothRead(bench: CutBench, me: 0 | 1): [JournalEntry[], JournalEntry[]] {
  const seen = bench.guest().world();
  if (seen === null) throw new Error('invité sans état');
  return [journal(bench.sim.world, content, me), journal(seen, content, me)];
}

describe('le carnet de l’invité connaît les scènes rangées (QF01)', () => {
  it('la fête finie, la clôture attend encore: il lit la même étape que l’hôte', () => {
    const bench = shelvedLantern();
    // La fête ferme à 22 h; quelqu'un reste sur le quai: le dernier appel ne court pas encore.
    bench.sim.world.minutes = 22 * 60 + 10;
    bench.run(8);
    expect(waiting(bench).map((run) => run.id)).toEqual([LANTERN]);
    expect(waiting(bench).some(isCalling), 'aucun appel ne court').toBe(false);
    for (const me of [0, 1] as const) {
      const [host, guest] = bothRead(bench, me);
      const entry = host.find((e) => e.quest === 'la-veillee-d-hiver');
      expect(entry?.steps, 'l’hôte lit la clôture').toHaveLength(1);
      expect(entry).not.toHaveProperty('resting');
      expect(guest).toEqual(host);
    }
  });

  it('deux scènes rangées: les deux arrivent, dans l’ordre, telles que l’appel les lit', () => {
    const bench = shelvedLantern();
    const story = storyOf(bench.sim.world);
    const first = story.paused?.[0];
    if (first === undefined) throw new Error('rien de rangé');
    story.paused = [first, { ...first, id: 'l-autorail-creme', beat: 2, roleA: 1 }];
    bench.sim.revisions.common += 1;
    bench.run(1);
    const seen = bench.guest().world()?.common.story?.paused ?? [];
    expect(seen).toMatchObject(
      waiting(bench).map(({ id, place, beat, roleA, parts }) => ({
        id,
        place,
        beat,
        roleA,
        parts,
      })),
    );
    expect(seen).toHaveLength(2);
  });
});
