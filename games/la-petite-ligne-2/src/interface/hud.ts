/**
 * HUD en jeu (interface.md, section 3): horloge et bourse en permanence; médaillons des besoins,
 * jauge d'endurance, barre d'outils, bulle d'action, avis et coup d'œil seulement quand ils servent.
 */
import type { Content } from '../donnees/charger';
import type { PlayerIndex } from '../donnees/schemas/communs';
import type { ReadonlyWorld } from '../etat/monde';
import { openRequest } from '../simulation/demandes/lecture';
import { lookRevealed } from '../simulation/regles/apparence';
import { postureOf } from '../simulation/briques/postures';
import { isSeen } from './avis-visible';
import { headBox, overVillager, stepOffHeads, type Box, type Side } from './bulle-action';
import { el, icon, setAttr, setText, show, toggle } from './dom';
import { createStaminaGauge } from './endurance';
import {
  clockModel,
  seasonDate,
  formatClock,
  GlanceTimer,
  NeedsWatcher,
  otherDirection,
  requestBubbleBottom,
  slotModel,
  ToolbarFold,
  toolbarSignature,
  type PromptModel,
} from './modeles';
import { itemThumb } from './pictos';
import { readingExtraMs, refusalTime, UI_TUNING } from './reglages';
import { gameMenuUp, sceneTitleUp } from './haut-de-lecran';
import { decisionPending } from './rappel-decision';
import { sideWord } from './cote';
import { noticeTime } from './temps-avis';
import { createSpokenZone } from './zone-dite';
import { fill, TEXTS } from './textes';

/** Sujet d'un avis de décision à deux (`queueNotice`, `index.ts`), suivi de son identifiant. */
const DECISION_KEY = 'decision:';

const NEED_ICONS = { hunger: 'bol', sleep: 'lune', hygiene: 'goutte' } as const;
/** Picto du temps qu'il fait, à côté du jour (par beau temps: soleil le jour, lune la nuit). */
const WEATHER_ICONS = {
  clear: 'soleil',
  overcast: 'nuage',
  rain: 'pluie',
  mist: 'brume',
  snow: 'neige',
  storm: 'orage',
} as const;

/** Projection d'un point du monde (m) vers l'écran (px CSS), `null` hors champ. */
/** Hauteurs (m) où s'accrochent la bulle d'action et le jeton de l'autre joueur. */
const PROMPT_HEIGHT = 1.1;
const TOKEN_HEIGHT = 2.2;
/** Hauteur (m) du jeton posé au-dessus d'une silhouette (apparence pas encore révélée). */
const SHADOW_TOKEN_HEIGHT = 2.05;

export type ProjectToScreen = (
  x: number,
  y: number,
  height?: number,
) => { x: number; y: number } | null;

export interface HudFrame {
  readonly now: number;
  readonly world: ReadonlyWorld;
  readonly local: PlayerIndex;
  readonly prompt: PromptModel | null;
  /** Un menu couvre l'écran: pas de bulle, la barre reste montrée. */
  readonly menu: boolean;
  readonly yaw: number;
  /** Réglage « besoins toujours visibles » (carnet, onglet Réglages). */
  readonly needsAlways?: boolean;
  /** Réglage « barre d'outils toujours visible »: elle ne se replie plus (CA-17). */
  readonly toolbarAlways?: boolean;
  /** Repère de l'étape suivie (`glanceTarget`), montré par le coup d'œil; absent: rien. */
  /** L'autre est à bord, entre deux quartiers: l'arrêt et l'heure où il descendra; sinon `null`. */
  readonly otherAway?: { readonly x: number; readonly y: number; readonly at: number } | null;
  readonly questTarget?: { readonly x: number; readonly y: number; readonly label: string } | null;
}

/** Une valeur, ou de quoi la calculer le moment venu. */
export type Later<T extends string | number> = T | (() => T);

function valueOf<T extends string | number>(later: Later<T>): T {
  return typeof later === 'function' ? later() : later;
}

interface QueuedNotice {
  readonly iconId: string;
  readonly text: Later<string>;
  readonly extraMs: Later<number>;
  /** Sujet: un avis plus récent sur le même prend sa place. */
  readonly key?: string;
  /** Dons réunis dans cet avis, par objet, le dernier reçu en fin de liste. */
  readonly gifts?: Map<string, number>;
  /** Sa durée (ms) et le temps qu'il lui reste, `null`: pas encore paru. */
  totalMs: number;
  left: number | null;
  /** Le texte paru, pour qu'un autre, à son retour, ait sa pleine durée. */
  drawn?: string;
}

