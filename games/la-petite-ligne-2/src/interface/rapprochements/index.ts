/**
 * Écran des Rapprochements (hautefonte/02, section 6): un pupitre vu d'au-dessus, deux papiers
 * dessinés en HTML et CSS, la chemise et le courrier à gauche, les ficelles du Tableau à droite. Il
 * ne lit que `archiveView`: de l'autre pupitre, un voyant, jamais un mot. Le curseur est local; tout
 * le reste vient de l'état, donc une coupure ou une reprise retrouve l'écran tel quel.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { RELATIONS, type Relation } from '../../donnees/schemas/rapprochements';
import type { ReadonlyWorld } from '../../etat/monde';
import type { GameEvent } from '../../simulation/noyau/evenements';
import type { Intent } from '../../simulation/noyau/entrees';
import {
  archivesAt,
  archiveView,
  boardPages,
  nextMeeting,
  threadsOf,
  type ArchiveView,
} from '../../simulation/rapprochements/lecture';
import { ARCHIVES } from '../../simulation/rapprochements/reglages';
import type { GameAction } from '../../actions';
import { formatHour } from '../annonce';
import { el, show } from '../dom';
import { fill, refusalText } from '../textes';
import { createKeyReader, MENU_ESCAPE, type KeysOf } from '../touches';
import {
  lessonStep,
  moveCursor,
  SEND,
  settleCursor,
  sideIds,
  type Cursor,
  type Move,
} from './curseur';
import { createReadingMemory } from './lecture-en-cours';
import { escapeHtml, paperHtml } from './papier';
import { boardPageHtml, threadHtml } from './tableau';
import { ARCHIVE_TEXTS as T } from './textes';
import './rapprochements.css';

export interface ArchiveScreenOptions {
  readonly layer: HTMLElement;
  readonly content: Content;
  readonly world: () => ReadonlyWorld | null;
  readonly local: () => PlayerIndex | null;
  readonly send: (intent: Intent) => void;
  readonly keyLabel: (code: string) => string;
  readonly keysOf?: KeysOf;
  readonly keyTarget: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  /** Une scène ou un dialogue se joue: l'écran attend dessous. */
  readonly busy?: () => boolean;
  readonly onCue?: (cue: string) => void;
}

export interface ArchiveScreen {
  frame(dtMs: number): void;
  onEvent(event: GameEvent): void;
  /** L'écran a le clavier. */
  isOpen(): boolean;
  dispose(): void;
}

const HINT_KEY = 'KeyI';
const SIDE_KEY = 'KeyX';
/** Durée d'une marginale (s), et garde avant qu'une carte se ferme (s): un appui de trop n'y touche pas. */
const NOTE_S = 6;
const CARD_GUARD_S = 0.5;
interface Card {
  readonly html: string;
  age: number;
}

function setHtml(node: HTMLElement, html: string): void {
  if (node.dataset.html === html) return;
  node.dataset.html = html;
  node.innerHTML = html;
}

