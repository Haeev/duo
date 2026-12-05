// Musique jouée sur machine lente (bogue du 2026-12-05): ce que l'écran montre sur le coup et le
// décompte final de l'hôte doivent venir de la même référence de temps. Duo complet en réseau
// local à 50 ms (hôte, invité, un poste par machine), sur une horloge murale simulée: chaque
// machine avance par images irrégulières (15 à 30 images par seconde, à-coups de 200 ms, images
// longues quand l'air se met en place) et fait ses pas avec la vraie boucle à pas fixe du SDK
// (`createFixedStepper`, rattrapage borné: une image trop longue perd du temps de pas). Le
// joueur frappe chaque note à l'instant où l'écran la montre sur le curseur; la touche n'est lue
// qu'à l'image suivante, datée de son vrai instant (`airAt(timeStamp)` de l'écran).
import { createFixedStepper, createRandom, type RandomSource } from '@duo/sdk/sim';
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { createGuest } from '../src/reseau/invite';
import { createHost } from '../src/reseau/hote';
import { bindSessionClock } from '../src/simulation/noyau/heure-session';
import { tallyOf, type Tally } from '../src/simulation/musique/jugement';
import { createDesk, type Desk, type StageSound } from '../src/simulation/musique/poste';
import { leadMs } from '../src/simulation/musique/lecture';
import { MUSIC, type Verdict } from '../src/simulation/musique/reglages';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput, type Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { step, type AuthoredIntent, type Sim } from '../src/simulation/noyau/pas';
import { giveEntry } from '../src/simulation/regles/recompenses';
import { contentWith, contextOf } from './aides-l3';
import { MEMBERS, newSim } from './aides';
import { createVirtualLink, memoryLog } from './aides-reseau';

type Json = Record<string, unknown>;
const CANON = 'air-canon-de-la-repetition';

const content = contentWith((files) => {
  const objects = files['lieux/essai-gare/carte.json']?.objects as Json[];
  objects.push({ id: 'pupitre-1', type: 'pupitre', x: 20, y: 20.9, rotation: 0 });
});

function stageSim(c: Content): Sim {
  const sim = newSim(c);
  Object.assign(sim.world.players[0].body, { x: 18.5, y: 20 });
  Object.assign(sim.world.players[1].body, { x: 21.5, y: 20 });
  for (const player of sim.world.players) {
    player.toolbar[0] = { item: 'cornet', count: 1 };
    player.selected = 0;
  }
  giveEntry(contextOf(sim), 0, CANON);
  return sim;
}

/** Son factice: l'horloge de l'air suit l'heure de session de la machine. */
function fakeSound(now: () => number): StageSound {
  let startAt: number | null = null;
  return {
    start(spec) {
      startAt = spec.startAtMs;
    },
    airNow: () => (startAt === null ? null : now() - startAt),
    note: () => 0,
    sour: () => undefined,
    level: () => undefined,
    stop() {
      startAt = null;
    },
  };
}

/**
 * Cadence d'une machine: durée de chaque image (ms), coût d'un pas de simulation, et images
 * longues quand l'air se met en place (partition construite, accompagnement décodé).
 */
interface Cadence {
  frame(random: RandomSource): number;
  readonly stepCostMs: number;
  readonly loading: { readonly frames: number; readonly ms: number };
}
/** Machine rapide: 60 images par seconde, régulières. */
const FAST: Cadence = { frame: () => 1000 / 60, stepCostMs: 0, loading: { frames: 0, ms: 0 } };
/**
 * Machine lente (graphique intégré, rendu chargé): 15 à 30 images par seconde, un à-coup de
 * 200 ms une image sur six en moyenne, 4 ms par pas, et quatre images de 450 ms quand l'air se
 * met en place. Relevé du parcours `musique-a-deux` en rendu logiciel: les pas de l'hôte y
 * perdaient 1,6 s sur l'horloge murale pendant les premières secondes de l'air.
 */
const SLOW: Cadence = {
  frame: (random) => random.float(1000 / 30, 1000 / 15) + (random.chance(1 / 6) ? 200 : 0),
  stepCostMs: 4,
  loading: { frames: 4, ms: 450 },
};

