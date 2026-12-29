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
import { createSim, step, type Sim } from '../src/simulation/noyau/pas';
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

/** La cire et la mèche, le soir des lumignons: `holder` tient la mèche, l'autre verse (appuie). */
function wax(holder: PlayerIndex): Sim {
  const sim = quietAubrune(content, 700, 27, ['acte3.fini']);
  both(sim, 'pv');
  const story = sim.world.common.story;
  if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
  queueScene(contextOf(sim), 'la-cire-et-la-meche', holder, HOOKS);
  wait(sim, 0.1);
  expect(sceneNow(sim)).toMatchObject({ id: 'la-cire-et-la-meche', roleA: holder });
  return sim;
}

/** L'invité à travers le réseau, avec ses vraies commandes de clavier. */
function online(sim: Sim, jitterMs: number) {
  const clock = { now: 0 };
  const link = createVirtualLink({ latencyMs: 80, jitterMs, lossPercent: 0 }, 7, () => clock.now);
  const host = createHost(sim, link.host, memoryLog(), 0);
  const guest = createGuest(content, link.guest, sim.world.players[1].member, {
    now: () => clock.now,
  });
  host.sendAll();
  const keys = { act: false, down: false, pressed: false };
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
  const run = (
    steps: number,
    options: { readonly until?: () => boolean; readonly host?: StepInput } = {},
  ): string[] => {
    const heard: string[] = [];
    for (let i = 0; i < steps && options.until?.() !== true; i++) {
      clock.now += 1000 / 30;
      link.deliver(clock.now);
      host.step(options.host ?? HOLD);
      heard.push(...said(sim, 1));
      guest.step(controls.step());
      link.deliver(clock.now);
    }
    return heard;
  };
  return { keys, run, link };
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

  it('un appui pendant la réplique de l’autre ne vaut pas pour le geste qui suit (AY04)', () => {
    const sim = wax(0);
    const heard: string[] = [];
    // Le temps d'avant finit au pas même où l'autre appuie.
    for (let i = 0; i < 200 && sceneNow(sim)?.beat !== 4; i++) {
      const act = i % 2 === 0;
      const next = i > 60 && act;
      step(
        sim,
        [idleInput(0), { ...idleInput(0), act }],
        next
          ? [0, 1].map((p) => ({ player: p as PlayerIndex, intent: { type: 'scene_next' } }))
          : [],
      );
      heard.push(...said(sim, 1));
    }
    expect(sceneNow(sim)?.beat).toBe(4);
    for (let i = 0; i < 30; i++) {
      step(sim, [idleInput(0), HOLD], []);
      heard.push(...said(sim, 1));
    }
    expect(heard).toEqual([]);
  });

  it.each([0, 25])(
    'chez l’invité à 80 ms (gigue %d ms): même règle, vraies commandes',
    (jitterMs) => {
      const sim = roof(1);
      const { keys, run } = online(sim, jitterMs);
      Object.assign(keys, { act: true, down: true });
      expect(run(400, { until: () => gap(sim, 1) <= 2 })).toEqual([]);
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

  it('la cire: appui trop tôt, expiré, Espace gardé, messages en retard: rien (AX02)', () => {
    const sim = wax(0);
    playThrough(sim, 'la-cire-et-la-meche', { until: 4 });
    const { keys, run, link } = online(sim, 25);
    run(20, { host: idleInput(0) });
    Object.assign(keys, { act: true, pressed: true });
    // L'hôte ne tient pas encore la mèche: l'appui expire.
    expect(run(90, { host: idleInput(0) })).toEqual(['start', 'done', 'expired', 'lost']);
    for (const gone of [3, 8, 20]) {
      link.cut(true);
      expect(run(gone), `coupure de ${String(gone)} pas`).toEqual([]);
      link.cut(false);
      expect(run(30)).toEqual([]);
    }
    expect(sceneNow(sim)?.beat).toBe(4);
    // La mèche est tenue depuis assez longtemps: un vrai appui finit le geste.
    keys.act = false;
    run(20);
    Object.assign(keys, { act: true, pressed: true });
    run(20);
    expect(sceneNow(sim)?.beat).toBe(5);
  });

  it('l’invité tient la mèche: un trou de 20 pas ne la lâche pas (AY02)', () => {
    const sim = wax(1);
    playThrough(sim, 'la-cire-et-la-meche', { until: 4 });
    const { keys, run, link } = online(sim, 0);
    run(20, { host: idleInput(0) });
    Object.assign(keys, { act: true, pressed: true });
    expect(run(40, { host: idleInput(0) })).toEqual(['start']);
    link.cut(true);
    expect(run(20, { host: idleInput(0) })).toEqual([]);
    link.cut(false);
    expect(run(50, { host: idleInput(0) })).toEqual(['done']);
    // Une vraie coupure, elle, finit par lâcher.
    link.cut(true);
    expect(run(90, { host: idleInput(0) })).toEqual(['stop', 'lost']);
  });
});

describe('silence de l’invité pendant un geste tenu', () => {
  const GUESSED = { ...idleInput(0), guessed: true } as const;
  /** La mèche tenue par l'invité (3 s); rend ce que l'hôte dit de lui. */
  const play = (sim: Sim, steps: number, input: StepInput): string[] => {
    const heard: string[] = [];
    for (let i = 0; i < steps; i++) {
      step(sim, [idleInput(0), input], []);
      heard.push(...said(sim, 1));
    }
    return heard;
  };
  const candle = (): Sim => {
    const sim = wax(1);
    playThrough(sim, 'la-cire-et-la-meche', { until: 4 });
    return sim;
  };

  it('partie rouverte, invité pas encore entendu: son geste ne commence pas (BB01)', () => {
    const sim = candle();
    const again = createSim(content, structuredClone(sim.world));
    expect(play(again, 150, GUESSED)).toEqual([]);
    expect(sceneNow(again)?.beat).toBe(4);
    // Sa vraie touche, elle, commence le geste.
    expect(play(again, 100, HOLD)).toEqual(['start', 'done']);
  });

  it('rien ne s’achève sans nouvelles, et deux secondes sont deux secondes (BB02)', () => {
    const sim = candle();
    play(sim, 5, idleInput(0));
    // Deux secondes tenues, une en silence passée l'échéance: la commande suivante décide.
    expect(play(sim, 60, HOLD)).toEqual(['start']);
    expect(play(sim, 40, GUESSED)).toEqual([]);
    expect(play(sim, 1, HOLD)).toEqual(['done']);

    const released = candle();
    play(released, 5, idleInput(0));
    play(released, 60, HOLD);
    expect(play(released, 40, GUESSED)).toEqual([]);
    expect(play(released, 1, idleInput(0))).toEqual(['stop']);

    const silent = candle();
    play(silent, 5, idleInput(0));
    play(silent, 5, HOLD);
    expect(play(silent, 59, GUESSED)).toEqual([]);
    expect(play(silent, 3, GUESSED)).toEqual(['stop']);
  });

  it('l’hôte appuie au bon moment, l’invité se tait: ni « Trop tôt », ni fin sans nouvelles (BD01, BD02)', () => {
    for (const quiet of [80, 95]) {
      const sim = candle();
      const both = (steps: number, host: boolean, input: StepInput): string[] => {
        const heard: string[] = [];
        for (let i = 0; i < steps; i++) {
          step(sim, [{ ...idleInput(0), act: host }, input], []);
          for (const e of sim.events)
            if (e.type === 'scene_gesture') heard.push(`${String(e.player)}:${e.state}`);
        }
        return heard;
      };
      both(5, false, idleInput(0));
      // Silence juste avant la fin du maintien (80 pas), ou juste après (95).
      both(quiet, false, HOLD);
      both(12, false, GUESSED);
      const pressed = both(40, true, GUESSED);
      expect(pressed, String(quiet)).toContain('0:start');
      expect(pressed.join(' ')).not.toMatch(/expired|lost/);
      expect(sceneNow(sim)?.beat, 'pas de fin sans nouvelles').toBe(4);
      both(2, true, HOLD);
      expect(sceneNow(sim)?.beat).toBe(5);
    }
  });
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
    expect([queue.next().pressed, queue.next().pressed]).toEqual([true, undefined]);
  });

  it('un appui déjà vu ne se rejoue pas, une touche tenue reste un seul appui (AX02)', () => {
    const queue = createCommandQueue(NET_SETTINGS.input);
    queue.push([frame(1, true)]);
    expect(queue.next().act).toBe(true);
    queue.next();
    queue.push([frame(2, true), frame(3, false)]);
    expect(queue.next()).toMatchObject({ seq: 3, act: false });
  });

  it('relâcher et réappuyer entre deux commandes jouées fait un second appui (AY01)', () => {
    const queue = createCommandQueue(NET_SETTINGS.input);
    queue.push([frame(1, true)]);
    expect(queue.next().pressed).toBeUndefined();
    // Le relâchement arrive après sa devinée, l'appui suivant est joué.
    queue.next();
    queue.push([frame(2, false), frame(3, true), frame(4, true)]);
    expect(queue.next()).toMatchObject({ seq: 3, act: true, pressed: true });
    expect(queue.next().pressed).toBeUndefined();
    // Les deux sont écartés.
    queue.next();
    queue.next();
    queue.push([frame(5, false), frame(6, true), frame(7, true)]);
    expect(queue.next()).toMatchObject({ seq: 7, act: true, pressed: true });
  });

  it('et ce second appui redate le geste, touche vue tenue tout du long (AY01)', () => {
    const sim = wax(0);
    playThrough(sim, 'la-cire-et-la-meche', { until: 4 });
    const run = (input: StepInput): string[] => {
      step(sim, [idleInput(0), input], []);
      return said(sim, 1);
    };
    run(idleInput(0));
    expect(run(HOLD)).toEqual(['start', 'done']);
    for (let i = 0; i < 5; i++) expect(run(HOLD)).toEqual([]);
    expect(run({ ...HOLD, pressed: true })).toEqual(['start']);
  });
});
