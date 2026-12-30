/**
 * Écran d'un service de restaurant (Midi pile, hautefonte/02 section 3). Il ne lit que
 * `serviceView`: ce que le poste de ce joueur a le droit de voir. À la salle, les vignettes, les
 * humeurs au-dessus des tables et les numéros du passe-plat; à la cuisine, les tickets au mot près,
 * les feux, les assiettes. L'autre côté de la cloison est voilé: on se parle.
 *
 * Le geste de cuisine naît de l'état (`work` et sa graine), jamais d'un événement: un joueur qui
 * revient après une coupure retrouve le sien.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { Post, ServiceDef, ServiceLines } from '../../donnees/schemas/service';
import type { ReadonlyWorld } from '../../etat/monde';
import { assistFactor } from '../../simulation/aide/index';
import { modifiersOf } from '../../simulation/besoins/jauges';
import { createMinigame, windowScaleOf, type Minigame } from '../../simulation/cuisine/minijeu';
import type { Intent } from '../../simulation/noyau/entrees';
import type { GameEvent } from '../../simulation/noyau/evenements';
import {
  levelOf,
  linesOf,
  serviceOf,
  serviceView,
  type CuisineView,
  type SalleView,
  type ServiceView,
} from '../../simulation/service/lecture';
import { trainingAt } from '../../simulation/service/arrivees';
import { dishGesture, gestureAim, MISE, ticketText } from '../../simulation/service/plats';
import { formatEuros } from '../../simulation/sac/argent';
import { SERVICE } from '../../simulation/service/reglages';
import { isDrowned, shoutSeconds } from './cri';
import { watchKeys } from '../clavier-perdu';
import { cookPicto, gaugeHtml } from '../cuisine/jauge';
import { el, setText, show, toggle } from '../dom';
import type { ProjectToScreen } from '../hud';
import { fill } from '../textes';
import { isBack, type KeysOf } from '../touches';
import { SERVICE_TEXTS as T } from './textes';
import './service.css';

export interface ServiceScreenOptions {
  readonly layer: HTMLElement;
  readonly content: Content;
  readonly world: () => ReadonlyWorld | null;
  readonly local: () => PlayerIndex | null;
  readonly send: (intent: Intent) => void;
  readonly keyLabel: (code: string) => string;
  readonly keysOf?: KeysOf;
  readonly keyTarget: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  readonly projectToScreen?: ProjectToScreen;
  /** Vrai pendant une scène ou un dialogue. */
  readonly busy?: () => boolean;
  readonly calm?: () => boolean;
  readonly onCue?: (cue: string) => void;
}

export interface ServiceScreen {
  frame(dtMs: number): void;
  onEvent(event: GameEvent): void;
  /** Le geste de cuisine ou la carte de fin a le clavier. */
  isOpen(): boolean;
  /** Un poste est tenu: la barre d'outils et la météo s'effacent. */
  active(): boolean;
  dispose(): void;
}

type Ended = Extract<GameEvent, { type: 'service_ended' }>;

/** Durées d'affichage (s) et hauteurs des étiquettes du monde (m). */
const NOTE_S = 3;
const BRIEF_S = 9;
const END_GUARD_S = 0.6;
/** Une scène née du service (le visa) commence juste après lui: la carte lui laisse le pas (s). */
const END_WAIT_S = 0.4;
/** Les flèches choisissent, sans rebindage: comme celles du dressage (`cuisine/minijeu.ts`). */
const PICK: Readonly<Partial<Record<string, -1 | 1>>> = { ArrowLeft: -1, ArrowRight: 1 };
const HEIGHT = { client: 1.9, table: 1.05, pass: 1.15, fire: 1.25, veil: 1.3, hook: 2 } as const;

/** Du passe-plat à la cloison qui sépare les deux postes (m). */
const WALL = 0.75;

/** Étoiles d'un service, pleines puis vides. */
function stars(count: number): string {
  return '★'.repeat(count) + '☆'.repeat(5 - count);
}

/** Bas de l'en-tête et de sa consigne (px de l'interface). */
const UNDER_HEAD = 116;
/**
 * Bulles des clients (px de l'interface): largeur d'une réplique, d'une lettre du mot, hauteurs du
 * mot, d'une ligne et des bords, lettres par ligne, décalage d'une bulle à côté de son client, et ce
 * qui dépasse du client sous sa bulle.
 */
const BUBBLE = {
  width: 224,
  letter: 12,
  word: 26,
  line: 22,
  edge: 14,
  perLine: 25,
  aside: 76,
  gap: 6,
  body: 45,
} as const;

/** Ce que dit un client, avant de savoir où sa bulle tient. */
interface Speech {
  readonly seat: string;
  /** Numéro de sa table, redit quand la bulle s'écarte de lui. */
  readonly table: number;
  readonly cls: string;
  readonly word: string;
  readonly says: string | null;
  /** Le plus pressant d'abord: c'est sa bulle qui garde sa place. */
  readonly rank: number;
}

interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const SVG = 'http://www.w3.org/2000/svg';

function escape(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
}

