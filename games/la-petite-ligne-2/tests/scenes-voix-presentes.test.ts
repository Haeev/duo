// À chaque réplique d'une scène d'Aubrune, celui qui parle est dans le cadre (audit du
// 28 décembre 2026, C23): toutes les scènes à déclencheur sont jouées, chacun parti de son poste.
import { describe, expect, it } from 'vitest';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { remember } from '../src/simulation/regles/memoire';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  quietAubrune,
  reopen,
  sceneNow,
  speakersOf,
} from './aides-scenes';

const content = aubruneContent();

describe('voix présentes', () => {
  // Règle de données: à chaque réplique d'une scène à déclencheur, celui qui parle est dans le
  // cadre. Une exception s'écrit ici avec sa raison.
  const exceptions: Readonly<Record<string, string>> = {};
  const others = Object.values(content.places[AUBRUNE]?.scenes ?? {}).filter(
    (s) => s.trigger !== null && exceptions[s.id] === undefined,
  );
  it.each(others.map((s) => [s.id, s] as const))('%s: ceux qui parlent sont là', (id, scene) => {
    const trigger = scene.trigger;
    const hours = trigger?.when.find((c) => c.type === 'time_is');
    const reach = trigger?.when.find((c) => c.type === 'reach');
    const event = trigger?.when.find((c) => c.type === 'event_is')?.events[0];
    const when = (content.time.events[AUBRUNE] ?? []).find((e) => e.id === event)?.when;
    const season =
      when?.type === 'date' ? ['spring', 'summer', 'autumn', 'winter'].indexOf(when.season) : 0;
    const day = when?.type === 'date' ? season * 14 + when.day : 2;
    const start = trigger?.at ?? (hours?.from ?? 600) + 40;
    // Le train des cinq amène ceux qui y parlent: ils ne sont pas encore là.
    const without = id === 'le-train-des-cinq' ? ['acte3.train2'] : [];
    let sim = quietAubrune(content, start - 5, day, ['acte3.fini', 'soupe.fini'], without);
    // L'étape est ouverte, les joueurs ailleurs; la partie rouverte, chacun est à son poste.
    for (const c of trigger?.when ?? [])
      if (c.type === 'remembered') remember(contextOf(sim), c.key, c.equals ?? true, 'duo');
    both(sim, 'portail');
    wait(sim, 0.5);
    sim.world.minutes = start;
    wait(sim, 0.3);
    sim = reopen(sim);
    both(sim, reach?.point ?? 'pl');
    const story = sim.world.common.story;
    if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
    if (sceneNow(sim)?.id !== id) queueScene(contextOf(sim), id, 0, HOOKS);
    wait(sim, 0.2);
    expect(sceneNow(sim)?.id).toBe(id);
    expect(speakersOf(sim, id, 2)).toEqual([]);
  });
});
