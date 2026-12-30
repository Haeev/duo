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
import { el, icon, setText, show, toggle } from './dom';
import { isSeen } from './avis-visible';
import { bannerAside, noticeUp, screenTaken, talkUp } from './haut-de-lecran';
import { readingExtraMs, UI_TUNING } from './reglages';
import { noticeTime } from './temps-avis';
import { fill, TEXTS } from './textes';
import { createSpokenZone } from './zone-dite';

const T = TEXTS.notices.decisionReminder;

export interface ReminderText {
  /** « Décision à deux : <titre de la suite> ». */
  readonly head: string;
  readonly body: string;
  /** Replié: le titre de la suite, qui a dit quoi, et à qui de jouer. */
  readonly short: { readonly title: string; readonly said: string; readonly turn: string };
}

/** Les deux lignes du rappel, du point de vue de qui lit; `other`: le prénom de l'autre joueur. */
export function reminderText(reminder: DecisionReminder, other: string): ReminderText {
  const habitant = reminder.villager?.name ?? T.nobody;
  const head = fill(T.head, { titre: reminder.title });
  const values = { nom: other, habitant };
  const short = (key: 'theirs' | 'mine' | 'split', choix = ''): ReminderText['short'] => ({
    title: fill(T.short.title, { titre: reminder.title }),
    said: fill(T.short[key].said, { ...values, choix }),
    turn: fill(T.short[key].turn, values),
  });
  if (reminder.state === 'split')
    return {
      head,
      short: short('split'),
      body: fill(T.split, { ...values, mien: reminder.mine ?? '', sien: reminder.theirs ?? '' }),
    };
  return reminder.theirs !== null
    ? {
        head,
        short: short('theirs', reminder.theirs),
        body: fill(T.theirs, { ...values, choix: reminder.theirs }),
      }
    : {
        head,
        short: short('mine', reminder.mine ?? ''),
        body: fill(T.mine, { ...values, choix: reminder.mine ?? '' }),
      };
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

/** Le rappel dit (ou va dire) cette décision: la première ouverte où l'un au moins a choisi. */
export function decisionPending(
  world: ReadonlyWorld,
  content: Content,
  me: PlayerIndex,
  decision: string,
): boolean {
  return decisionReminders(world, content, me)[0]?.decision === decision;
}

/**
 * Bandeau du HUD, en haut au centre: la première décision ouverte (rarement plus d'une). Il paraît
 * une fois l'avis lu, entier le temps de se lire, puis se replie sur une ligne; tout changement le
 * rouvre. Le coup d'œil le déplie. Il attend tant que l'écran est pris, et ne se dit que
 * s'il se voit.
 */
export function createDecisionBanner(root: HTMLElement, content: Content): DecisionBanner {
  const head = el('b', { class: 'decision-rappel__titre' });
  const body = el('span', { class: 'decision-rappel__texte' });
  const title = el('b', { class: 'decision-rappel__suite' });
  const choice = el('span', { class: 'decision-rappel__dit' });
  const turn = el('span', { class: 'decision-rappel__tour' });
  const banner = el('div', { class: 'decision-rappel', 'aria-hidden': 'true' }, [
    icon('info'),
    el('div', { class: 'decision-rappel__entier' }, [head, body]),
    el('div', { class: 'decision-rappel__court' }, [title, choice, turn]),
  ]);
  banner.hidden = true;
  const said = createSpokenZone('rappel-dit');
  root.append(banner, said.node);
  noticeTime.banner = false;
  let readAt = -Infinity;
  let lastNow: number | null = null;
  let first: ReturnType<typeof decisionReminderTexts>[number] | undefined;
  let taken = false;
  let seen = false;
  let drawn = '';
  /** Nouveau texte: il laisse d'abord lire l'avis. */
  let queued = false;
  /** La décision que le bandeau montre déjà: changée, elle reste, repliée, jusqu'à la fin des avis. */
  let known: string | null = null;
  /** Temps de lecture restant (ms), compté quand il se voit; 0: replié. */
  let left = 0;

  function draw(next: typeof first): void {
    drawn = next === undefined ? '' : `${next.head}|${next.body}`;
    said.say('');
    if (next?.quest !== known) known = null;
    if (next === undefined) return;
    setText(head, next.head);
    setText(body, next.body);
    setText(title, next.short.title);
    setText(choice, next.short.said);
    show(choice, next.short.said !== '');
    setText(turn, next.short.turn);
    toggle(banner, 'decision-rappel--desaccord', next.split);
    queued = true;
    left = UI_TUNING.noticeMs + readingExtraMs(next.head.length + next.body.length);
  }

  return {
    frame(world, me, hidden, now) {
      const elapsed = Math.max(0, now - (lastNow ?? now));
      lastNow = now;
      // Relu quelques fois par seconde: les suites et leurs dialogues ne se parcourent pas à chaque image.
      const look = now - readAt >= UI_TUNING.reminderReadMs || now < readAt;
      if (look) {
        readAt = now;
        first = decisionReminderTexts(world, content, me)[0];
        taken = screenTaken(root);
        const aside = bannerAside(root);
        toggle(banner, 'decision-rappel--bord', aside);
        toggle(root, 'lpl-ui--etroit', aside);
        const signature = first === undefined ? '' : `${first.head}|${first.body}`;
        if (signature !== drawn) draw(first);
        if (queued && !noticeUp(root)) queued = false;
      }
      const shown = first !== undefined && !hidden && !taken && (!queued || known !== null);
      show(banner, shown);
      if (shown && look) seen = isSeen(banner, root);
      if (shown) known = first?.quest ?? null;
      // Pendant une conversation, on écoute l'habitant: le rappel se dit ensuite.
      if (shown && seen && first !== undefined && !queued && !talkUp(root)) {
        said.say(`${first.head}. ${first.body}`);
        if (!noticeUp(root)) left = Math.max(0, left - elapsed);
      }
      toggle(
        banner,
        'decision-rappel--repli',
        first !== undefined && (left === 0 || queued) && !noticeTime.glancing,
      );
      noticeTime.banner = first !== undefined && (queued || (shown && left > 0));
    },
    dispose() {
      noticeTime.banner = false;
      banner.remove();
      said.node.remove();
    },
  };
}
