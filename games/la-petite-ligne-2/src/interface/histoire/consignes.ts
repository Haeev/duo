/**
 * Consignes des scènes à deux (`sceneView`, attente `await`): ce que chaque joueur doit faire
 * (touche à tenir ou à appuyer, endroit où se tenir), sa jauge, celle de l'autre joueur, et le
 * moment « ensemble ». La touche répond tout de suite chez le joueur (écho local), sans attendre
 * l'état de l'hôte, qui arrive une image plus tard chez l'invité.
 *
 * Les répliques des scènes (`say`), le fondu et le titre sont dans `replique.ts`: ici, les attentes.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { SceneRun } from '../../donnees/schemas/scene';
import type { DeepReadonly, ReadonlyWorld } from '../../etat/monde';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { sceneSeenOn } from '../../simulation/quetes/faits';
import { feastMissed, feastOpenToDuo } from '../../simulation/quetes/lecture';
import { openingOf } from '../../simulation/quetes/retour';
import { dayItClosed } from '../../simulation/scenes/attente';
import { watchKeys } from '../clavier-perdu';
import { el, setAttr, setText, toggle } from '../dom';
import { sceneTitleUp } from '../haut-de-lecran';
import type { ProjectToScreen } from '../hud';
import { fill } from '../textes';
import { closed, createSpokenZone } from '../zone-dite';
import { sideWord } from '../cote';
import type { SceneCardModel, RowState, SceneRowModel } from './modele';
import { createNotices } from './annonces';
import { answers, shownProgress, shownState } from './echo';
import { farewellText, lateFarewellText, missedText, neverText, pausedText } from './manquee';
import { HISTOIRE_SETTINGS } from './reglages';
import { HISTOIRE_TEXTS } from './textes';

const T = HISTOIRE_TEXTS.scene;

export interface SceneOverlay {
  frame(world: ReadonlyWorld, me: PlayerIndex, now: number): void;
  /** `masked`: un congé arrivé sous un écran, qui se lira quand on le ferme. */
  onEvent(event: GameEvent, me: PlayerIndex, now: number, masked?: boolean): void;
  /** Une consigne à geste est affichée: la touche d'action sert à la scène, pas à la bulle d'action. */
  active(): boolean;
  dispose(): void;
}

export interface SceneOverlayOptions {
  readonly root: HTMLElement;
  readonly content: Content;
  readonly keyLabel: (code: string) => string;
  readonly keyTarget: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  readonly projectToScreen?: ProjectToScreen;
  /** Lacet de la caméra (rad), pour dire de quel côté est un point. */
  readonly cameraYaw?: () => number;
  /** Un écran qui prend le clavier est ouvert (dialogue, carnet): la touche ne compte plus pour la scène. */
  readonly busy: () => boolean;
}

interface RowNodes {
  readonly root: HTMLElement;
  readonly key: HTMLElement | null;
  readonly verb: HTMLElement;
  readonly away: HTMLElement | null;
  readonly gauge: HTMLElement | null;
  readonly fillBar: HTMLElement | null;
  readonly state: HTMLElement;
}

/** Lit ce que la scène demande (`sceneCardModel`), `null`: pas d'attente en cours. */
export type ReadCard = (world: ReadonlyWorld, me: PlayerIndex) => SceneCardModel | null;

/** Ce qui ne se coupe pas en bout de ligne: un titre de scène, une date, le numéro du jour, une heure. */
const UNBROKEN =
  /(«\s[^»]{1,40}\s»|l’an prochain|le\s\d+ (?:du |de l’)\p{L}+|\(jour\s\d+\)|à\s\d+\sh(?:\s\d+)?)/u;

function unbroken(text: string): (string | HTMLElement)[] {
  return text
    .split(UNBROKEN)
    .map((part, i) => (i % 2 === 1 ? el('span', { class: 'tenu', text: part }) : part))
    .filter((part) => part !== '');
}

