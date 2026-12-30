/**
 * Aides des tests des scènes d'Aubrune (lot A de l'audit du 28 décembre 2026): une partie neuve
 * posée à Aubrune, l'histoire écartée, et des joueurs qui jouent une scène comme de vraies mains
 * (aller au point, tenir, appuyer ensemble, lire).
 */
import { spotObject } from '../src/simulation/habitants/planning';
import type { Content } from '../src/donnees/charger';
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { SceneRun } from '../src/donnees/schemas/scene';
import { DATA_SCHEMA } from '../src/etat/monde';
import { restoreWorld, snapshotOf } from '../src/sauvegarde/sauvegarde';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import { idleInput } from '../src/simulation/noyau/entrees';
import { createSim, step, type Sim } from '../src/simulation/noyau/pas';
import { sceneKey } from '../src/simulation/quetes/faits';
import { remember } from '../src/simulation/regles/memoire';
import { MEMBERS, newSim } from './aides';
import { act, contentWith, contextOf, wait } from './aides-l3';

type Json = Record<string, unknown>;

export const AUBRUNE = 'aubrune';
export const PLAYERS = [0, 1] as const;

export function aubruneContent(edit?: (files: Record<string, Json>) => void): Content {
  return contentWith((files) => {
    const settings = files['commun/reglages.json'] as { start: Json };
    settings.start = { ...settings.start, place: AUBRUNE, minute: 600 };
    edit?.(files);
  });
}

/**
 * Aubrune dont il ne reste que les meubles à portée de la gare (45 m): même carte, mêmes habitants,
 * mêmes scènes. Un pas y coûte quatre fois moins: pour un long essai qui ne quitte pas la voie.
 * `point`: le milieu du cercle gardé, pour une scène jouée ailleurs qu'à la gare.
 */
export function stationOnly(content: Content, point = 'quai'): Content {
  const place = content.places[AUBRUNE];
  const middle = place?.map.points[point];
  if (place === undefined || middle === undefined) throw new Error(`${point} absent`);
  const objects = place.map.objects.filter((o) => Math.hypot(o.x - middle.x, o.y - middle.y) < 45);
  const map = { ...place.map, objects };
  return { ...content, places: { ...content.places, [AUBRUNE]: { ...place, map } } };
}

/**
 * Aubrune sans ses meubles traversables, hors les barrières (elles arrêtent quand le train sonne) et
 * ceux qu'un planning nomme: chaque obstacle reste, donc chacun marche par les mêmes chemins et
 * rejoint le même poste. Un pas y coûte deux fois moins.
 */
export function obstaclesOnly(content: Content): Content {
  const place = content.places[AUBRUNE];
  if (place === undefined) throw new Error('Aubrune absente');
  const posts = new Set(
    Object.values(place.villagers).flatMap((v) =>
      (v.life?.schedule ?? []).flatMap((entry) => spotObject(entry.at) ?? []),
    ),
  );
  const objects = place.map.objects.filter((o) => {
    const prop = content.props[o.type];
    const stops =
      (prop?.solid ?? false) || (prop?.bricks.some((b) => b.brick === 'barrier') ?? false);
    return stops || posts.has(o.id);
  });
  const map = { ...place.map, objects };
  return { ...content, places: { ...content.places, [AUBRUNE]: { ...place, map } } };
}

/**
 * Aubrune sans histoire en cours: toutes les suites tenues pour finies, tous les habitants arrivés.
 * Une scène ne part alors que si le test l'ouvre (`open`). `extra`: d'autres faits d'Aubrune; `without`: ceux à taire.
 */
export function quietAubrune(
  content: Content,
  minutes = 600,
  day = 2,
  extra: readonly string[] = [],
  without: readonly string[] = [],
): Sim {
  const sim = newSim(content);
  wait(sim, 0.1);
  quiet(sim, minutes, day, extra, without);
  return sim;
}

/**
 * Tient ces scènes pour déjà jouées aujourd'hui, même si l'une vient de partir: un essai qui a besoin
 * que l'heure passe n'est pas arrêté par elles (l'horloge attend la fin d'une scène, cahier 4.3).
 */
export function alreadyPlayed(sim: Sim, ...scenes: readonly string[]): void {
  for (const scene of scenes)
    remember(contextOf(sim), sceneKey(AUBRUNE, scene), sim.world.common.day, 'duo');
  const story = sim.world.common.story;
  if (story === undefined) return;
  if (story.scene !== null && scenes.includes(story.scene.id)) story.scene = null;
  story.queue = story.queue.filter((id) => !scenes.includes(id));
}

