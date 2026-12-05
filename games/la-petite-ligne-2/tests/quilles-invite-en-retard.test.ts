// Quilles, écran de l'invité en retard sur l'hôte (question du 2026-12-05, après la pêche à deux):
// une boule que son écran permet compte-t-elle chez l'hôte ? Oui, sans date: l'hôte ne juge que
// la hâte (`earlyThrowSeconds`), jamais le retard, et la boule se calcule sur l'angle, l'effet et
// la force envoyés, pas sur l'instant. Un écran en retard ne fait que lâcher plus tard.
// Le seul instant jugé contre l'invité est la fin de l'invitation (`invite.seconds`): il compte
// ses secondes à partir de l'invitation reçue, en retard. L'hôte attend donc un délai de grâce
// (`inviteGraceSeconds`) avant de lancer seul; une acceptation reçue pendant la grâce compte.
// Pas à pas, sans banc: l'invité reçoit les événements `LAG` pas après l'hôte, et ses intentions
// mettent `TRANSIT` pas à arriver.
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { SIM_DT, SIM_HZ } from '../src/simulation/noyau/constantes';
import { idleInput, type Intent } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import { step, type AuthoredIntent, type Sim } from '../src/simulation/noyau/pas';
import { SKITTLES } from '../src/simulation/quilles/reglages';
import { createSkittlesTable } from '../src/simulation/quilles/table';
import { plan } from '../outils/nouveau';
import { contentWith, newSim } from './aides-l3';

type Json = Record<string, unknown>;
const TEMPLATE_DIR = fileURLToPath(new URL('../donnees/_gabarits/', import.meta.url));
const GOOD = { aimTenths: 0, spin: 0, forceMilli: 700 } as const;
/** Trajet des intentions de l'invité; son retard d'écran (0,5 à 1,1 s, relevé e2e sous charge) est un paramètre. */
const TRANSIT = 3;

/** Le jeu factice de `quilles.test.ts`: le gabarit tel quel et un tonneau dans la gare d'essai. */
function fakeContent(): Content {
  return contentWith((files) => {
    for (const file of plan(TEMPLATE_DIR, 'jeu-de-cafe', 'quilles-essai', 'essai-gare'))
      files[file.path] = file.value;
    files['commun/meubles/tonneau-essai.json'] = {
      schema: 1,
      id: 'tonneau-essai',
      name: 'Tonneau',
      model: 'barrel',
      size: { w: 1, h: 1 },
      solid: true,
      placeable: false,
      series: null,
      bricks: [{ brick: 'skittles', game: 'quilles-essai' }],
    };
    const objects = files['lieux/essai-gare/carte.json']?.objects as Json[];
    objects.push({ id: 'tonneau-essai', type: 'tonneau-essai', x: 20, y: 21.5, rotation: 0 });
  });
}

function fakeSim(): Sim {
  const sim = newSim(fakeContent());
  const spots: [number, number][] = [
    [19.4, 20.6],
    [20.6, 20.6],
  ];
  for (const p of [0, 1] as const) {
    const state = sim.world.players[p];
    state.body.x = spots[p]?.[0] ?? 0;
    state.body.y = spots[p]?.[1] ?? 0;
    state.body.facing = Math.PI / 2;
    state.money = 500;
  }
  return sim;
}

interface Outcome {
  readonly sent: number;
  readonly rolled: number;
  readonly balls: number;
  readonly started: Extract<GameEvent, { type: 'skittles_started' }> | undefined;
  readonly ended: boolean;
  readonly startedTick: number;
}

/**
 * L'hôte lance une partie à deux et invite; l'invité accepte quand son décompte affiche `joinLeft`
 * secondes restantes. Chaque lanceur lâche la boule dès que son écran le permet.
 */
