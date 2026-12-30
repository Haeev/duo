// Le dernier appel d'une scène dont l'heure est passée se dit à chacun selon sa place (BE02, BF03),
// une scène rangée a le sien (BF04), un choix tenté est un essai (JF01), et l'habitant parti pendant
// une scène dit son au revoir à la fin, s'il marche encore.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as screens from '../src/interface/histoire/ecrans';
import { sceneCardModel } from '../src/interface/histoire/modele';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { SCENE_WAITING } from '../src/simulation/scenes/reglages';
import { clockStands, sceneHolds } from '../src/simulation/scenes/tenue';
import { installDom } from './aides-dom';
import { act, contextOf, wait } from './aides-l3';
import {
  alreadyPlayed,
  AUBRUNE,
  aubruneContent,
  both,
  moveTo,
  open,
  PLAYERS,
  playThrough,
  quietAubrune,
  sceneNow,
  stationOnly,
  stepHeld,
} from './aides-scenes';

// Rien ici ne quitte la voie: les meubles de la gare suffisent, un pas coûte quatre fois moins.
const content = stationOnly(aubruneContent());

/** Le final, au geste: `a` à la barrière, `b` au quai. */
function vigil(): Sim {
  const sim = quietAubrune(content, 311.8, 3);
  open(sim, 'aubrune.acte3.veillee');
  both(sim, 'pn-s');
  wait(sim, 1);
  playThrough(sim, 'l-autorail-creme', { until: 2 });
  return sim;
}

const note = (sim: Sim, me: PlayerIndex): string =>
  sceneCardModel(sim.world, content, me)?.note ?? '';

describe('le dernier appel, à chacun selon sa place (BE02, BF03)', () => {
  const late = 345 + SCENE_WAITING.onStageMinutes - SCENE_WAITING.warningMinutes + 15;

  it('les deux sur place: finissez', () => {
    const sim = vigil();
    moveTo(sim, 0, 'pn-s');
    moveTo(sim, 1, 'quai');
    sim.world.minutes = late;
    for (const me of PLAYERS) expect(note(sim, me)).toMatch(/finissez maintenant/);
  });

  it.each([0, 1] as const)('le joueur %d seul sur place: appelle l’autre, qui lit reviens', (p) => {
    const sim = vigil();
    moveTo(sim, p, p === 0 ? 'pn-s' : 'quai');
    moveTo(sim, p === 0 ? 1 : 0, 'portail');
    sim.world.minutes = late;
    // Le final se fait à deux: seul, il ne peut pas finir (AN01).
    expect(note(sim, p)).toMatch(/appelle .*attend/);
    expect(note(sim, p === 0 ? 1 : 0)).toMatch(/reviens/);
    expect(note(sim, p === 0 ? 1 : 0)).not.toMatch(/fini|revenez/);
  });
});