/** Écarte l'histoire d'une partie posée à Aubrune (voir `quietAubrune`). */
export function quiet(
  sim: Sim,
  minutes: number,
  day: number,
  extra: readonly string[] = [],
  without: readonly string[] = [],
): void {
  for (const line of Object.values(sim.content.places[AUBRUNE]?.quests ?? {})) {
    const last = line.chapters[line.chapters.length - 1];
    sim.world.progress.quests[line.id] = {
      chapter: last?.id ?? '',
      step: last?.steps[last.steps.length - 1]?.id ?? '',
      done: true,
      passed: line.chapters.flatMap((c) => c.steps.map((s) => s.id)),
    };
  }
  const story = sim.world.common.story;
  if (story !== undefined) {
    story.scene = null;
    story.queue = [];
  }
  const facts = ['acte1.fini', 'acte2.train', 'acte2.fini', 'acte3.train2', 'halte.pendule'];
  facts.push(...extra);
  for (let n = 1; n <= 11; n++) facts.push(`verrou.v${String(n)}`);
  for (const key of [...facts, 'verrou.v2b'].filter((k) => !without.includes(k)))
    remember(contextOf(sim), `aubrune.${key}`, true, 'duo');
  rest(sim);
  sim.world.common.day = day;
  sim.world.minutes = minutes;
  wait(sim, 0.5);
}

export function rest(sim: Sim): void {
  for (const p of PLAYERS)
    Object.assign(sim.world.players[p].needs, { hunger: 100, sleep: 100, hygiene: 100 });
}

export function pointOf(sim: Sim, name: string): { x: number; y: number } {
  const at = sim.content.places[AUBRUNE]?.map.points[name];
  if (at === undefined) throw new Error(`point ${name}`);
  return at;
}

export function moveTo(sim: Sim, player: PlayerIndex, name: string): void {
  const at = pointOf(sim, name);
  sim.world.players[player].body.x = at.x + (player === 0 ? -0.4 : 0.4);
  sim.world.players[player].body.y = at.y;
}

export function both(sim: Sim, name: string): void {
  for (const p of PLAYERS) moveTo(sim, p, name);
}

export function open(sim: Sim, key: string): void {
  remember(contextOf(sim), key, 'ouvert', 'duo');
}

export function sceneNow(sim: Sim): SceneRun | null {
  return sim.world.common.story?.scene ?? null;
}

export function seen(sim: Sim, scene: string): boolean {
  return sim.world.progress.memory[`scenes.${AUBRUNE}.${scene}`] !== undefined;
}

/** Un pas avec la touche d'action tenue par ces joueurs, et ces répliques lues. */
export function stepHeld(sim: Sim, held: readonly PlayerIndex[], read = false): void {
  const input = (p: PlayerIndex) => ({ ...idleInput(sim.world.tick), act: held.includes(p) });
  step(
    sim,
    [input(0), input(1)],
    read ? PLAYERS.map((player) => ({ player, intent: { type: 'scene_next' as const } })) : [],
  );
}

export function roleOf(run: SceneRun, role: 'a' | 'b' | 'any'): PlayerIndex {
  return role === 'b' ? (run.roleA === 0 ? 1 : 0) : run.roleA;
}

/** Choisit la bonne option de l'attente en cours, si elle en demande une (deux joueurs qui se parlent). */
export function chooseRight(sim: Sim): void {
  const run = sceneNow(sim);
  const beat =
    run === null ? undefined : sim.content.places[run.place]?.scenes[run.id]?.beats[run.beat];
  if (run === null || beat?.do !== 'await') return;
  for (const part of beat.parts)
    if (part.gesture?.type === 'choose')
      act(sim, roleOf(run, part.role), { type: 'scene_choose', option: part.gesture.answer });
}

/**
 * Joue la scène en cours jusqu'au bout, `lineSeconds` par réplique. `visit` est appelé à l'entrée
 * de chaque temps. Rend `true` si elle a été vue jusqu'à sa fin.
 */
