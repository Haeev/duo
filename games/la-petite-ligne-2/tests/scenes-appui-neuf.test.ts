// Un geste « appuie » veut un appui commencé au rendez-vous (AU05, AX01), le même chez l'hôte et chez
// l'invité, réseau en retard compris (AW04, AX02). Vrais pas, vraie marche, vraies commandes.
import { describe, expect, it } from 'vitest';
import type { GameAction } from '../src/actions';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createControls } from '../src/entrees/commandes';
import { createCommandQueue } from '../src/reseau/file-commandes';
import { createGuest } from '../src/reseau/invite';
import { createHost } from '../src/reseau/hote';
import { NET_SETTINGS } from '../src/reseau/reglages';
import type { GameView } from '../src/session';
import { idleInput, type StepInput } from '../src/simulation/noyau/entrees';
import { step, type Sim } from '../src/simulation/noyau/pas';
import { HOOKS } from '../src/simulation/quetes/crochets';
import { queueScene } from '../src/simulation/scenes/lecteur';
import { contextOf, wait } from './aides-l3';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { aubruneContent, both, playThrough, pointOf, quietAubrune, sceneNow } from './aides-scenes';

const content = aubruneContent();
const HOLD = { seq: 0, moveX: 0, moveY: 0, run: false, act: true } as const;

/** Le toit: `presser` cloue (appuie, à 4 m de hd), l'autre tient la planche, déjà sur place. */
function roof(presser: PlayerIndex): Sim {
  const sim = quietAubrune(content, 700, 3);
  both(sim, 'hd');
  queueScene(contextOf(sim), 'le-toit', presser, HOOKS);
  wait(sim, 0.1);
  playThrough(sim, 'le-toit', { until: 1 });
  const beat = content.places.aubrune?.scenes['le-toit']?.beats[1];
  if (beat?.do !== 'await') throw new Error('le-toit');
  expect(beat.parts.find((p) => p.role === 'a')?.gesture?.type).toBe('press');
  // Six mètres au nord du point, sur la route du passage à niveau.
  sim.world.players[presser].body.x = pointOf(sim, 'hd').x;
  sim.world.players[presser].body.y = pointOf(sim, 'hd').y - 6;
  return sim;
}

function gap(sim: Sim, player: PlayerIndex): number {
  const { x, y } = sim.world.players[player].body;
  return Math.hypot(x - pointOf(sim, 'hd').x, y - pointOf(sim, 'hd').y);
}

/** Ce que l'hôte a dit du geste de ce joueur à ce pas. */
function said(sim: Sim, player: PlayerIndex): string[] {
  return sim.events.flatMap((e) =>
    e.type === 'scene_gesture' && e.player === player ? [e.state] : [],
  );
}

describe('appui neuf au rendez-vous', () => {
  it('chez l’hôte: arrivé en marchant, Espace tenu, rien avant un relâchement', () => {
    const sim = roof(0);
    const run = (input: StepInput): string[] => {
      step(sim, [input, HOLD], []);
      return said(sim, 0);
    };
    const heard: string[] = [];
    for (let i = 0; i < 300 && gap(sim, 0) > 2; i++) heard.push(...run({ ...HOLD, moveY: 1 }));
    expect(gap(sim, 0)).toBeLessThanOrEqual(2);
    for (let i = 0; i < 90; i++) heard.push(...run(HOLD));
    expect(heard).toEqual([]);
    expect(sceneNow(sim)?.beat).toBe(1);
    run(idleInput(0));
    heard.push(...run(HOLD));
    expect(heard).toEqual(['start', 'done']);
  });

  it('une partie rouverte touche tenue: rien non plus avant un relâchement', () => {
    const sim = roof(0);
    both(sim, 'hd');
    const again = { ...sim, world: structuredClone(sim.world) };
    const heard: string[] = [];
    for (let i = 0; i < 90; i++) {
      step(again, [HOLD, HOLD], []);
      heard.push(...said(again, 0));
    }
    expect(heard).toEqual([]);
  });

  it.each([0, 25])(
    'chez l’invité à 80 ms (gigue %d ms): même règle, vraies commandes',
    (jitterMs) => {
      const sim = roof(1);
      const clock = { now: 0 };
      const link = createVirtualLink(
        { latencyMs: 80, jitterMs, lossPercent: 0 },
        7,
        () => clock.now,
      );
      const host = createHost(sim, link.host, memoryLog(), 0);
      const guest = createGuest(content, link.guest, sim.world.players[1].member, {
        now: () => clock.now,
      });
      host.sendAll();
      const keys = { act: true, down: true, pressed: false };
      const controls = createControls({
        input: {
          isDown: (action: GameAction) =>
            (action === 'act' && keys.act) || (action === 'down' && keys.down),
          wasPressed: (action: GameAction) => {
            const was = action === 'act' && keys.pressed;
            if (was) keys.pressed = false;
            return was;
          },
          pointer: { right: false, movementX: 0, wheel: 0 },
        } as never,
        view: {
          content,
          world: () => guest.world(),
          localIndex: () => guest.localIndex(),
          send: () => undefined,
        } as unknown as GameView,
        now: () => clock.now,
      });
      const run = (steps: number, until: () => boolean = () => false): string[] => {
        const heard: string[] = [];
        for (let i = 0; i < steps && !until(); i++) {
          clock.now += 1000 / 30;
          link.deliver(clock.now);
          host.step(HOLD);
          heard.push(...said(sim, 1));
          guest.step(controls.step());
          link.deliver(clock.now);
        }
        return heard;
      };
      expect(run(400, () => gap(sim, 1) <= 2)).toEqual([]);
      expect(gap(sim, 1)).toBeLessThanOrEqual(2);
      keys.down = false;
      expect(run(120), 'touche tenue, messages en retard').toEqual([]);
      expect(sceneNow(sim)?.beat).toBe(1);
      keys.act = false;
      run(20);
      // Un appui bref, relâché avant le pas suivant.
      keys.pressed = true;
      expect(run(20)).toEqual(['start', 'done']);
    },
  );
});

describe('file des commandes de l’invité', () => {
  const frame = (seq: number, act: boolean, moveX = 1): StepInput => ({
    seq,
    moveX,
    moveY: 0,
    run: false,
    act,
  });

  it('un appui d’un pas arrivé après sa devinée est porté par la commande suivante (AW04)', () => {
    const queue = createCommandQueue(NET_SETTINGS.input);
    queue.push([frame(1, false)]);
    expect(queue.next().act).toBe(false);
    // Deux pas de famine: l'hôte devine 2 et 3.
    expect(queue.next()).toMatchObject({ seq: 2, act: false, guessed: true });
    expect(queue.next()).toMatchObject({ seq: 3, act: false, guessed: true });
    queue.push([frame(2, true), frame(3, false), frame(4, false), frame(5, false)]);
    expect([queue.next().act, queue.next().act]).toEqual([true, false]);
  });

  it('un appui déjà vu ne se rejoue pas, une touche tenue reste un seul appui (AX02)', () => {
    const queue = createCommandQueue(NET_SETTINGS.input);
    queue.push([frame(1, true)]);
    expect(queue.next().act).toBe(true);
    queue.next();
    queue.push([frame(2, true), frame(3, false)]);
    expect(queue.next()).toMatchObject({ seq: 3, act: false });
  });
});
