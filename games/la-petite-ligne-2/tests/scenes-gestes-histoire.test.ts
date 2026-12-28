// Les scènes à deux de l'histoire principale se jouent au lieu de se regarder (audit du
// 28 décembre 2026, C42): chacune a un geste par rôle, qu'une personne seule ne peut pas finir, et la
// touche d'action y fait le geste, pas la conversation avec l'habitant d'en face.
import { describe, expect, it } from 'vitest';
import type { GameAction } from '../src/actions';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createControls } from '../src/entrees/commandes';
import type { GameView } from '../src/session';
import type { Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { contextOf, wait } from './aides-l3';
import {
  AUBRUNE,
  aubruneContent,
  both,
  playThrough,
  quietAubrune,
  reopen,
  roleOf,
  moveTo,
  sceneNow,
  seen,
  stepHeld,
} from './aides-scenes';

const content = aubruneContent();
const scenes = content.places[AUBRUNE]?.scenes ?? {};

/** Scène et point où les deux se tiennent quand elle s'ouvre. */
const STORY: readonly (readonly [scene: string, at: string])[] = [
  ['le-toit', 'hd'],
  ['les-leviers', 'po'],
  ['la-pendule-repart', 'quai-e'],
  ['la-trappe', 'hd'],
  ['la-cachette-d-emile', 'tu3'],
  ['la-repetition', 'pn-s'],
  ['l-autorail-creme', 'pn-s'],
];

/** L'indice du premier temps où les deux rôles ont chacun leur geste. */
function gestureBeat(id: string): number {
  return (scenes[id]?.beats ?? []).findIndex(
    (b) =>
      b.do === 'await' && b.parts.length === 2 && b.parts.every((p) => p.gesture !== undefined),
  );
}

function begin(id: string, at: string, by: PlayerIndex = 0): Sim {
  const minutes = id === 'l-autorail-creme' ? 315 : 700;
  const sim = quietAubrune(content, minutes, 3);
  both(sim, at);
  queueScene(contextOf(sim), id, by, HOOKS);
  wait(sim, 0.1);
  expect(sceneNow(sim)?.id).toBe(id);
  return sim;
}

describe('gestes à deux de l’histoire principale', () => {
  it.each(STORY)('%s: les deux ont un geste, une personne seule ne suffit pas', (id, at) => {
    const beat = gestureBeat(id);
    expect(beat, 'un geste par rôle').toBeGreaterThanOrEqual(0);
    const sim = begin(id, at);
    playThrough(sim, id, { until: beat });
    const run = sceneNow(sim);
    const parts = scenes[id]?.beats[beat];
    if (run === null || parts?.do !== 'await') throw new Error(id);
    for (const part of parts.parts)
      for (const c of part.done)
        if (c.type === 'reach') moveTo(sim, roleOf(run, part.role), c.point);
    // L'un tient seul: rien. L'autre s'y met: la scène avance.
    for (let i = 0; i < 120; i++) stepHeld(sim, [run.roleA]);
    expect(sceneNow(sim)?.beat).toBe(beat);
    expect(playThrough(sim, id)).toBe(true);
  });

  it('les leviers: la cabine tire les deux leviers, dehors on regarde et on porte le nid', () => {
    const own = (role: 'a' | 'b'): string[] =>
      (scenes['les-leviers']?.beats ?? []).flatMap((b) =>
        b.do === 'await'
          ? b.parts.flatMap((p) => (p.role === role && p.gesture ? [p.gesture.type] : []))
          : [],
      );
    expect(own('a')).toEqual(['press', 'hold', 'hold']);
    expect(own('b')).toEqual(['press']);
  });

  it('l’invité mène la scène, on ferme en plein geste, et elle reprend jusqu’au bout', () => {
    const sim = begin('la-repetition', 'pn-s', 1);
    const beat = gestureBeat('la-repetition');
    playThrough(sim, 'la-repetition', { until: beat });
    moveTo(sim, 1, 'pn-s');
    moveTo(sim, 0, 'quai');
    for (let i = 0; i < 30; i++) stepHeld(sim, [1]);
    expect(sceneNow(sim)).toMatchObject({ roleA: 1, beat, gestures: [{ down: true }, {}] });
    const back = reopen(sim);
    expect(sceneNow(back)).toMatchObject({ id: 'la-repetition', roleA: 1, beat });
    // À la barrière (l'invité) et à la lanterne (l'hôte), ensemble.
    for (let i = 0; i < 90; i++) stepHeld(back, [0, 1]);
    expect(sceneNow(back)?.beat).toBeGreaterThan(beat);
    expect(playThrough(back, 'la-repetition')).toBe(true);
    expect(seen(back, 'la-repetition')).toBe(true);
  });
});

describe('geste tenu par l’invité à travers le réseau', () => {
  // L'hôte ne devine jamais la touche d'action: un message en retard d'un pas se lit « relâchée ».
  it('un message en retard ne remet pas le geste à zéro, un vrai relâchement si', () => {
    const at = (): Sim => {
      const sim = begin('la-trappe', 'hd');
      playThrough(sim, 'la-trappe', { until: gestureBeat('la-trappe') });
      return sim;
    };
    const jittery = at();
    const beat = sceneNow(jittery)?.beat ?? -1;
    for (let i = 0; i < 75; i++) stepHeld(jittery, i % 7 === 0 ? [0] : [0, 1]);
    expect(sceneNow(jittery)?.beat).toBeGreaterThan(beat);

    const released = at();
    for (let i = 0; i < 45; i++) stepHeld(released, [0, 1]);
    for (let i = 0; i < 20; i++) stepHeld(released, [0]);
    for (let i = 0; i < 30; i++) stepHeld(released, [0, 1]);
    expect(sceneNow(released)?.beat).toBe(beat);
  });
});

describe('touche d’action pendant un geste de scène', () => {
  function press(sim: Sim, player: PlayerIndex): string[] {
    const sent: string[] = [];
    const view = {
      content,
      world: () => sim.world,
      localIndex: () => player,
      send: (intent: { type: string }) => sent.push(intent.type),
    } as unknown as GameView;
    let pressed = true;
    const controls = createControls({
      input: {
        isDown: (action: GameAction) => action === 'act',
        wasPressed: (action: GameAction) => {
          const was = action === 'act' && pressed;
          if (was) pressed = false;
          return was;
        },
        pointer: { right: false, movementX: 0, wheel: 0 },
      } as never,
      view,
    });
    expect(controls.step().act, 'la touche tenue part toujours').toBe(true);
    return sent;
  }

  it('fait le geste demandé, sans ouvrir la conversation d’en face', () => {
    const sim = begin('la-trappe', 'hd');
    playThrough(sim, 'la-trappe', { until: gestureBeat('la-trappe') });
    for (const p of [0, 1] as const) expect(press(sim, p)).toEqual([]);
  });

  it('reste la touche de tous les jours loin du rendez-vous, et hors d’un geste', () => {
    const sim = begin('la-trappe', 'hd');
    expect(press(sim, 0)).toEqual(['act']);
    playThrough(sim, 'la-trappe', { until: gestureBeat('la-trappe') });
    both(sim, 'pl');
    expect(press(sim, 0)).toEqual(['act']);
  });
});
