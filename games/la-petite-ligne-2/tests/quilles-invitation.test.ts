// Quilles à la Halte, sur le vrai contenu d'Aubrune (audit du 2026-12-28, C13 et C63): se lever
// pour jouer, et ne jamais rappeler de force celui qui a invité puis s'est éloigné.
import { describe, expect, it } from 'vitest';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { freeSeat, postureOf, settle } from '../src/simulation/briques/postures';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { matchOf } from '../src/simulation/quilles/index';
import { SKITTLES } from '../src/simulation/quilles/reglages';
import { act, contentWith, contextOf, wait } from './aides-l3';
import { newSim } from './aides';

const GAME = 'quilles-de-la-halte';
const CHAIR = 'cafe-terrasse-chaise-o';

const content = contentWith((files) => {
  const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
  settings.start.place = 'aubrune';
});

/** Le café ouvert un après-midi clair, les deux joueurs au tonneau avec 10 € chacun. */
function cafeSim(): Sim {
  const sim = newSim(content);
  sim.world.progress.memory['aubrune.acte2.train'] = { v: true, by: 'duo', day: 1 };
  sim.world.minutes = 15 * 60;
  for (const p of [0, 1] as const) {
    sim.world.players[p].money = 1000;
    Object.assign(sim.world.players[p].body, { x: 256 + p, y: 110.5 });
  }
  return sim;
}

function sit(sim: Sim, player: PlayerIndex): (PlayerIndex | null)[] {
  const prop = sim.content.places.aubrune?.map.objects.find((o) => o.id === CHAIR);
  const def = prop === undefined ? undefined : sim.content.props[prop.type];
  const place = sim.world.places.aubrune;
  if (prop === undefined || def === undefined || place === undefined) throw new Error('chaise');
  const seats: (PlayerIndex | null)[] = [null];
  place.objects[CHAIR] = { sit: seats };
  settle(contextOf(sim), player, prop, def, seats, 0);
  return seats;
}

function posture(sim: Sim, player: PlayerIndex): string | null {
  const place = sim.world.places.aubrune;
  return place === undefined ? null : (postureOf(place, player)?.kind ?? null);
}

function invite(sim: Sim): GameEvent[] {
  return act(sim, 0, { type: 'skittles_start', game: GAME, pair: true });
}

const AFTER = SKITTLES.invite.seconds + SKITTLES.inviteGraceSeconds + 0.5;

function walkAway(sim: Sim): { x: number; y: number } {
  const away = { x: 256.5 - SKITTLES.invite.radius - 1, y: 112.5 };
  Object.assign(sim.world.players[0].body, away);
  return away;
}

describe('quilles: se lever pour jouer (C13)', () => {
  it('l’invité assis à la terrasse se lève, sa chaise est libre pour l’autre', () => {
    const sim = cafeSim();
    const seats = sit(sim, 1);
    expect(invite(sim)).toContainEqual(expect.objectContaining({ type: 'skittles_invited' }));
    const events = act(sim, 1, { type: 'skittles_join' });
    expect(events).toContainEqual(expect.objectContaining({ type: 'skittles_started' }));
    expect(posture(sim, 1)).toBeNull();
    expect(freeSeat(seats)).toBe(0);
  });

  it('celui qui lance seul depuis sa chaise se lève aussi', () => {
    const sim = cafeSim();
    sit(sim, 0);
    act(sim, 0, { type: 'skittles_start', game: GAME, pair: false });
    expect(matchOf(sim.world)?.phase).toBe('playing');
    expect(posture(sim, 0)).toBeNull();
  });
});

describe('quilles: celui qui invite puis s’en va (C63)', () => {
  it('parti: la partie est annulée, sa place et ses 10 € ne bougent pas', () => {
    const sim = cafeSim();
    invite(sim);
    const away = walkAway(sim);
    const events = wait(sim, AFTER);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'skittles_ended', refund: true }),
    );
    expect(events.filter((e) => e.type === 'skittles_started')).toEqual([]);
    expect(matchOf(sim.world)).toBeNull();
    expect(sim.world.players[0].body).toMatchObject(away);
    expect(sim.world.players[0].money).toBe(1000);
  });

  it('en conversation: annulée aussi', () => {
    const sim = cafeSim();
    invite(sim);
    sim.world.players[0].talk = { villager: 'colette', dialogue: 'essai', node: 'essai' };
    const events = act(sim, 1);
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'skittles_ended', refund: true }),
    );
    expect(matchOf(sim.world)).toBeNull();
  });

  it('l’invité qui accepte trop tard reçoit « plus là », personne ne paie', () => {
    const sim = cafeSim();
    invite(sim);
    walkAway(sim);
    // L'acceptation arrive au même pas que le départ, avant que le pas ne l'ait constaté.
    const events = act(sim, 1, { type: 'skittles_join' });
    expect(events).toContainEqual(expect.objectContaining({ type: 'refused', reason: 'gone' }));
    expect(events.filter((e) => e.type === 'skittles_started')).toEqual([]);
    expect([sim.world.players[0].money, sim.world.players[1].money]).toEqual([1000, 1000]);
    // Et plus tard encore, une fois l'invitation déjà annulée.
    expect(act(sim, 1, { type: 'skittles_join' })).toContainEqual(
      expect.objectContaining({ type: 'refused', reason: 'gone' }),
    );
  });

  it('resté au tonneau, sans réponse: il joue seul comme avant', () => {
    const sim = cafeSim();
    invite(sim);
    wait(sim, AFTER);
    expect(matchOf(sim.world)?.phase).toBe('playing');
    expect(sim.world.players[0].money).toBe(800);
  });
});