export function createArchiveScreen(options: ArchiveScreenOptions): ArchiveScreen {
  const { content, send, keyLabel } = options;
  const pad = createKeyReader(options.keysOf, keyLabel);
  const root = el('div', { class: 'lpl-archives', role: 'dialog' });
  root.hidden = true;
  const part = (name: string): HTMLElement => {
    const node = el('div', { class: `lpl-archives__${name}` });
    root.append(node);
    return node;
  };
  const head = part('tete');
  const side = part('cote');
  const slots = [part('place'), part('place')] as const;
  const strings = part('fils');
  const slip = part('billet');
  const meeting = part('rendez-vous');
  const naming = part('mot');
  const foot = part('pied');
  const loupe = part('loupe');
  const board = part('tableau');
  const cardNode = part('carte');
  options.layer.append(root);

  let cursor: Cursor = { zone: 'side', row: 0 };
  let zoomed = false;
  let boardOpen = false;
  let note: { readonly html: string; left: number } | null = null;
  let cards: Card[] = [];
  let view: ArchiveView | null = null;
  const reading = createReadingMemory();
  /** Papiers sur le pupitre à l'image d'avant: un papier qui vient d'y être mis prend le curseur. */
  let shown: readonly string[] = [];
  let wasNaming = false;

  const cue = (name: string): void => options.onCue?.(name);
  const kbd = (code: string): string =>
    `<kbd>${escapeHtml(code === MENU_ESCAPE ? T.escape : keyLabel(code))}</kbd>`;
  const key = (action: GameAction): string => `<kbd>${escapeHtml(pad.label(action))}</kbd>`;
  const say = (text: string, values: Readonly<Record<string, string | number>> = {}): string =>
    escapeHtml(fill(text, values));

  function otherName(): string {
    const me = options.local();
    return options.world()?.players[me === 0 ? 1 : 0].name ?? '';
  }
  function keeperName(id: string): string {
    const place = content.places[options.world()?.common.place ?? ''];
    return place?.villagers.find((v) => v.id === id)?.name ?? '';
  }
  /** Un billet au bas du pupitre, le temps de le lire. */
  function tell(html: string): void {
    note = { html, left: NOTE_S };
  }

  // ---------- Dessin

  function headHtml(v: ArchiveView, minutes: number): string {
    const nom = otherName();
    const { partner } = v;
    const state =
      partner.player === null && !partner.ready
        ? 'away'
        : partner.ready
          ? v.naming === 'mine'
            ? 'word'
            : v.pick === null
              ? 'ready'
              : 'confirm'
          : partner.picked
            ? 'picked'
            : 'reading';
    const pearls = Array.from(
      { length: v.total },
      (_, i) => `<i class="${i < v.threads.length ? 'fait' : ''}"></i>`,
    ).join('');
    return `<div class="titre"><small>${escapeHtml(v.def.title)} · ${escapeHtml(v.deskNames[v.desk])}</small><h2>${escapeHtml(v.def.question)}</h2></div>
      <div class="perles" aria-label="${say(T.progress, { n: v.threads.length, max: v.total })}">${pearls}</div>
      <div class="voyant ${partner.ready ? 'ready' : state}"><i></i><span>${say(T.partner[state], { nom, touche: pad.label('confirm') })}</span></div>
      <div class="heure">${escapeHtml(formatHour(Math.floor(minutes)))}</div>`;
  }

  function sideHtml(v: ArchiveView): string {
    const row = cursor.zone === 'side' ? cursor.row : -1;
    const item = (id: string, title: string, at: number, extra: string, cls = ''): string =>
      `<li><button type="button" tabindex="-1" class="${cls}${at === row ? ' vise' : ''}" data-sortir="${id}"><span>${escapeHtml(title)}</span>${extra}</button></li>`;
    const pile = v.pile.map((p, i) => item(p.id, p.title, i, '')).join('');
    const inbox = v.inbox
      .map((p, i) =>
        item(
          p.id,
          p.title,
          v.pile.length + i,
          `<small>${p.seconds > 0 ? say(T.onTheWay, { s: p.seconds }) : say(T.arrived)}</small>`,
          p.seconds > 0 ? 'route' : 'arrive',
        ),
      )
      .join('');
    const leaving =
      v.leaving === 0
        ? ''
        : `<p class="parti">${say(v.leaving === 1 ? T.leaving.one : T.leaving.many, { n: v.leaving, nom: otherName() })}</p>`;
    return `<section class="chemise"><h3>${say(T.pile)}</h3>${pile === '' ? `<p>${say(T.pileEmpty)}</p>` : `<ul>${pile}</ul>`}</section>
      <section class="tube"><h3>${say(T.inbox)} <small>${escapeHtml(v.carrier)}</small></h3>${inbox === '' ? `<p>${say(T.inboxEmpty)}</p>` : `<ul>${inbox}</ul>`}${leaving}</section>`;
  }

  function slotHtml(v: ArchiveView, index: number): string {
    const paper = v.open[index];
    const hint =
      v.pile.length > 0
        ? T.slotHint.pile
        : v.inbox.some((p) => p.seconds === 0)
          ? T.slotHint.inbox
          : null;
    if (paper === undefined)
      return `<div class="libre"><b>${say(T.slot)}</b>${hint === null ? '' : `<span>${say(hint)}</span>`}</div>`;
    const here = cursor.zone === 'paper' && cursor.piece === paper.def.id;
    const row = here && cursor.zone === 'paper' ? cursor.row : null;
    const whole = v.pick?.piece === paper.def.id && v.pick.field === null;
    const send_ = paper.def.onSite
      ? `<span class="sur-place">${say(T.onSite)}</span>`
      : `<button type="button" tabindex="-1" class="envoyer${row === SEND ? ' vise' : ''}" data-envoyer="${paper.def.id}">${say(T.send, { nom: otherName() })}</button>`;
    return `<div class="feuille${here ? ' active' : ''}">${paperHtml(paper, { focus: row, pick: v.pick, stamped: v.ready ? T.mine.stamped : null })}<div class="bas">${send_}${whole ? `<b>${say(T.whole)}${v.ready ? ` · ${say(T.mine.stamped)}` : ''}</b>` : ''}</div></div>`;
  }

  function meetingHtml(world: ReadonlyWorld): string {
    const next = nextMeeting({ content, world });
    if (next === null) return '';
    const now = next.inMinutes === 0;
    return say(now ? T.meeting.now : T.meeting.soon, {
      quoi: next.name,
      heure: formatHour(now ? next.lastStart : next.from),
    });
  }

  function stringsHtml(v: ArchiveView): string {
    const rows = v.threads
      .map((t) => `<li class="${t.relation}"><i></i><span>${escapeHtml(t.thread)}</span></li>`)
      .join('');
    return `<h3>${say(T.board)}</h3>${rows === '' ? `<p>${say(T.boardEmpty)}</p>` : `<ol>${rows}</ol>`}`;
  }

  function hintHtml(v: ArchiveView): string {
    const { hint } = v;
    const keeper = keeperName(v.def.keeper);
    const accord =
      hint.asked === null
        ? ''
        : `<p class="accord">${say(T.hint[hint.asked === 'mine' ? 'asked' : 'offered'], { nom: keeper, autre: otherName(), touche: keyLabel(HINT_KEY) })}</p>`;
    if (hint.text === null) return '';
    const nom = otherName();
    const where =
      hint.level < 2
        ? ''
        : hint.titles.length === 0
          ? `<p>${say(T.hint.elsewhere, { nom })}</p>`
          : `<p>${say(T.hint.look)} <b>${hint.titles.map(escapeHtml).join(', ')}</b>${hint.titles.length > 1 ? `. ${say(T.hint.both)}` : ''}</p>`;
    const glow = hint.level >= 3 && hint.titles.length > 0 ? `<p>${say(T.hint.glow)}</p>` : '';
    return `<div class="indice"><h4>${say(T.hint.title)}</h4><p>${escapeHtml(hint.text)}</p>${where}${glow}${accord}</div>`;
  }

  /** Le billet sous les papiers: une marginale, sinon la leçon, sinon l'indice demandé. */
  function slipHtml(v: ArchiveView): string {
    if (note !== null) return note.html;
    const nom = otherName();
    const hint = hintHtml(v);
    if (v.naming === 'theirs') return `<p class="attente">${say(T.mine.theirs, { nom })}</p>`;
    const lesson = v.def.lesson
      ? `<p class="lecon">${say(T.lesson[lessonStep(v)], { nom })}</p>`
      : '';
    // Un choix validé se dit toujours, même quand un indice est à l'écran.
    const waiting = v.ready ? `<p class="attente">${say(T.mine.ready, { nom })}</p>` : '';
    return hint === '' ? lesson || waiting : waiting + hint;
  }

  const RELATION_KEYS: Readonly<Record<Relation, GameAction>> = {
    agree: 'left',
    contradict: 'down',
    lack: 'right',
  };

  function namingHtml(v: ArchiveView): string {
    if (v.naming !== 'mine') return '';
    const words = RELATIONS.map(
      (r) =>
        `<button type="button" tabindex="-1" class="${r}" data-mot="${r}">${key(RELATION_KEYS[r])}<b>${say(T.relations[r].verb)}</b><small>${say(T.relations[r].means)}</small></button>`,
    ).join('');
    return `<p>${say(T.mine.naming, { nom: otherName() })}</p><div>${words}</div>`;
  }

  function footHtml(v: ArchiveView): string {
    const k = T.keys;
    const out: string[] = [];
    const add = (keys: string, text: string): void => {
      out.push(`<span>${keys} ${escapeHtml(text)}</span>`);
    };
    if (v.naming === 'mine') {
      add(key('back'), k.cancel);
      add(key('notebook'), k.board);
      add(kbd(MENU_ESCAPE), k.leave);
      return out.join('');
    } else {
      add(key('up') + key('down'), k.move);
      add(key('left') + key('right'), k.paper);
      if (cursor.zone === 'side') add(key('act'), v.inbox.length > 0 ? k.take : k.read);
      else {
        const picked = v.pick?.piece === cursor.piece && v.pick.field === cursor.row;
        add(key('act'), cursor.row === SEND ? k.send : picked ? k.unpick : k.pick);
        add(key('slot-next'), k.whole);
        add(key('camera-right'), k.loupe);
      }
      if (v.pick !== null && !v.ready) add(key('confirm'), k.confirm);
      add(key('back'), v.ready ? k.cancel : cursor.zone === 'paper' ? k.putBack : k.leave);
    }
    const { hint } = v;
    const more =
      hint.wait > 0
        ? fill(T.hint.wait, { s: hint.wait })
        : hint.rescue
          ? fill(T.hint.rescue, { nom: keeperName(v.def.keeper) })
          : hint.level > 0
            ? T.hint.more
            : T.hint.ask;
    add(kbd(HINT_KEY), more);
    add(key('notebook'), k.board);
    if (v.sameTable && v.partner.player === null) add(kbd(SIDE_KEY), k.side);
    if (cursor.zone === 'paper' || v.ready) add(kbd(MENU_ESCAPE), k.leave);
    return out.join('');
  }

  function loupeHtml(v: ArchiveView): string {
    if (!zoomed || cursor.zone !== 'paper') return '';
    const { piece, row } = cursor;
    const paper = v.open.find((p) => p.def.id === piece);
    if (paper === undefined) return '';
    const picked = v.pick?.piece === piece && v.pick.field === row;
    const detail = paper.def.fields.find((f) => f.id === row)?.zoom ?? null;
    return `${paperHtml(paper, { focus: row, pick: v.pick, stamped: v.ready ? T.mine.stamped : null })}
      ${detail === null ? '' : `<p class="detail">${escapeHtml(detail)}</p>`}
      <p class="touches"><span>${key('up')}${key('down')} ${say(T.keys.move)}</span><span>${key('act')} ${say(picked ? T.keys.unpick : T.keys.pick)}</span><span>${key('confirm')} ${say(T.keys.confirm)}</span><span>${key('camera-right')} ${say(T.keys.close)}</span></p>`;
  }

  function boardHtml(world: ReadonlyWorld): string {
    if (!boardOpen) return '';
    const pages = boardPages({ content, world });
    const current = view === null ? -1 : pages.findIndex((p) => p.id === view?.def.id);
    const page = pages[current];
    return `<h1>${say(T.boardTitle)}</h1>${page === undefined ? '' : boardPageHtml(page)}<p class="touches">${key('notebook')} ${say(T.keys.close)}</p>`;
  }

  function draw(world: ReadonlyWorld): void {
    const v = view;
    const parts = [head, side, ...slots, strings, slip, meeting, naming, foot];
    for (const node of parts) show(node, v !== null);
    if (v !== null) {
      setHtml(head, headHtml(v, world.minutes));
      setHtml(side, sideHtml(v));
      slots.forEach((slot, i) => {
        setHtml(slot, slotHtml(v, i));
      });
      setHtml(strings, stringsHtml(v));
      const billet = slipHtml(v);
      setHtml(slip, billet);
      show(slip, billet !== '' && v.naming !== 'mine');
      const rendezvous = meetingHtml(world);
      setHtml(meeting, rendezvous);
      show(meeting, rendezvous !== '');
      setHtml(naming, namingHtml(v));
      show(naming, v.naming === 'mine');
      setHtml(foot, footHtml(v));
    }
    const big = v === null ? '' : loupeHtml(v);
    setHtml(loupe, big);
    show(loupe, big !== '');
    const wall = v === null ? '' : boardHtml(world);
    setHtml(board, wall);
    show(board, wall !== '');
    setHtml(cardNode, cards[0]?.html ?? '');
    show(cardNode, cards.length > 0);
  }

  // ---------- Gestes

  function take(v: ArchiveView, piece: string): void {
    if (v.open.length >= ARCHIVES.capacity) {
      tell(`<p>${say(T.deskFull, { droite: pad.label('right'), retour: pad.label('back') })}</p>`);
      cue('refus');
      return;
    }
    send({ type: 'archive_move', piece, to: 'open' });
    cue('poser');
  }
  function pick(piece: string, field: string | null): void {
    send({ type: 'archive_pick', piece, field });
    cue('choix');
  }
  function sendAway(piece: string): void {
    send({ type: 'archive_move', piece, to: 'tube' });
    cue('poser');
  }
  function name(relation: Relation): void {
    send({ type: 'archive_relation', relation });
  }
  function act(v: ArchiveView): void {
    if (cursor.zone === 'side') {
      const id = sideIds(v)[cursor.row];
      if (id !== undefined) take(v, id);
    } else if (cursor.row === SEND) sendAway(cursor.piece);
    else pick(cursor.piece, cursor.row);
  }
  function back(v: ArchiveView, escape: boolean): void {
    if (zoomed || boardOpen) {
      zoomed = false;
      boardOpen = false;
    } else if (escape) send({ type: 'archive_leave' });
    else if (v.naming === 'mine') send({ type: 'archive_cancel' });
    else if (cursor.zone === 'side' && !v.ready) send({ type: 'archive_leave' });
    else if (v.ready) send({ type: 'archive_cancel' });
    else if (cursor.zone === 'paper') {
      send({ type: 'archive_move', piece: cursor.piece, to: 'pile' });
      cue('poser');
    }
  }
  function closeCard(): void {
    if ((cards[0]?.age ?? 0) <= CARD_GUARD_S) return;
    cards = cards.slice(1);
    const world = options.world();
    if (world !== null) draw(world);
  }

  function directionOf(code: string): Move | null {
    if (code === 'ArrowUp' || pad.is('up', code)) return 'up';
    if (code === 'ArrowDown' || pad.is('down', code)) return 'down';
    if (code === 'ArrowLeft' || pad.is('left', code)) return 'left';
    return code === 'ArrowRight' || pad.is('right', code) ? 'right' : null;
  }

  function onKey(raw: Event): void {
    if (!(raw instanceof KeyboardEvent) || !isOpen()) return;
    raw.preventDefault();
    const { code } = raw;
    const move = directionOf(code);
    if (raw.repeat && move === null) return;
    if (cards.length > 0) {
      if (pad.is('act', code) || pad.is('confirm', code) || pad.is('back', code)) closeCard();
      return;
    }
    const v = view;
    if (v === null) return;
    if (pad.is('back', code)) back(v, code === MENU_ESCAPE);
    else if (pad.is('notebook', code)) {
      boardOpen = !boardOpen;
      zoomed = false;
      cue(boardOpen ? 'carnet-ouvre' : 'carnet-ferme');
    } else if (boardOpen) return;
    else if (v.naming === 'mine') {
      const word =
        move === null
          ? undefined
          : { left: 'agree', down: 'contradict', right: 'lack', up: null }[move];
      if (raw.repeat || word === undefined || word === null) return;
      name(word as Relation);
    } else if (code === HINT_KEY)
      send({ type: 'archive_hint', links: v.threads.length, level: v.hint.level });
    else if (move !== null) cursor = moveCursor(v, cursor, move, zoomed);
    else if (pad.is('act', code)) act(v);
    else if (pad.is('confirm', code)) {
      zoomed = false;
      send({ type: 'archive_confirm' });
    } else if (pad.is('slot-next', code)) {
      if (cursor.zone === 'paper') pick(cursor.piece, null);
    } else if (pad.is('camera-right', code)) {
      zoomed = !zoomed && cursor.zone === 'paper';
      cursor = settleCursor(v, cursor, zoomed);
    } else if (code === SIDE_KEY && v.sameTable) send({ type: 'archive_side' });
    const world = options.world();
    if (world !== null) draw(world);
  }

  function onClick(raw: Event): void {
    const v = view;
    const node = raw.target instanceof Element ? raw.target : null;
    if (cards.length > 0) {
      closeCard();
      return;
    }
    if (node === null || v === null) return;
    const data = (name_: string): string | null =>
      node.closest(`[data-${name_}]`)?.getAttribute(`data-${name_}`) ?? null;
    const word = RELATIONS.find((r) => r === data('mot'));
    const [out, away, field, piece] = [
      data('sortir'),
      data('envoyer'),
      data('champ'),
      data('papier'),
    ];
    if (word !== undefined) name(word);
    else if (out !== null) take(v, out);
    else if (away !== null) sendAway(away);
    else if (piece !== null && field !== null) {
      cursor = { zone: 'paper', piece, row: field };
      pick(piece, field);
    }
  }

  function isOpen(): boolean {
    return (view !== null || cards.length > 0) && options.busy?.() !== true;
  }

  function onEvent(event: GameEvent): void {
    const me = options.local();
    const world = options.world();
    if (me === null || world === null) return;
    if (event.type === 'refused') {
      if (event.player === me && view !== null) {
        tell(`<p>${say(refusalText(event.reason))}</p>`);
        cue('refus');
      }
      return;
    }
    if (!event.type.startsWith('archive_') || !('case' in event)) return;
    const archives = archivesAt(content, world.common.place);
    const def = archives.cases[event.case];
    if (def === undefined) return;
    const keeper = keeperName(def.keeper);
    // Seul qui a le dossier sous les yeux en lit les cartes; l'autre les retrouvera au Tableau.
    const mine = view?.def.id === def.id || reading.reads(def.id);
    if (event.type === 'archive_linked') {
      const thread = threadsOf(archives, def, [{ id: event.link, way: event.way }])[0];
      if (!mine || thread === undefined) return;
      note = null;
      zoomed = false;
      boardOpen = false;
      const helped = event.helped ? `<small>${say(T.helped, { nom: keeper })}</small>` : '';
      cards.push({
        age: 0,
        html: `<div class="trouve"><small>${say(T.found)}</small><h2>${escapeHtml(thread.thread)}</h2>${helped}${threadHtml(thread)}<p class="touches">${key('act')} ${say(T.keys.next)}</p></div>`,
      });
      cue('carnet-ouvre');
    } else if (event.type === 'archive_closed') {
      if (!mine) return;
      const lines = def.conclusion.map((c) => `<p>${escapeHtml(c)}</p>`).join('');
      cards.push({
        age: 0,
        html: `<div class="conclu"><h2>${escapeHtml(def.question)}</h2><ol>${def.links.map((l) => `<li>${escapeHtml(l.thread)}</li>`).join('')}</ol>${lines}<span class="lpl-papier__tampon red">${say(T.closed)}</span><p class="touches">${key('act')} ${say(T.keys.next)}</p></div>`,
      });
    } else if (event.type === 'archive_missed' && mine) {
      const text =
        event.why === 'aside' ? def.asides[event.line]?.text : def.margins[event.why][event.line];
      if (text === undefined) return;
      tell(
        `<p class="marginale">${escapeHtml(text)}</p><small>${say(T.signed, { nom: keeper })}</small>`,
      );
      cue('poser');
    } else if (event.type === 'archive_ready' && event.player !== me && mine) cue('choix');
    else if (event.type === 'archive_sent' && event.player !== me && mine) cue('poser');
    else if (event.type === 'archive_hinted' && mine) {
      note = null;
      cue('choix');
    }
  }

  options.keyTarget.addEventListener('keydown', onKey);
  root.addEventListener('click', onClick);

  return {
    onEvent,
    isOpen,
    frame(dtMs) {
      const dt = dtMs / 1000;
      const world = options.world();
      const me = options.local();
      if (world === null || me === null) return;
      view = archiveView({ content, world }, me);
      reading.see(view?.def.id ?? null, dt);
      if (note !== null) {
        note.left -= dt;
        if (note.left <= 0) note = null;
      }
      const open = isOpen();
      show(root, open);
      if (view === null) {
        zoomed = false;
        boardOpen = false;
        note = null;
        shown = [];
        cursor = { zone: 'side', row: 0 };
      } else {
        const ids = view.open.map((p) => p.def.id);
        const fresh = ids.find((id) => !shown.includes(id));
        if (fresh !== undefined) cursor = { zone: 'paper', piece: fresh, row: '' };
        shown = ids;
        // Le mot à nommer passe devant tout: la loupe et le Tableau se referment.
        if (view.naming !== null) zoomed = false;
        if (view.naming !== null && !wasNaming) boardOpen = false;
        wasNaming = view.naming !== null;
        cursor = settleCursor(view, cursor, zoomed);
        if (cursor.zone !== 'paper') zoomed = false;
      }
      if (!open) return;
      const card = cards[0];
      if (card !== undefined) card.age += dt;
      draw(world);
    },
    dispose() {
      options.keyTarget.removeEventListener('keydown', onKey);
      root.remove();
    },
  };
}