describe('une scène rangée dont l’heure passe (BF04)', () => {
  let page: ReturnType<typeof installDom>;
  beforeEach(() => {
    page = installDom();
  });
  afterEach(() => {
    page.body.replaceChildren();
  });

  /** Le final rangé, la place prise par des leviers que personne n'est allé tirer. */
  function shelved(): Sim {
    const sim = vigil();
    both(sim, 'portail');
    const story = sim.world.common.story;
    if (story === undefined || story.scene === null) throw new Error('pas de scène');
    Object.assign(story, { paused: [story.scene], scene: null });
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    expect(sceneNow(sim)).toMatchObject({ id: 'les-leviers', beat: 0 });
    expect(sim.world.common.story?.paused).toHaveLength(1);
    return sim;
  }

  function watch(sim: Sim, me: PlayerIndex, busy = () => false) {
    const cards = createSceneOverlay(
      {
        root: page.body as unknown as HTMLElement,
        content,
        keyLabel: () => 'Espace',
        keyTarget: window,
        busy,
      },
      { get: () => screens, load: () => undefined, lost: () => false },
    );
    return (now: number): string | null => {
      cards.frame(sim.world, me, now);
      const node = page.body.querySelector('.scene-missed');
      return node === null || node.hidden ? null : node.textContent;
    };
  }

  it.each(PLAYERS)('prévient le joueur %d avant l’abandon, une seule fois', (me) => {
    const sim = shelved();
    const read = watch(sim, me);
    sim.world.minutes = 340;
    expect(read(0), 'dans son heure: rien').toBeNull();
    sim.world.minutes = 350;
    expect(read(100)).toBeNull();
    sim.world.minutes = 356;
    expect(read(200)).toMatch(
      me === 0
        ? /L'autorail crème.*heure est passée.*manivelle/
        : /L'autorail crème.*heure est passée.*lanterne/,
    );
    expect(read(60_000), 'lu une fois, il s’efface').toBeNull();
    // Il reste du temps pour revenir.
    wait(sim, 5);
    expect(sim.world.common.story?.paused).toHaveLength(1);
  });

  it('un écran ouvert ne le mange pas: il se lit à sa fermeture', () => {
    const sim = shelved();
    let reading = true;
    const read = watch(sim, 0, () => reading);
    sim.world.minutes = 356;
    expect(read(0)).toBeNull();
    reading = false;
    expect(read(40_000)).toMatch(/L'autorail crème/);
  });
});

describe('un choix tenté est un essai (JF01)', () => {
  /** Les leviers à ce temps: l'un dans la cabine, l'autre au pied du signal. */
  function levers(beat: number): Sim {
    const sim = quietAubrune(content, 700, 3);
    both(sim, 'po');
    queueScene(contextOf(sim), 'les-leviers', 0, HOOKS);
    playThrough(sim, 'les-leviers', { until: beat });
    moveTo(sim, 0, 'poste-cabine-leviers');
    moveTo(sim, 1, 'pg0');
    wait(sim, 0.5);
    expect(sceneNow(sim)).toMatchObject({ id: 'les-leviers', beat });
    return sim;
  }
  const still = (sim: Sim): boolean[] => [sceneHolds(contextOf(sim)), clockStands(contextOf(sim))];

  it.each([4, 6])('temps %d: à leur poste, ils cherchent sans que rien ne reparte', (beat) => {
    const sim = levers(beat);
    const { minutes } = sim.world;
    const { hunger } = sim.world.players[0].needs;
    wait(sim, SCENE_WAITING.untriedSeconds * 3);
    expect(still(sim)).toEqual([true, true]);
    expect(sim.world.minutes).toBe(minutes);
    expect(sim.world.players[0].needs.hunger).toBe(hunger);
  });

  it.each([4, 6])('temps %d: l’un s’éloigne, un choix même faux vaut un essai', (beat) => {
    const sim = levers(beat);
    // Il reste devant la cabine: la scène l'a sous les yeux, mais il n'est plus à son poste.
    moveTo(sim, 1, 'portail');
    wait(sim, SCENE_WAITING.untriedSeconds - 10);
    expect(still(sim)).toEqual([true, true]);
    act(sim, 0, { type: 'scene_choose', option: 2 });
    expect(sceneNow(sim)?.beat).toBe(beat);
    wait(sim, SCENE_WAITING.untriedSeconds - 10);
    expect(still(sim), 'compté depuis le dernier essai').toEqual([true, true]);
    wait(sim, 20);
    expect(still(sim), 'plus personne n’essaie').toEqual([false, false]);
  });
});

describe('parti pendant une scène, il dit son au revoir à la fin', () => {
  const life = (sim: Sim) => {
    const v = sim.world.places[AUBRUNE]?.villagers.rosalie;
    if (v?.life === undefined) throw new Error('rosalie');
    return { x: v.body.x, y: v.body.y, presence: v.life.presence };
  };

  /** Un soir de fête, 22 h sonnent pendant une scène: elle s'en va à pied sous leurs yeux. */
  function leavingDuringScene(): { sim: Sim; said: unknown[] } {
    const sim = quietAubrune(content, 640, 55, ['acte3.fini', 'soupe.fini', 'veillee.premiere']);
    alreadyPlayed(sim, 'l-appel-du-registre', 'la-lanterne-et-la-cloche');
    both(sim, 'quai');
    wait(sim, 1);
    sim.world.minutes = 880;
    wait(sim, 1);
    sim.world.minutes = 1300;
    wait(sim, 30);
    sim.world.minutes = 1318;
    wait(sim, 2.9);
    queueScene(contextOf(sim), 'le-semaphore-manchot', 0, HOOKS);
    const said: unknown[] = [];
    for (let i = 0; i < 20 * 30 && life(sim).presence !== 'leaving'; i++) {
      sim.world.minutes += 0.016;
      stepHeld(sim, []);
      said.push(...sim.events.filter((e) => e.type === 'talk_ended'));
    }
    expect(life(sim).presence).toBe('leaving');
    expect(sceneNow(sim)).not.toBeNull();
    return { sim, said };
  }

  function after(sim: Sim, seconds: number): unknown[] {
    const said: unknown[] = [];
    for (let i = 0; i < seconds * 30; i++) {
      stepHeld(sim, []);
      for (const e of sim.events)
        if (e.type === 'talk_ended') said.push([e.player, e.villager, e.farewell]);
    }
    return said;
  }

  it('à chaque joueur encore près d’elle, une seule fois', () => {
    const { sim, said } = leavingDuringScene();
    for (const p of PLAYERS)
      Object.assign(sim.world.players[p].body, { x: life(sim).x + p + 1, y: life(sim).y });
    said.push(...after(sim, 1));
    expect(said, 'pas pendant la scène').toEqual([]);
    Object.assign(sim.world.common.story ?? {}, { scene: null });
    expect(after(sim, 5)).toEqual([
      [0, 'rosalie', 'foot'],
      [1, 'rosalie', 'foot'],
    ]);
  });

  it('pas à qui est loin d’elle quand la scène finit', () => {
    const { sim } = leavingDuringScene();
    moveTo(sim, 0, 'portail');
    Object.assign(sim.world.players[1].body, { x: life(sim).x + 1, y: life(sim).y });
    Object.assign(sim.world.common.story ?? {}, { scene: null });
    expect(after(sim, 5)).toEqual([[1, 'rosalie', 'foot']]);
  });
});
