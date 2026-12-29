/**
 * Contrôles croisés des dialogues et des étapes, au chargement (audit du 28 décembre: C01, C03, C12,
 * C46). Une conversation se ferme quand on veut et se lit à deux: aucun don ne doit se répéter ni se
 * perdre, aucune étape n'attendre une réplique devenue injouable, aucun habitant se taire sur une
 * suite parce qu'il en attend une autre.
 */
import type { PlaceContent } from '../../donnees/charger';
import type { DialogueDef } from '../../donnees/schemas/dialogue';
import type { QuestStepDef } from '../../donnees/schemas/quete';
import type { Condition, Effect } from '../../donnees/schemas/regles';
import {
  claimsForOne,
  giftGuards,
  givesSomething,
  guardsAgainst,
  takesForNothing,
} from '../dialogues/dons-uniques';
import { prerequisites } from './moteur';

/**
 * Exceptions: `<règle>:<dialogue>` (`>` et la réplique cachée pour `reponse-masquee`), et pourquoi.
 * Les défauts en attente d'un autre chantier (« lot ») se retirent dès que leur donnée est corrigée;
 * les autres sont voulues. Une exception qui ne sert plus fait échouer
 * `tests/valider-dialogues.test.ts`.
 */
export const DIALOGUE_EXCEPTIONS: Readonly<Record<string, string>> = {
  'don-repetable:controleur-chariot':
    'voulu: le seul repas du prologue, sans limite pour que l’étape « manger » ne se bloque jamais',
  'don-repetable:potager': 'lieu d’essai (essai-halte), hors du jeu',
};

type Report = (rule: string, dialogue: DialogueDef, text: string, hidden?: string) => void;

interface Block {
  readonly effects: readonly Effect[];
  readonly next: string | null;
}

interface StepRef {
  readonly quest: string;
  readonly step: QuestStepDef;
}

/** Les blocs d'effets d'un dialogue: options de choix et nœuds `effects`. */
function blocksOf(dialogue: DialogueDef): Block[] {
  const blocks: Block[] = [];
  for (const node of Object.values(dialogue.nodes)) {
    if (node.kind === 'choice') blocks.push(...node.options);
    if (node.kind === 'effects') blocks.push(node);
  }
  return blocks;
}

function nextOf(dialogue: DialogueDef, id: string): (string | null)[] {
  const node = dialogue.nodes[id];
  if (node === undefined) return [];
  switch (node.kind) {
    case 'line':
      return [node.next];
    case 'choice':
      return node.options.map((o) => o.next);
    case 'branch':
      return [...node.cases.map((c) => c.next), node.otherwise];
    case 'effects':
      return [node.next, node.otherwise ?? null];
  }
}

/** Faut-il lire une page (où l'on peut fermer) avant d'arriver à `target` en partant de `from` ? */
function pageBefore(dialogue: DialogueDef, from: string | null, target: string): boolean {
  const seen = new Set<string>();
  const queue = [{ id: from, page: false }];
  for (const { id, page } of queue) {
    if (id === null) continue;
    if (id === target) {
      if (page) return true;
      continue;
    }
    const key = `${id}:${String(page)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = dialogue.nodes[id]?.kind;
    const stops = kind === 'line' || kind === 'choice';
    for (const next of nextOf(dialogue, id)) queue.push({ id: next, page: page || stops });
  }
  return false;
}

/** Cette condition du `when` devient fausse par cet effet du même dialogue. */
function closedBy(condition: Condition, effect: Effect): boolean {
  if (guardsAgainst(condition, effect)) return true;
  if (effect.type === 'remember' && condition.type === 'remembered')
    return (
      condition.key === effect.key &&
      condition.of === effect.of &&
      condition.equals !== undefined &&
      condition.equals !== effect.value
    );
  return (
    effect.type === 'choose' &&
    condition.type === 'not' &&
    condition.condition.type === 'decision_is' &&
    condition.condition.decision === effect.decision
  );
}

/** Fait d'ouverture d'une étape (`remember` « ouvert » de `onStart`) vers son étape. */
function openingFacts(place: PlaceContent): Map<string, StepRef> {
  const facts = new Map<string, StepRef>();
  for (const line of Object.values(place.quests))
    for (const chapter of line.chapters)
      for (const step of chapter.steps)
        for (const e of step.onStart)
          if (e.type === 'remember' && e.of === undefined)
            facts.set(`${e.key}=${String(e.value)}`, { quest: line.id, step });
  return facts;
}

/** Les étapes dont l'ouverture est exigée par ce `when`. */
function openedBy(when: readonly Condition[], facts: ReadonlyMap<string, StepRef>): StepRef[] {
  const refs: StepRef[] = [];
  for (const c of when) {
    if (c.type !== 'remembered' || c.equals === undefined) continue;
    const ref = facts.get(`${c.key}=${String(c.equals)}`);
    if (ref !== undefined) refs.push(ref);
  }
  return refs;
}

function checkGifts(dialogue: DialogueDef, opened: readonly StepRef[], report: Report): void {
  if (dialogue.once === 'duo') return;
  // Joué une fois par joueur, seul un don fait aux deux (`to: "duo"`) peut partir deux fois.
  const gifts = blocksOf(dialogue).filter(
    (b) =>
      givesSomething(b.effects) &&
      (dialogue.once === null || b.effects.some((e) => e.type === 'give_item' && e.to === 'duo')),
  );
  if (gifts.length === 0) return;
  // Le fait écrit avec le don ferme le dialogue (`when`), ou l'aiguille ailleurs (`branch`).
  const guards = giftGuards(dialogue);
  const kept = gifts.every((b) => guards.some((c) => b.effects.some((e) => guardsAgainst(c, e))));
  if (!kept)
    report(
      'don-repetable',
      dialogue,
      'donne sans rien reprendre et se rejoue: écris un fait avec le don et exclus-le du `when`',
    );
  const delivered = opened.find((ref) =>
    ref.step.done.some((c) => c.type === 'deliver' && c.villager === dialogue.villager),
  );
  if (dialogue.once === null && delivered !== undefined)
    report(
      'don-perdu',
      dialogue,
      `donne pendant que l'étape ${delivered.step.id} se franchit d'elle-même: mets le don dans son \`onDone\``,
    );
}

