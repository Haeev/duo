/**
 * Écrans des briques de la rue, propres à chaque joueur: la carte de lecture (`read_opened`;
 * Espace ou Retour la ferme), la vitrine (`browse_opened`: Z et S ou les flèches choisissent,
 * Espace note ou raye l'envie, Retour ferme) et le compte à rebours de l'attente. Les avis courts
 * (écouter, nourrir, fin d'attente, envie de l'autre) sont rendus à `index.ts`, qui les montre
 * dans le HUD.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { ReadonlyWorld } from '../../etat/monde';
import type { Intent } from '../../simulation/noyau/entrees';
import type { GameEvent } from '../../simulation/noyau/evenements';
import { el } from '../dom';
import { fill } from '../textes';
import { createKeyReader, type KeysOf } from '../touches';
import { readCard, waitView, windowView, type ReadCard, type WindowView } from './modele';
import { STREET_TEXTS as T } from './textes';
import { createSpokenZone } from '../zone-dite';
import './rue.css';

export interface StreetScreen {
  isOpen(): boolean;
  /** Avis à montrer dans le HUD pour cet événement, `null`: rien (ou l'écran s'en charge). */
  onEvent(event: GameEvent, me: PlayerIndex, now: number): string | null;
  frame(world: ReadonlyWorld, me: PlayerIndex): void;
  key(code: string, now: number): boolean;
  close(): void;
  dispose(): void;
}

type Open =
  | { readonly kind: 'read'; readonly card: ReadCard }
  | { readonly kind: 'browse'; readonly target: string; readonly shop: string };