export function playThrough(
  sim: Sim,
  id: string,
  options: {
    readonly lineSeconds?: number;
    readonly visit?: (run: SceneRun) => void;
    /** S'arrête à l'entrée de ce temps. */
    readonly until?: number;
  } = {},
): boolean {
  const def = sim.content.places[AUBRUNE]?.scenes[id];
  let beat = -1;
  let inBeat = 0;
  for (let i = 0; i < 600 / SIM_DT; i++) {
    const run = sceneNow(sim);
    if (run?.id !== id) return seen(sim, id);
    if (run.beat !== beat) {
      beat = run.beat;
      inBeat = 0;
      options.visit?.(run);
      if (options.until !== undefined && beat >= options.until) return false;
    }
    const now = def?.beats[run.beat];
    const held: PlayerIndex[] = [];
    if (now?.do === 'await') {
      const longest = Math.max(
        0,
        ...now.parts.map((p) => (p.gesture?.type === 'hold' ? p.gesture.seconds : 0)),
      );
      now.parts.forEach((part) => {
        const who = roleOf(run, part.role);
        if (inBeat === 0)
          for (const c of part.done) if (c.type === 'reach') moveTo(sim, who, c.point);
        const at = (inBeat * SIM_DT) % (longest + 1.5);
        if (part.gesture?.type === 'hold' && at > 0.2) held.push(who);
        if (part.gesture?.type === 'press' && at > longest + 0.4 && at < longest + 0.7)
          held.push(who);
      });
    }
    inBeat += 1;
    if (inBeat === 15) chooseRight(sim);
    if (sceneNow(sim)?.beat !== beat) continue;
    stepHeld(sim, held, inBeat * SIM_DT > (options.lineSeconds ?? 0.3));
  }
  throw new Error(`la scène ${id} ne finit pas (temps ${String(beat)})`);
}

/** Ferme et rouvre la partie: la sauvegarde passe par son fichier, comme chez les joueurs. */
export function reopen(sim: Sim): Sim {
  const saved = JSON.parse(JSON.stringify(snapshotOf(sim.world))) as { data: unknown };
  const result = restoreWorld(sim.content, { dataSchema: DATA_SCHEMA, data: saved.data }, MEMBERS);
  if (!result.ok) throw new Error(result.reason);
  return createSim(sim.content, result.world);
}

/** Au-delà (m), on ne voit plus celui qui parle dans le cadre de la caméra du jeu. */
export const IN_SIGHT = 12;

/** Distance (m) d'un habitant au joueur le plus proche. */
export function gapTo(sim: Sim, villager: string): number {
  const body = sim.world.places[AUBRUNE]?.villagers[villager]?.body;
  if (body === undefined) throw new Error(villager);
  return Math.min(
    ...sim.world.players.map((p) => Math.hypot(p.body.x - body.x, p.body.y - body.y)),
  );
}

/** Joue la scène et relève la distance de chaque habitant qui parle, au début et à la fin de sa réplique. */
export function speakersOf(
  sim: Sim,
  id: string,
  lineSeconds = 4,
  within: number = IN_SIGHT,
): string[] {
  const def = sim.content.places[AUBRUNE]?.scenes[id];
  const far: string[] = [];
  const check = (beat: number, when: string): void => {
    const line = def?.beats[beat];
    if (line?.do !== 'say' || ['narrator', 'a', 'b'].includes(line.who)) return;
    const gap = gapTo(sim, line.who);
    if (gap > within)
      far.push(`temps ${String(beat)}, ${line.who} à ${gap.toFixed(1)} m (${when})`);
  };
  let last = -1;
  const visit = (run: SceneRun): void => {
    if (last >= 0) check(last, 'fin');
    check(run.beat, 'début');
    last = run.beat;
  };
  if (!playThrough(sim, id, { lineSeconds, visit })) far.push(`${id}: pas vue jusqu'au bout`);
  return far;
}

/**
 * Fait le geste que la scène demande maintenant, s'il y en a un: ceux qui tiennent d'abord, puis
 * l'appui de l'autre. Les joueurs sont déjà à leur place. Pour les tests qui lisent une scène.
 */
export function doGestures(sim: Sim): void {
  const run = sceneNow(sim);
  const beat =
    run === null ? undefined : sim.content.places[run.place]?.scenes[run.id]?.beats[run.beat];
  if (run === null || beat?.do !== 'await') return;
  const holders: PlayerIndex[] = [];
  const pressers: PlayerIndex[] = [];
  let seconds = 0;
  chooseRight(sim);
  for (const part of beat.parts) {
    if (part.gesture?.type === 'press') pressers.push(roleOf(run, part.role));
    if (part.gesture?.type !== 'hold') continue;
    holders.push(roleOf(run, part.role));
    seconds = Math.max(seconds, part.gesture.seconds);
  }
  if (holders.length + pressers.length === 0) return;
  const steps = (s: number): number => Math.round(s / SIM_DT);
  for (let i = 0; i < steps(0.2); i++) stepHeld(sim, []);
  for (let i = 0; i < steps(seconds + 0.3); i++) stepHeld(sim, holders);
  for (let i = 0; i < steps(0.15); i++) stepHeld(sim, [...holders, ...pressers]);
}