function laggedMatch(joinLeft: number, lagSeconds = 1.1, joinAtSeconds?: number): Outcome {
  const LAG = Math.round(lagSeconds * SIM_HZ);
  const sim = fakeSim();
  const game = sim.content.places['essai-gare']?.games['quilles-essai'];
  if (game === undefined) throw new Error('jeu factice absent');
  const tables = [0, 1].map((me) => createSkittlesTable(sim.content, () => me as PlayerIndex));
  const delayed: { at: number; event: GameEvent }[] = [];
  const outbox: { at: number; intent: Intent }[] = [];
  const thrown = [-1, -1];
  let joined = false;
  let sent = 0;
  let rolled = 0;
  let started: Outcome['started'];
  let ended = false;
  let startedTick = -1;
  let intents: AuthoredIntent[] = [
    { player: 0, intent: { type: 'skittles_start', game: 'quilles-essai', pair: true } },
  ];
  for (let i = 0; i < 120 * SIM_HZ && !ended; i++) {
    step(sim, [idleInput(sim.world.tick), idleInput(sim.world.tick)], intents);
    intents = [];
    const now = sim.world.tick;
    for (const event of sim.events) {
      tables[0]?.onEvent(event);
      delayed.push({ at: now + LAG, event });
      if (event.type === 'skittles_rolled') rolled += 1;
      if (event.type === 'skittles_started') {
        started = event;
        startedTick = now;
      }
      if (event.type === 'skittles_ended') ended = true;
    }
    for (let next = delayed[0]; next !== undefined && next.at <= now; next = delayed[0]) {
      delayed.shift();
      tables[1]?.onEvent(next.event);
    }
    for (const me of [0, 1] as const) {
      const table = tables[me];
      if (table === undefined) continue;
      table.frame(SIM_DT);
      const send = (intent: Intent): void => {
        if (me === 0) intents.push({ player: 0, intent });
        else outbox.push({ at: now + TRANSIT, intent });
      };
      const invited = table.invited();
      if (me === 1 && !joined && invited !== null && invited.left <= joinLeft) {
        joined = true;
        send({ type: 'skittles_join' });
      }
      if (me === 1 && !joined && joinAtSeconds !== undefined && now >= joinAtSeconds * SIM_HZ) {
        joined = true;
        send({ type: 'skittles_join' });
      }
      if (!table.active() || table.ball() >= game.balls) continue;
      if (!table.ready() || table.thrower() !== me || thrown[me] === table.ball()) continue;
      thrown[me] = table.ball();
      sent += 1;
      send({ type: 'skittles_throw', ...GOOD });
      table.localThrow(GOOD);
    }
    while (outbox[0] !== undefined && outbox[0].at <= now + 1) {
      const out = outbox.shift();
      if (out !== undefined) intents.push({ player: 1, intent: out.intent });
    }
  }
  return { sent, rolled, balls: game.balls, started, ended, startedTick };
}

describe('quilles: écran de l’invité en retard sur l’hôte', () => {
  it('chaque boule que son écran permet compte chez l’hôte, sans date', () => {
    const outcome = laggedMatch(3);
    expect(outcome.started?.players).toEqual([0, 1]);
    expect(outcome.rolled).toBe(outcome.sent);
    expect(outcome.rolled).toBe(outcome.balls);
    expect(outcome.ended).toBe(true);
  });

  it('invité en retard (0,5 à 1,1 s) qui accepte à 0,3 s affiché: la partie se joue à deux', () => {
    for (const lag of [0.5, 0.8, 1.1]) {
      const outcome = laggedMatch(0.3, lag);
      expect(outcome.started?.players).toEqual([0, 1]);
    }
  });

  it('sans acceptation, la partie seule démarre à la fin de la grâce', () => {
    const outcome = laggedMatch(-1);
    expect(outcome.started?.players).toEqual([0, null]);
    const expected = Math.round((SKITTLES.invite.seconds + SKITTLES.inviteGraceSeconds) * SIM_HZ);
    expect(Math.abs(outcome.startedTick - expected)).toBeLessThanOrEqual(2);
  });

  it('acceptation après la grâce: refusée, la partie est déjà seule', () => {
    const outcome = laggedMatch(-1, 1.1, SKITTLES.invite.seconds + SKITTLES.inviteGraceSeconds + 0.5);
    expect(outcome.started?.players).toEqual([0, null]);
  });
});
