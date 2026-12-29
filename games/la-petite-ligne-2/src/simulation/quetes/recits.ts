/**
 * Ce que l'histoire a déjà raconté, à relire au carnet (cahier 4.10 et CA-32): les conversations
 * d'une suite, entendues par un seul des deux joueurs, et ses scènes. Aucun texte n'est retenu:
 * tout se déduit des étapes franchies, des faits « entendu » et des fiches, donc une partie d'avant
 * cette page s'y retrouve entière, chez l'hôte comme chez l'invité.
 *
 * Le chemin pris dans une conversation n'est pas retenu par le moteur. Un objet que l'étape a fait
 * remettre l'a été: on relit la remise. Là où tout dépend d'autres poches, on se tait, sauf si les faits
 * ne laissent qu'une suite possible. Une décision à deux et un
 * choix qui a laissé un fait se relisent tels qu'ils ont été tranchés; les autres questions au
 * choix (deux façons de répondre qui se rejoignent) se montrent toutes, chacune avec sa réponse.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { DialogueDef, DialogueNode } from '../../donnees/schemas/dialogue';
import type { Condition, Effect } from '../../donnees/schemas/regles';
import type { QuestStepDef, StepCondition } from '../../donnees/schemas/quete';
import type { SceneDef } from '../../donnees/schemas/scene';
import type { ReadonlyWorld } from '../../etat/monde';
import { agreeFor } from '../dialogues/accords';
import { exchanges, heardKey, onceKey } from '../dialogues/conversation';
import { claimsForOne, duoFacts, guardsAgainst } from '../dialogues/dons-uniques';
import { evaluateAll } from '../regles/conditions';
import { playerFactKey, recall } from '../regles/memoire';
import { beforeDecision, decisionTaken, previousDecision } from './decisions';
import { deliveredBy, deliveryKey, sceneSeenOn } from './faits';
import { storyReadKey } from './index';
import { findQuest } from './moteur';

/** Un récit de la suite: une conversation ou une scène, dans l'ordre des étapes franchies. */
export interface ToldStory {
  readonly kind: 'talk' | 'scene';
  /** Identifiant du dialogue ou de la scène. */
  readonly id: string;
  readonly place: string;
  readonly quest: string;
  /** Étape franchie à laquelle il tient. */
  readonly step: string;
  /** L'habitant de la conversation, ou le titre de la scène. */
  readonly title: string;
  /** Qui l'a entendu; les deux à faux: une partie d'avant ce suivi ne le dit pas. */
  readonly heard: readonly [boolean, boolean];
}

export type ToldLine =
  /** `speaker`: nom affiché; `player`: un joueur (lequel: `heard` du récit); `null`: le récit. */
  | {
      readonly kind: 'line';
      readonly speaker: { readonly name: string } | 'player' | null;
      readonly text: string;
    }
  /** Questions au choix, chacune avec ce qu'elle fait dire. */
  | {
      readonly kind: 'choice';
      readonly options: readonly { readonly text: string; readonly lines: readonly ToldLine[] }[];
    };

/** Faits qu'une étape écrit en s'ouvrant: ce que lisent ses dialogues et ses scènes. */
function opens(
  step: QuestStepDef,
  when: readonly { readonly type: string; readonly key?: unknown; readonly equals?: unknown }[],
): boolean {
  return step.onStart.some(
    (e) =>
      e.type === 'remember' &&
      when.some((c) => c.type === 'remembered' && c.key === e.key && c.equals === e.value),
  );
}

function offers(dialogue: DialogueDef, decision: string): boolean {
  return Object.values(dialogue.nodes).some(
    (n) =>
      n.kind === 'choice' &&
      n.options.some((o) => o.effects.some((e) => e.type === 'choose' && e.decision === decision)),
  );
}

/** Qui a entendu ce dialogue, d'après les faits du moteur de conversation. */
function heardBy(
  world: ReadonlyWorld,
  place: string,
  dialogue: DialogueDef,
): readonly [boolean, boolean] {
  const by = (player: PlayerIndex): boolean => {
    if (dialogue.once === null) return recall(world, heardKey(place, dialogue, player)) !== null;
    const fact = recall(world, onceKey(place, dialogue, player));
    // Resté à un échange (refusé, ou laissé là): il n'en a pas entendu la fin.
    const at = typeof fact?.v === 'string' ? dialogue.nodes[fact.v] : undefined;
    if (at?.kind === 'effects' || at?.kind === 'choice') return false;
    return fact !== null && (dialogue.once === 'player' || fact.by === player);
  };
  return [by(0), by(1)];
}