/**
 * Ce qui est pris sans retour, ou réservé à un seul des deux, est fermé à l'autre par une garde. Une
 * option choisie (« Je te rends ta pomme ») est un geste voulu: elle n'en a besoin que si elle
 * retient un fait du duo.
 */
function checkTakings(dialogue: DialogueDef, report: Report): void {
  if (dialogue.once === 'duo') return;
  const guards = giftGuards(dialogue);
  const open = blocksOf(dialogue).filter(
    (b) => !guards.some((c) => b.effects.some((e) => guardsAgainst(c, e))),
  );
  const chosen = new Set(
    Object.values(dialogue.nodes).flatMap((n): Block[] => (n.kind === 'choice' ? n.options : [])),
  );
  const binding = (b: Block): boolean =>
    !chosen.has(b) || b.effects.some((e) => e.type === 'remember' && e.of === undefined);
  if (open.some((b) => takesForNothing(b.effects) && binding(b)))
    report(
      'prise-repetable',
      dialogue,
      'prend un objet à chacun des deux joueurs s’ils lisent ensemble: écris un fait avec la prise et exclus-le du `when`',
    );
  if (open.some((b) => claimsForOne(b.effects)))
    report(
      'part-repetable',
      dialogue,
      'donne la même part aux deux joueurs s’ils lisent ensemble: exclus du `when` le fait du duo écrit avec elle',
    );
}

/** Une étape attend un nœud que le dialogue, une fois son choix fait, ne peut plus rejouer. */
function checkAwaitedNode(dialogue: DialogueDef, ref: StepRef, node: string, report: Report): void {
  if (dialogue.once !== null) return;
  const lost = blocksOf(dialogue).some(
    (b) =>
      dialogue.when.some((c) => b.effects.some((e) => closedBy(c, e))) &&
      pageBefore(dialogue, b.next, node),
  );
  if (lost)
    report(
      'fin-injouable',
      dialogue,
      `fermé après son choix, il ne se rejoue plus, et l'étape ${ref.step.id} attend son nœud « ${node} »`,
    );
}

/**
 * Étapes forcément franchies quand chaque étape s'ouvre (`<suite>/<étape>`): celles d'avant dans sa
 * suite, et celles que l'ouverture de la suite exige (`quest_step`), de proche en proche.
 */
