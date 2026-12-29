/**
 * Les plats qu'une étape attend par un dialogue: l'étape ouvre un fait (`onStart`), un dialogue qui
 * lit ce fait prend le plat; ou elle attend une réplique (`talked`) que l'on n'entend qu'avec le plat
 * en poche. Tout se lit dans les fiches: rien à déclarer, donc rien à oublier.
 */
import type { Content } from '../../donnees/charger';
import type { DialogueDef, DialogueNode } from '../../donnees/schemas/dialogue';
import type { QuestStepDef } from '../../donnees/schemas/quete';
import type { Condition } from '../../donnees/schemas/regles';

export interface MealAsk {
  readonly item: string;
  /** Le dialogue qui le demande. */
  readonly dialogue: DialogueDef;
}

const itemsIn = (when: readonly Condition[]): string[] =>
  when.flatMap((c) => (c.type === 'item_in_bag' ? [c.item] : []));

/** Les suites d'un nœud, et ce qu'il faut avoir en poche pour chacune. */
function exits(node: DialogueNode): { readonly to: string | null; readonly needs: string[] }[] {
  switch (node.kind) {
    case 'choice':
      return node.options.map((o) => ({ to: o.next, needs: itemsIn(o.when) }));
    case 'branch':
      return [
        ...node.cases.map((c) => ({ to: c.next, needs: itemsIn(c.when) })),
        { to: node.otherwise, needs: [] },
      ];
    case 'line':
    case 'effects':
      return [{ to: node.next, needs: [] }];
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
    for (const { to, needs } of exits(at)) if (to !== null && !needs.includes(item)) open.push(to);
  }
  return false;
}

function effectsOf(
  node: DialogueNode,
): readonly { readonly type: string; readonly item?: string }[] {
  if (node.kind === 'effects') return node.effects;
  return node.kind === 'choice' ? node.options.flatMap((o) => o.effects) : [];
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
    const items = new Set<string>();
    if (
      dialogue.when.some(
        (c) =>
          c.type === 'remembered' && opened.some((o) => o.key === c.key && o.value === c.equals),
      )
    )
      for (const e of nodes.flatMap(effectsOf))
        if (e.type === 'take_item' && food(e.item)) items.add(e.item);
    for (const c of step.done) {
      if (c.type !== 'talked' || c.dialogue !== dialogue.id || c.node === undefined) continue;
      const seen = [
        ...itemsIn(dialogue.when),
        ...nodes.flatMap((n) => exits(n).flatMap((x) => x.needs)),
      ];
      for (const item of seen)
        if (food(item) && !heardWithout(dialogue, c.node, item)) items.add(item);
    }
    for (const item of items) asks.push({ item, dialogue });
  }
  cache.set(step, asks);
  return asks;
}