/**
 * Cette conversation change selon l'objet que l'étape attend: la même porte la demande et la remise.
 */
function turnsOnDelivery(step: QuestStepDef, dialogue: DialogueDef): boolean {
  const wanted = new Set(
    step.done.flatMap((c) =>
      c.type === 'deliver' && c.villager === dialogue.villager ? [c.item] : [],
    ),
  );
  return Object.values(dialogue.nodes).some(
    (n) =>
      n.kind === 'branch' &&
      n.cases.some((c) => c.when.some((w) => w.type === 'item_in_bag' && wanted.has(w.item))),
  );
}

/** Les deux ont remis ensemble les objets de cette étape: chacun y était. */
export function deliveredTogether(world: ReadonlyWorld, quest: string, step: string): boolean {
  return recall(world, deliveryKey(quest, step))?.by === 'duo';
}

/**
 * À qui le récit a été dit. Une conversation qui porte la demande et la remise, ouverte par les
 * deux: l'un n'a entendu que la demande, le récit est à celui qui a remis l'objet, ou aux deux
 * s'ils l'ont fait ensemble. Une partie d'avant ce souvenir ne le dit pas: on ne l'attribue alors à
 * personne. Une demande sans branche se dit pareil à chacun: qui l'a ouverte l'a entendue.
 */
function toldTo(
  world: ReadonlyWorld,
  place: string,
  quest: string,
  step: QuestStepDef,
  dialogue: DialogueDef,
): readonly [boolean, boolean] {
  const heard = heardBy(world, place, dialogue);
  if (!heard[0] || !heard[1] || !turnsOnDelivery(step, dialogue)) return heard;
  if (deliveredTogether(world, quest, step.id)) return [true, true];
  const by = deliveredBy(world, quest, step.id);
  return [by === 0, by === 1];
}

function stepTalks(
  world: ReadonlyWorld,
  place: PlaceContent,
  step: QuestStepDef,
): readonly DialogueDef[] {
  const awaited = new Set(step.done.flatMap((c) => (c.type === 'talked' ? [c.dialogue] : [])));
  const decision = step.decision?.id;
  return place.dialogues.filter((d) => {
    // L'étape l'attendait: il a été joué, même si aucun fait ne dit par qui.
    if (awaited.has(d.id)) return true;
    if (!opens(step, d.when) && (decision === undefined || !offers(d, decision))) return false;
    return heardBy(world, place.def.id, d).includes(true);
  });
}

function stepScenes(
  world: ReadonlyWorld,
  place: PlaceContent,
  step: QuestStepDef,
): readonly SceneDef[] {
  const named = new Set([
    ...step.done.flatMap((c) => (c.type === 'scene_seen' ? [c.scene] : [])),
    ...[...step.onStart, ...step.onDone].flatMap((e) => (e.type === 'play_scene' ? [e.scene] : [])),
  ]);
  return Object.values(place.scenes).filter(
    (s) =>
      (named.has(s.id) || opens(step, s.trigger?.when ?? [])) &&
      sceneSeenOn(world, place.def.id, s.id) !== null,
  );
}

/** Les récits d'une suite, dans l'ordre de ses étapes; seulement ceux des étapes franchies. */
export function toldStories(world: ReadonlyWorld, content: Content, quest: string): ToldStory[] {
  const passed = world.progress.quests[quest]?.passed ?? [];
  const found = findQuest(content, quest);
  const place = found === null ? undefined : content.places[found.place];
  if (found === null || place === undefined) return [];
  const out = new Map<string, ToldStory>();
  const add = (story: ToldStory): void => {
    const key = `${story.kind}:${story.id}`;
    if (!out.has(key)) out.set(key, story);
  };
  for (const step of found.line.chapters.flatMap((c) => c.steps)) {
    if (!passed.includes(step.id)) continue;
    const at = { place: found.place, quest, step: step.id };
    for (const d of stepTalks(world, place, step))
      add({
        ...at,
        kind: 'talk',
        id: d.id,
        title: place.villagers.find((v) => v.id === d.villager)?.name ?? d.villager,
        heard: toldTo(world, found.place, quest, step, d),
      });
    for (const s of stepScenes(world, place, step))
      add({ ...at, kind: 'scene', id: s.id, title: s.title, heard: [true, true] });
  }
  return [...out.values()];
}

