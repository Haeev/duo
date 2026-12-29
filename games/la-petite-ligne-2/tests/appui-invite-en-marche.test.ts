// KF04, KF07: l'invité en marche, derrière un réseau qui tremble. Ce que montre sa bulle à l'appui,
// l'hôte le trouve aussi à portée: il juge à la commande où l'appui est né, et la bulle part de la
// place prédite. Vrai hôte, vrai invité.
import { describe, expect, it } from 'vitest';
import { createGuest, type Guest } from '../src/reseau/invite';
import { createHost } from '../src/reseau/hote';
import { judgePress } from '../src/simulation/briques/appui';
import { offerKey } from '../src/simulation/briques/types';
import { aimOf } from '../src/simulation/briques/visee';
import { SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput } from '../src/simulation/noyau/entrees';
import { step, type AuthoredIntent, type Sim } from '../src/simulation/noyau/pas';
import { createPredictor } from '../src/simulation/noyau/prediction';
import { MEMBERS } from './aides';
import { put } from './aides-noyau';
import { createVirtualLink, memoryLog } from './aides-reseau';
import { aubruneAt, aubruneContent } from './aides-suites-aubrune';

const content = aubruneContent();
/** La marche se prédit; pas les gestes, qui cacheraient la bulle après la première sonde. */
const predictor = { ...createPredictor(content), gesture: () => null };

interface Reseau {
  readonly latencyMs: number;
  readonly jitterMs: number;
  readonly lossPercent: number;
}
interface Marche {
  readonly moveX: number;
  readonly moveY: number;
  readonly run: boolean;
}
const ARRET: Marche = { moveX: 0, moveY: 0, run: false };

/** Midi à Aubrune, l'invité en (x, y); `juge` voit chaque appui au pas où l'hôte le joue. */
function banc(
  [x, y]: readonly [number, number],
  reseau: Reseau,
  juge?: (sim: Sim, intent: AuthoredIntent['intent']) => void,
  prepare?: (sim: Sim) => void,
): { sim: Sim; guest: Guest; pas: (marche: Marche, avant?: () => void) => void } {
  const sim = aubruneAt(content, {});
  const { story } = sim.world.common;
  if (story !== undefined) Object.assign(story, { scene: null, queue: [] });
  sim.world.minutes = 720;
  put(sim, 1, x, y, 0);
  prepare?.(sim);
  let now = 0;
  const link = createVirtualLink(reseau, 5, () => now);
  const host = createHost(sim, link.host, memoryLog(), 0, {
    advance: (s, inputs, intents) => {
      if (juge === undefined) step(s, inputs, intents);
      else {
        for (const { intent } of intents) juge(s, intent);
        step(s, inputs, []);
      }
    },
  });
  const guest = createGuest(content, link.guest, MEMBERS[1].id, { now: () => now, predictor });
  host.sendAll();
  let seq = 0;
  const pas = (marche: Marche, avant?: () => void): void => {
    now += 1000 / SIM_HZ;
    link.deliver(now);
    host.step(idleInput(seq));
    avant?.();
    guest.step({ ...idleInput((seq += 1)), ...marche });
  };
  for (let i = 0; i < 1.5 * SIM_HZ; i++) pas(ARRET);
  return { sim, guest, pas };
}
const bulle = (guest: Guest): ReturnType<typeof aimOf> => {
  const world = guest.predicted();
  return world === null ? null : aimOf({ content, world }, 1);
};

/** Départ et cap: la grève et ses ramassages, la place, une rue de portes. */
const TRAJETS = [
  [193, 129.2, -1, 0],
  [204, 121, -1, 0],
  [230, 110, 1, 0],
] as const;

