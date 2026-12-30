/**
 * Sale, on écoute toujours; on ne donne ni ne reçoit (cahier 4.4, question 72 du client). Les
 * échanges écrits dans un dialogue se refusent dans `conversation.ts`; ici, ceux que conclut une
 * étape de quête: la remise d'objets (`deliver`), et ce que l'étape donne à qui vient d'écouter.
 * Pur: l'hôte s'en sert pour agir, l'invité et le carnet pour dire la même chose.
 */
import type { Content, PlaceContent } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { DialogueDef } from '../../donnees/schemas/dialogue';
import type { Condition } from '../../donnees/schemas/regles';
import type { QuestStepDef } from '../../donnees/schemas/quete';
import type { ReadonlyWorld } from '../../etat/monde';
import { evaluateStepAll } from '../quetes/conditions';
import { activeSteps } from '../quetes/moteur';
import { countAccepted } from '../regles/belle-qualite';
import { RULES } from '../regles/reglages';
import { storyExchange } from './conversation';

const EXCHANGES: ReadonlySet<string> = new Set(RULES.dialogue.exchangeEffects);

interface Look {
  readonly content: Content;
  readonly world: ReadonlyWorld;
}

export function isDirty(world: ReadonlyWorld, player: PlayerIndex): boolean {
  return RULES.dialogue.failHygiene.includes(world.players[player].tiers.hygiene);
}

/** L'étape donne quelque chose à qui vient d'écouter un habitant. */
export function givesAfterTalk(step: QuestStepDef): boolean {
  return (
    step.done.some((c) => c.type === 'talked') && step.onDone.some((e) => EXCHANGES.has(e.type))
  );
}

/**
 * L'étape se conclut par un échange avec un habitant: remise, don de l'étape, ou échange écrit dans
 * le dialogue qu'elle attend. C'est la seule que l'hygiène retient, et la seule où le carnet a à le dire.
 */
export function endsWithExchange(place: PlaceContent, step: QuestStepDef): boolean {
  if (givesAfterTalk(step)) return true;
  return step.done.some((c) => {
    if (c.type === 'deliver') return true;
    if (c.type !== 'talked') return false;
    const dialogue = place.dialogues.find((d) => d.id === c.dialogue);
    return (
      dialogue !== undefined &&
      Object.values(dialogue.nodes).some(
        (n) => n.kind === 'effects' && storyExchange(dialogue, n.effects),
      )
    );
  });
}

/** La remarque d'hygiène d'un habitant: un dialogue que seule la saleté ouvre. */
export function isWashRemark(dialogue: DialogueDef): boolean {
  const [only, ...others] = dialogue.when;
  return (
    others.length === 0 &&
    only?.type === 'not' &&
    only.condition.type === 'need_at_least' &&
    only.condition.need === 'hygiene'
  );
}

/** Ce dialogue répond à l'objet qu'on apporte: il s'ouvre ou bifurque dessus. */
function answersItem(dialogue: DialogueDef, item: string): boolean {
  const reads = (when: readonly Condition[]): boolean =>
    when.some((c) => c.type === 'item_in_bag' && c.item === item);
  return (
    reads(dialogue.when) ||
    Object.values(dialogue.nodes).some(
      (n) => n.kind === 'branch' && n.cases.some((c) => reads(c.when)),
    )
  );
}

/**
 * Ce que l'hygiène de ce joueur retient dans cette conversation: `start`, l'habitant allait répondre
 * à ce qu'on lui apporte (ou à l'odeur), et refuse d'entrée; `end`, on l'écoute d'abord, et c'est le
 * don ou la remise d'après qui attend; `null`, rien.
 */
export function heldByDirt(
  look: Look,
  player: PlayerIndex,
  dialogue: DialogueDef,
): 'start' | 'end' | null {
  const { world, content } = look;
  if (!isDirty(world, player)) return null;
  let held: 'start' | 'end' | null = null;
  for (const line of Object.values(content.places[world.common.place]?.quests ?? {})) {
    const state = world.progress.quests[line.id];
    if (state === undefined || state.done) continue;
    for (const step of activeSteps(line, state.passed ?? []))
      for (const c of step.done)
        if (c.type === 'talked' && c.dialogue === dialogue.id && givesAfterTalk(step))
          held ??= 'end';
        else if (
          c.type === 'deliver' &&
          c.villager === dialogue.villager &&
          countAccepted(content, world.players[player], c.item) >= c.count &&
          // Le reste de l'étape est réuni (la fête a commencé): lavé, la remise se ferait.
          evaluateStepAll(
            { world, content, actor: null },
            step.done.filter((other) => other.type !== 'deliver'),
          )
        )
          held =
            answersItem(dialogue, c.item) || isWashRemark(dialogue) ? 'start' : (held ?? 'end');
  }
  return held;
}
