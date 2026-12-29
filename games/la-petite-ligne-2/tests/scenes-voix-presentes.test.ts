// À chaque réplique d'une scène d'Aubrune, celui qui parle est dans le cadre (audit du
// 28 décembre 2026, C23): toutes les scènes à déclencheur sont jouées, chacun parti de son poste.
import { describe, expect, it } from 'vitest';
import type { SceneDef } from '../src/donnees/schemas/scene';
import type { Sim } from '../src/simulation/noyau/pas';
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
  rest,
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
  /** Partie posée au jour de la scène, `lead` minutes avant `minute`, l'étape ouverte. */
  function eveOf(scene: SceneDef, minute: number, lead: number): Sim {
    const trigger = scene.trigger;
    const event = trigger?.when.find((c) => c.type === 'event_is')?.events[0];
    const when = (content.time.events[AUBRUNE] ?? []).find((e) => e.id === event)?.when;
    const season =
      when?.type === 'date' ? ['spring', 'summer', 'autumn', 'winter'].indexOf(when.season) : 0;
    const day = when?.type === 'date' ? season * 14 + when.day : 2;
    // Le train des cinq amène ceux qui y parlent: ils ne sont pas encore là.
    const without = scene.id === 'le-train-des-cinq' ? ['acte3.train2'] : [];
    const start = (minute - lead + 1440) % 1440;
    // La première veillée du quai laisse la place aux veillées de saison.
    const facts = ['acte3.fini', 'soupe.fini'];
    if (scene.id !== 'la-veillee-du-quai') facts.push('veillee.premiere');
    const sim = quietAubrune(content, start, day, facts, without);
    for (const c of trigger?.when ?? [])
      if (c.type === 'remembered') remember(contextOf(sim), c.key, c.equals ?? true, 'duo');
    return sim;
  }
  const spotOf = (scene: SceneDef): string =>
    scene.trigger?.when.find((c) => c.type === 'reach')?.point ?? 'pl';

  it.each(others.map((s) => [s.id, s] as const))('%s: ceux qui parlent sont là', (id, scene) => {
    const hours = scene.trigger?.when.find((c) => c.type === 'time_is');
    const start = scene.trigger?.at ?? (hours?.from ?? 600) + 40;
    let sim = eveOf(scene, start, 5);
    // Joueurs ailleurs; la partie rouverte, chacun est à son poste de cette heure-là.
    both(sim, 'portail');
    wait(sim, 0.5);
    sim.world.minutes = start;
    wait(sim, 0.3);
    sim = reopen(sim);
    both(sim, spotOf(scene));
    const story = sim.world.common.story;
    if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
    if (sceneNow(sim)?.id !== id) queueScene(contextOf(sim), id, 0, HOOKS);
    wait(sim, 0.2);
    expect(sceneNow(sim)?.id).toBe(id);
    expect(speakersOf(sim, id, 2)).toEqual([]);
  });

  // L'heure pile: des joueurs ponctuels attendent sur place, et la scène part d'elle-même.
  const timed = others.flatMap((s) => {
    const hours = s.trigger?.when.find((c) => c.type === 'time_is');
    const opens = s.trigger?.at ?? hours?.from;
    return opens === undefined ? [] : [[s.id, opens, s] as const];
  });
  it.each(timed)('%s: à %d minutes pile, ceux qui parlent sont déjà là', (id, opens, scene) => {
    let sim = eveOf(scene, opens, 10);
    // Les autres scènes de l'heure ont déjà été vues: seule celle-ci peut partir.
    for (const other of others)
      if (other.id !== id)
        remember(contextOf(sim), `scenes.${AUBRUNE}.${other.id}`, sim.world.common.day, 'duo');
    Object.assign(sim.world.common.story ?? {}, { scene: null, queue: [] });
    sim = reopen(sim);
    both(sim, spotOf(scene));
    for (let i = 0; i < 40 && sceneNow(sim)?.id !== id; i++) {
      wait(sim, 0.6);
      rest(sim);
    }
    expect(sceneNow(sim)?.id).toBe(id);
    const late = (sim.world.minutes - opens + 1440) % 1440;
    expect(late, 'elle part à l’heure').toBeLessThan(3);
    expect(speakersOf(sim, id, 2)).toEqual([]);
  });
});
