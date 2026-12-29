/**
 * Fabrique, au chargement, le dialogue de chaque petite demande: l'habitant la dit, un choix remet
 * l'objet (récompense, lien et fait « honorée » dans le même échange, tout ou rien), un autre remet
 * à plus tard. La demande n'est donc qu'une fiche: le moteur de dialogues fait le reste.
 */
import type { DialogueDef, DialogueNode } from './schemas/dialogue';
import type { RequestDef, RequestSettingsDef } from './schemas/demande';
import type { Effect } from './schemas/regles';
import { REQUESTS, requestKey } from '../simulation/demandes/reglages';

/** Identifiant du dialogue fabriqué pour une demande. */
export function requestDialogueId(request: RequestDef): string {
  return `demande-${request.id}`;
}

/** Ce que remettre l'objet fait, dans l'ordre: reprendre, payer en argent et en objets, lier, retenir. */
export function handOverEffects(place: string, request: RequestDef): Effect[] {
  const effects: Effect[] = [{ type: 'take_item', item: request.item, count: request.count }];
  if (request.reward.money > 0) effects.push({ type: 'give_money', amount: request.reward.money });
  for (const gift of request.reward.items)
    effects.push({ type: 'give_item', item: gift.item, count: gift.count });
  effects.push(
    { type: 'change_bond', villager: request.villager, points: request.reward.bond },
    {
      type: 'remember',
      key: requestKey(place, REQUESTS.facts.state),
      value: REQUESTS.states.done,
      by: 'duo',
    },
    { type: 'bump', key: requestKey(place, REQUESTS.facts.done), by: 'duo' },
  );
  return effects;
}

export function requestDialogue(
  place: string,
  request: RequestDef,
  settings: RequestSettingsDef,
): DialogueDef {
  const nodes: Record<string, DialogueNode> = {};
  const lines = request.ask.map((text, i) => ({ id: `a${String(i + 1)}`, text }));
  lines.forEach((line, i) => {
    nodes[line.id] = {
      kind: 'line',
      speaker: request.villager,
      text: line.text,
      emote: i === 0 ? request.emote : null,
      next: lines[i + 1]?.id ?? 'choix',
    };
  });
  nodes.choix = {
    kind: 'choice',
    options: [
      {
        id: 'donner',
        text: settings.giveText,
        when: [{ type: 'item_in_bag', item: request.item, count: request.count }],
        effects: handOverEffects(place, request),
        next: 'merci',
        otherwise: 'second',
      },
      { id: 'plus-tard', text: settings.laterText, when: [], effects: [], next: 'tard' },
    ],
  };
  nodes.merci = {
    kind: 'line',
    speaker: request.villager,
    text: request.thanks,
    emote: 'joy',
    next: null,
  };
  // Sans l'objet, « je m'en occupe » n'a plus de sens si l'autre vient de la remettre.
  nodes.tard = {
    kind: 'branch',
    cases: [
      {
        when: [
          {
            type: 'remembered',
            key: requestKey(place, REQUESTS.facts.state),
            equals: REQUESTS.states.done,
          },
        ],
        next: 'second',
      },
    ],
    otherwise: null,
  };
  // « Ce que tu as en poche » ne se dit qu'à qui a l'objet sur lui.
  const given = request.given ?? settings.givenText;
  const keep = request.given === undefined ? settings.keepText : request.keep;
  const answer = (text: string): DialogueNode => ({
    kind: 'line',
    speaker: request.villager,
    text,
    emote: null,
    next: null,
  });
  nodes['deja-vide'] = answer(given);
  nodes.deja = answer(keep === undefined ? given : `${given} ${keep}`);
  nodes.second = {
    kind: 'branch',
    cases: [{ when: [{ type: 'item_in_bag', item: request.item, count: 1 }], next: 'deja' }],
    otherwise: 'deja-vide',
  };
  return {
    schema: 1,
    id: requestDialogueId(request),
    villager: request.villager,
    priority: settings.priority,
    when: [
      {
        type: 'remembered',
        key: requestKey(place, REQUESTS.facts.today),
        equals: request.id,
      },
      {
        type: 'remembered',
        key: requestKey(place, REQUESTS.facts.state),
        equals: REQUESTS.states.open,
      },
    ],
    once: null,
    start: lines[0]?.id ?? 'choix',
    nodes,
  };
}