/** À chaque pas où la bulle propose quelque chose, un appui que l'hôte juge sans le jouer. */
function mesure(reseau: Reseau, run: boolean): { appuis: number; perdus: string[] } {
  let appuis = 0;
  const perdus: string[] = [];
  for (const [x, y, moveX, moveY] of TRAJETS) {
    const { guest, pas } = banc([x, y], reseau, (sim, intent) => {
      if (intent.type !== 'act') return;
      appuis += 1;
      const { target, verb } = intent;
      const verdict = judgePress(sim, 1, { shown: 0, target, verb }, aimOf(sim, 1));
      if (!verdict.act) perdus.push(`${target ?? ''}: ${verdict.refusal?.reason ?? 'en silence'}`);
    });
    for (let i = 0; i < 6 * SIM_HZ; i++)
      pas(i < 5 * SIM_HZ ? { moveX, moveY, run } : ARRET, () => {
        const aim = bulle(guest);
        if (aim?.refusal !== null) return;
        guest.queueIntent({ type: 'act', target: aim.id, verb: offerKey(aim) });
      });
  }
  return { appuis, perdus };
}

describe('l’invité en marche', () => {
  // Sans la correction, à 80 ms: de 16 à 26 % de ces appuis se perdaient.
  it.each([
    ['au pas, réseau régulier', false, { latencyMs: 80, jitterMs: 0, lossPercent: 0 }],
    ['au pas, gigue et pertes', false, { latencyMs: 80, jitterMs: 25, lossPercent: 2 }],
  ])('%s: aucun appui sur une bulle affichée ne se perd', (_nom, run, reseau) => {
    const { appuis, perdus } = mesure(reseau, run);
    expect(appuis).toBeGreaterThan(200);
    expect(perdus).toEqual([]);
  });

  it('en courant, gigue et pertes: moins de 2 % se perdent (un pas deviné par l’hôte)', () => {
    const { appuis, perdus } = mesure({ latencyMs: 80, jitterMs: 25, lossPercent: 2 }, true);
    expect(appuis).toBeGreaterThan(150);
    expect(perdus.length / appuis).toBeLessThan(0.02);
  });
});

describe('l’invité qui vient de ramasser', () => {
  /** Ramasse la pile; ce que montre la bulle à chaque pas qui suit la fin du geste. */
  function apres(poches: 'vides' | 'pleines', decalage: number): (string | null)[] {
    const reseau = { latencyMs: 80, jitterMs: 0, lossPercent: 0 };
    const { sim, guest, pas } = banc([190.5, 106.5], reseau, undefined, (avant) => {
      const moi = avant.world.players[1];
      const plein = content.items.buche?.stack ?? 10;
      const journal = { item: 'journal', count: content.items.journal?.stack ?? 1 };
      if (poches === 'pleines') {
        moi.toolbar.forEach((_, i) => (moi.toolbar[i] = { ...journal }));
        moi.bag?.slots.forEach((_, i, slots) => (slots[i] = { ...journal }));
        moi.toolbar[0] = { item: 'buche', count: plein - 1 };
      }
      avant.world.places.aubrune?.ground.push({
        id: 901,
        stack: { item: 'buche', count: 3 },
        x: 191.2,
        y: 106.5,
      });
    });
    // Quelque chose bouge toujours dans un lieu: son état part à sa cadence (6 pas), pas tout de suite.
    const vivant = (): void => {
      sim.revisions.place += 1;
    };
    for (let i = 0; i < 12 + decalage; i++) pas(ARRET, vivant);
    expect(bulle(guest)?.id).toBe('sol-901');
    const finis: string[] = [];
    guest.onEvent((e) => {
      if (e.type === 'gesture_done' && e.player === 1) finis.push(e.type);
    });
    pas(ARRET, () => {
      guest.queueIntent({ type: 'act', target: 'sol-901' });
    });
    const vues: (string | null)[] = [];
    for (let i = 0; i < 2 * SIM_HZ; i++) {
      pas(ARRET, vivant);
      if (finis.length > 0) vues.push(bulle(guest)?.id ?? null);
    }
    expect(vues.length).toBeGreaterThan(15);
    return vues;
  }

  it('KF07: ne revoit jamais « Ramasser » sur la pile qu’il a prise', () => {
    for (let d = 0; d < 6; d++) expect(apres('vides', d)).not.toContain('sol-901');
  });

  it('poches pleines: ce qui reste au sol se montre toujours', () => {
    expect(new Set(apres('pleines', 0))).toEqual(new Set(['sol-901']));
  });
});