export function createStreetScreen(
  root: HTMLElement,
  content: Content,
  send: (intent: Intent) => void,
  keyLabel: (code: string) => string,
  openGuardMs: number,
  nameOf: (player: PlayerIndex) => string,
  keysOf?: KeysOf,
): StreetScreen {
  const pad = createKeyReader(keysOf, keyLabel);
  const isUp = (code: string): boolean => code === 'ArrowUp' || pad.is('up', code);
  const isDown = (code: string): boolean => code === 'ArrowDown' || pad.is('down', code);
  const layer = el('div', { class: 'lpl-street-layer' });
  root.append(layer);
  const countdown = el('div', { class: 'lpl-street-wait', 'aria-hidden': 'true' });
  countdown.hidden = true;
  const waitSaid = createSpokenZone('attente-de-rue-dite');
  root.append(countdown, waitSaid.node);
  let waitedFor = '';

  let open: Open | null = null;
  let openedAt = 0;
  let focus = 0;
  let view: WindowView | null = null;
  let drawn = '';
  /** La dernière attente vue: son meuble et ce qu'on y attendait (pour l'avis d'arrivée). */
  let lastWait: { target: string; what: string } | null = null;

  const itemName = (item: string): string => content.items[item]?.name ?? item;
  const chip = (action: 'act' | 'back'): HTMLElement =>
    el('span', { class: 'key', text: pad.label(action) });

  function close(): void {
    open = null;
    view = null;
    drawn = '';
    layer.replaceChildren();
  }

  function drawRead(card: ReadCard, noted: boolean): void {
    layer.replaceChildren(
      el('article', { class: 'lpl-street-card', role: 'dialog', 'aria-label': card.title }, [
        el('h2', { text: card.title }),
        el('p', { class: 'lpl-street-card__text', text: card.text }),
        noted ? el('p', { class: 'lpl-street-card__noted', text: T.read.noted }) : null,
        el('p', { class: 'lpl-street-keys' }, [chip('back'), T.read.close]),
      ]),
    );
  }

  function drawWindow(v: WindowView, me: PlayerIndex): void {
    const signature = JSON.stringify([v, focus]);
    if (signature === drawn) return;
    drawn = signature;
    const theirs = fill(T.browse.theirs, { nom: nameOf(me === 0 ? 1 : 0) });
    const tag = (text: string, extra = ''): HTMLElement =>
      el('span', { class: `lpl-street-tag${extra}`, text });
    const rows = v.rows.map((row, i) =>
      el('li', { class: `lpl-street-row${i === focus ? ' lpl-street-row--on' : ''}` }, [
        el('span', { class: 'lpl-street-row__name', text: row.name }),
        el('span', { class: 'lpl-street-row__price', text: row.price }),
        row.novelty ? tag(T.browse.novelty) : null,
        row.need ? tag(T.browse.need) : null,
        row.mine ? tag(T.browse.mine, ' lpl-street-tag--mine') : null,
        row.theirs ? tag(theirs) : null,
      ]),
    );
    const current = v.rows[focus];
    layer.replaceChildren(
      el(
        'article',
        { class: 'lpl-street-card lpl-street-card--window', role: 'dialog', 'aria-label': v.title },
        [
          el('h2', { text: v.title }),
          v.open ? null : el('p', { class: 'lpl-street-card__closed', text: T.browse.closed }),
          rows.length === 0
            ? el('p', { text: T.browse.empty })
            : el('ul', { class: 'lpl-street-rows' }, rows),
          el('p', { class: 'lpl-street-keys' }, [
            current === undefined ? null : chip('act'),
            current === undefined ? null : current.mine ? T.browse.unnote : T.browse.note,
            chip('back'),
            T.browse.close,
          ]),
        ],
      ),
    );
  }

  return {
    isOpen: () => open !== null,
    onEvent(event, me, now) {
      if (event.type === 'read_opened' && event.player === me) {
        const card = readCard(content, event.prop, event.variant);
        if (card === null) return null;
        open = { kind: 'read', card };
        openedAt = now;
        drawRead(card, event.noted);
      } else if (event.type === 'browse_opened' && event.player === me) {
        open = { kind: 'browse', target: event.target, shop: event.shop };
        openedAt = now;
        focus = 0;
        drawn = '';
      } else if (event.type === 'listened' && event.player === me) {
        const air = content.book.entries[event.entry]?.name ?? event.entry;
        return fill(event.fresh ? T.listen.fresh : T.listen.listening, { air });
      } else if (event.type === 'fed') {
        const objet = itemName(event.item);
        if (event.player !== me) return fill(T.feed.otherFed, { nom: nameOf(event.player), objet });
        if (event.together) return T.feed.together;
        if (event.bond !== null && event.bond > 1) return fill(T.feed.bond, { n: event.bond });
        return fill(T.feed.fed, { objet });
      } else if (event.type === 'wait_ended' && event.player === me && event.arrived) {
        return lastWait?.target === event.target
          ? fill(T.wait.arrived, { quoi: lastWait.what })
          : null;
      } else if (event.type === 'wish_noted') {
        const objet = itemName(event.item);
        if (event.player === me)
          return fill(event.on ? T.browse.noted : T.browse.unnoted, { objet });
        return event.on ? fill(T.browse.otherNoted, { nom: nameOf(event.player), objet }) : null;
      }
      return null;
    },
    frame(world, me) {
      const wait = waitView(content, world, me);
      if (wait !== null) lastWait = { target: wait.target, what: wait.what };
      countdown.hidden = wait === null;
      if (wait !== null && countdown.textContent !== wait.line) countdown.textContent = wait.line;
      // Dite une fois au début: les minutes qui défilent se taisent, l'arrivée a son avis.
      const awaited = wait === null ? '' : `${wait.target}|${wait.what}`;
      if (awaited !== waitedFor) waitSaid.say(wait === null ? '' : wait.line);
      waitedFor = awaited;
      if (open?.kind !== 'browse') return;
      view = windowView(content, world, me, open.shop);
      if (view === null) {
        close();
        return;
      }
      focus = Math.max(0, Math.min(focus, view.rows.length - 1));
      drawWindow(view, me);
    },
    key(code, now) {
      if (open === null) return false;
      // Garde à l'ouverture: l'Espace qui a ouvert la carte ne la referme pas aussitôt.
      if (now - openedAt < openGuardMs) return true;
      if (pad.is('back', code) || (open.kind === 'read' && pad.is('act', code))) {
        close();
        return true;
      }
      if (open.kind !== 'browse' || view === null) return true;
      if (isUp(code)) focus = Math.max(0, focus - 1);
      else if (isDown(code)) focus = Math.min(view.rows.length - 1, focus + 1);
      else if (pad.is('act', code)) {
        const row = view.rows[focus];
        if (row !== undefined) send({ type: 'wish_note', target: open.target, item: row.item });
      }
      return true;
    },
    close,
    dispose() {
      layer.remove();
      countdown.remove();
      waitSaid.node.remove();
    },
  };
}
