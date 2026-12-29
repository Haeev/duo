// KF04: le vrai jeu (`createSession`) vise depuis la place prédite de l'invité, et le geste que son
// écran lance en marchant est bien celui que l'hôte joue.
import { startLocalDuo } from '@duo/sdk-dev';
import { describe, expect, it } from 'vitest';
import manifest from '../duo-game.json';
import type { GameAction } from '../src/actions';
import { createHost } from '../src/reseau/hote';
import { createGuest } from '../src/reseau/invite';
import { createSession } from '../src/session';
import { offerKey } from '../src/simulation/briques/types';
import { aimOf } from '../src/simulation/briques/visee';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput } from '../src/simulation/noyau/entrees';
import { createPredictor } from '../src/simulation/noyau/prediction';
import type { Sim } from '../src/simulation/noyau/pas';
import { MEMBERS } from './aides';
import { put } from './aides-noyau';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { aubruneAt, aubruneContent } from './aides-suites-aubrune';
import { stationOnly } from './aides-scenes';

// Les deux joueurs restent à moins de 45 m de la gare: le reste du bourg est retiré.
const content = stationOnly(aubruneContent());

function calme(sim: Sim): void {
  const { story } = sim.world.common;
  if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
  sim.world.minutes = 720;
}

describe('la visée du vrai jeu', () => {
  it('part de la place prédite de l’invité, pas de la dernière place connue', async () => {
    const duo = await startLocalDuo<GameAction>({
      manifest,
      conditions: { latencyMs: 15, jitterMs: 0, spikeProbability: 0 },
      seed: 5,
    });
    try {
      await duo.start();
      const host = createSession({ duo: duo.hostGame, content });
      const guest = createSession({ duo: duo.guestGame, content });
      const sim = host.hostSim();
      if (sim === null) throw new Error('hôte sans simulation');
      calme(sim);
      put(sim, 1, 193, 129.2, Math.PI);
      let seq = 0;
      let enAvance = 0;
      let autreBulle = 0;
      const pas = async (moveX: number): Promise<void> => {
        seq += 1;
        host.step(idleInput(seq));
        guest.step({ ...idleInput(seq), moveX });
        await new Promise((resolve) => setTimeout(resolve, 2));
      };
      for (let i = 0; i < 25; i++) await pas(0);
      for (let i = 0; i < 4 * SIM_HZ; i++) {
        await pas(-1);
        const { view } = guest;
        const known = view.world();
        const look = view.look?.() ?? null;
        if (known === null || look === null) throw new Error('invité sans état');
        const vue = view.aim(1);
        expect(vue).toEqual(aimOf({ content, world: look }, 1));
        if (look.players[1].body.x < known.players[1].body.x - 0.04) enAvance += 1;
        const connue = aimOf({ content, world: known }, 1);
        if (JSON.stringify(vue) !== JSON.stringify(connue)) autreBulle += 1;
      }
      // Sans cela, l'égalité ne prouverait rien: les deux places donneraient la même bulle.
      expect(enAvance).toBeGreaterThan(SIM_HZ);
      expect(autreBulle).toBeGreaterThan(0);
      host.dispose();
      guest.dispose();
    } finally {
      duo.dispose();
    }
  }, 20_000);
});

/** L'invité longe la grève et ramasse en marchant: gestes de son écran, gestes de l'hôte. */
function ramasseEnMarche(reseau: { latencyMs: number; jitterMs: number; lossPercent: number }): {
  readonly appuis: number;
  /** Partis au pas même de l'appui sur l'écran de l'invité. */
  readonly immediats: number;
  /** Joués par l'hôte, même clip et même cible. */
  readonly confirmes: number;
} {
  const total = { appuis: 0, immediats: 0, confirmes: 0 };
  // Un départ décalé de quelques centimètres change le pas où la bulle paraît.
  for (let depart = 0; depart < 8; depart++) {
    const sim = aubruneAt(content, {});
    calme(sim);
    put(sim, 1, 193 - depart * 0.013, 129.2, Math.PI);
    let now = 0;
    const link = createVirtualLink(reseau, 5 + depart, () => now);
    const host = createHost(sim, link.host, memoryLog(), 0);
    const guest = createGuest(content, link.guest, MEMBERS[1].id, {
      now: () => now,
      predictor: createPredictor(content),
    });
    host.sendAll();
    let seq = 0;
    const joues: string[] = [];
    const pas = (moveX: number): void => {
      now += 1000 / SIM_HZ;
      link.deliver(now);
      for (const e of host.step(idleInput(seq)))
        if (e.type === 'gesture_started' && e.player === 1)
          joues.push(`${e.clip}:${e.target ?? ''}`);
      guest.step({ ...idleInput((seq += 1)), moveX });
    };
    for (let i = 0; i < SIM_HZ; i++) pas(0);
    const vus: string[] = [];
    for (let i = 0; i < 6 * SIM_HZ; i++) {
      const world = guest.predicted();
      const libre = world?.players[1].gesture === null;
      const aim = world === null || !libre ? null : aimOf({ content, world }, 1);
      const spec =
        world === null || aim === null
          ? null
          : createPredictor(content).gesture(world, 1, {
              type: 'act',
              target: aim.id,
              verb: offerKey(aim),
            });
      if (aim === null || spec === null || vus.some((v) => v.endsWith(`:${aim.id}`))) {
        pas(-1);
        continue;
      }
      total.appuis += 1;
      vus.push(`${spec.clip}:${aim.id}`);
      guest.queueIntent({
        type: 'act',
        tick: world?.tick ?? 0,
        target: aim.id,
        verb: offerKey(aim),
      });
      pas(-1);
      const geste = guest.predicted()?.players[1].gesture;
      if (geste?.clip === spec.clip && geste.target === aim.id) total.immediats += 1;
    }
    for (let i = 0; i < SIM_HZ; i++) pas(0);
    total.confirmes += vus.filter((v) => joues.includes(v)).length;
  }
  return total;
}

describe('le geste prédit en marchant', () => {
  it.each([
    ['réseau régulier', { latencyMs: 80, jitterMs: 0, lossPercent: 0 }],
    ['gigue et pertes', { latencyMs: 80, jitterMs: 25, lossPercent: 2 }],
  ])('%s: il part au pas de l’appui, et l’hôte joue le même', (_nom, reseau) => {
    const { appuis, immediats, confirmes } = ramasseEnMarche(reseau);
    expect(appuis).toBeGreaterThan(20);
    expect([immediats, confirmes]).toEqual([appuis, appuis]);
  });
});
