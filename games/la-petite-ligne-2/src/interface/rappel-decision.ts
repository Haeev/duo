/**
 * Rappel durable d'une décision à deux (cahier 4.10): tant qu'elle est ouverte et que l'un au
 * moins a choisi, un bandeau discret du HUD et une ligne de l'onglet Quêtes nomment la décision,
 * le choix de l'autre et comment répondre; en désaccord, les deux choix. L'avis de 4 s
 * (`decision_changed`) ne fait qu'annoncer le changement. Lecture pure de l'état reçu: l'hôte et
 * l'invité affichent la même chose, chacun de son point de vue.
 */
import type { Content } from '../donnees/charger';
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { ReadonlyWorld } from '../etat/monde';
import { decisionReminders, type DecisionReminder } from '../simulation/quetes/lecture';
import { el, icon, setText, toggle } from './dom';
import { bannerAside, sceneTitleUp, skittlesUp } from './haut-de-lecran';
import { UI_TUNING } from './reglages';
import { fill, TEXTS } from './textes';
import { createSpokenZone } from './zone-dite';

const T = TEXTS.notices.decisionReminder;

export interface ReminderText {
  /** « Décision à deux : <titre de la suite> ». */
  readonly head: string;
  readonly body: string;
}

/** Les deux lignes du rappel, du point de vue de qui lit; `other`: le prénom de l'autre joueur. */
export function reminderText(reminder: DecisionReminder, other: string): ReminderText {
  const habitant = reminder.villager?.name ?? T.nobody;
  const head = fill(T.head, { titre: reminder.title });
  const values = { nom: other, habitant };
  if (reminder.state === 'split')
    return {
      head,
      body: fill(T.split, { ...values, mien: reminder.mine ?? '', sien: reminder.theirs ?? '' }),
    };
  return reminder.theirs !== null
    ? { head, body: fill(T.theirs, { ...values, choix: reminder.theirs }) }
    : { head, body: fill(T.mine, { ...values, choix: reminder.mine ?? '' }) };
}

/** Le rappel de chaque décision ouverte pour ce joueur, dans l'ordre des suites. */
export function decisionReminderTexts(
  world: ReadonlyWorld,
  content: Content,
  me: PlayerIndex,
): readonly (ReminderText & { readonly quest: string; readonly split: boolean })[] {
  const other = world.players[me === 0 ? 1 : 0].name;
  return decisionReminders(world, content, me).map((r) => ({
    ...reminderText(r, other),
    quest: r.quest,
    split: r.state === 'split',
  }));
}

/** Le titre de la suite d'une décision, comme en tête du rappel; inconnue: son identifiant. */
export function decisionTitle(content: Content, decision: string): string {
  for (const place of Object.values(content.places))
    for (const line of Object.values(place.quests))
      if (line.chapters.some((c) => c.steps.some((s) => s.decision?.id === decision)))
        return line.title;
  return decision;
}

export interface DecisionBanner {
  /** `hidden`: un menu couvre l'écran; `now`: horloge de l'interface (ms). */
  frame(world: ReadonlyWorld, me: PlayerIndex, hidden: boolean, now: number): void;
  dispose(): void;
}

/** Bandeau du HUD, en haut au centre: la première décision ouverte (rarement plus d'une). */
export function createDecisionBanner(root: HTMLElement, content: Content): DecisionBanner {
  const head = el('b', { class: 'decision-rappel__titre' });
  const body = el('span', { class: 'decision-rappel__texte' });
  const banner = el('div', { class: 'decision-rappel', 'aria-hidden': 'true' }, [
    icon('info'),
    el('div', {}, [head, body]),
  ]);
  banner.hidden = true;
  const said = createSpokenZone('rappel-dit');
  root.append(banner, said.node);
  let drawn = '';
  let readAt = -Infinity;
  let first: ReturnType<typeof decisionReminderTexts>[number] | undefined;
  let taken = false;
  return {
    frame(world, me, hidden, now) {
      // Relu quelques fois par seconde: les suites et leurs dialogues ne se parcourent pas à chaque image.
      if (now - readAt >= UI_TUNING.reminderReadMs || now < readAt) {
        readAt = now;
        first = decisionReminderTexts(world, content, me)[0];
        // Titre de scène ou partie de quilles: la place est prise, il revient ensuite.
        taken = sceneTitleUp(root) || skittlesUp(root);
        toggle(banner, 'decision-rappel--bord', bannerAside(root));
      }
      const shown = hidden || taken ? undefined : first;
      // Dit en paraissant; caché un moment, il ne se redit pas en revenant.
      if (shown !== undefined) said.say(`${shown.head}. ${shown.body}`);
      else if (first === undefined) said.say('');
      const signature = shown === undefined ? '' : `${shown.head}|${shown.body}`;
      if (signature === drawn) return;
      drawn = signature;
      banner.hidden = shown === undefined;
      if (shown === undefined) return;
      setText(head, shown.head);
      setText(body, shown.body);
      banner.classList.toggle('decision-rappel--desaccord', shown.split);
    },
    dispose() {
      banner.remove();
      said.node.remove();
    },
  };
}
