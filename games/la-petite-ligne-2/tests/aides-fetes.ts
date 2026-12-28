/**
 * Aides des essais de fête du lot C: Aubrune après l'histoire, jour de fête, scène à deux jouée,
 * vote d'un joueur. Même démarche que `fetes-aubrune.test.ts`, réduite au nécessaire.
 */
import { expect } from 'vitest';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { startTalk, talkView } from '../src/simulation/dialogues/conversation';
import { idleInput, type StepInput } from '../src/simulation/noyau/entrees';
import type { GameEvent } from '../src/simulation/noyau/evenements';
import type { Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { equipBag } from '../src/simulation/sac/actions';
import { act, contentWith, contextOf, newSim, wait } from './aides-l3';
import { visit } from './aides-visite';

export const AUBRUNE = 'aubrune';
/** Jours de jeu d'une année. */
export const YEAR = 56;

export function aubruneContent(): Content {
  return contentWith((files) => {
    const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
    settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
  });
}

export function placeOf(content: Content): NonNullable<Content['places'][string]> {
  const place = content.places[AUBRUNE];
  if (place === undefined) throw new Error(AUBRUNE);
  return place;
}

/** Aubrune après l'histoire: toutes les suites finies, sauf celles des fêtes (pas encore ouvertes). */
export function afterStory(content: Content, feasts: readonly string[]): Sim {
  const sim = newSim(content);
  wait(sim, 0.2);
  for (const line of Object.values(placeOf(content).quests)) {
    if (feasts.includes(line.id)) continue;
    const last = line.chapters.at(-1);
    sim.world.progress.quests[line.id] = {
      chapter: last?.id ?? '',
      step: last?.steps.at(-1)?.id ?? '',
      done: true,
      passed: line.chapters.flatMap((c) => c.steps.map((s) => s.id)),
    };
  }
  if (sim.world.common.story) sim.world.common.story.scene = null;
  const facts = ['acte1.fini', 'acte2.train', 'acte2.fini', 'acte3.train2', 'acte3.fini'];
  for (let n = 1; n <= 11; n++) facts.push(`verrou.v${String(n)}`);
  for (const key of [...facts, 'verrou.v2b', 'halte.pendule', 'soupe.fini', 'veillee.premiere'])
    remember(contextOf(sim), `aubrune.${key}`, true, 'duo');
  for (const p of [0, 1] as const) {
    expect(equipBag(contextOf(sim), p, 'besace')).toBe(true);
    sim.world.players[p].needs.hygiene = 100;
    sim.world.players[p].needs.sleep = 60;
  }
  return sim;
}

export function dayAt(sim: Sim, day: number, minute: number): void {
  sim.world.common.day = day;
  sim.world.minutes = 370;
  wait(sim, 0.5);
  sim.world.minutes = minute;
  wait(sim, 0.5);
}

export function both(sim: Sim, name: string): void {
  const at = placeOf(sim.content).map.points[name];
  if (at === undefined) throw new Error(`point ${name}`);
  for (const p of [0, 1] as const) {
    sim.world.players[p].body.x = at.x + (p === 0 ? -0.4 : 0.4);
    sim.world.players[p].body.y = at.y;
  }
}

/**
 * Parle à l'habitant et suit jusqu'au bout, avec cette option; `closeAt`: ferme la conversation
 * (touche Retour) dès la première réplique dont le nœud commence ainsi. Rend les nœuds affichés.
 */
export function talk(
  sim: Sim,
  player: PlayerIndex,
  villager: string,
  option?: string,
  closeAt?: string,
  /** Reçoit les événements nés pendant la conversation. */
  events: GameEvent[] = [],
): string[] {
  visit(sim, player, villager);
  expect(startTalk(contextOf(sim), player, villager), `parler à ${villager}`).toBe(true);
  const seen: string[] = [];
  for (let i = 0; i < 16; i++) {
    const state = sim.world.players[player].talk;
    if (state === null) break;
    seen.push(`${state.dialogue}#${state.node}`);
    if (closeAt !== undefined && state.node.startsWith(closeAt)) break;
    const options = talkView(sim.content, sim.world, player)?.options ?? [];
    if (options.length > 0) {
      const pick = options.find((o) => o.id === option) ?? options[0];
      events.push(...act(sim, player, { type: 'talk_choose', option: pick?.id ?? '' }));
    } else events.push(...act(sim, player, { type: 'talk_next' }));
  }
  if (sim.world.players[player].talk !== null)
    events.push(...act(sim, player, { type: 'talk_close' }));
  events.push(...wait(sim, 0.4));
  return seen;
}

function holding(...players: PlayerIndex[]): [StepInput, StepInput] {
  return [
    { ...idleInput(0), act: players.includes(0) },
    { ...idleInput(0), act: players.includes(1) },
  ];
}

/** Joue la scène en cours: qui tient d'abord, puis l'appui de l'autre; chacun lit ses répliques. */
export function playScene(sim: Sim, id: string): void {
  expect(sim.world.common.story?.scene?.id, `scène ${id}`).toBe(id);
  const def = placeOf(sim.content).scenes[id];
  for (let i = 0; i < 400 && sim.world.common.story?.scene?.id === id; i++) {
    const run = sim.world.common.story.scene;
    const beat = def?.beats[run.beat];
    if (beat?.do === 'await') {
      const holders: PlayerIndex[] = [];
      const pressers: PlayerIndex[] = [];
      let seconds = 0;
      for (const part of beat.parts) {
        const who: PlayerIndex = part.role === 'b' ? (run.roleA === 0 ? 1 : 0) : run.roleA;
        if (part.gesture?.type === 'press') pressers.push(who);
        else if (part.gesture?.type === 'hold') {
          holders.push(who);
          seconds = Math.max(seconds, part.gesture.seconds);
        }
      }
      wait(sim, 0.2);
      if (holders.length > 0) wait(sim, seconds + 0.3, holding(...holders));
      wait(sim, 0.15, holding(...holders, ...pressers));
      wait(sim, 0.15, holding(...holders));
    }
    for (const p of [0, 1] as const) act(sim, p, { type: 'scene_next' });
    wait(sim, 0.25);
  }
  expect(sim.world.common.story?.scene?.id ?? null, `fin de ${id}`).not.toBe(id);
  wait(sim, 0.4);
}