export interface Hud {
  frame(f: HudFrame): void;
  glance(now: number): void;
  refusal(now: number, text: string): void;
  /** L'appui s'est perdu, la cible venait de changer: la bulle clignote une fois. */
  blink(now: number): void;
  /** `key`: le sujet de l'avis, comme pour `queueNotice`. */
  notice(now: number, iconId: string, text: string, key?: string): void;
  /**
   * Un avis qui attend son tour (annonce qui ne se redira pas): il paraît après l'avis en cours et
   * les précédents de la file, dure `extraMs` de plus qu'un avis ordinaire, et son temps ne court
   * que s'il se voit, quel que soit l'écran ouvert (`avis-visible.ts`), et hors des conversations et
   * des scènes. Coupé avant d'avoir été vu la moitié de sa durée en tout, il revient; au-delà, il
   * est lu.
   *
   * Un texte donné par une fonction s'écrit quand l'avis paraît, et se relit s'il revient; vide,
   * l'avis n'a plus lieu d'être et la file passe au suivant.
   *
   * `key`: le sujet de l'avis (une décision). Il remplace celui du même sujet, en attente ou à
   * l'écran: un état dépassé ne se lit pas.
   */
  queueNotice(iconId: string, text: Later<string>, extraMs?: Later<number>, key?: string): void;
  /** L'autre donne un objet: les dons qui se suivent tiennent en une ligne de la file. */
  gift(from: string, item: string, count: number): void;
  money(now: number, text: string): void;
  dispose(): void;
}