export function createSceneCards(options: SceneOverlayOptions, read: ReadCard): SceneOverlay {
  const { root, keyLabel, keyTarget, projectToScreen, busy } = options;
  const role = el('p', { class: 'scene-card__role' });
  const hint = el('p', { class: 'scene-card__hint' });
  const rows = el('ul', { class: 'scene-rows' });
  const togetherText = el('span', { class: 'scene-together__text' });
  const together = el('div', { class: 'scene-together' }, [
    el('span', { class: 'scene-together__pair', 'aria-hidden': 'true' }, [
      el('i', { class: 'token' }),
      el('i', { class: 'scene-together__link' }),
      el('i', { class: 'token token--other' }),
    ]),
    togetherText,
  ]);
  /** Options d'un choix (`choose`), chacune avec sa touche; ce qu'une erreur montre à ce joueur. */
  const choices = el('ol', { class: 'scene-choices' });
  const note = el('p', { class: 'scene-card__note' });
  const message = el('p', { class: 'scene-card__msg' });
  const card = el('section', { class: 'scene-card', 'aria-label': T.label }, [
    role,
    hint,
    rows,
    choices,
    note,
    together,
    message,
  ]);
  const pinRing = el('i', { class: 'scene-pin__ring' });
  const pin = el('div', { class: 'scene-pin', 'aria-hidden': 'true' }, [
    pinRing,
    el('span', { class: 'scene-pin__label', text: T.pin }),
  ]);
  const layer = el('div', { class: 'scene-layer' }, [pin, card]);
  layer.hidden = true;
  const missed = el('p', { class: 'scene-missed', 'aria-hidden': 'true' });
  const missedSaid = createSpokenZone('scene-manquee-dite');
  const cardSaid = createSpokenZone('consigne-dite');
  missed.hidden = true;
  root.append(layer, missed, missedSaid.node, cardSaid.node);

  let nodes: RowNodes[] = [];
  let signature = '';
  let beatKey = '';
  /** Quand la carte de ce temps est apparue (`performance.now`). */
  let beatAt = Number.NEGATIVE_INFINITY;
  /** Touche d'action tenue ici depuis cet instant (`performance.now`), `null`: relâchée. */
  let heldAt: number | null = null;
  /** Le joueur était à son rendez-vous à l'image précédente. */
  let wasThere = false;
  let latest: { world: ReadonlyWorld; me: PlayerIndex; now: number } | null = null;
  let model: SceneCardModel | null = null;
  let frozen: SceneCardModel | null = null;
  let successUntil = 0;
  let messageUntil = 0;
  const notices = createNotices();
  /**
   * Les scènes rangées dont le dernier appel a paru à l'écran, avec le jour où leur heure a fini.
   * Jamais vidé: l'invité ne reçoit pas la liste entière, seul ce jour vaut pareil sur les deux
   * machines.
   */
  const called = new Set<string>();
  /** Les scènes que ce joueur a vues commencer, avec le jour. */
  const begun = new Set<string>();
  /** Les ouvertures de fête déjà dites manquées, avec le jour: l'hôte annonce celles de sa file. */
  const told = new Set<string>();
  /** Au dernier contrôle, le jour et les fêtes dont l'ouverture pouvait encore se lancer. */
  let hoped: { readonly minute: number; readonly day: number; readonly events: Set<string> } = {
    minute: -1,
    day: -1,
    events: new Set(),
  };
  const doneBy = new Set<PlayerIndex>();
  let visible = false;
  /** Un raté vient d'arriver: la zone reste vide une image, sinon le même texte ne s'entendrait pas. */
  let hush = false;
  /** Le chemin dit au début de ce temps. */
  let way = { key: '', text: '' };

  function showNotice(now: number): void {
    const text = notices.frame(now);
    missed.hidden = text === null;
    if (text !== null && missed.textContent !== text) missed.replaceChildren(...unbroken(text));
    missedSaid.say(text ?? '');
  }

  function playing(): DeepReadonly<SceneRun> | null {
    return latest?.world.common.story?.scene ?? null;
  }

  /** Une réplique se joue, ou le titre de la scène s'affiche: une annonce les couvrirait. */
  function talking(): boolean {
    if (sceneTitleUp(root)) return true;
    const run = playing();
    if (run === null) return false;
    return options.content.places[run.place]?.scenes[run.id]?.beats[run.beat]?.do === 'say';
  }

  /** Le dernier appel de chaque scène rangée, une fois: il entre dans la file quand il commence. */
  function callShelved(world: ReadonlyWorld, me: PlayerIndex, now: number): void {
    const look = { world, content: options.content };
    for (const { id, place } of world.common.story?.paused ?? []) {
      const def = options.content.places[place]?.scenes[id];
      if (def === undefined) continue;
      const key = `${id}:${String(dayItClosed(look, def))}`;
      const text = (): string | null => {
        const at = latest?.world;
        return at === undefined ? null : pausedText(options.content, at, me, id);
      };
      if (called.has(key) || notices.waits(key) || text() === null) continue;
      notices.push(
        {
          text,
          ms: HISTOIRE_SETTINGS.missedMs,
          held: () => busy() || talking(),
          key,
          onShown: () => called.add(key),
        },
        now,
      );
    }
  }

  const feastKey = (scene: string, day: number): string => `ouverture:${scene}:${String(day)}`;

  /**
   * L'heure d'une ouverture de fête passe sans que la scène se soit lancée: personne d'autre ne le
   * dirait. Commencée puis abandonnée, c'est l'hôte qui l'annonce (`scene_ended`): chaque machine se
   * souvient de l'avoir vue commencer.
   */
  function tellFeasts(world: ReadonlyWorld, now: number): void {
    const { content } = options;
    const { place, day, story } = world.common;
    if (story?.scene) begun.add(feastKey(story.scene.id, day));
    const minute = Math.floor(world.minutes);
    if (minute === hoped.minute && day === hoped.day) return;
    const before = hoped;
    hoped = { minute, day, events: new Set() };
    for (const event of content.time.events[place] ?? []) {
      const opening = openingOf(content, place, event);
      if (opening === null) continue;
      const slept = before.day === day - 1 && before.events.has(event.id);
      const over = feastMissed(world, content, event, place);
      if (!over && feastOpenToDuo(world, content, event, place)) hoped.events.add(event.id);
      if (slept || (over && before.day === day && before.events.has(event.id))) {
        const held = slept ? before.day : day;
        const key = feastKey(opening.id, held);
        // Vue avant de dormir: rien n'est perdu.
        if (sceneSeenOn(world, place, opening.id) === held) continue;
        if (begun.has(key) || told.has(key) || notices.waits(key)) continue;
        const text = neverText(content, place, opening.id, event, held);
        const missed = (): boolean => {
          const at = latest?.world;
          return (
            at !== undefined && (at.common.day !== held || feastMissed(at, content, event, place))
          );
        };
        const ready = now + HISTOIRE_SETTINGS.feastWaitMs;
        notices.push(
          {
            text: () => (missed() && !begun.has(key) ? text : null),
            ms: HISTOIRE_SETTINGS.missedMs,
            held: () => busy() || talking() || (latest?.now ?? now) < ready,
            key,
            onShown: () => told.add(key),
          },
          now,
        );
      }
    }
  }

  function heldMs(): number | null {
    return heldAt === null || busy() ? null : performance.now() - heldAt;
  }

  function buildRow(row: SceneRowModel): RowNodes {
    const chip = el('span', { class: 'key', text: keyLabel('Space') });
    const gesture = row.gesture;
    const mine = row.who === 'me';
    const verb = el('span', { class: 'scene-row__verb' });
    const away =
      mine && gesture !== null && gesture.target !== null
        ? el('span', { class: 'pastille' })
        : null;
    const gauge =
      gesture === null || gesture.type === 'choose'
        ? null
        : el('span', {
            class: 'gauge',
            role: 'progressbar',
            'aria-valuemin': 0,
            'aria-valuemax': 100,
            'aria-label': fill(T.gauge, { nom: mine ? T.you : row.name }),
          });
    const fillBar = gauge === null ? null : el('i');
    if (gauge !== null && fillBar !== null) gauge.append(fillBar);
    const state = el('span', { class: 'scene-row__state' });
    const showKey = mine && (gesture?.type === 'hold' || gesture?.type === 'press');
    const root = el(
      'li',
      {
        class: `scene-row scene-row--${row.who}${gesture === null ? '' : ` scene-row--${gesture.type}`}`,
      },
      [
        el('span', { class: 'scene-row__who' }, [
          el('i', { class: mine ? 'token' : 'token token--other' }),
          el('b', { text: mine ? T.you : row.name }),
        ]),
        el('span', { class: 'scene-row__what' }, [showKey ? chip : null, verb, away]),
        state,
        gauge,
      ],
    );
    return { root, key: showKey ? chip : null, verb, away, gauge, fillBar, state };
  }

  function rebuild(m: SceneCardModel): void {
    nodes = m.rows.map(buildRow);
    rows.replaceChildren(...nodes.map((n) => n.root));
    const mineRow = m.rows.find((r) => r.who === 'me');
    const other = m.rows.find((r) => r.who === 'other');
    setText(role, m.roleName === null ? '' : fill(T.role, { role: m.roleName }));
    role.hidden = m.roleName === null;
    setText(hint, mineRow?.gesture === null || mineRow === undefined ? '' : mineRow.text);
    hint.hidden = mineRow?.gesture === null || mineRow === undefined;
    const offered = mineRow?.gesture?.options ?? [];
    choices.replaceChildren(
      ...offered.map((label, i) =>
        el('li', { class: 'scene-choice' }, [
          el('span', { class: 'key', text: keyLabel(`Digit${String(i + 1)}`) }),
          el('span', { class: 'scene-choice__label', text: label }),
        ]),
      ),
    );
    choices.hidden = offered.length === 0;
    setText(togetherText, fill(T.togetherWait, { nom: other?.name ?? '' }));
    together.hidden = m.together === null || !m.hasGesture;
  }

  function verbFor(row: SceneRowModel, state: RowState, node: RowNodes): void {
    const gesture = row.gesture;
    let text: string;
    if (gesture?.type === 'choose') text = row.who === 'other' ? T.verb.choosing : T.verb.choose;
    else if (row.who === 'other' || gesture === null) text = row.text;
    else if (gesture.type === 'hold')
      text = state === 'idle' ? T.verb.hold : state === 'active' ? T.verb.holding : T.done;
    else if (gesture.type === 'press') text = state === 'idle' ? T.verb.press : T.verb.pressed;
    else
      text =
        state === 'done'
          ? T.done
          : state === 'active' || gesture.down
            ? T.verb.standing
            : T.verb.stand;
    setText(node.verb, text);
  }

  function update(m: SceneCardModel, now: number, forcedDone: boolean): void {
    const held = heldMs();
    m.rows.forEach((row, i) => {
      const node = nodes[i];
      if (node === undefined) return;
      const state = forcedDone && row.gesture !== null ? 'done' : shownState(row, held);
      const progress = forcedDone && row.gesture !== null ? 1 : shownProgress(row, held);
      node.root.dataset.state = state;
      verbFor(row, state, node);
      setText(node.state, T.state[state]);
      if (node.key !== null)
        toggle(
          node.key,
          'key--down',
          (held !== null || row.gesture?.down === true) &&
            (row.gesture?.type === 'hold' || row.gesture?.type === 'press'),
        );
      if (node.gauge !== null && node.fillBar !== null) {
        const pct = Math.round(progress * 100);
        setAttr(node.gauge, 'aria-valuenow', String(pct));
        const scale = `scaleX(${progress.toFixed(3)})`;
        if (node.fillBar.style.transform !== scale) node.fillBar.style.transform = scale;
      }
      if (node.away !== null) {
        const target = row.gesture?.target ?? null;
        const near = target === null || target.distance <= target.radius;
        node.away.hidden = near || state === 'done';
        if (target !== null)
          setText(node.away, fill(T.away, { n: Math.max(1, Math.round(target.distance)) }));
      }
    });
    const ensemble = forcedDone || m.ensemble;
    card.dataset.state = ensemble ? 'ensemble' : m.allDone ? 'done' : 'idle';
    if (m.together !== null && m.hasGesture) {
      const other = m.rows.find((r) => r.who === 'other');
      setText(
        togetherText,
        ensemble ? T.togetherNow : fill(T.togetherWait, { nom: other?.name ?? '' }),
      );
    }
    note.hidden = m.note === null;
    setText(note, m.note ?? '');
    const showMessage = now < messageUntil && !ensemble;
    message.hidden = !showMessage;
    if (!showMessage && message.textContent !== '') message.textContent = '';
    // Sous le carnet ou une conversation, rien de neuf ne se dit: au retour.
    if (busy() || hush) return;
    cardSaid.say(
      ensemble
        ? T.togetherNow
        : showMessage
          ? closed(message.textContent)
          : cardText(m, forcedDone),
    );
  }

  /** La consigne de ce joueur, pour un lecteur d'écran: son rôle, quoi faire, avec quelle touche. */
  function cardText(m: SceneCardModel, forcedDone: boolean): string {
    const row = m.rows.find((r) => r.who === 'me');
    const gesture = row?.gesture ?? null;
    const mate = m.rows.find((r) => r.who === 'other')?.name ?? '';
    const together =
      m.together !== null && m.hasGesture ? closed(fill(T.togetherWait, { nom: mate })) : '';
    // Sa part est acquise, geste ou simple rendez-vous: on ne l'y renvoie pas.
    if (row?.done === true || (gesture !== null && forcedDone))
      return `${closed(T.done)} ${together}`.trim();
    const does =
      gesture === null
        ? ''
        : gesture.type === 'hold'
          ? `${keyLabel('Space')}\u00a0: ${T.verb.hold}`
          : gesture.type === 'press'
            ? `${keyLabel('Space')}\u00a0: ${T.verb.press}`
            : gesture.type === 'stand'
              ? T.verb.stand
              : T.verb.choose;
    return [
      m.roleName === null ? '' : fill(T.role, { role: m.roleName }),
      row?.text ?? '',
      does,
      wayText(m),
      ...(gesture?.options ?? []).map((o, i) => `${keyLabel(`Digit${String(i + 1)}`)}\u00a0: ${o}`),
      m.note ?? '',
      together,
    ]
      .filter((part) => part !== '')
      .map(closed)
      .join(' ');
  }

  /**
   * Où aller faire son geste: le côté et la distance au début de ce temps, puis « tu y es ». Les
   * mètres qui défilent ne se redisent pas.
   */
  function wayText(m: SceneCardModel): string {
    const target = m.rows.find((r) => r.who === 'me')?.way ?? null;
    if (target === null || latest === null) return '';
    // Une porte passée, le but suivant se redit: la porte visée fait partie de la clé.
    const key = `${m.scene}:${String(m.beat)}:${target.door ?? ''}`;
    // Devant une porte à prendre, on n'y est pas encore.
    if (target.door === undefined && target.distance <= target.radius) {
      way = { key, text: '' };
      return T.there;
    }
    if (way.key !== key || way.text === '') {
      const { body } = latest.world.players[latest.me];
      // Le calcul du coup d'œil (`otherDirection`): la caméra tourne, le côté tourne avec elle.
      const yaw = options.cameraYaw?.() ?? 0;
      const [dx, dy] = [target.x - body.x, target.y - body.y];
      const angle = Math.atan2(
        dx * Math.cos(yaw) + dy * Math.sin(yaw),
        dx * Math.sin(yaw) - dy * Math.cos(yaw),
      );
      way = {
        key,
        text: fill(T.way, { cote: sideWord(angle), n: Math.max(1, Math.round(target.distance)) }),
      };
    }
    return way.text;
  }

  function placePin(m: SceneCardModel, forcedDone: boolean): void {
    const mine = m.rows.find((r) => r.who === 'me');
    const target = mine?.gesture?.target ?? null;
    const zoom = Number.parseFloat(root.style.zoom) || 1;
    const screen =
      target === null ||
      projectToScreen === undefined ||
      forcedDone ||
      mine?.done === true ||
      (mine?.gesture?.type !== 'stand' && target.distance <= target.radius)
        ? null
        : projectToScreen(target.x, target.y, 0);
    pin.hidden = screen === null;
    if (screen !== null) {
      pin.style.left = `${String(Math.round(screen.x / zoom))}px`;
      pin.style.top = `${String(Math.round(screen.y / zoom))}px`;
    }
  }

  function refresh(): void {
    if (latest === null) return;
    const shown = model ?? frozen;
    if (shown === null || !visible) return;
    update(shown, latest.now, model === null);
  }

  const onDown = (raw: Event): void => {
    if (!(raw instanceof KeyboardEvent) || raw.code !== 'Space' || raw.repeat) return;
    // Comme à l'envoi (`entrees/commandes.ts`): une tape tombée quand le geste s'ouvre visait la
    // réplique d'avant, elle ne s'affiche pas « Appuyé ».
    const asked = model?.rows.find((r) => r.who === 'me')?.gesture?.type;
    if (asked === 'press' && performance.now() - beatAt < HISTOIRE_SETTINGS.earlyTapMs) return;
    heldAt = performance.now();
    // Réponse immédiate: la jauge et la touche réagissent dans l'événement, pas à l'image suivante.
    refresh();
  };
  const onUp = (raw: Event): void => {
    if (!(raw instanceof KeyboardEvent) || raw.code !== 'Space') return;
    heldAt = null;
    refresh();
  };
  /** Clavier parti ou pause: la levée ira ailleurs, la touche ne reste pas affichée tenue. */
  const loseKeys = (): void => {
    heldAt = null;
    refresh();
  };
  keyTarget.addEventListener('keydown', onDown);
  keyTarget.addEventListener('keyup', onUp);
  const watch = watchKeys(keyTarget, loseKeys);

  return {
    frame(world, me, now) {
      latest = { world, me, now };
      callShelved(world, me, now);
      tellFeasts(world, now);
      showNotice(now);
      model = read(world, me);
      const holding = model === null && frozen !== null && now < successUntil;
      if (model === null && !holding) {
        if (visible) {
          visible = false;
          layer.hidden = true;
          cardSaid.say('');
          hush = false;
          frozen = null;
          signature = '';
          beatKey = '';
          doneBy.clear();
        }
        return;
      }
      const shown = model ?? frozen;
      if (shown === null) return;
      const next = [
        shown.scene,
        shown.beat,
        shown.together ?? '-',
        shown.roleName ?? '-',
        shown.rows.map((r) => `${r.who}:${r.name}:${r.text}:${r.gesture?.type ?? '-'}`).join('|'),
      ].join('#');
      if (model !== null) {
        const key = `${model.scene}:${String(model.beat)}`;
        if (key !== beatKey) {
          beatKey = key;
          beatAt = performance.now();
          doneBy.clear();
          messageUntil = 0;
          wasThere = false;
        }
        // Touche déjà tenue quand le geste s'ouvre, ou à l'arrivée au rendez-vous: le maintien
        // commence maintenant, comme chez l'hôte; un appui, lui, est à refaire.
        const mine = model.rows.find((r) => r.who === 'me' && r.gesture !== null);
        const there = mine !== undefined && answers(mine);
        if (there && !wasThere && heldAt !== null)
          heldAt = mine.gesture?.type === 'hold' ? performance.now() : null;
        wasThere = there;
        frozen = model;
      }
      if (next !== signature || !visible) {
        signature = next;
        rebuild(shown);
      }
      visible = true;
      layer.hidden = false;
      update(shown, now, model === null);
      hush = false;
      placePin(shown, model === null);
    },
    onEvent(event, me, now, masked = false) {
      if (event.type === 'session_paused') loseKeys();
      const world = latest?.world;
      if (event.type === 'talk_ended' && event.farewell !== undefined && event.player === me) {
        const said = { ...event, farewell: event.farewell };
        // Celui de sa propre conversation ferme l'écran qui la portait: il se lit tout de suite.
        const own = !masked && (busy() || playing() !== null);
        notices.push(
          {
            text: (late) => {
              const at = latest?.world;
              return (late || masked) && at !== undefined
                ? lateFarewellText(options.content, at, said)
                : farewellText(
                    options.content,
                    at?.common.place ?? '',
                    said.villager,
                    said.farewell,
                    at ?? null,
                    said.turn,
                  );
            },
            ms: HISTOIRE_SETTINGS.farewellMs,
            held: () => !own && (busy() || playing() !== null),
          },
          now,
        );
      }
      if (event.type === 'scene_ended' && event.missed !== undefined && world !== undefined) {
        const text = missedText(
          options.content,
          world.common.place,
          event.scene,
          event.missed,
          world.common.day,
          world,
        );
        const { place, day } = world.common;
        const key = feastKey(event.scene, day);
        // Une ouverture qui attendait dans la file de l'hôte: ce joueur l'a peut-être déjà lu d'ici.
        if (!told.has(key) && !notices.waits(key)) {
          const feasts = options.content.time.events[place] ?? [];
          if (feasts.some((e) => openingOf(options.content, place, e)?.id === event.scene))
            told.add(key);
          notices.push(
            { text: () => text, ms: HISTOIRE_SETTINGS.missedMs, held: () => busy() || talking() },
            now,
          );
        }
      }
      if (latest !== null) showNotice(now);
      if (event.type !== 'scene_gesture') return;
      const name = world?.players[event.player].name ?? '';
      if (event.state === 'done') {
        doneBy.add(event.player);
        const gestureRows = (model ?? frozen)?.rows.filter((r) => r.gesture !== null) ?? [];
        if (gestureRows.length > 0 && gestureRows.every((r) => doneBy.has(r.player))) {
          successUntil = now + HISTOIRE_SETTINGS.togetherHoldMs;
          const last = model ?? frozen;
          if (last !== null) frozen = last;
        }
      } else if (event.state === 'wrong') {
        // La même erreur deux fois récrit le même état: c'est l'événement qui la montre.
        note.dataset.flash = note.dataset.flash === 'a' ? 'b' : 'a';
        const mine = event.player === me;
        cardSaid.say('');
        hush = true;
        message.textContent = fill(mine ? T.events.wrongMe : T.events.wrongOther, { nom: name });
        message.hidden = false;
        messageUntil = now + HISTOIRE_SETTINGS.gestureMessageMs;
      } else if (event.state === 'lost' || event.state === 'expired') {
        doneBy.delete(event.player);
        successUntil = 0;
        cardSaid.say('');
        hush = true;
        const text =
          event.state === 'lost'
            ? T.events.lost
            : fill(event.player === me ? T.events.expiredMe : T.events.expiredOther, {
                nom: event.player === me ? (world?.players[me === 0 ? 1 : 0].name ?? '') : name,
              });
        message.textContent = text;
        message.hidden = false;
        messageUntil = now + HISTOIRE_SETTINGS.gestureMessageMs;
      }
    },
    active() {
      return visible && (model?.hasGesture ?? false);
    },
    dispose() {
      keyTarget.removeEventListener('keydown', onDown);
      keyTarget.removeEventListener('keyup', onUp);
      watch.dispose();
      layer.remove();
      missed.remove();
      missedSaid.node.remove();
      cardSaid.node.remove();
    },
  };
}