/** Les conversations qui franchissent cette étape à elles seules; vide: elle se franchit autrement. */
export function concludingTalks(place: PlaceContent, step: QuestStepDef): readonly DialogueDef[] {
  const flat = (cs: readonly StepCondition[]): StepCondition[] =>
    cs.flatMap((c) => (c.type === 'all' || c.type === 'any' ? flat(c.conditions) : [c]));
  const out = new Set<DialogueDef>();
  for (const c of flat(step.done)) {
    const talks = place.dialogues.filter((d) =>
      c.type === 'talked'
        ? d.id === c.dialogue
        : (c.type === 'remembered' || c.type === 'fact_at_least') && writes(d, c.key),
    );
    if (talks.length === 0) return [];
    for (const d of talks) out.add(d);
  }
  return [...out];
}

/** Cette conversation écrit ce fait. */
function writes(dialogue: DialogueDef, key: string): boolean {
  const all = Object.values(dialogue.nodes).flatMap((n) =>
    n.kind === 'effects'
      ? n.effects
      : n.kind === 'choice'
        ? n.options.flatMap((o) => o.effects)
        : [],
  );
  return all.some((e) => (e.type === 'remember' || e.type === 'bump') && e.key === key);
}

/**
 * Le récit qui a conclu l'étape, parmi ceux-là: la conversation qui la franchit, sinon celle où
 * l'objet attendu est remis (elle l'exige en poche, ou elle change avec lui), sinon toute autre de
 * l'habitant qui le reçoit; à égalité, la dernière entendue.
 */
export function concludingStory(
  world: ReadonlyWorld,
  content: Content,
  step: QuestStepDef,
  stories: readonly ToldStory[],
): ToldStory | null {
  const rank = (story: ToldStory): number => {
    const place = content.places[story.place];
    const dialogue = place?.dialogues.find((d) => d.id === story.id);
    if (place === undefined || dialogue === undefined) return 0;
    if (concludingTalks(place, step).includes(dialogue)) return 3;
    const items = step.done.flatMap((c) =>
      c.type === 'deliver' && c.villager === dialogue.villager ? [c.item] : [],
    );
    if (items.length === 0) return 0;
    const carried = dialogue.when.some((c) => c.type === 'item_in_bag' && items.includes(c.item));
    return carried || turnsOnDelivery(step, dialogue) ? 2 : 1;
  };
  return stories.reduce<ToldStory | null>((best, s) => {
    if (best === null) return s;
    const by = rank(s) - rank(best) || heardLater(world, content, s, best);
    return by > 0 ? s : best;
  }, null);
}

/**
 * Le jour où ce récit est entré au carnet: le dernier de l'écoute et de l'étape franchie (les faits
 * qu'elle écrit alors), 0: aucun fait ne le dit.
 */
export function toldDay(world: ReadonlyWorld, content: Content, story: ToldStory): number {
  const step = findQuest(content, story.quest)
    ?.line.chapters.flatMap((c) => c.steps)
    .find((s) => s.id === story.step);
  const keys = (step?.onDone ?? []).flatMap((e) =>
    e.type === 'remember' && e.of === undefined ? [e.key] : [],
  );
  const days = [deliveryKey(story.quest, story.step), ...keys].map(
    (k) => recall(world, k)?.day ?? 0,
  );
  return Math.max(heardDay(world, content, story), ...days);
}

/** Les clés « entendu » de cette conversation, une par joueur. */
function heardKeys(content: Content, story: ToldStory): string[] {
  const dialogue = content.places[story.place]?.dialogues.find((d) => d.id === story.id);
  if (dialogue === undefined) return [];
  const key = dialogue.once === null ? heardKey : onceKey;
  return ([0, 1] as const).map((p) => key(story.place, dialogue, p));
}

/** Le jour où cette conversation a été entendue pour la dernière fois, 0: aucun fait ne le dit. */
function heardDay(world: ReadonlyWorld, content: Content, story: ToldStory): number {
  return Math.max(0, ...heardKeys(content, story).map((k) => recall(world, k)?.day ?? 0));
}

/**
 * Positif: `a` a été entendue après `b`. Un fait ne retient que son jour; le même jour, c'est l'ordre
 * d'entrée dans la mémoire qui départage (la copie de l'invité et la sauvegarde le gardent).
 */
function heardLater(world: ReadonlyWorld, content: Content, a: ToldStory, b: ToldStory): number {
  const days = heardDay(world, content, a) - heardDay(world, content, b);
  if (days !== 0) return days;
  const facts = Object.keys(world.progress.memory);
  const entered = (s: ToldStory): number =>
    Math.max(...heardKeys(content, s).map((k) => facts.indexOf(k)), -1);
  return entered(a) - entered(b);
}

