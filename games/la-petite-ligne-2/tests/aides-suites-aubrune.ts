/** Aubrune posée à une étape précise de l'histoire, pour les tests courts des suites de quêtes. */
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import { startTalk, talkView } from '../src/simulation/dialogues/conversation';
import type { Sim } from '../src/simulation/noyau/pas';
import { remember } from '../src/simulation/regles/memoire';
import { equipBag } from '../src/simulation/sac/actions';
import { newSim } from './aides';
import { act, contentWith, contextOf, wait } from './aides-l3';

export const AUBRUNE = 'aubrune';
export const ACT_1 = 'le-train-de-5h12';
export const ACT_2 = 'la-minute-d-ecart';
export const ACT_3 = 'ceux-qui-partent';

/** Le jeu, parti d'Aubrune à 10 h (sans le prologue). */
export function aubruneContent(): Content {
  return contentWith((files) => {
    const settings = files['commun/reglages.json'] as { start: Record<string, unknown> };
    settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
  });
}

/** Lit et ferme les scènes en cours. */
export function readScenes(sim: Sim, guard = 60): void {
  for (let i = 0; i < guard && sim.world.common.story?.scene; i++) {
    for (const p of [0, 1] as const) act(sim, p, { type: 'scene_next' });
    wait(sim, 1);
  }
}

/**
 * Une partie où ces suites en sont là: `true`, finie; une liste, ces étapes franchies. L'ouverture
 * des étapes en cours est écrite comme en jeu (« ouvert »), les autres suites ne s'ouvrent pas.
 */
export function aubruneAt(
  content: Content,
  quests: Readonly<Record<string, true | readonly string[]>>,
): Sim {
  const sim = newSim(content);
  wait(sim, 0.5);
  readScenes(sim);
  const place = content.places[AUBRUNE];
  for (const line of Object.values(place?.quests ?? {})) {
    const at = quests[line.id];
    const all = line.chapters.flatMap((c) => c.steps.map((s) => s.id));
    const first = line.chapters[0];
    const step = first?.steps[0];
    if (first === undefined || step === undefined) continue;
    const passed = at === undefined || at === true ? all : [...at];
    sim.world.progress.quests[line.id] = {
      chapter: first.id,
      step: step.id,
      done: at === undefined || at === true,
      passed,
    };
    const ctx = contextOf(sim);
    for (const s of line.chapters.flatMap((c) => c.steps))
      if (passed.includes(s.id))
        for (const e of s.onDone) if (e.type === 'remember') remember(ctx, e.key, e.value, 'duo');
  }
  for (const p of [0, 1] as const) {
    equipBag(contextOf(sim), p, 'besace');
    sim.world.players[p].needs.hygiene = 100;
    sim.world.players[p].needs.hunger = 100;
    sim.world.players[p].needs.sleep = 60;
  }
  if (sim.world.common.story) {
    sim.world.common.story.scene = null;
    sim.world.common.story.queue = [];
  }
  return sim;
}

export function openStep(sim: Sim, key: string): void {
  remember(contextOf(sim), key, 'ouvert', 'duo');
}

export function moveTo(sim: Sim, player: PlayerIndex, name: string): void {
  const at = sim.content.places[AUBRUNE]?.map.points[name];
  if (at === undefined) throw new Error(`point ${name}`);
  sim.world.players[player].body.x = at.x + (player === 0 ? -0.4 : 0.4);
  sim.world.players[player].body.y = at.y;
}

export function passed(sim: Sim, quest: string): readonly string[] {
  return sim.world.progress.quests[quest]?.passed ?? [];
}

/** Ouvre la conversation (l'habitant est supposé là) et rend le dialogue joué. */
export function open(sim: Sim, player: PlayerIndex, villager: string): string | null {
  startTalk(contextOf(sim), player, villager);
  return sim.world.players[player].talk?.dialogue ?? null;
}

/** Lit jusqu'au prochain choix ou à la fin. */
export function readOn(sim: Sim, player: PlayerIndex): void {
  for (let i = 0; i < 12; i++) {
    const view = talkView(sim.content, sim.world, player);
    if (view === null || view.options.length > 0) return;
    act(sim, player, { type: 'talk_next' });
  }
}

/** Toute la conversation: les nœuds affichés (`dialogue#nœud`), l'option donnée ou la première. */
export function talk(
  sim: Sim,
  player: PlayerIndex,
  villager: string,
  option?: string,
): readonly string[] {
  open(sim, player, villager);
  const seen: string[] = [];
  for (let i = 0; i < 16; i++) {
    const at = sim.world.players[player].talk;
    if (at === null) break;
    seen.push(`${at.dialogue}#${at.node}`);
    wait(sim, 0.25);
    const options = talkView(sim.content, sim.world, player)?.options ?? [];
    if (options.length === 0) act(sim, player, { type: 'talk_next' });
    else
      act(sim, player, {
        type: 'talk_choose',
        option: (options.find((o) => o.id === option) ?? options.at(-1))?.id ?? '',
      });
  }
  if (sim.world.players[player].talk !== null) act(sim, player, { type: 'talk_close' });
  wait(sim, 0.3);
  return seen;
}