function setHtml(node: HTMLElement, html: string): void {
  if (node.dataset.html === html) return;
  node.dataset.html = html;
  node.innerHTML = html;
}

/** Enveloppe convexe de points de l'écran (le voile de l'autre côté de la cloison). */
export function hull(points: readonly { x: number; y: number }[]): { x: number; y: number }[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: readonly { x: number; y: number }[]): { x: number; y: number }[] => {
    const out: { x: number; y: number }[] = [];
    for (const p of list) {
      for (;;) {
        const a = out.at(-2);
        const b = out.at(-1);
        if (a === undefined || b === undefined) break;
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 0) break;
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

type Project = (x: number, y: number, h: number) => { x: number; y: number } | null;

/**
 * Prolonge la projection hors de l'écran (elle y rend `null`, or les bouts d'une pièce y sont
 * souvent): caméra orthographique, donc trois pas d'un mètre pris près du joueur suffisent.
 */
export function extend(
  project: Project,
  x: number,
  y: number,
): ((x: number, y: number, h: number) => { x: number; y: number }) | null {
  const o = project(x, y, 0);
  const right = project(x + 1, y, 0);
  const down = project(x, y + 1, 0);
  const up = project(x, y, 1);
  if (o === null || right === null || down === null || up === null) return null;
  const along = (axis: 'x' | 'y', px: number, py: number, h: number): number =>
    o[axis] +
    (px - x) * (right[axis] - o[axis]) +
    (py - y) * (down[axis] - o[axis]) +
    h * (up[axis] - o[axis]);
  return (px, py, h) => ({ x: along('x', px, py, h), y: along('y', px, py, h) });
}

export function createServiceScreen(options: ServiceScreenOptions): ServiceScreen {
  const { content, send, keyLabel } = options;
  const root = el('div', { class: 'lpl-service' });
  root.hidden = true;
  options.layer.append(root);
  const veil = document.createElementNS(SVG, 'svg');
  veil.setAttribute('class', 'lpl-service__voile');
  const shape = document.createElementNS(SVG, 'path');
  veil.append(shape);
  const veilText = el('div', { class: 'lpl-service__voile-mot' });
  const tags = el('div', { class: 'lpl-service__monde' });
  const head = el('div', { class: 'lpl-service__tete' });
  const side = el('div', { class: 'lpl-service__cote' });
  const foot = el('div', { class: 'lpl-service__pied' });
  const hand = el('div', { class: 'lpl-service__main' });
  const banner = el('div', { class: 'lpl-service__bandeau' });
  const shout = el('div', { class: 'lpl-service__cri' });
  const note = el('div', { class: 'lpl-service__note' });
  const desk = el('div', { class: 'lpl-service__geste' });
  root.append(veil, veilText, tags, head, side, foot, hand, banner, shout, note, desk);
  const card = el('div', { class: 'lpl-service__fin' });
  card.hidden = true;
  options.layer.append(card);

  let shoutLeft = 0;
  let shouted: keyof ServiceLines | null = null;
  let noteLeft = 0;
  let briefLeft = 0;
  let briefFor: Post | null = null;
  let game: { readonly key: string; readonly title: string; readonly play: Minigame } | null = null;
  /** Pas d'ouverture du service dont la fin est annoncée: son geste ne se rouvre plus. */
  let over: number | null = null;
  let ended: { readonly event: Ended; age: number; wait: number } | null = null;
  let showing = false;
  /** Bas et bord droit des papiers du poste, relevés quand ils changent. */
  let papers = { bottom: 0, right: 0 };

  /** Une scène ou un dialogue se joue: le compte des pourboires attend son tour. */
  const waiting = (): boolean => (options.busy?.() ?? false) || (ended !== null && ended.wait > 0);
  const nameOf = (player: PlayerIndex): string => options.world()?.players[player].name ?? '';

  function say(node: HTMLElement, html: string): void {
    setHtml(node, html);
    show(node, html !== '');
  }

  function tell(text: string): void {
    say(note, escape(text));
    noteLeft = NOTE_S;
  }

  // ---------- Geste de cuisine

  function windowScale(world: ReadonlyWorld, me: PlayerIndex): number {
    const needs = modifiersOf(content, world, me).minigame;
    return windowScaleOf(needs, assistFactor(world, me), options.calm?.() ?? false);
  }

  /** Suit le travail de ce joueur dans l'état: le mini-jeu s'ouvre et se ferme avec lui. */
  function syncGame(world: ReadonlyWorld, me: PlayerIndex): void {
    const found = serviceOf({ content, world });
    const state = found?.state;
    const work = state?.work[me];
    // La fin s'annonce avant que l'état le sache: ce service-là n'a plus de geste.
    if (found === null || state === undefined || state.start === over || work?.kind !== 'gesture') {
      game = null;
      return;
    }
    const key = `${String(work.ticket)}:${String(work.since)}`;
    if (game?.key === key) return;
    const ticket = state.tickets.find((t) => t.id === work.ticket);
    const recipe = ticket === undefined ? undefined : content.recipes[ticket.dish];
    // Un second ticket du même plat, parti du même geste.
    const together = state.tickets
      .filter((t) => t.state === 'gesture' && t.station === work.target)
      .map((t) => String(t.id));
    game = {
      key,
      title:
        ticket === undefined || recipe === undefined
          ? T.mise
          : together.length > 1
            ? `${together.join(' et ')}. ${recipe.name}`
            : `${String(ticket.id)}. ${ticketText(recipe, ticket.plain)}`,
      play: createMinigame({
        steps: [
          recipe === undefined ? MISE : dishGesture(recipe, gestureAim(found.def, state.stars)),
        ],
        seed: work.seed,
        windowScale: windowScale(world, me),
      }),
    };
  }

  function drawGame(): void {
    if (game === null || game.play.view().finished) {
      say(desk, '');
      return;
    }
    const v = game.play.view();
    say(
      desk,
      `<div class="lpl-cook-desk"><p class="lpl-service__plat">${escape(game.title)}</p><div class="lpl-cook-stage">${cookPicto(v.kind, 'big now')}</div>${gaugeHtml(game.play, keyLabel)}<p class="lpl-service__retour"><kbd>${keyLabel(options.keysOf?.('back')[0] ?? 'Backspace')}</kbd> ${T.cancel}</p></div>`,
    );
  }

  // ---------- Étiquettes du monde

  function objectAt(id: string): { x: number; y: number } | null {
    const place = content.places[options.world()?.common.place ?? ''];
    return place?.map.objects.find((o) => o.id === id) ?? null;
  }

  function project(x: number, y: number, h: number): { x: number; y: number } | null {
    const at = options.projectToScreen?.(x, y, h) ?? null;
    if (at === null) return null;
    const zoom = Number(options.layer.style.zoom) || 1;
    return { x: at.x / zoom, y: at.y / zoom };
  }

  function tag(object: string, height: number, cls: string, html: string, dy = 0): string {
    const o = objectAt(object);
    const at = o === null ? null : project(o.x, o.y + dy, height);
    if (at === null) return '';
    return `<div class="lpl-service__etiquette ${cls}" style="left:${at.x.toFixed(0)}px;top:${at.y.toFixed(0)}px">${html}</div>`;
  }

  /**
   * Les bulles, sans qu'aucune en cache une autre ni passe sous les papiers du poste: la plus
   * pressante d'abord; à l'étroit, un client garde son mot, puis se tait (les papiers disent son
   * humeur).
   */
  function bubbles(speeches: readonly Speech[]): string {
    const taken: Box[] = [];
    let html = '';
    for (const s of [...speeches].sort((a, b) => b.rank - a.rank)) {
      const chair = objectAt(s.seat);
      const at = chair === null ? null : project(chair.x, chair.y, HEIGHT.client);
      // Caché par les papiers: sa bulle flotterait au-dessus d'un autre.
      if (at === null || (at.x < papers.right && at.y + BUBBLE.body < papers.bottom)) continue;
      for (const says of s.says === null ? [null] : [s.says, null]) {
        if (s.word === '' && says === null) continue;
        const b = BUBBLE;
        const width = says === null ? s.word.length * b.letter + b.edge : b.width;
        const lines = says === null ? 0 : Math.ceil(says.length / b.perLine);
        const height = (s.word === '' ? 0 : b.word) + lines * b.line + b.edge;
        // Client assis au fond: sa bulle passerait sous l'en-tête, elle se met à côté de lui.
        const aside = at.y - height < UNDER_HEAD;
        const bottom = aside ? UNDER_HEAD + height : at.y;
        let left = aside ? at.x + b.aside : at.x - width / 2;
        // Entière dans l'écran, et hors des papiers.
        const screen = options.layer.clientWidth || Number.POSITIVE_INFINITY;
        left = Math.max(b.gap, Math.min(left, screen - width - b.gap));
        if (bottom - height < papers.bottom) left = Math.max(left, papers.right + b.gap);
        // Écartée de son client, la bulle dit sa table.
        const away = Math.abs(left + width / 2 - at.x) > b.aside / 2;
        const box: Box = { left, top: bottom - height, right: left + width, bottom };
        const covered = taken.some(
          (o) =>
            box.left < o.right && o.left < box.right && box.top < o.bottom && o.top < box.bottom,
        );
        if (covered) continue;
        taken.push(box);
        const from = away ? `${String(s.table)} · ` : '';
        const word = s.word === '' && !away ? '' : `<em>${from}${escape(s.word)}</em>`;
        const text = says === null ? '' : `<span>${escape(says)}</span>`;
        html += `<div class="lpl-service__etiquette ${s.cls}" style="left:${(left + width / 2).toFixed(0)}px;top:${bottom.toFixed(0)}px">${word}${text}</div>`;
        break;
      }
    }
    return html;
  }

  function salleTags(view: SalleView, def: ServiceDef): string {
    let html = '';
    const speeches: Speech[] = [];
    for (const t of view.tables) {
      const seat = def.room.tables[t.number - 1]?.seat ?? t.object;
      const c = t.client;
      const number = `<b>${String(t.number)}</b>`;
      if (c === null) {
        const word = t.state === 'dirty' ? T.over.dirty : t.state === 'bare' ? T.over.bare : '';
        html += tag(t.object, HEIGHT.table, `table ${t.state}`, number + escape(word));
        continue;
      }
      html += tag(t.object, HEIGHT.table, 'table taken', number);
      const word =
        c.state === 'calling'
          ? c.mood === 'calm'
            ? T.over.calling
            : T.over.callingAgain
          : c.state === 'waiting'
            ? T.mood[c.mood]
            : c.state === 'eating'
              ? T.over.eating
              : '';
      const mood = { calm: 0, uneasy: 2, angry: 4 }[c.mood];
      speeches.push({
        seat,
        table: t.number,
        cls: `client ${c.state} ${c.mood}`,
        word,
        says: c.says,
        rank: mood + (c.state === 'calling' ? 1.5 : c.says === null ? 0 : 1),
      });
    }
    return html + bubbles(speeches) + passTags(view, def) + hookTag(view, def);
  }

  /** Une assiette au passe-plat: barrée si son client est parti, encadrée si c'est elle qu'on prendra. */
  function plateHtml(view: ServiceView, n: number): string {
    const chosen = view.post === 'salle' && view.take === n ? ' choisi' : '';
    return `<b class="${view.stale.includes(n) ? 'parti' : ''}${chosen}">${String(n)}</b>`;
  }

  /** Le rappel des flèches, quand il y a de quoi choisir. */
  function pickHtml(what: string): string {
    return `<p class="choix"><kbd>←</kbd> <kbd>→</kbd> ${what}</p>`;
  }

  function passTags(view: ServiceView, def: ServiceDef): string {
    if (view.pass.length === 0 && !view.bell) return '';
    return tag(
      def.room.pass,
      HEIGHT.pass,
      'passe',
      view.pass.map((n) => plateHtml(view, n)).join('') + (view.bell ? '<b>?</b>' : ''),
    );
  }

  function cuisineTags(view: CuisineView, def: ServiceDef): string {
    let html = '';
    for (const t of view.tickets) {
      if (t.state !== 'cooking' || t.station === null) continue;
      const done = t.cooked >= 1;
      html += tag(
        t.station,
        HEIGHT.fire,
        `feu${done ? ' pret' : ''}${t.over ? ' brule' : ''}`,
        `<b>${String(t.number)}</b><i style="--part:${(t.cooked * 100).toFixed(0)}%"></i>`,
      );
    }
    return html + passTags(view, def) + hookTag(view, def);
  }

  /** L'échange reste possible: un signe au crochet, sans insister. */
  function hookTag(view: ServiceView, def: ServiceDef): string {
    if (!view.swapDue || view.swapCall) return '';
    return tag(def.room.hooks[view.post], HEIGHT.hook, 'crochet', '<b>⇄</b>');
  }

  /** Voile posé sur l'autre pièce: on n'en voit rien, on s'en parle. */
  function drawVeil(view: ServiceView, def: ServiceDef, world: ReadonlyWorld): void {
    const place = content.places[world.common.place];
    const pass = objectAt(def.room.pass);
    const interior = place?.interiors.find((i) => i.id === def.interior);
    let path = '';
    let middle: { x: number; y: number } | null = null;
    if (pass !== null && interior !== undefined) {
      const { x, y } = interior.at;
      // Vu de la salle, le passe-plat reste découvert: c'est là qu'elle vient chercher.
      const { kitchen } = def.room;
      const across = kitchen === 'east' || kitchen === 'west';
      const into =
        (kitchen === 'east' || kitchen === 'south' ? 1 : -1) * (view.post === 'salle' ? 1 : -1);
      const wall = (across ? pass.x : pass.y) + into * WALL;
      const far = { x: x + interior.width, y: y + interior.height };
      const [x0, x1] = !across ? [x, far.x] : into > 0 ? [wall, far.x] : [x, wall];
      const [y0, y1] = across ? [y, far.y] : into > 0 ? [wall, far.y] : [y, wall];
      const me = world.players[view.partner === 0 ? 1 : 0];
      const at = extend(project, me.body.x, me.body.y);
      const corners =
        at === null
          ? []
          : [
              at(x0, y0, 0),
              at(x1, y0, 0),
              at(x0, y1, 0),
              at(x1, y1, 0),
              at(x0, y0, HEIGHT.veil),
              at(x1, y0, HEIGHT.veil),
            ];
      if (corners.length >= 3) {
        path = `M${hull(corners)
          .map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
          .join('L')}Z`;
        const deep = wall + into * 2.5;
        middle = across ? project(deep, pass.y + 2, 0.6) : project(pass.x + 2, deep, 0.6);
      }
    }
    if (shape.getAttribute('d') !== path) shape.setAttribute('d', path);
    show(veilText, middle !== null);
    if (middle === null) return;
    setText(veilText, fill(T.hidden[view.post], { nom: nameOf(view.partner) }));
    // Jamais tassé contre un bord de l'écran.
    veilText.style.left = `clamp(8rem, ${middle.x.toFixed(0)}px, 100% - 8rem)`;
    veilText.style.top = `${middle.y.toFixed(0)}px`;
  }

  // ---------- Panneaux

  function headHtml(view: ServiceView): string {
    const left = Math.ceil(view.secondsLeft);
    const time = `${String(Math.floor(left / 60))}:${String(left % 60).padStart(2, '0')}`;
    const tail =
      view.post === 'salle'
        ? `<span>${view.served === 1 ? T.servedOne : fill(T.served, { n: view.served })}</span><span class="sous">${formatEuros(view.tips)}</span><span>${T.napkins} <b>${String(view.napkins)}</b></span>`
        : `<span>${T.plates} <b>${String(view.plates.clean)}</b></span><span>${T.dirty} <b>${String(view.plates.dirty)}</b></span><span>${T.garnishes} <b>${String(view.garnishes)}</b></span>`;
    const assist =
      view.assist > 0 ? `<span class="aide">${fill(T.assist, { n: view.assist })}</span>` : '';
    return `<b class="poste">${T.posts[view.post]}</b><span class="etoiles" title="${escape(view.name)}">${stars(view.stars)}</span><i class="temps" style="--part:${(view.progress * 100).toFixed(1)}%"></i><span>${time}</span>${tail}${assist}`;
  }

  /** L'ardoise du jour, dans les mots du poste: des vignettes en salle, des noms en cuisine. */
  function boardHtml(view: ServiceView): string {
    const lines = view.board.map(
      (l) => `${escape(l.text)}${l.imposed ? ` <b>(${T.imposed})</b>` : ''}`,
    );
    return `<p class="ardoise"><b>${T.board}</b> ${lines.join(', ')}</p>${view.card === null ? '' : `<p class="ardoise"><b>${escape(view.card)}</b></p>`}`;
  }

  function sideHtml(view: ServiceView): string {
    if (view.post === 'salle') {
      // Qui appelle a sa ligne aussi: sa table peut être hors de l'écran.
      const orders = view.tables.flatMap((t) =>
        t.client?.state === 'waiting' || t.client?.state === 'calling'
          ? [{ ...t.client, n: t.number }]
          : [],
      );
      const rows = orders.map(
        (o) =>
          `<li class="${o.mood}${o.order === null ? ' appel' : ''}"><small>${fill(T.table, { n: o.n })}${o.mood === 'calm' ? '' : ` <em>${T.waits[o.mood]}</em>`}<i class="patience" style="--part:${(Math.ceil(o.left * 20) * 5).toFixed(0)}%"></i></small><span>${escape(o.order ?? T.over.calling)}</span></li>`,
      );
      return `<h3>${T.orders}</h3><ul>${rows.length === 0 ? `<li class="rien">${T.noOrder}</li>` : rows.join('')}</ul>${boardHtml(view)}`;
    }
    const rows = view.tickets.map((t) => {
      const state =
        t.state === 'todo'
          ? T.state.todo[t.at]
          : t.state === 'cooking'
            ? t.over
              ? T.state.over
              : t.cooked >= 1
                ? T.state.ready
                : T.state.cooking
            : t.state === 'plated'
              ? T.state.plated
              : T.state.gesture;
      const hot = t.state === 'cooking' && t.cooked >= 1;
      return `<li class="ticket ${t.state}${hot ? ' pret' : ''}${t.orphan ? ' parti' : ''}${t.chosen ? ' choisi' : ''}"><b>${String(t.number)}</b><span>${escape(t.text)}</span><small>${t.orphan ? T.stale : state}${t.rushed && t.state === 'todo' ? ` <em>${T.rushed}</em>` : ''}${t.changed ? ` <em>${T.changed}</em>` : ''}</small></li>`;
    });
    return `<h3>${T.tickets}</h3><ul>${rows.length === 0 ? `<li class="rien">${T.noTicket}</li>` : rows.join('')}</ul>${view.tickets.some((t) => t.chosen) ? pickHtml(T.pick.cuisine) : ''}${boardHtml(view)}`;
  }

  function footHtml(view: ServiceView): string {
    const pass =
      view.pass.length === 0 && !view.bell
        ? `<em>${T.passEmpty}</em>`
        : view.pass.map((n) => plateHtml(view, n)).join('') +
          (view.bell ? ` <em>${T.bell}</em>` : '');
    const door =
      view.post === 'salle' && view.door > 0
        ? `<p>${view.door === 1 ? T.door.one : fill(T.door.many, { n: view.door })}</p>`
        : '';
    const pick = view.post === 'salle' && view.take !== null ? pickHtml(T.pick.salle) : '';
    return `${pick}<p class="passe">${T.pass} ${pass}</p>${door}`;
  }

  /** La règle de la garniture, dite avant qu'on se trompe. */
  function garnishHtml(t: CuisineView['tickets'][number]): string {
    const words = t.garnished ? T.withGarnish : t.plain ? T.plain : T.missing;
    const cls = t.garnished || t.plain ? 'fait' : 'manque';
    return `<span class="${cls}">${escape(fill(words, { garniture: t.garnish }))}</span>`;
  }

  function handHtml(view: ServiceView): string {
    if (view.carry === null) return '';
    const what =
      view.carry.what === 'plate'
        ? fill(T.carryPlate, { n: view.carry.ticket })
        : view.carry.what === 'bell'
          ? T.carryBell
          : T.carryDirty;
    let more = '';
    if (view.post === 'cuisine') {
      const t = view.tickets.find((x) => x.number === view.carry?.ticket);
      if (t !== undefined) more = `<span>${escape(t.text)}</span>${garnishHtml(t)}`;
    }
    return `<b>${what}</b>${more}<span class="touche"><kbd>${keyLabel(options.keysOf?.('stow')[0] ?? 'KeyX')}</kbd> ${T.drop[view.carry.what]}</span>`;
  }

  function bannerHtml(view: ServiceView, def: ServiceDef): string {
    if (view.away !== null) {
      const s = Math.ceil(view.away.seconds);
      const text = view.away.mine ? T.away.mine : T.away.theirs;
      return `<b class="alerte">${escape(fill(text, { nom: nameOf(view.partner), s }))}</b>`;
    }
    if (view.swap !== null) {
      const s = Math.ceil(view.swap.seconds);
      const text = view.swap.mine ? T.swap.mine : T.swap.theirs;
      return `<b class="echange">${escape(fill(text, { nom: nameOf(view.partner), s }))}</b>`;
    }
    if (briefLeft > 0)
      return escape(view.stars >= def.tricks ? T.tricks[view.post] : T.brief[view.post]);
    if (view.closing)
      return `<b>${fill(T.closing, { sous: formatEuros(SERVICE.closing.cents) })}</b>`;
    return view.swapCall ? `<b>${T.swap.due}</b>` : '';
  }

  /** Avant l'ouverture: à qui manque le tablier. */
  function gatheringHtml(world: ReadonlyWorld, me: PlayerIndex): string {
    const state = serviceOf({ content, world })?.state;
    if (state?.phase !== 'gathering') return '';
    const other: PlayerIndex = me === 0 ? 1 : 0;
    const mine = state.posts[me];
    const theirs = state.posts[other];
    // Un jour sur deux, le tablier trop grand change de dos.
    const tooBig = world.common.day % 2 === me ? ` ${escape(T.tooBig)}` : '';
    // Les étoiles ouvertes sont acquises: on joue celle qu'on veut.
    const def = serviceOf({ content, world })?.def;
    const open = def === undefined ? 1 : levelOf({ content, world }, def).stars;
    const level =
      open === 1
        ? ''
        : `<span class="niveau">${state.stars === 1 ? T.stars.one : fill(T.stars.many, { n: state.stars })} <i class="etoiles">${stars(state.stars)}</i> <kbd>←</kbd> <kbd>→</kbd> ${T.pick.etoiles}</span>`;
    const few = def === undefined ? null : trainingAt({ content, world }, def, state.stars);
    const late =
      few === null
        ? ''
        : `<span class="tard">${few === 1 ? T.training.one : fill(T.training.many, { n: few })}</span>`;
    if (mine !== null)
      return `${late}${level}<b>${T.mine[mine]}</b>${tooBig} ${escape(fill(T.waiting[mine === 'salle' ? 'cuisine' : 'salle'], { nom: nameOf(other) }))}`;
    return theirs === null
      ? ''
      : `${late}${level}<b>${escape(fill(T.offered[theirs], { nom: nameOf(other) }))}</b>`;
  }

  function levelName(count: number): string {
    return count === 1 ? T.end.level.one : fill(T.end.level.many, { n: count });
  }

  /** Réussi, raté (le seuil et quand on recommence), ou simple entraînement. */
  function verdictHtml(event: Ended): string {
    const e = T.end;
    if (event.success) return `<p class="record">${e.won}</p>`;
    if (event.expected < event.needed) return `<p>${e.training}</p>`;
    const when =
      event.later === null ? e.tomorrow : fill(e.tonight, { h: Math.floor(event.later / 60) });
    return `<p class="manque">${fill(e.missed, { n: event.needed, quand: when })}</p>`;
  }

  function endHtml(event: Ended, me: PlayerIndex): string {
    const e = T.end;
    const review =
      event.review === null
        ? undefined
        : content.places[options.world()?.common.place ?? '']?.clients[event.review.type]?.review;
    const quote = event.review?.good === true ? review?.good : review?.bad;
    const feat = event.feats[me];
    const primes = [
      ...(event.prime > 0 ? [fill(e.primes.level, { niveau: levelName(event.stars) })] : []),
      ...(event.bonus > event.tidy + event.hands + event.prime ? [e.primes.calm] : []),
      ...(event.tidy > 0 ? [e.primes.tidy] : []),
      ...(event.hands > 0 ? [e.primes.hands] : []),
    ];
    return `<h2>${event.finished ? e.title : e.stopped}</h2>
      ${event.leaver === null ? '' : `<p>${escape(fill(e.leftBy, { nom: nameOf(event.leaver) }))}${event.again ? ` ${e.again}` : ''}</p>`}
      <p class="etoiles">${stars(event.stars)}</p>
      <p>${fill(event.served === 0 ? e.servedNone : event.served === 1 ? e.servedOne : e.served, { n: event.served, max: event.expected })}</p>
      ${event.finished ? verdictHtml(event) : ''}
      ${event.lost > 0 ? `<p>${event.lost === 1 ? e.lostOne : fill(e.lost, { n: event.lost })}</p>` : ''}
      ${event.finished && event.left > 0 ? `<p>${event.left === 1 ? e.leftOne : fill(e.left, { n: event.left })}</p>` : ''}
      <p class="sous">${e.tips} <b>${formatEuros(event.tips)}</b></p>
      ${event.bonus > 0 ? `<p><small>${fill(e.bonus, { sous: formatEuros(event.bonus), quoi: primes.join(', ') })}</small></p>` : ''}
      <p>${e.share} <b>${formatEuros(event.shares[me])}</b></p>
      ${event.record ? `<p class="${event.success ? 'record' : ''}">${event.success ? e.record.won : e.record.tips}</p>` : ''}
      <p class="fierte">${fill(e.feats[feat.what][feat.n === 1 ? 'one' : 'many'], { n: feat.n })}</p>
      ${quote === undefined ? '' : `<p class="gazette">${escape(quote)}</p>`}
      ${event.nudge ? `<p class="souffle"><small>${e.nudge}</small></p>` : ''}
      ${event.rise === null ? '' : `<p class="record">${fill(e.rise, { n: event.rise, etoiles: stars(event.rise) })}</p>`}
      ${event.rise !== null || event.next === null || !event.finished ? '' : `<p><small>${fill(event.next.wins === 1 ? e.nextOne : e.next, { n: event.next.wins, niveau: levelName(event.next.stars - 1), etoile: e.ordinal[event.next.stars] ?? '' })}</small></p>`}
      <p class="touche"><kbd>${keyLabel('Space')}</kbd> ${e.close}</p>`;
  }

  // ---------- Clavier et événements

  function onKey(raw: Event, down: boolean): void {
    if (!(raw instanceof KeyboardEvent)) return;
    if (ended !== null && !waiting()) {
      raw.preventDefault();
      if (
        down &&
        !raw.repeat &&
        ended.age > END_GUARD_S &&
        (raw.code === 'Space' || raw.code === 'Enter' || isBack(raw.code, options.keysOf))
      )
        ended = null;
      return;
    }
    if (game !== null) {
      raw.preventDefault();
      if (raw.repeat) return;
      if (down && isBack(raw.code, options.keysOf)) {
        send({ type: 'service_gesture_cancel' });
        return;
      }
      game.play.key(raw.code, down);
      return;
    }
    const drop = options.keysOf?.('stow') ?? ['KeyX'];
    const me = options.local();
    const world = options.world();
    const step = PICK[raw.code];
    if (step !== undefined && down && world !== null && serviceOf({ content, world }) !== null) {
      raw.preventDefault();
      send({ type: 'service_pick', step });
      return;
    }
    if (!down || raw.repeat || !drop.includes(raw.code) || me === null || world === null) return;
    if ((serviceView({ content, world }, me)?.carry ?? null) !== null)
      send({ type: 'service_drop' });
  }
  const onDown = (e: Event): void => {
    onKey(e, true);
  };
  const onUp = (e: Event): void => {
    onKey(e, false);
  };
  options.keyTarget.addEventListener('keydown', onDown);
  options.keyTarget.addEventListener('keyup', onUp);
  /** Clavier parti ou pause: la touche levée ira ailleurs, le plat ne brûle pas pour autant. */
  const loseKeys = (): void => {
    game?.play.drop();
  };
  const watch = watchKeys(options.keyTarget, loseKeys);

  function onEvent(event: GameEvent): void {
    if (event.type === 'session_paused') loseKeys();
    const me = options.local();
    const world = options.world();
    if (me === null || world === null) return;
    if (event.type === 'service_ended') {
      ended = { event, age: 0, wait: END_WAIT_S };
      over = serviceOf({ content, world })?.state.start ?? null;
      game = null;
      options.onCue?.('choix');
      return;
    }
    if (event.type === 'service_shout') {
      const def = content.places[world.common.place]?.services[event.service];
      const lines =
        def === undefined ? undefined : linesOf(def, event.stars, event.session)[event.moment];
      const text = typeof lines === 'string' ? lines : lines?.[event.line];
      const keeper = content.places[world.common.place]?.villagers.find(
        (v) => v.id === def?.keeper,
      );
      if (text === undefined || isDrowned(event.moment, shouted, shoutLeft)) return;
      shouted = event.moment;
      say(shout, `<b>${escape(keeper?.name.split(' ')[0] ?? '')}</b> ${escape(text)}`);
      shoutLeft = shoutSeconds(text);
      return;
    }
    if (event.type === 'service_swap') {
      if (event.what === 'expired') tell(T.swap.expired);
      else if (event.what === 'cancelled')
        tell(
          event.by === me
            ? T.swap.cancelled.mine
            : fill(T.swap.cancelled.theirs, { nom: nameOf(event.by) }),
        );
      // Fait: le nouveau poste se dit à l'image, quand l'état a vraiment changé (`frame`). Chez l'hôte
      // il change avant l'événement, chez l'invité après.
      return;
    }
    const post = serviceView({ content, world }, me)?.post;
    if (post === undefined) return;
    if (event.type === 'service_dropped') tell(fill(T.dropped, { n: event.ticket }));
    if (event.type === 'service_served') {
      const words = T.verdicts[event.verdict][post];
      tell(fill(words, { n: event.ticket, sous: formatEuros(event.tip) }));
    } else if (event.type === 'service_changed') {
      const garnish = content.recipes[event.dish]?.service?.garnish ?? '';
      const words = fill(event.plain ? T.withoutIt : T.withIt, { garniture: garnish });
      const n = post === 'salle' ? event.table : event.ticket;
      tell(fill(T.changes[post], { n, quoi: words }));
    } else if (event.type === 'service_rushed')
      tell(fill(T.rushes[post], { n: post === 'salle' ? event.table : event.ticket }));
    else if (event.type === 'service_orphan' && post === 'cuisine')
      tell(fill(T.orphans[event.started ? 'started' : 'crossed'], { n: event.ticket }));
    else if (event.type === 'service_bell' && event.what === 'eaten')
      tell(fill(T.bellEaten[post], { sous: formatEuros(event.tip) }));
    else if (event.type === 'service_wrong' && post === 'salle') tell(T.wrong);
    else if (event.type === 'service_client' && post === 'salle' && event.what === 'lost') {
      const quote = content.places[world.common.place]?.clients[event.kind]?.lost;
      const gone = fill(T.lost, { n: event.table });
      tell(quote === undefined ? gone : `${gone}. « ${quote} »`);
    }
  }

  return {
    onEvent,
    isOpen() {
      return game !== null || (ended !== null && !waiting());
    },
    active() {
      return showing;
    },
    frame(dtMs) {
      const dt = dtMs / 1000;
      const world = options.world();
      const me = options.local();
      if (world === null || me === null) return;
      if (ended !== null) ended.wait -= dt;
      const closing = ended !== null && !waiting();
      if (ended !== null && closing) {
        ended.age += dt;
        setHtml(card, endHtml(ended.event, me));
      }
      show(card, closing);
      shout.classList.toggle('au-bas', closing);
      shoutLeft -= dt;
      noteLeft -= dt;
      briefLeft -= dt;
      if (shoutLeft <= 0) say(shout, '');
      if (noteLeft <= 0) say(note, '');
      const look = { content, world };
      const view = serviceView(look, me);
      const def = serviceOf(look)?.def;
      const gathering = gatheringHtml(world, me);
      showing = view !== null;
      show(root, view !== null || gathering !== '' || shoutLeft > 0);
      toggle(root, 'lpl-service--ouvert', view !== null);
      if (view === null || def === undefined) {
        game = null;
        briefFor = null;
        for (const node of [tags, head, side, foot, hand, desk]) say(node, '');
        shape.setAttribute('d', '');
        show(veilText, false);
        say(banner, gathering);
        return;
      }
      if (briefFor !== view.post) {
        // Nouveau poste: dire ce qu'il voit.
        if (briefFor !== null) tell(fill(T.swap.done, { poste: T.posts[view.post].toLowerCase() }));
        briefFor = view.post;
        briefLeft = BRIEF_S;
      }
      syncGame(world, me);
      if (game !== null) {
        const { kind, lastMarkAge } = game.play.view();
        // Clavier parti: le geste attend, aucun ne se note pendant l'absence.
        const grade = game.play.update(watch.away() ? 0 : dt);
        const after = game.play.view();
        // Chaque coup s'entend, comme à la cuisine de la maison.
        if (after.lastMark !== null && after.lastMarkAge < lastMarkAge)
          options.onCue?.(kind === 'season' || kind === 'plate' ? 'choix' : `cuisine-${kind}`);
        if (grade !== null) send({ type: 'service_gesture', grade });
      }
      drawVeil(view, def, world);
      setHtml(tags, view.post === 'salle' ? salleTags(view, def) : cuisineTags(view, def));
      show(tags, true);
      say(head, headHtml(view));
      const list = sideHtml(view);
      if (side.dataset.html !== list) {
        say(side, list);
        papers = {
          bottom: side.offsetTop + side.offsetHeight,
          right: side.offsetLeft + side.offsetWidth,
        };
      }
      show(side, true);
      say(foot, footHtml(view));
      say(hand, handHtml(view));
      say(banner, bannerHtml(view, def));
      drawGame();
    },
    dispose() {
      options.keyTarget.removeEventListener('keydown', onDown);
      options.keyTarget.removeEventListener('keyup', onUp);
      watch.dispose();
      root.remove();
      card.remove();
    },
  };
}