/**
 * Ce joueur l'a relu au carnet: retenu dans la partie (`story_read`), donc d'une séance à l'autre.
 */
export function readBy(world: ReadonlyWorld, story: ToldStory, player: PlayerIndex): boolean {
  return recall(world, storyReadKey(story.place, story.id, player)) !== null;
}

/** Ce joueur ne l'a pas entendu, l'autre oui. */
export function missedBy(story: ToldStory, player: PlayerIndex): boolean {
  return !story.heard[player] && story.heard[player === 0 ? 1 : 0];
}

/** L'interface invite à le lire; `readHint: false`: il se raconte entre joueurs, le carnet le garde. */
export function invitesToRead(content: Content, story: ToldStory): boolean {
  const steps = findQuest(content, story.quest)?.line.chapters.flatMap((c) => c.steps);
  return steps?.find((s) => s.id === story.step)?.readHint !== false;
}

/** Le texte entier d'un récit, accordé pour le joueur qui lit. */
export function toldLines(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
  story: ToldStory,
): readonly ToldLine[] {
  const place = content.places[story.place];
  if (place === undefined) return [];
  const nameOf = (id: string): string => place.villagers.find((v) => v.id === id)?.name ?? id;
  if (story.kind === 'scene') {
    const scene = place.scenes[story.id];
    return (scene?.beats ?? []).flatMap((beat): ToldLine[] => {
      if (beat.do !== 'say') return [];
      const role = beat.who === 'a' || beat.who === 'b' ? beat.who : null;
      const name = role === null ? nameOf(beat.who) : (scene?.roles?.[role] ?? null);
      return [
        {
          kind: 'line',
          speaker: beat.who === 'narrator' || name === null ? null : { name },
          text: agreeFor(world, player, beat.text),
        },
      ];
    });
  }
  const dialogue = place.dialogues.find((d) => d.id === story.id);
  if (dialogue === undefined) return [];
  const step = findQuest(content, story.quest)
    ?.line.chapters.flatMap((c) => c.steps)
    .find((s) => s.id === story.step);
  const delivered = new Set(
    (step?.done ?? []).flatMap((c) => (c.type === 'deliver' ? [c.item] : [])),
  );
  return dialogueLines(world, content, player, dialogue, nameOf, {
    delivered,
    place: story.place,
    // Celui qui a parlé, pas celui qui lit; dite aux deux, chacun relit ce qu'il a entendu.
    actor: missedBy(story, player) ? (player === 0 ? 1 : 0) : player,
  });
}

/** Nœuds qui suivent celui-ci, tous les cas confondus. */
function nexts(node: DialogueNode): (string | null)[] {
  if (node.kind === 'choice') return node.options.map((o) => o.next);
  if (node.kind === 'branch') return [...node.cases.map((c) => c.next), node.otherwise];
  return [node.next];
}

/** Ce qu'on sait du moment où la conversation s'est dite, le présent ne le disant plus. */
interface ToldAt {
  /** Objets que l'étape a fait remettre: ils étaient dans les poches, ils n'y sont plus. */
  readonly delivered: ReadonlySet<string>;
  readonly actor: PlayerIndex;
  readonly place: string;
}

