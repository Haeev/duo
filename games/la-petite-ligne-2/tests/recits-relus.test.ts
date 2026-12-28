// CR06 (revue du lot C): une conversation relue au carnet le reste. L'invité l'envoie à l'hôte, la
// partie la retient pour lui seul, et une sauvegarde rechargée s'en souvient.
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { DATA_SCHEMA } from '../src/etat/monde';
import { createHost } from '../src/reseau/hote';
import { createGuest } from '../src/reseau/invite';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { idleInput, IntentSchema, type Intent } from '../src/simulation/noyau/entrees';
import { missedBy, readBy, toldStories, type ToldStory } from '../src/simulation/quetes/recits';
import { remember } from '../src/simulation/regles/memoire';
import type { ReadonlyWorld } from '../src/etat/monde';
import { MEMBERS } from './aides';
import { AUBRUNE, afterStory, aubruneContent } from './aides-fetes';
import { act, contextOf } from './aides-l3';
import { createVirtualLink, memoryLog } from './aides-reseau';

const content = aubruneContent();
const mark = (dialogue: string, place: string = AUBRUNE): Intent => ({
  type: 'story_read',
  place,
  dialogue,
});

function story(world: ReadonlyWorld, quest: string, id: string): ToldStory {
  const found = toldStories(world, content, quest).find((s) => s.id === id);
  if (found === undefined) throw new Error(id);
  return found;
}

function readFacts(world: ReadonlyWorld): string[] {
  return Object.keys(world.progress.memory).filter((k) => k.startsWith('relu.'));
}

describe('CR06: un récit relu le reste', () => {
  it('à deux: l’invité relit, l’hôte le retient pour lui seul, la sauvegarde aussi', () => {
    const sim = afterStory(content, []);
    remember(contextOf(sim), 'entendu.aubrune.honorine-confidence.j0', 1, 0);
    let now = 0;
    const link = createVirtualLink({ latencyMs: 20, jitterMs: 5, lossPercent: 0 }, 11, () => now);
    const host = createHost(sim, link.host, memoryLog(), 0);
    const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => now });
    host.sendAll();
    let seq = 0;
    const run = (steps: number): void => {
      for (let i = 0; i < steps; i++) {
        now += 1000 / 30;
        link.deliver(now);
        host.step(idleInput(0));
        guest.step(idleInput((seq += 1)));
        link.deliver(now);
      }
    };
    const seen = (): ReadonlyWorld => {
      const world = guest.world();
      if (world === null) throw new Error('invité sans état');
      return world;
    };
    run(20);
    const mine = story(seen(), 'la-minute-d-ecart', 'honorine-confidence');
    expect(missedBy(mine, 1)).toBe(true);
    expect(readBy(seen(), content, mine, 1)).toBe(false);
    guest.queueIntent(mark('honorine-confidence'));
    run(40);
    expect(readFacts(sim.world)).toEqual(['relu.aubrune.honorine-confidence.j1']);
    expect(readBy(seen(), content, mine, 1)).toBe(true);
    expect(readBy(seen(), content, mine, 0)).toBe(false);

    const saved = JSON.parse(JSON.stringify(snapshotOf(sim.world).data)) as unknown;
    const back = restoreWorld(content, { dataSchema: DATA_SCHEMA, data: saved }, MEMBERS);
    if (!back.ok) throw new Error(JSON.stringify(back));
    expect(readBy(back.world, content, mine, 1)).toBe(true);
  });

  it('un lieu ou un récit inconnu, ou un joueur glissé dans l’intention, n’écrit rien', () => {
    const sim = afterStory(content, []);
    const before = JSON.stringify(sim.world.progress.memory);
    for (const intent of [
      mark('recit-inconnu'),
      mark('honorine-confidence', 'lieu-inconnu'),
      mark('honorine-confidence', 'constructor'),
    ])
      act(sim, 1, intent);
    expect(JSON.stringify(sim.world.progress.memory)).toBe(before);
    const raw = { ...mark('honorine-confidence'), player: 0 };
    expect(v.safeParse(IntentSchema, raw).success).toBe(false);
    expect(v.safeParse(IntentSchema, mark('honorine-confidence')).success).toBe(true);
  });

  it('la conversation d’une fête redevient à relire l’année où l’autre la réentend', () => {
    const sim = afterStory(content, []);
    const read = (quest: string, id: string): boolean =>
      readBy(sim.world, content, story(sim.world, quest, id), 1);
    const hear = (id: string): void => {
      remember(contextOf(sim), `entendu.aubrune.${id}.j0`, 1, 0);
    };
    hear('honorine-louche');
    hear('honorine-confidence');
    act(sim, 1, mark('honorine-louche'), mark('honorine-confidence'));
    expect(read('le-concours-de-la-soupe', 'honorine-louche')).toBe(true);
    sim.world.common.day += 56;
    hear('honorine-louche');
    hear('honorine-confidence');
    expect(read('le-concours-de-la-soupe', 'honorine-louche')).toBe(false);
    // Une conversation d'histoire ne se rejoue pas: relue, elle le reste.
    expect(read('la-minute-d-ecart', 'honorine-confidence')).toBe(true);
  });
});
