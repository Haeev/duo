/**
 * Les plats qu'une étape attend par un dialogue: l'étape ouvre un fait (`onStart`), un dialogue qui
 * lit ce fait prend le plat; ou elle attend une réplique (`talked`) que l'on n'entend qu'avec le plat
 * en poche. Tout se lit dans les fiches: rien à déclarer, donc rien à oublier.
 */
import type { Content } from '../../donnees/charger';
import type { DialogueDef, DialogueNode } from '../../donnees/schemas/dialogue';
import type { QuestStepDef } from '../../donnees/schemas/quete';
import type { Condition, Effect } from '../../donnees/schemas/regles';

export interface MealAsk {
  readonly item: string;
  /** Ce qui doit être vrai pour qu'on le prenne: le `when` du dialogue, puis celui de chaque branche. */
  readonly when: readonly Condition[];
}

const itemsIn = (when: readonly Condition[]): string[] =>
  when.flatMap((c) => (c.type === 'item_in_bag' ? [c.item] : []));

/** Les suites d'un nœud, et ce qu'il faut avoir en poche pour chacune. */
function exits(
  node: DialogueNode,
): { readonly to: string | null; readonly when: readonly Condition[] }[] {
  switch (node.kind) {
    case 'choice':
      return node.options.map((o) => ({ to: o.next, when: o.when }));
    case 'branch':
      return [
        ...node.cases.map((c) => ({ to: c.next, when: c.when })),
        { to: node.otherwise, when: [] },
      ];
    case 'line':
    case 'effects':
      return [{ to: node.next, when: [] }];
  }
}

/** Entend-on ce nœud sans avoir cet objet ? */
function heardWithout(dialogue: DialogueDef, node: string, item: string): boolean {
  if (itemsIn(dialogue.when).includes(item)) return false;
  const seen = new Set<string>();
  const open = [dialogue.start];
  for (let id = open.pop(); id !== undefined; id = open.pop()) {
    if (id === node) return true;
    const at = dialogue.nodes[id];
    if (seen.has(id) || at === undefined) continue;
    seen.add(id);
    for (const { to, when } of exits(at))
      if (to !== null && !itemsIn(when).includes(item)) open.push(to);
  }
  return false;
}

/** Chaque plat que ce dialogue prend, avec toutes les conditions du chemin qui y mène. */
function taken(dialogue: DialogueDef): MealAsk[] {
  const asks: MealAsk[] = [];
  const take = (effects: readonly Effect[], when: readonly Condition[]): void => {
    for (const e of effects) if (e.type === 'take_item') asks.push({ item: e.item, when });
  };
  const walk = (id: string | null, when: readonly Condition[], seen: readonly string[]): void => {
    const node = id === null ? undefined : dialogue.nodes[id];
    if (id === null || node === undefined || seen.includes(id)) return;
    if (node.kind === 'effects') take(node.effects, when);
    if (node.kind === 'choice') for (const o of node.options) take(o.effects, [...when, ...o.when]);
    for (const x of exits(node)) walk(x.to, [...when, ...x.when], [...seen, id]);
  };
  walk(dialogue.start, dialogue.when, []);
  return asks;
}

const cache = new WeakMap<QuestStepDef, readonly MealAsk[]>();

/** Les plats que cette étape attend par un dialogue de son lieu. */
export function mealsAsked(
  content: Content,
  place: string,
  step: QuestStepDef,
): readonly MealAsk[] {
  const known = cache.get(step);
  if (known !== undefined) return known;
  const opened = step.onStart.flatMap((e) => (e.type === 'remember' ? [e] : []));
  const food = (item: string | undefined): item is string =>
    item !== undefined && (content.items[item]?.food ?? null) !== null;
  const asks: MealAsk[] = [];
  for (const dialogue of content.places[place]?.dialogues ?? []) {
    const nodes = Object.values(dialogue.nodes);
    if (
      dialogue.when.some(
        (c) =>
          c.type === 'remembered' && opened.some((o) => o.key === c.key && o.value === c.equals),
      )
    )
      asks.push(...taken(dialogue).filter((ask) => food(ask.item)));
    for (const c of step.done) {
      if (c.type !== 'talked' || c.dialogue !== dialogue.id || c.node === undefined) continue;
      const seen = [
        ...itemsIn(dialogue.when),
        ...nodes.flatMap((n) => exits(n).flatMap((x) => itemsIn(x.when))),
      ];
      for (const item of new Set(seen))
        if (food(item) && !heardWithout(dialogue, c.node, item))
          asks.push({ item, when: dialogue.when });
    }
  }
  cache.set(step, asks);
  return asks;
}