interface Machine {
  readonly player: PlayerIndex;
  readonly desk: Desk;
  readonly random: RandomSource;
  readonly cadence: Cadence;
  readonly stepper: ReturnType<typeof createFixedStepper>;
  /** Fin de l'image en cours (ms murales). */
  nextFrame: number;
  lastFrame: number;
  /** Frappes faites pendant l'image, lues à la suivante: vrai instant et touche. */
  readonly keys: { atMs: number; lane: number }[];
  /** Notes déjà frappées. */
  readonly struck: Set<number>;
  /** Dernier jugement montré par l'écran, note par note. */
  shown: readonly (Verdict | null)[];
  /** Mot montré sur le coup après chaque frappe, par rang de note. */
  readonly words: Map<number, Verdict>;
  /** Images longues restantes (l'air se met en place); `null`: pas encore commencé. */
  loading: number | null;
}

interface Outcome {
  readonly shown: [Tally, Tally];
  readonly words: [Tally, Tally];
  readonly counted: [Tally, Tally];
  readonly struck: [number, number];
  /** Retard des pas de l'hôte sur l'horloge murale à la fin de l'air (ms). */
  readonly hostLagMs: number;
}

function playDuo(options: {
  readonly leader: PlayerIndex;
  readonly cadence: Cadence;
  readonly seed: number;
}): Outcome {
  const sim = stageSim(content);
  const clock = { now: 0 };
  const now = (): number => clock.now;
  // Comme `session.ts`: l'hôte valide sur l'heure de session.
  bindSessionClock(sim.world, now);
  const link = createVirtualLink({ latencyMs: 50, jitterMs: 0, lossPercent: 0 }, 11, now);
  const log = memoryLog();
  const host = createHost(sim, link.host, log, 0);
  const guest = createGuest(content, link.guest, MEMBERS[1].id, { now });
  host.sendAll();
  const finished: Extract<GameEvent, { type: 'music_finished' }>[] = [];

  function machine(player: PlayerIndex, send: (intent: Intent) => void, seed: number): Machine {
    const desk = createDesk({
      content,
      world: () => (player === 0 ? sim.world : guest.world()),
      local: () => (player === 0 ? 0 : guest.localIndex()),
      send,
      sessionNow: now,
      sound: fakeSound(now),
    });
    return {
      player,
      desk,
      random: createRandom(seed),
      cadence: options.cadence,
      stepper: createFixedStepper(SIM_HZ),
      nextFrame: 0,
      lastFrame: 0,
      keys: [],
      struck: new Set(),
      shown: [],
      words: new Map(),
      loading: null,
    };
  }
  const hostSide = machine(
    0,
    (intent) => {
      host.queueLocal(intent);
    },
    options.seed,
  );
  const guestSide = machine(
    1,
    (intent) => {
      guest.queueIntent(intent);
    },
    options.seed + 1,
  );
  guest.onEvent((event) => {
    guestSide.desk.onEvent(event);
  });
  let guestSeq = 0;
  let hostSeq = 0;

  /** Une image d'une machine: touches lues, pas de la boucle, poste et écran. */
  function frame(side: Machine): void {
    const elapsed = clock.now - side.lastFrame;
    side.lastFrame = clock.now;
    for (const key of side.keys.splice(0)) {
      const view = side.desk.view();
      if (view.kind !== 'play') continue;
      const startAt = clock.now - view.airMs;
      const hit = side.desk.press(key.lane, key.atMs - startAt);
      if (hit !== null) side.words.set(hit.index, hit.verdict);
    }
    const steps = side.stepper.advance(elapsed);
    for (let i = 0; i < steps; i++) {
      if (side.player === 0)
        for (const event of host.step(idleInput(hostSeq++))) {
          hostSide.desk.onEvent(event);
          if (event.type === 'music_finished') finished.push(event);
        }
      else guest.step(idleInput((guestSeq += 1)));
    }
    side.desk.frame(elapsed);
    const view = side.desk.view();
    if (view.kind === 'play') side.shown = [...view.mine.verdicts];
    if (view.kind === 'play' && side.loading === null) side.loading = side.cadence.loading.frames;
    const loading = side.loading !== null && side.loading > 0;
    if (loading && side.loading !== null) side.loading -= 1;
    const length = loading ? side.cadence.loading.ms : side.cadence.frame(side.random);
    side.nextFrame = clock.now + length + steps * side.cadence.stepCostMs;
  }

  /** Le joueur frappe la note qui arrive sur le curseur, à son instant (vu à l'écran). */
  function watch(side: Machine): void {
    const view = side.desk.view();
    if (view.kind !== 'play') return;
    view.mine.notes.forEach((note, index) => {
      if (side.struck.has(index) || view.airMs < note[0]) return;
      side.struck.add(index);
      side.keys.push({ atMs: clock.now, lane: note[1] });
    });
  }

  const sides = [hostSide, guestSide];
  const run = (ms: number, until?: () => boolean): void => {
    const end = clock.now + ms;
    while (clock.now < end && until?.() !== true) {
      clock.now += 1;
      link.deliver(clock.now);
      for (const side of sides) {
        watch(side);
        if (clock.now >= side.nextFrame) frame(side);
      }
    }
  };
  run(1500);
  expect(guest.ready()).toBe(true);
  const order: PlayerIndex[] = options.leader === 0 ? [0, 1] : [1, 0];
  for (const p of order) {
    const intent: Intent = { type: 'use_brick', target: 'pupitre-1', brick: 'perform' };
    if (p === 0) host.queueLocal(intent);
    else guest.queueIntent(intent);
    run(800);
  }
  const lead = sides[options.leader];
  expect(lead?.desk.view()).toMatchObject({ kind: 'book', partner: true });
  lead?.desk.confirm();
  const startTick = sim.world.tick;
  const startWall = clock.now;
  run(90_000, () => finished.length > 0);
  const done = finished[0];
  if (done === undefined) throw new Error('air jamais fini');
  const hostLagMs = clock.now - startWall - ((sim.world.tick - startTick) * 1000) / SIM_HZ;
  const tallies = (pick: (side: Machine) => readonly (Verdict | null)[]): [Tally, Tally] => [
    tallyOf(pick(hostSide), hostSide.shown.length),
    tallyOf(pick(guestSide), guestSide.shown.length),
  ];
  const counted = (p: PlayerIndex): Tally => {
    const r = done.results[p];
    if (r === null) throw new Error('voix sans décompte');
    return { just: r.just, near: r.near, false: r.false, missed: r.missed };
  };
  expect(log.entries.filter((entry) => entry.level === 'error')).toEqual([]);
  host.dispose();
  guest.dispose();
  return {
    shown: tallies((side) => side.shown),
    words: tallies((side) => side.shown.map((_, i) => side.words.get(i) ?? null)),
    counted: [counted(0), counted(1)],
    struck: [hostSide.struck.size, guestSide.struck.size],
    hostLagMs,
  };
}