function dialogueLines(
  world: ReadonlyWorld,
  content: Content,
  player: PlayerIndex,
  dialogue: DialogueDef,
  nameOf: (id: string) => string,
  at: ToldAt,
): ToldLine[] {
  const { nodes } = dialogue;
  const say = (text: string): string => agreeFor(world, player, text);

  /** Faits que la conversation écrit (le panier du jour déjà pris, par exemple). */
  const written = new Set(
    Object.values(nodes)
      .flatMap((n) =>
        n.kind === 'effects'
          ? n.effects
          : n.kind === 'choice'
            ? n.options.flatMap((o) => o.effects)
            : [],
      )
      .flatMap((e) => (e.type === 'remember' || e.type === 'bump' ? [e.key] : [])),
  );

  /** Nœuds atteints depuis `from`, le plus proche d'abord. */
  function reached(from: string | null): readonly string[] {
    const seen = from === null ? [] : [from];
    for (const id of seen) {
      const node = nodes[id];
      if (node === undefined) continue;
      for (const next of nexts(node)) if (next !== null && !seen.includes(next)) seen.push(next);
    }
    return seen;
  }

  /** Le nœud de fin convenu des fiches: une branche qui n'y mène pas n'a pas conclu. */
  const concludes = (from: string | null): boolean => reached(from).includes('fin');

  /** La décision telle qu'elle a été prise, même rouverte depuis (une fête, l'an suivant). */
  const decided = (decision: string): string | null =>
    decisionTaken(world, decision) ?? previousDecision(world, decision);

  /**
   * La condition telle qu'elle était quand la conversation a conclu l'étape. Rien ne se lit dans
   * les poches du présent. Une décision se relit prise: qui l'a conclue avait déjà le choix de
   * l'autre, et l'an dernier n'existe pas pour celle qui attend d'être reprise.
   */
  function held(c: Condition): boolean {
    if (c.type === 'not') return !held(c.condition);
    if (c.type === 'all') return c.conditions.every(held);
    if (c.type === 'any') return c.conditions.some(held);
    if (c.type === 'item_in_bag') return at.delivered.has(c.item);
    // Un fait que cette conversation écrit elle-même n'était pas encore là quand elle s'est dite.
    if ('key' in c && written.has(c.key)) return false;
    if (c.type !== 'decision_is') return now(c);
    const option = decided(c.decision);
    if (c.state === 'split') return false;
    if (c.state === 'last') {
      if (decisionTaken(world, c.decision) !== null) return now(c);
      // Rouverte et pas encore reprise: l'an dernier d'alors est l'année d'avant.
      const before = beforeDecision(world, c.decision);
      return before !== null && (c.option === undefined || c.option === before);
    }
    if (option === null) return now(c);
    return c.option === undefined || c.option === option;
  }

  const now = (c: Condition): boolean => evaluateAll({ world, content, actor: at.actor }, [c]);
  const holds = (when: readonly Condition[]): boolean => when.every(held);

  /** L'option contredit ce que la partie a retenu (décision prise, fait écrit). */
  function contradicted(option: Extract<DialogueNode, { kind: 'choice' }>['options'][number]) {
    return option.effects.some((e) => {
      if (e.type === 'choose') {
        const taken = decided(e.decision);
        return taken !== null && taken !== e.option;
      }
      if (e.type !== 'remember' || e.of !== undefined) return false;
      const fact = recall(world, e.key);
      return fact !== null && fact.v !== e.value;
    });
  }

  /**
   * Cet échange se refait un autre jour (`days_since` au `when`) et n'offre aucun choix: ce joueur
   * l'a entendu avant que l'autre le refasse, il a donc eu le sien. Le fait n'en garde que le dernier.
   */
  function redoneSince(e: Effect): boolean {
    if (!('key' in e) || Object.values(nodes).some((n) => n.kind === 'choice')) return false;
    const daily = dialogue.when.some((c) => {
      const inner = c.type === 'not' ? c.condition : c;
      return inner.type === 'days_since' && inner.key === e.key && guardsAgainst(c, e);
    });
    const heard = recall(world, heardKey(at.place, dialogue, at.actor));
    const last = recall(world, e.key);
    return daily && heard !== null && last !== null && heard.day < last.day;
  }

  /**
   * Ces effets sont ceux de l'autre: ils retiennent pour qui parle un fait que lui seul a, ou l'échange du duo est signé de l'autre. Ce joueur a entendu la réponse au second.
   */
  function notHis(effects: readonly Effect[]): boolean {
    const other: PlayerIndex = at.actor === 0 ? 1 : 0;
    const his = (e: Effect, who: PlayerIndex): boolean =>
      'key' in e && recall(world, playerFactKey(e.key, who)) !== null;
    if (claimsForOne(effects))
      return effects.some(
        (e) =>
          (e.type === 'remember' || e.type === 'bump') &&
          e.of === 'actor' &&
          !his(e, at.actor) &&
          his(e, other),
      );
    const kept = exchanges(effects) ? duoFacts(effects) : [];
    return kept.some((e) => {
      const who = 'key' in e ? recall(world, e.key)?.who : undefined;
      return who !== undefined && who !== at.actor && !redoneSince(e);
    });
  }

  /**
   * Ce chemin mène, sans détour, à un fait que ce joueur aurait retenu pour lui et qu'il n'a pas: il
   * n'y est jamais passé (le panier de Margot, pour qui avait déjà les légumes).
   */
  function neverHis(from: string | null): boolean {
    const seen = new Set<string>();
    for (let id = from; id !== null && !seen.has(id);) {
      seen.add(id);
      const node = nodes[id];
      if (node?.kind !== 'line' && node?.kind !== 'effects') return false;
      if (node.kind === 'effects')
        for (const e of node.effects)
          if (
            (e.type === 'remember' || e.type === 'bump') &&
            e.of === 'actor' &&
            recall(world, playerFactKey(e.key, at.actor)) === null
          )
            return true;
      id = node.next;
    }
    return false;
  }

  /** Ce qu'il avait alors sur lui ne se sait plus, sauf ce que l'étape a fait remettre. */
  const unsureOf = (when: readonly Condition[]): boolean =>
    when.some(
      (w) => w.type === 'item_owned' || (w.type === 'item_in_bag' && !at.delivered.has(w.item)),
    );

  /** Les suites qu'il a pu prendre ici: ni un cas faux, ni un chemin où il n'est jamais passé. */
  function open(node: Extract<DialogueNode, { kind: 'branch' }>): (string | null)[] {
    const out: (string | null)[] = [];
    for (const c of node.cases) {
      if (unsureOf(c.when)) out.push(c.next);
      else if (holds(c.when)) return [...out, c.next].filter((n) => !neverHis(n));
    }
    return [...out, node.otherwise].filter((n) => !neverHis(n));
  }
  const skips = (id: string | null): boolean => {
    const node = id === null ? undefined : nodes[id];
    return node?.kind === 'effects' && node.already === undefined && notHis(node.effects);
  };

  function walk(from: string | null, until: string | null, seen: Set<string>): ToldLine[] {
    const out: ToldLine[] = [];
    let id = from;
    while (id !== null && id !== until && !seen.has(id)) {
      seen.add(id);
      const node: DialogueNode | undefined = nodes[id];
      if (node === undefined) break;
      // Une fin existe encore devant: on n'emprunte pas une branche qui l'aurait manquée.
      const onward = nexts(node).some(concludes);
      const leads = (next: string | null): boolean => !onward || concludes(next);
      switch (node.kind) {
        case 'line':
          out.push({
            kind: 'line',
            speaker: node.speaker === 'player' ? 'player' : { name: nameOf(node.speaker) },
            text: say(node.text),
          });
          id = node.next;
          break;
        case 'effects':
          if (!notHis(node.effects)) id = node.next;
          else if (node.already !== undefined) id = node.already;
          else return out;
          break;
        case 'branch': {
          const [only, ...others] = open(node);
          if (only !== undefined && others.length === 0 && nexts(node).some(neverHis)) {
            id = only;
            break;
          }
          // Plutôt se taire que lui prêter une réplique qu'il n'a peut-être pas entendue.
          const unsure = node.cases.findIndex((c) => unsureOf(c.when));
          const sure = node.cases.findIndex((c) => holds(c.when));
          if (!onward && unsure !== -1 && (sure === -1 || unsure <= sure)) return out;
          const usual = node.cases.find((c) => holds(c.when))?.next ?? node.otherwise;
          // Une moitié chacun: la part que ce joueur n'a pas retenue, c'est l'autre qui l'a eue.
          const real = skips(usual)
            ? (nexts(node).find((n) => n !== null && !skips(n)) ?? usual)
            : usual;
          id = leads(real) ? real : (nexts(node).find(leads) ?? real);
          break;
        }
        case 'choice': {
          const possible = node.options.filter((o) => leads(o.next));
          const kept = possible.filter((o) => !contradicted(o));
          const options = kept.length === 0 ? possible : kept;
          const [first] = options;
          if (first === undefined) return out;
          if (options.length === 1) {
            out.push({ kind: 'line', speaker: 'player', text: say(first.text) });
            if (!notHis(first.effects)) id = first.next;
            else if (first.otherwise !== undefined) id = first.otherwise;
            else return out;
            break;
          }
          // Les réponses se rejoignent: chacune jusqu'au premier nœud commun, puis la suite.
          const others = options.slice(1).map((o) => reached(o.next));
          const merge = reached(first.next).find((n) => others.every((o) => o.includes(n))) ?? null;
          out.push({
            kind: 'choice',
            options: options.map((o) => ({
              text: say(o.text),
              lines: notHis(o.effects)
                ? walk(o.otherwise ?? null, null, new Set(seen))
                : walk(o.next, merge, new Set(seen)),
            })),
          });
          if (options.some((o) => notHis(o.effects))) return out;
          id = merge;
          break;
        }
      }
    }
    return out;
  }

  return walk(dialogue.start, null, new Set());
}
