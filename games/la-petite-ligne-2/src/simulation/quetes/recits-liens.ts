/**
 * Quelles conversations une étape raconte, lu dans les seules fiches. Le carnet (`recits.ts`) les
 * relit; l'oubli (`regles/oubli.ts`) ne touche jamais à leurs faits « entendu ».
 */
import type { DialogueDef } from '../../donnees/schemas/dialogue';
import type { QuestStepDef } from '../../donnees/schemas/quete';

/** Faits qu'une étape écrit en s'ouvrant: ce que lisent ses dialogues et ses scènes. */
export function opens(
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

/** L'étape attend cette conversation (`talked`). */
export function awaits(step: QuestStepDef, dialogue: DialogueDef): boolean {
  return step.done.some((c) => c.type === 'talked' && c.dialogue === dialogue.id);
}

/** Entendue, cette conversation est un récit de l'étape: elle l'attend, l'ouvre ou la décide. */
export function tellsOf(step: QuestStepDef, dialogue: DialogueDef): boolean {
  const decision = step.decision?.id;
  return (
    awaits(step, dialogue) ||
    opens(step, dialogue.when) ||
    (decision !== undefined && offers(dialogue, decision))
  );
}