describe('musique jouée: machine lente', () => {
  for (const leader of [0, 1] as const)
    it(`ce que l'écran montre et ce que l'hôte compte concordent (meneur: ${leader === 0 ? 'hôte' : 'invité'})`, () => {
      const outcome = playDuo({ leader, cadence: SLOW, seed: 5 + leader });
      // Le scénario reproduit bien la cause: les pas de l'hôte retardent plus que sa tolérance.
      expect(outcome.hostLagMs).toBeGreaterThan(MUSIC.hostSlack.early);
      for (const p of [0, 1] as const) {
        // Chaque note frappée à l'instant où l'écran la montre est juste: mot du moment,
        // partition encrée et décompte final disent la même chose.
        expect(outcome.counted[p]).toEqual({
          just: outcome.struck[p],
          near: 0,
          false: 0,
          missed: 0,
        });
        expect(outcome.shown[p]).toEqual(outcome.counted[p]);
        expect(outcome.words[p]).toEqual(outcome.counted[p]);
      }
    });

  it('sur une machine rapide aussi', () => {
    const outcome = playDuo({ leader: 0, cadence: FAST, seed: 3 });
    expect(Math.abs(outcome.hostLagMs)).toBeLessThan(100);
    for (const p of [0, 1] as const) {
      expect(outcome.counted[p]).toEqual({ just: outcome.struck[p], near: 0, false: 0, missed: 0 });
      expect(outcome.words[p]).toEqual(outcome.counted[p]);
    }
  });

  it("l'hôte impose son premier temps s'il est invraisemblable, et son verdict fait foi à l'écran", () => {
    const sim = stageSim(content);
    const clock = { now: 100_000 };
    bindSessionClock(sim.world, () => clock.now);
    const queue: AuthoredIntent[] = [];
    const desk = createDesk({
      content,
      world: () => sim.world,
      local: () => 0,
      send: (intent) => queue.push({ player: 0, intent }),
      sessionNow: () => clock.now,
      sound: fakeSound(() => clock.now),
    });
    const events: GameEvent[] = [];
    const tick = (): void => {
      clock.now += 1000 / SIM_HZ;
      step(sim, [idleInput(0), idleInput(0)], queue.splice(0));
      for (const event of sim.events) {
        events.push(event);
        desk.onEvent(event);
      }
    };
    queue.push({ player: 0, intent: { type: 'use_brick', target: 'pupitre-1', brick: 'perform' } });
    tick();
    // Un premier temps très loin dans le passé (horloge folle ou machine trafiquée).
    queue.push({ player: 0, intent: { type: 'music_go', air: CANON, startAtMs: 5 } });
    tick();
    const score = content.airs[CANON]?.score;
    if (score === undefined) throw new Error('air absent');
    expect(events.find((e) => e.type === 'music_started')).toMatchObject({
      startAtMs: Math.round(clock.now + leadMs(score)),
      // Élargissement figé par l'hôte (ici le bonus des besoins), annoncé au seul joueur qui joue.
      scales: [expect.any(Number), null],
    });
    // Une machine dont l'horloge de l'air file trop vite juge la dernière note « juste » pendant
    // le décompte: l'hôte la compte manquée, et l'écran reprend aussitôt son verdict.
    const view = desk.view();
    if (view.kind !== 'play') throw new Error('air non lancé');
    const last = view.mine.notes.length - 1;
    const note = view.mine.notes[last];
    if (note === undefined) throw new Error('note absente');
    expect(desk.press(note[1], note[0])?.verdict).toBe('just');
    tick();
    const after = desk.view();
    if (after.kind !== 'play') throw new Error('air arrêté');
    expect(after.mine.verdicts[last]).toBe('missed');
    expect(after.last?.verdict).toBe('missed');
  });

  it("l'air n'est pas fini avant la fin de la tolérance tardive de l'hôte (M1)", () => {
    const sim = stageSim(content);
    const clock = { now: 100_000 };
    bindSessionClock(sim.world, () => clock.now);
    const queue: AuthoredIntent[] = [];
    const events: GameEvent[] = [];
    const tick = (): void => {
      clock.now += 1000 / SIM_HZ;
      step(sim, [idleInput(0), idleInput(0)], queue.splice(0));
      events.push(...sim.events);
    };
    queue.push({ player: 0, intent: { type: 'use_brick', target: 'pupitre-1', brick: 'perform' } });
    tick();
    const score = content.airs[CANON]?.score;
    if (score === undefined) throw new Error('air absent');
    const startAt = Math.round(clock.now + leadMs(score));
    queue.push({ player: 0, intent: { type: 'music_go', air: CANON, startAtMs: startAt } });
    tick();
    const finished = (): boolean => events.some((e) => e.type === 'music_finished');
    const runTo = (ms: number): void => {
      while (clock.now < ms) tick();
    };
    // Après la fin de la queue de silence mais avant la tolérance tardive: une note juste de
    // l'invité, apprise en retard, peut encore arriver.
    runTo(startAt + score.lengthMs + Math.min(MUSIC.tailMs + 200, MUSIC.hostSlack.late - 100));
    expect(finished()).toBe(false);
    runTo(startAt + score.lengthMs + Math.max(MUSIC.tailMs, MUSIC.hostSlack.late) + 200);
    expect(finished()).toBe(true);
  });
});
