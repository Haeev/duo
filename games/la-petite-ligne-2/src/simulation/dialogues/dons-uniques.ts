/**
 * Dons et prises d'histoire faits une seule fois: le bloc d'effets écrit un fait, et le `when` du
 * dialogue exclut ce fait. Lu par la conversation (deux joueurs devant le même don) et par le
 * contrôle au chargement (`quetes/valider-dialogues.ts`).
 */
import type { DialogueDef } from '../../donnees/schemas/dialogue';
import type { Condition, Effect } from '../../donnees/schemas/regles';

/** Le bloc met un objet ou de l'argent dans une poche sans rien reprendre en échange. */
export function givesSomething(effects: readonly Effect[]): boolean {
  return (
    effects.some((e) => e.type === 'give_item' || e.type === 'give_money') &&
    !effects.some((e) => e.type === 'take_item' || e.type === 'take_money')
  );
}

/** Le bloc prend un objet ou de l'argent, et tout ce qu'il fait d'autre est de le retenir. */
export function takesForNothing(effects: readonly Effect[]): boolean {
  const kept: readonly Effect['type'][] = ['remember', 'bump', 'take_item', 'take_money'];
  return (
    effects.some((e) => e.type === 'take_item' || e.type === 'take_money') &&
    effects.every((e) => kept.includes(e.type))
  );
}

/** Les faits du duo que ce bloc écrit. */
export function duoFacts(effects: readonly Effect[]): Effect[] {
  return effects.filter((e) => (e.type === 'remember' || e.type === 'bump') && e.of === undefined);
}

/**
 * Le bloc retient pour un seul des deux ce qu'il ferme pour le duo (« une moitié chacun »): le
 * laisser jouer aux deux leur donnerait la même part, et l'autre part à personne.
 */
export function claimsForOne(effects: readonly Effect[]): boolean {
  return (
    duoFacts(effects).length > 0 &&
    effects.some((e) => (e.type === 'remember' || e.type === 'bump') && e.of === 'actor')
  );
}

/**
 * Cette condition devient fausse dès que l'effet a écrit son fait: `not remembered`, `not
 * days_since`, ou `days_since` au moins un jour après (la paie de chaque semaine).
 */
export function guardsAgainst(condition: Condition, effect: Effect): boolean {
  // « Le duo n'en a plus »: faux dès qu'on lui en redonne un.
  if (effect.type === 'give_item')
    return (
      condition.type === 'not' &&
      condition.condition.type === 'item_owned' &&
      condition.condition.of === 'duo' &&
      condition.condition.count <= effect.count &&
      condition.condition.items.includes(effect.item)
    );
  if (effect.type !== 'remember' && effect.type !== 'bump') return false;
  if (condition.type === 'days_since')
    return (
      condition.key === effect.key && condition.of === effect.of && (condition.atLeast ?? 0) >= 1
    );
  if (condition.type !== 'not') return false;
  const { condition: inner } = condition;
  if (inner.type !== 'remembered' && inner.type !== 'days_since') return false;
  if (inner.key !== effect.key || inner.of !== effect.of) return false;
  if (inner.type === 'days_since') return (inner.atLeast ?? 0) === 0;
  return (
    inner.equals === undefined || (effect.type === 'remember' && inner.equals === effect.value)
  );
}

/**
 * Ce qui peut fermer un don de ce dialogue: son `when`, et chaque condition d'embranchement telle
 * qu'elle est (elle mène au don) ou niée (elle en détourne). À filtrer par `guardsAgainst`.
 */
export function giftGuards(dialogue: DialogueDef): Condition[] {
  const turns = Object.values(dialogue.nodes).flatMap((node) =>
    node.kind === 'branch' ? node.cases.flatMap((c) => c.when) : [],
  );
  return [
    ...dialogue.when,
    ...turns,
    ...turns.map((condition): Condition => ({ type: 'not', condition })),
  ];
}

/** Le dialogue s'ouvre sur « ouvert », et l'effet écrit autre chose: il se referme derrière lui. */
export function closesOpening(condition: Condition, effect: Effect): boolean {
  return (
    effect.type === 'remember' &&
    condition.type === 'remembered' &&
    condition.key === effect.key &&
    condition.of === effect.of &&
    condition.equals !== undefined &&
    condition.equals !== effect.value
  );
}

/** Ce que ce dialogue exige et que ces effets rendent faux: vrai avant l'échange, plus après. */
export function guardsOf(dialogue: DialogueDef, effects: readonly Effect[]): Condition[] {
  return [
    ...giftGuards(dialogue).filter((c) => effects.some((e) => guardsAgainst(c, e))),
    ...dialogue.when.filter((c) => effects.some((e) => closesOpening(c, e))),
  ];
}