export function createHud(
  root: HTMLElement,
  content: Content,
  keyLabel: (code: string) => string,
  project: ProjectToScreen | undefined,
): Hud {
  // Horloge et bourse.
  const sun = el('div', { class: 'dial__sun' });
  const bed = el('span', { class: 'dial__bed', title: TEXTS.clock.sleep }, [icon('lit')]);
  const dial = el('div', { class: 'dial' }, [sun, bed]);
  const weatherIcon = icon('soleil');
  const weatherUse = weatherIcon.firstElementChild;
  const day = el('div', { class: 'hud-clock__day' }, [weatherIcon, el('span')]);
  const time = el('div', { class: 'hud-clock__time' });
  const amount = el('span', { class: 'purse__n' });
  const purse = el('div', { class: 'purse' }, [el('span', { class: 'coin' }), amount]);
  const gain = el('span', { class: 'purse__gain', 'aria-hidden': 'true' });
  // Lisible, mais pas une zone d'annonce: l'heure change toutes les deux secondes.
  const clock = el('div', { class: 'hud-clock', role: 'group' }, [
    dial,
    el('div', {}, [day, time]),
    purse,
    gain,
  ]);

  // Besoins.
  const needs = el('div', { class: 'needs' });
  const medallions = (['hunger', 'sleep', 'hygiene'] as const).map((need) => {
    const node = el('div', { class: 'need', role: 'img' }, [icon(NEED_ICONS[need])]);
    node.hidden = true;
    needs.append(node);
    return node;
  });

  // Barre d'outils.
  const toolbar = el('div', {
    class: 'toolbar',
    role: 'toolbar',
    'aria-label': TEXTS.toolbar.label,
  });
  let toolbarDrawn = '';

  // Bulle d'action, sous elle la raison d'un refus.
  const promptKey = el('span', { class: 'key' });
  const promptVerb = el('span', { class: 'prompt__verb' });
  const promptWhy = el('span', { class: 'prompt__why' });
  const promptDetail = el('span', { class: 'prompt__detail' });
  const secondKey = el('span', { class: 'key' });
  const secondVerb = el('span', { class: 'prompt__verb' });
  const promptSaid = createSpokenZone('bulle-dite');
  const purseSaid = createSpokenZone('bourse-dite');
  const glanceSaid = createSpokenZone('coup-d-oeil-dit');
  const heldSaid = createSpokenZone('en-main-dit');
  const prompt = el('div', { class: 'prompt', 'aria-hidden': 'true' }, [
    el('span', { class: 'prompt__ligne' }, [
      promptKey,
      promptVerb,
      secondKey,
      secondVerb,
      promptWhy,
    ]),
    promptDetail,
  ]);
  prompt.hidden = true;
  promptDetail.hidden = true;
  /** Sa taille (px), relue quand ses mots ou la taille du texte changent, pas à chaque image. */
  let promptSize = { of: '', width: 0, height: 0 };
  /** Le côté où elle s'écarte de la tête du joueur, et pour quel objet. */
  let promptSide: { target: string; side: Side } | null = null;

  // Avis (haut droite, un seul à la fois) et coup d'œil.
  const noticeText = el('span');
  const noticeIcon = el('span', { class: 'notice__ic' });
  const notice = el('div', { class: 'notice', 'aria-hidden': 'true' }, [noticeIcon, noticeText]);
  notice.hidden = true;
  const noticeSaid = createSpokenZone('avis-dit');
  const otherToken = el('div', { class: 'glance-other' }, [
    el('span', { class: 'token token--other' }),
    el('span', { class: 'glance-other__label' }),
  ]);
  const quest = el('div', { class: 'glance-quest', 'aria-label': TEXTS.glance.questSoon }, [
    icon('losange'),
  ]);
  const timer = el('div', { class: 'glance-timer', 'aria-hidden': 'true' }, [el('i')]);
  const glanceLayer = el('div', { class: 'glance' }, [otherToken, quest, timer]);
  glanceLayer.hidden = true;
  // Avant la photo, les deux silhouettes sont les mêmes: chacune porte le jeton de son joueur
  // (rond: moi, losange: l'autre), seul repère de qui est qui.
  const shadowTokens = [
    el('div', { class: 'ombre-jeton', 'aria-hidden': 'true' }, [el('span', { class: 'token' })]),
    el('div', { class: 'ombre-jeton', 'aria-hidden': 'true' }, [
      el('span', { class: 'token token--other' }),
    ]),
  ] as const;
  for (const token of shadowTokens) token.hidden = true;
  // Bulle d'une petite demande: l'objet attendu, au-dessus de l'habitant qui la fait.
  const requestBubble = el('div', { class: 'demande-bulle', 'aria-hidden': 'true' });
  const requestSaid = createSpokenZone('demande-dite');
  requestBubble.hidden = true;

  root.append(
    ...shadowTokens,
    requestBubble,
    requestSaid.node,
    clock,
    needs,
    toolbar,
    prompt,
    promptSaid.node,
    purseSaid.node,
    glanceSaid.node,
    heldSaid.node,
    notice,
    noticeSaid.node,
    glanceLayer,
  );
  // Endurance: sous l'horloge, la sienne seulement (`endurance.ts`).
  const stamina = createStaminaGauge(root, content);

  const watcher = new NeedsWatcher();
  const fold = new ToolbarFold();
  const glance = new GlanceTimer();
  let refusalUntil = -1;
  let refusalText = '';
  let blinkUntil = -1;
  let noticeUntil = -1;
  /** Sujet de l'avis ordinaire à l'écran, `null`: aucun. */
  let plainKey: string | null = null;
  let gainUntil = -1;
  let gainAt = -Infinity;
  let purseVoice = { amount: '', since: -Infinity };
  /** File des avis qui attendent; `turn`: celui qui a la place; `turnDrawn`: il est écrit. */
  const queued: QueuedNotice[] = [];
  let turn: QueuedNotice | null = null;
  let turnDrawn = false;
  let noticeWas = false;
  /** Bas de l'avis (px): l'annonce d'une fête se pose dessous. */
  let noticeBottom = 0;
  let noticeGapUntil = -1;
  let seen = true;
  let seenAt = -1;
  let noticeDrawn = '';
  /** L'avis à dire: son texte, depuis quand, et la dernière fois qu'on a regardé s'il se voit. */
  let promptVoice = { invite: '', why: '', refusals: 0, since: -Infinity };
  /** La case en main, `null`: pas encore lue. */
  let inHand: number | null = null;
  /** Ce que la bulle a déjà dit. */
  let promptTold = { invite: '', why: '' };
  /** Refus reçus: le même, deux fois, s'entend deux fois. */
  let refusals = 0;
  let voice = { text: '', since: 0, at: -Infinity };
  let lastNow: number | null = null;

  function drawNotice(iconId: string, text: string): void {
    if (noticeDrawn !== iconId) noticeIcon.replaceChildren(icon(iconId));
    noticeDrawn = iconId;
    setText(noticeText, text);
  }

  /** Les derniers objets reçus sont toujours nommés; ce qui n'y tient pas se compte. */
  function giftText(from: string, gifts: ReadonlyMap<string, number>): string {
    const all = [...gifts].map(([item, n]) =>
      n === 1 ? item : fill(TEXTS.notices.givenItem, { objet: item, n }),
    );
    const counts = [...gifts.values()];
    const { given, givenMore, givenOneMore } = TEXTS.notices;
    const write = (named: number): string => {
      const more = counts.slice(0, -named).reduce((a, b) => a + b, 0);
      const rest = more === 0 ? '' : more === 1 ? givenOneMore : fill(givenMore, { n: more });
      return fill(given, { nom: from, objet: all.slice(-named).join(', ') + rest });
    };
    let named = UI_TUNING.giftsNamed;
    while (named > 1 && write(named).length > UI_TUNING.stepLine.maxChars) named -= 1;
    return write(named);
  }

  type NewNotice = Pick<QueuedNotice, 'iconId' | 'text' | 'extraMs'> & Partial<QueuedNotice>;

  /** Met cet avis dans la file, à la place de celui du même sujet s'il y en a un. */
  function enqueue(fresh: NewNotice): void {
    const entry: QueuedNotice = { totalMs: 0, left: null, ...fresh };
    const { key } = entry;
    if (key === undefined) {
      const same = (q: QueuedNotice | null): boolean => q !== null && q.text === entry.text;
      // Le même texte en attente ou à l'écran: une seule annonce suffit.
      if (!same(turn) && !queued.some(same)) queued.push(entry);
      return;
    }
    if (plainKey === key) noticeUntil = -1;
    const at = queued.findIndex((q) => q.key === key);
    if (turn?.key === key) {
      turn = entry;
      turnDrawn = false;
    } else if (at >= 0) queued[at] = entry;
    else queued.push(entry);
  }

  /**
   * L'avis de la file quitte l'écran avant l'heure. Vu la moitié de sa durée, en une ou plusieurs
   * fois, il est lu; sinon il reviendra.
   */
  function cutShort(): void {
    if (turn === null || !turnDrawn) return;
    const read = turn.totalMs - (turn.left ?? turn.totalMs) >= turn.totalMs / 2;
    if (read) turn = null;
    turnDrawn = false;
  }

  /**
   * Ce joueur lit une conversation, une scène se joue (hors de ses attentes), ou l'écran est au
   * noir: la file attend, et l'avis en cours se retire pour revenir ensuite.
   */
  function reading(world: ReadonlyWorld, local: PlayerIndex): boolean {
    if (world.players[local].talk !== null) return true;
    // Le titre d'une scène tient le haut de l'écran quelques secondes.
    if (sceneTitleUp(root)) return true;
    const run = world.common.story?.scene ?? null;
    if (run === null) return false;
    const beat = content.places[run.place]?.scenes[run.id]?.beats[run.beat];
    return run.fade === 'black' || beat?.do !== 'await';
  }

  /**
   * La bulle d'action, dite quand elle se voit et que la cible tient depuis un instant: « Espace :
   * Parler, Colette ». En marchant, les cibles frôlées ne se disent pas. Un refus dit d'abord sa
   * raison, et l'invite déjà dite ne se répète pas; le même refus une seconde fois s'entend.
   */
  function speakPrompt(now: number, target: string | undefined): void {
    const parts = [
      [promptKey, promptVerb],
      [secondKey, secondVerb],
    ] as const;
    const invite = parts
      .filter(([, verb]) => !verb.hidden && verb.textContent !== '')
      .map(([key, verb]) => `${key.textContent}\u00a0: ${verb.textContent}`)
      .map((text, i) => (i === 0 && target !== undefined ? `${text}, ${target}` : text))
      .join('. ');
    const why = promptWhy.hidden ? '' : promptWhy.textContent;
    // Une heure qui avance dans le détail ne fait pas redire l'invite.
    const detail = promptDetail.hidden ? '' : promptDetail.textContent;
    if (prompt.hidden) {
      promptVoice = { invite: '', why: '', refusals, since: now };
      promptTold = { invite: '', why: '' };
      promptSaid.say('');
      return;
    }
    const again = refusals !== promptVoice.refusals;
    if (again || invite !== promptVoice.invite || why !== promptVoice.why) {
      promptVoice = { invite, why, refusals, since: now };
      if (again) {
        promptTold.why = '';
        promptSaid.say('');
      }
    }
    if (invite === promptTold.invite && why === promptTold.why) return;
    if (now - promptVoice.since < UI_TUNING.promptSayMs) return;
    if (gameMenuUp(root) || !isSeen(prompt, root)) return;
    const reason = why === '' || /[.!?…]$/u.test(why) ? why : `${why}.`;
    const whole = detail === '' ? invite : `${invite}. ${detail}`;
    if (invite !== promptTold.invite) promptSaid.say(`${reason} ${whole}`.trim());
    else if (why !== '') promptSaid.say(reason);
    promptTold = { invite, why };
  }

  function uiZoom(): number {
    return Number.parseFloat(root.style.zoom) || 1;
  }

  /** Un point du monde en px de l'interface: en texte agrandi, elle ne compte pas comme la page. */
  function pinned(x: number, y: number, height: number): { x: number; y: number } | null {
    const at = project?.(x, y, height) ?? null;
    const zoom = uiZoom();
    return at === null ? null : { x: at.x / zoom, y: at.y / zoom };
  }

  /**
   * Le bas et le milieu de la bulle (px de l'interface): au-dessus de la cible, écartée de ces têtes.
   * La pointe reste sur la cible.
   */
  function placePrompt(
    at: { readonly x: number; readonly y: number },
    target: string,
    heads: readonly Box[],
  ): { x: number; y: number } {
    const zoom = uiZoom();
    const of = `${prompt.className}|${prompt.textContent}|${String(zoom)}`;
    if (of !== promptSize.of)
      promptSize = { of, width: prompt.offsetWidth, height: prompt.offsetHeight };
    const width = promptSize.width * zoom;
    const step =
      width === 0
        ? null
        : stepOffHeads(
            {
              left: at.x - width / 2,
              right: at.x + width / 2,
              top: at.y - promptSize.height * zoom,
              bottom: at.y,
            },
            heads,
            window.innerWidth,
            promptSide?.target === target ? promptSide.side : null,
          );
    promptSide = step === null ? null : { target, side: step.side };
    const point = step === null ? '' : `${String(Math.round(-step.dx / zoom))}px`;
    if (prompt.style.getPropertyValue('--pointe') !== point)
      prompt.style.setProperty('--pointe', point);
    return { x: (at.x + (step?.dx ?? 0)) / zoom, y: (at.y + (step?.dy ?? 0)) / zoom };
  }

  /** Un jeton du coup d'œil tombé sur un texte se range dessous: on lit les deux. */
  function clearOfNotices(token: HTMLElement): void {
    if (token.hidden) return;
    const zoom = Number.parseFloat(root.style.zoom) || 1;
    for (const node of root.querySelectorAll<HTMLElement>(
      '.decision-rappel, .notice, .annonce, .scene-title',
    )) {
      if (node.hidden) continue;
      const [a, b] = [token.getBoundingClientRect(), node.getBoundingClientRect()];
      if (a.left >= b.right || b.left >= a.right || a.top >= b.bottom || b.top >= a.bottom)
        continue;
      const top = (Number.parseFloat(token.style.top) || 0) + (b.bottom - a.top) / zoom + 8;
      token.style.top = `${String(Math.round(top))}px`;
    }
  }

  /** L'objet pris en main, quand le joueur change de case: pas à chaque pile qui bouge. */
  function sayHeld(world: ReadonlyWorld, local: PlayerIndex): void {
    const me = world.players[local];
    const now = me.selected ?? -1;
    if (now === inHand) return;
    const start = inHand === null;
    inHand = now;
    if (start) return;
    const model = slotModel(content, me.toolbar[now] ?? null);
    heldSaid.say(
      model === null
        ? `${TEXTS.toolbar.empty}.`
        : `${fill(TEXTS.notebook.slotLabel, { objet: model.name, n: model.count, max: model.limit })}.`,
    );
  }

  /**
   * La voix part avec l'image: l'avis se dit quand il se voit (fenêtre devant, rien par-dessus, menu
   * d'Échap fermé), une fois. L'avis d'une décision ouverte se tait: le rappel, qui le suit, la dit
   * en entier.
   */
  function speak(now: number, world: ReadonlyWorld, local: PlayerIndex): void {
    const text = noticeWas ? noticeText.textContent : '';
    if (text !== voice.text) {
      voice = { text, since: now, at: -Infinity };
      noticeSaid.say('');
    }
    if (text === '' || now < voice.since || now < voice.at + UI_TUNING.noticeSeenMs) return;
    voice.at = now;
    const key = now < noticeUntil ? plainKey : (turn?.key ?? null);
    if (key?.startsWith(DECISION_KEY) === true) {
      // Chez l'invité, l'événement précède l'état: on attend de savoir si la décision reste ouverte.
      if (now - voice.since <= UI_TUNING.reminderReadMs) return;
      if (decisionPending(world, content, local, key.slice(DECISION_KEY.length))) return;
    }
    if (isSeen(notice, root) && !gameMenuUp(root)) noticeSaid.say(text);
  }

  /** Le tour de la file à cette image; vrai si l'avis qui a la place est à l'écran. */
  function runQueue(now: number, elapsed: number, held: boolean): boolean {
    if (held) {
      cutShort();
      return false;
    }
    if (turn !== null && turnDrawn) {
      if (now >= seenAt + UI_TUNING.noticeSeenMs) {
        seenAt = now;
        seen = isSeen(notice, root);
      }
      if (seen && !gameMenuUp(root) && turn.left !== null) turn.left -= elapsed;
      if (turn.left !== null && turn.left <= 0) turn = null;
    }
    if (turn === null) {
      turn = queued.shift() ?? null;
      turnDrawn = false;
    }
    if (turn === null) return false;
    if (!turnDrawn) {
      // Une coupure avant de changer de ligne: sinon la suivante passe pour la même.
      if (noticeWas) noticeGapUntil = now + UI_TUNING.noticeGapMs;
      if (now < noticeGapUntil) return false;
    }
    if (!turnDrawn) {
      const text = valueOf(turn.text);
      if (text === '') {
        turn = null;
        return false;
      }
      drawNotice(turn.iconId, text);
      if (turn.left === null || turn.drawn !== text) {
        turn.drawn = text;
        // Jamais moins que le temps de lire le texte, quoi que dise l'appelant.
        turn.totalMs =
          UI_TUNING.noticeMs + Math.max(valueOf(turn.extraMs), readingExtraMs(text.length));
        turn.left = turn.totalMs;
      }
      turnDrawn = true;
      seen = true;
      seenAt = now;
    }
    return true;
  }

  function drawToolbar(world: ReadonlyWorld, local: PlayerIndex): void {
    const me = world.players[local];
    toolbar.replaceChildren();
    me.toolbar.forEach((stack, index) => {
      const model = slotModel(content, stack);
      const slot = el('div', {
        class: `slot${model === null ? ' slot--empty' : ''}${me.selected === index ? ' slot--held' : ''}`,
        role: 'img',
        'aria-label': model === null ? TEXTS.toolbar.empty : model.name,
      });
      slot.append(el('span', { class: 'slot__key', text: keyLabel(`Digit${index + 1}`) }));
      if (model !== null) {
        slot.insertAdjacentHTML('beforeend', itemThumb(model.item, model.name));
        if (model.limit > 1)
          slot.append(el('span', { class: 'slot__n pastille', text: String(model.count) }));
        if (model.wear !== null) {
          const arc = el('span', { class: `wear${model.wear < 0.25 ? ' wear--low' : ''}` }, [
            el('i'),
          ]);
          const bar = arc.firstElementChild;
          if (bar instanceof HTMLElement) bar.style.width = `${Math.round(model.wear * 100)}%`;
          slot.append(arc);
        }
      }
      toolbar.append(slot);
    });
  }

  return {
    frame(f) {
      const { now, world, local, prompt: model, menu, yaw, needsAlways = false } = f;
      const toolbarAlways = f.toolbarAlways ?? false;
      const c = clockModel(world, local);
      setText(time, c.time);
      const dayLabel = day.lastElementChild;
      const date = seasonDate(content, world.common.day);
      if (dayLabel !== null) setText(dayLabel, date);
      setText(amount, c.money);
      toggle(clock, 'hud-clock--night', c.night);
      show(bed, c.canSleep);
      sun.style.transform = `rotate(${Math.round(-70 + 140 * c.arc)}deg)`;
      const weather = world.common.weather;
      const weatherId = weather === 'clear' && c.night ? 'lune' : WEATHER_ICONS[weather];
      if (weatherUse !== null) setAttr(weatherUse, 'href', `#lpl-i-${weatherId}`);
      setAttr(day, 'title', TEXTS.clock.weather[weather]);
      setAttr(
        clock,
        'aria-label',
        `${fill(TEXTS.clock.label, { date, heure: c.time, montant: c.money })} ${TEXTS.clock.weather[weather]}.`,
      );
      show(gain, now < gainUntil);
      // Le montant suit l'état, un instant après l'événement chez l'invité: dit une fois posé.
      if (c.money !== purseVoice.amount) purseVoice = { amount: c.money, since: now };
      if (now >= gainUntil) purseSaid.say('');
      else if (now - Math.max(purseVoice.since, gainAt) >= UI_TUNING.promptSayMs)
        purseSaid.say(fill(TEXTS.clock.purse, { gain: gain.textContent, montant: c.money }));
      if (now < gainUntil) {
        // Fondu d'entrée mené ici, sans animation CSS: animée par le navigateur, la pastille
        // ouvrait un trou dans le canevas 3D sous la boutique (rendu logiciel, banc des briques).
        const t = Math.min(1, (now - (gainUntil - UI_TUNING.moneyFloatMs)) / UI_TUNING.moneyRiseMs);
        const opacity = t.toFixed(2);
        const lift = `translateY(${((1 - t) * 0.5).toFixed(3)}rem)`;
        if (gain.style.opacity !== opacity) gain.style.opacity = opacity;
        if (gain.style.transform !== lift) gain.style.transform = lift;
      }

      const glancing = glance.active(now);
      const me = world.players[local];
      shadowTokens.forEach((token, i) => {
        const player: PlayerIndex = i === 0 ? local : local === 0 ? 1 : 0;
        const body = world.players[player].body;
        const at =
          menu || lookRevealed(world, player) ? null : pinned(body.x, body.y, SHADOW_TOKEN_HEIGHT);
        show(token, at !== null);
        if (at === null) return;
        token.style.left = `${String(Math.round(at.x))}px`;
        token.style.top = `${String(Math.round(at.y))}px`;
      });
      const list = watcher.update(now, me.needs, me.tiers, glancing || menu || needsAlways);
      list.forEach((n, i) => {
        const node = medallions[i];
        if (node === undefined) return;
        show(node, n.visible && !menu);
        toggle(node, 'need--low', n.low);
        toggle(node, 'need--bonus', n.state === 'bonus');
        toggle(node, 'need--zero', n.state === 'blocked');
        node.style.setProperty('--val', String(Math.round(n.value)));
        setAttr(node, 'aria-label', `${TEXTS.needs[n.need]} : ${TEXTS.needs.state[n.state]}`);
      });

      stamina.frame(now, world, local, menu);

      const signature = toolbarSignature(world, local);
      fold.update(now, signature);
      sayHeld(world, local);
      if (signature !== toolbarDrawn) {
        drawToolbar(world, local);
        toolbarDrawn = signature;
      }
      show(toolbar, fold.visible(now, glancing || toolbarAlways) && !menu);

      // Bulle: au-dessus de l'objet si le rendu sait projeter, sinon au-dessus de la barre.
      let promptAt: { x: number; y: number } | null = null;
      const refusing = now < refusalUntil;
      if (menu || (model === null && !refusing)) {
        // L'objet est parti avec sa bulle: la dernière montrée repasse, éteinte, le temps de voir que
        // l'appui est perdu.
        const lost = !menu && now < blinkUntil && promptVerb.textContent !== '';
        show(prompt, lost);
        toggle(prompt, 'prompt--blink', lost);
      } else {
        show(prompt, true);
        setText(promptKey, model?.key ?? keyLabel('Space'));
        setText(promptVerb, model?.verb ?? '');
        show(promptVerb, model !== null);
        const second = model?.kind === 'act' ? model.second : undefined;
        setText(secondKey, second?.key ?? '');
        setText(secondVerb, second?.verb ?? '');
        show(secondKey, second !== undefined);
        show(secondVerb, second !== undefined);
        const detail = model?.kind === 'act' ? model.detail : undefined;
        setText(promptDetail, detail ?? '');
        show(promptDetail, detail !== undefined);
        toggle(prompt, 'prompt--detail', detail !== undefined);
        const why = refusing
          ? refusalText
          : (model?.refusal ?? (model?.kind === 'board' ? model.waiting : null));
        setText(promptWhy, why ?? '');
        show(promptWhy, why !== null && why !== '');
        toggle(prompt, 'prompt--no', model?.refusal !== null && model?.refusal !== undefined);
        // Deux réponses font une bulle large: au milieu, en bas, elle ne passe jamais sous l'horloge.
        const place = world.places[world.common.place];
        const talker =
          model?.kind === 'act' && model.villager !== undefined
            ? place?.villagers[model.villager]
            : undefined;
        const height = talker === undefined ? PROMPT_HEIGHT : overVillager(talker.life, world.tick);
        const at =
          model?.kind === 'act' && second === undefined && project !== undefined
            ? project(model.x, model.y, height)
            : null;
        toggle(prompt, 'prompt--anchored', at !== null);
        toggle(prompt, 'prompt--blink', now < blinkUntil);
        if (at !== null && project !== undefined) {
          const headOf = (player: PlayerIndex): Box | null =>
            headBox(
              project,
              world.players[player].body,
              (place && postureOf(place, player)?.kind) ?? 'stand',
            );
          // Sur un habitant, les deux joueurs se tiennent souvent côte à côte: les deux visages comptent.
          const heads = [headOf(local), talker === undefined ? null : headOf(local === 0 ? 1 : 0)];
          const target = model?.kind === 'act' ? (model.target ?? model.verb) : '';
          promptAt = placePrompt(
            at,
            target,
            heads.filter((head) => head !== null),
          );
          prompt.style.left = `${Math.round(promptAt.x)}px`;
          prompt.style.top = `${Math.round(promptAt.y)}px`;
        } else {
          prompt.style.left = '';
          prompt.style.top = '';
        }
      }

      speakPrompt(now, f.prompt?.kind === 'act' ? f.prompt.target : undefined);

      // Petite demande du jour: une bulle sur l'habitant, tant qu'elle est ouverte et à portée de vue.
      const asked = menu ? null : openRequest(content, world);
      const asker =
        asked === null ? undefined : world.places[world.common.place]?.villagers[asked.villager];
      const bubbleAt =
        asked === null || asker === undefined
          ? null
          : Math.hypot(asker.body.x - me.body.x, asker.body.y - me.body.y) >
              UI_TUNING.requestBubble.range
            ? null
            : pinned(asker.body.x, asker.body.y, overVillager(asker.life, world.tick));
      show(requestBubble, bubbleAt !== null);
      // Dite à la première approche; elle ne se redit pas chaque fois qu'on repasse.
      if (asked === null && !menu) requestSaid.say('');
      if (asked !== null && bubbleAt !== null) {
        const name = content.items[asked.request.item]?.name ?? asked.request.item;
        setText(requestBubble, fill(TEXTS.request.bubble, { n: asked.request.count, objet: name }));
        requestSaid.say(
          fill(TEXTS.request.said, {
            nom:
              content.places[world.common.place]?.villagers.find((v) => v.id === asked.villager)
                ?.name ?? '',
            n: asked.request.count,
            objet: name,
          }),
        );
        // Visé de près, l'habitant porte aussi la bulle d'action (« Parler »): la demande monte
        // au-dessus d'elle au lieu de la chevaucher.
        const top = requestBubbleBottom(
          { ...bubbleAt, width: requestBubble.offsetWidth, height: requestBubble.offsetHeight },
          promptAt === null || prompt.hidden
            ? null
            : { ...promptAt, width: prompt.offsetWidth, height: prompt.offsetHeight },
          UI_TUNING.requestBubble.stackGap,
        );
        requestBubble.style.left = `${String(Math.round(bubbleAt.x))}px`;
        requestBubble.style.top = `${String(Math.round(top))}px`;
      }

      const elapsed = Math.max(0, now - (lastNow ?? now));
      lastNow = now;
      // Le titre d'une scène passe devant: l'avis ordinaire attend aussi, sans vieillir. Sous le menu
      // d'Échap, il reste à côté, mais on lit le menu: son temps s'arrête.
      const titled = sceneTitleUp(root);
      const paused = gameMenuUp(root);
      if ((titled || paused) && now - elapsed < noticeUntil) noticeUntil += elapsed;
      const plain = now < noticeUntil;
      if (menu) cutShort();
      noticeWas = !menu && (plain ? !titled : runQueue(now, elapsed, reading(world, local)));
      noticeTime.ms += elapsed;
      noticeTime.current = turn?.text ?? null;
      noticeTime.waiting = turn !== null || queued.length > 0;
      show(notice, noticeWas);
      speak(now, world, local);
      // Pendant la coupure entre deux avis, l'annonce posée dessous ne remonte pas.
      const bottom = noticeWas
        ? notice.offsetTop + notice.offsetHeight
        : !menu && now < noticeGapUntil
          ? noticeBottom
          : 0;
      if (bottom !== noticeBottom) root.style.setProperty('--avis-bas', `${String(bottom)}px`);
      noticeBottom = bottom;

      show(glanceLayer, glancing && !menu);
      noticeTime.glancing = glancing && !menu;
      if (!glancing || menu) glanceSaid.say('');
      if (glancing) {
        const other = world.players[local === 0 ? 1 : 0];
        const away = f.otherAway ?? null;
        const at = away ?? other.body;
        const dir = otherDirection(me.body, at, yaw);
        const projected = pinned(at.x, at.y, TOKEN_HEIGHT);
        const label = otherToken.lastElementChild;
        if (label !== null)
          setText(
            label,
            away === null
              ? fill(TEXTS.glance.other, { nom: other.name, n: Math.round(dir.distance) })
              : fill(TEXTS.glance.otherAway, { nom: other.name, heure: formatClock(away.at) }),
          );
        if (projected !== null) {
          otherToken.style.left = `${Math.round(projected.x)}px`;
          otherToken.style.top = `${Math.round(projected.y)}px`;
        } else {
          // Au bord de l'écran, dans sa direction (ellipse inscrite dans la fenêtre).
          const w = root.clientWidth || window.innerWidth;
          const h = root.clientHeight || window.innerHeight;
          otherToken.style.left = `${Math.round(w / 2 + Math.sin(dir.angle) * (w / 2 - 80))}px`;
          otherToken.style.top = `${Math.round(h / 2 - Math.cos(dir.angle) * (h / 2 - 70))}px`;
        }
        const target = f.questTarget ?? null;
        let goal = '';
        show(quest, target !== null);
        if (target !== null) {
          quest.setAttribute('aria-label', target.label);
          quest.title = target.label;
          const qDir = otherDirection(me.body, { x: target.x, y: target.y }, yaw);
          goal = fill(TEXTS.glance.questSaid, {
            quoi: target.label,
            cote: sideWord(qDir.angle),
            n: Math.round(qDir.distance),
          });
          const onScreen = pinned(target.x, target.y, TOKEN_HEIGHT);
          if (onScreen !== null) {
            quest.style.left = `${Math.round(onScreen.x)}px`;
            quest.style.top = `${Math.round(onScreen.y)}px`;
          } else {
            const w = root.clientWidth || window.innerWidth;
            const h = root.clientHeight || window.innerHeight;
            quest.style.left = `${Math.round(w / 2 + Math.sin(qDir.angle) * (w / 2 - 80))}px`;
            quest.style.top = `${Math.round(h / 2 - Math.cos(qDir.angle) * (h / 2 - 70))}px`;
          }
        }
        for (const token of [otherToken, quest]) clearOfNotices(token);
        // Dit une fois en s'ouvrant: l'autre joueur, l'objectif, les besoins; les mètres défilent ensuite.
        if (!menu && glanceSaid.node.textContent === '')
          glanceSaid.say(
            [
              away === null
                ? fill(TEXTS.glance.otherSaid, {
                    nom: other.name,
                    cote: sideWord(dir.angle),
                    n: Math.round(dir.distance),
                  })
                : (label?.textContent ?? ''),
              goal,
              ...medallions.map((node) => node.getAttribute('aria-label') ?? ''),
            ]
              .filter((part) => part !== '')
              .map((part) => `${part}.`)
              .join(' '),
          );
        const bar = timer.firstElementChild;
        if (bar instanceof HTMLElement)
          bar.style.transform = `scaleX(${glance.left(now).toFixed(3)})`;
      }
    },
    glance(now) {
      glance.open(now);
    },
    refusal(now, text) {
      refusalText = text;
      refusals += 1;
      refusalUntil = now + refusalTime(text.length);
    },
    blink(now) {
      blinkUntil = now + UI_TUNING.blinkMs;
    },
    notice(now, iconId, text, key) {
      cutShort();
      if (key !== undefined) {
        if (turn?.key === key) turn = null;
        const at = queued.findIndex((q) => q.key === key);
        if (at >= 0) queued.splice(at, 1);
      }
      plainKey = key ?? null;
      // Le même, encore affiché: la zone se vide un instant, et il se redit.
      if (noticeWas && noticeText.textContent === text) {
        voice = { text, since: now + UI_TUNING.noticeGapMs, at: -Infinity };
        noticeSaid.say('');
      }
      drawNotice(iconId, text);
      noticeUntil = now + UI_TUNING.noticeMs;
    },
    queueNotice(iconId, text, extraMs = 0, key) {
      enqueue({ iconId, text, extraMs, ...(key === undefined ? {} : { key }) });
    },
    gift(from, item, count) {
      // La ligne déjà parue ne se recompte pas: ce qui arrive ensuite a la sienne.
      const waiting = [turn, ...queued].find((q) => q?.gifts !== undefined && q.left === null);
      const gifts = waiting?.gifts ?? new Map<string, number>();
      const before = gifts.get(item) ?? 0;
      gifts.delete(item);
      gifts.set(item, before + count);
      if (waiting?.gifts !== undefined) return;
      enqueue({ iconId: 'sac', text: () => giftText(from, gifts), extraMs: 0, gifts });
    },
    money(now, text) {
      setText(gain, text);
      gainUntil = now + UI_TUNING.moneyFloatMs;
      gainAt = now;
      purseSaid.say('');
      // Relance l'animation de la pièce qui saute.
      purse.classList.remove('purse--bump');
      purse.getBoundingClientRect();
      purse.classList.add('purse--bump');
    },
    dispose() {
      for (const token of shadowTokens) token.remove();
      requestBubble.remove();
      requestSaid.node.remove();
      clock.remove();
      needs.remove();
      stamina.dispose();
      toolbar.remove();
      prompt.remove();
      promptSaid.node.remove();
      purseSaid.node.remove();
      glanceSaid.node.remove();
      heldSaid.node.remove();
      notice.remove();
      noticeSaid.node.remove();
      glanceLayer.remove();
    },
  };
}