function stepsBefore(place: PlaceContent): Map<string, ReadonlySet<string>> {
  const before = new Map<string, Set<string>>();
  const id = (quest: string, step: string): string => `${quest}/${step}`;
  for (let changed = true; changed;) {
    changed = false;
    const add = (to: string, passed: Iterable<string>): void => {
      const set = before.get(to) ?? new Set<string>();
      before.set(to, set);
      for (const step of passed) {
        if (set.has(step)) continue;
        set.add(step);
        changed = true;
      }
    };
    const withBefore = (step: string): string[] => [step, ...(before.get(step) ?? [])];
    for (const line of Object.values(place.quests)) {
      const earlier: string[] = [];
      for (const c of line.requires) {
        if (c.type !== 'quest_step') continue;
        const steps = place.quests[c.quest]?.chapters.flatMap((ch) => ch.steps) ?? [];
        for (const step of steps)
          if (c.step === undefined || c.step === step.id)
            earlier.push(...withBefore(id(c.quest, step.id)));
      }
      for (const chapter of line.chapters) {
        chapter.steps.forEach((step, i) => {
          const needs = prerequisites(chapter, i).map((s) => id(line.id, s));
          add(id(line.id, step.id), [...earlier, ...needs.flatMap(withBefore)]);
        });
        earlier.push(...chapter.steps.map((s) => id(line.id, s.id)));
      }
    }
  }
  return before;
}

/** Une réplique d'attente (objet à remettre) ne passe pas devant une étape d'une autre suite. */
function checkMasking(
  place: PlaceContent,
  facts: ReadonlyMap<string, StepRef>,
  awaited: readonly { readonly dialogue: DialogueDef; readonly ref: StepRef }[],
  report: Report,
): void {
  const before = stepsBefore(place);
  const follows = (a: StepRef, b: StepRef): boolean =>
    before.get(`${a.quest}/${a.step.id}`)?.has(`${b.quest}/${b.step.id}`) === true;
  place.dialogues.forEach((dialogue, order) => {
    if (dialogue.once !== null) return;
    const opened = openedBy(dialogue.when, facts);
    // Un fait écrit dure: seul ce qui se consomme ou redevient faux (un objet en poche, une heure, un
    // `not`) empêche la réplique de se répéter tant que l'étape reste ouverte.
    if (opened.length === 0 || dialogue.when.some((c) => c.type !== 'remembered')) return;
    const waiting = opened.filter(
      (ref) =>
        ref.step.done.some((c) => c.type === 'deliver') &&
        !ref.step.done.some((c) => c.type === 'talked' && c.dialogue === dialogue.id),
    );
    if (waiting.length === 0) return;
    for (const { dialogue: hidden, ref } of awaited) {
      if (hidden.villager !== dialogue.villager || hidden.id === dialogue.id) continue;
      // Dans la même suite l'auteur a choisi l'ordre; l'une après l'autre, elles ne se croisent pas.
      const met = waiting.find(
        (w) => w.quest !== ref.quest && !follows(ref, w) && !follows(w, ref),
      );
      if (met === undefined) continue;
      const first =
        dialogue.priority > hidden.priority ||
        (dialogue.priority === hidden.priority && order < place.dialogues.indexOf(hidden));
      if (first)
        report(
          'reponse-masquee',
          dialogue,
          `se répète tant que l'étape ${met.step.id} dure et cache « ${hidden.id} », attendu par ${ref.quest}/${ref.step.id}`,
          hidden.id,
        );
    }
  });
}

/** Les problèmes d'un lieu, hors exceptions; `used` reçoit les exceptions qui ont servi. */
export function checkDialogues(
  place: PlaceContent,
  problems: string[],
  used = new Set<string>(),
): void {
  const report: Report = (rule, dialogue, text, hidden) => {
    const key = `${rule}:${dialogue.id}${hidden === undefined ? '' : `>${hidden}`}`;
    if (Object.hasOwn(DIALOGUE_EXCEPTIONS, key)) used.add(key);
    else problems.push(`lieu ${place.def.id}, dialogue ${dialogue.id} (${rule}): ${text}`);
  };
  const facts = openingFacts(place);
  for (const dialogue of place.dialogues) {
    checkGifts(dialogue, openedBy(dialogue.when, facts), report);
    checkTakings(dialogue, report);
  }
  const awaited: { dialogue: DialogueDef; ref: StepRef }[] = [];
  for (const line of Object.values(place.quests))
    for (const chapter of line.chapters)
      for (const step of chapter.steps)
        for (const c of step.done) {
          if (c.type !== 'talked') continue;
          const dialogue = place.dialogues.find((d) => d.id === c.dialogue);
          if (dialogue === undefined) continue;
          const ref = { quest: line.id, step };
          awaited.push({ dialogue, ref });
          if (c.node !== undefined) checkAwaitedNode(dialogue, ref, c.node, report);
        }
  checkMasking(place, facts, awaited, report);
}
