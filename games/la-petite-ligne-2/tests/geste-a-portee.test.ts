// Une scène à geste laissée en plein compte ne garde la touche d'action que pour qui est au rendez-vous
// (GV01): ailleurs en ville, la bulle, le plat tenu et la pêche reviennent.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { SceneRun } from '../src/donnees/schemas/scene';
import * as screens from '../src/interface/histoire/ecrans';
import { createSceneOverlay } from '../src/interface/histoire/scene';
import { heldMeal } from '../src/simulation/besoins/manger';
import type { Sim } from '../src/simulation/noyau/pas';
import { storyOf } from '../src/simulation/quetes/faits';
import { choiceTakesKeys, gestureAsked, gestureSpot } from '../src/simulation/scenes/attente';
import { gestureInReach } from '../src/simulation/scenes/portee';
import { installDom } from './aides-dom';
import {
  AUBRUNE,
  aubruneContent,
  both,
  moveTo,
  quietAubrune,
  roleOf,
  stationOnly,
} from './aides-scenes';

const content = stationOnly(aubruneContent());
const scenes = Object.values(content.places[AUBRUNE]?.scenes ?? {});

let page: ReturnType<typeof installDom>;
beforeEach(() => {
  page = installDom();
});
afterEach(() => {
  page.body.replaceChildren();
});

/** Cette scène en est à ce temps. */
function waiting(sim: Sim, id: string, beat: number): void {
  const at = scenes.find((s) => s.id === id)?.beats[beat];
  if (at?.do !== 'await') throw new Error(id);
  const scene: SceneRun = {
    id,
    place: AUBRUNE,
    beat,
    since: sim.world.tick,
    roleA: 0,
    read: [false, false],
    parts: [false, false],
    camera: null,
    fade: 'clear',
  };
  Object.assign(storyOf(sim.world), { scene, queue: [], paused: [] });
}

function overlayOf(sim: Sim, me: 0 | 1) {
  const root = document.createElement('div');
  page.body.append(root as never);
  const overlay = createSceneOverlay(
    { root, content, keyLabel: () => 'Espace', keyTarget: window, busy: () => false },
    { get: () => screens, load: () => undefined, lost: () => false },
  );
  for (let t = 0; t < 300; t += 100) overlay.frame(sim.world, me, t);
  return overlay;
}

describe('la touche d’action pendant une attente à geste', () => {
  it('l’un au rendez-vous, l’autre au portail: elle n’est à la scène que pour le premier', () => {
    const sim = quietAubrune(content, 700, 3);
    waiting(sim, 'la-draisine', 4);
    both(sim, 'n2');
    moveTo(sim, 1, 'portail');
    for (const me of [0, 1] as const) {
      const player = sim.world.players[me];
      player.needs.hunger = 10;
      player.toolbar[0] = { item: 'omelette', count: 1 };
      player.selected = 0;
    }
    expect([0, 1].map((me) => overlayOf(sim, me as 0 | 1).active())).toEqual([true, false]);
    expect(heldMeal(sim, 0)).toBeNull();
    expect(heldMeal(sim, 1)?.item).toBe('omelette');
    moveTo(sim, 1, 'n2');
    expect(overlayOf(sim, 1).active()).toBe(true);
    expect(heldMeal(sim, 1)).toBeNull();
  });

  it('chaque geste d’Aubrune garde la touche là où il se fait, et nulle part ailleurs', () => {
    const sim = quietAubrune(content, 700, 3);
    let checked = 0;
    for (const def of scenes)
      for (const [beat, at] of def.beats.entries()) {
        if (at.do !== 'await' || !at.parts.some((p) => p.gesture !== undefined)) continue;
        waiting(sim, def.id, beat);
        const run = storyOf(sim.world).scene;
        if (run === null) throw new Error(def.id);
        for (const part of at.parts) {
          if (part.gesture === undefined) continue;
          const player = roleOf(run, part.role);
          const reach = part.done.find((c) => c.type === 'reach');
          const spot =
            reach?.type === 'reach' ? reach.point : gestureSpot(sim, run, part.role, player)?.point;
          if (spot === undefined) throw new Error(`${def.id}#${String(beat)}: geste sans lieu`);
          moveTo(sim, player, spot);
          const name = `${def.id}#${String(beat)} ${part.role}`;
          expect(gestureInReach(sim, player), name).toBe(true);
          const { body } = sim.world.players[player];
          body.x += 200;
          expect(gestureInReach(sim, player), `${name}, au loin`).toBe(false);
          expect(gestureAsked(sim, player) !== null || choiceTakesKeys(sim, player), name).toBe(
            false,
          );
          checked += 1;
        }
      }
    expect(checked).toBeGreaterThan(40);
  });
});
