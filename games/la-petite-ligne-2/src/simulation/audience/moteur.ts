/**
 * Le conseil à deux postes, manche 1. Au pupitre, on entend les cornets et l'on choisit une phrase;
 * dans la salle, on lit les feuilles et l'on apporte une chose. La question part quand les deux
 * moitiés sont prêtes. PROTOTYPE: l'état ne vit pas dans le monde, rien n'est sauvegardé.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { GameSystem } from '../noyau/systemes';
import type { CouncilSheet, Question } from './fiche';
import { draw } from './hasard';
import { BLOWS, FREE_MAX, HELP, ROOM, speechSeconds, type Variant } from './reglages';

export { parseCouncil, validateCouncil } from './fiche';

/** Branché plus tard sur les pas du jeu; le prototype appelle `stepCouncil` lui-même. */
export const system: GameSystem | undefined = undefined;

export type Half = 'line' | 'thing';
export interface OpenHalf {
  readonly player: PlayerIndex;
  /** L'ordre d'affichage des trois choix: rangs dans la fiche, où 0 est le juste. */
  readonly order: readonly number[];
  /** Le choix en cours, puis confirmé (rang dans la fiche). */
  choice: number | null;
  ready: boolean;
  /** Dernier geste de ce joueur sur cette moitié. */
  touched: number;
  /** Le faux que le conseiller a écarté. */
  struck: number | null;
}
export interface OpenQuestion {
  readonly question: Question;
  readonly seat: number;
  readonly halves: Record<Half, OpenHalf>;
}
export interface Answered {
  line: boolean;
  thing: boolean;
  /** Fois où elle a été jouée. */
  tries: number;
  /** Ce que le siège a répondu: il garde sa feuille ouverte tant qu'il lui manque une moitié. */
  reply: string;
}
export type Phase = 'ouverture' | 'questions' | 'echange' | 'libre' | 'vote' | 'fin';
export interface Point {
  x: number;
  y: number;
}
export interface Entry {
  readonly at: number;
  readonly player: PlayerIndex | null;
  readonly what: string;
}
export interface Council {
  readonly sheet: CouncilSheet;
  readonly variant: Variant;
  /** Fois où une question peut se jouer: deux d'après la fiche (la séance, puis la minute libre). */
  readonly tries: number;
  time: number;
  phase: Phase;
  /** Qui est au pupitre; l'autre est dans la salle. */
  desk: PlayerIndex;
  readonly bodies: readonly [Point, Point];
  /** La chose que chacun tient, par son nom: un même papier peut servir à deux questions. */
  readonly held: [string | null, string | null];
  /** Le cornet que chacun écoute. */
  readonly dial: [number, number];
  /** Appel en cours de chaque joueur, jusqu'à cette heure. */
  readonly calls: [number, number];
  /** Groupes de questions restant à ouvrir; `null`: l'échange des postes. */
  readonly agenda: (readonly Question[] | null)[];
  readonly open: OpenQuestion[];
  readonly answers: Record<string, Answered>;
  speech: { readonly seat: number; readonly text: string; readonly until: number } | null;
  readonly opening: { done: number; blowing: number | null };
  readonly swapped: [boolean, boolean];
  readonly vote: {
    seat: number;
    readonly thumbs: [boolean | null, boolean | null];
    readonly results: { readonly yes: boolean; readonly guesses: readonly [boolean, boolean] }[];
  };
  /** Prêt pendant que l'autre cherche: attente en cours, et la plus longue de chacun. */
  readonly blocked: [number, number];
  readonly blockedMax: [number, number];
  readonly log: Entry[];
  dice: number;
}

export interface CouncilInput {
  readonly mx: number;
  readonly my: number;
  /** Dans la salle: prendre, poser, souffler. */
  readonly act: boolean;
  /** Tourner la molette, changer de phrase, confirmer. */
  readonly turn: -1 | 0 | 1;
  readonly pick: -1 | 0 | 1;
  readonly confirm: boolean;
  readonly call: boolean;
}
export const STILL: CouncilInput = {
  mx: 0,
  my: 0,
  act: false,
  turn: 0,
  pick: 0,
  confirm: false,
  call: false,
};

const other = (player: PlayerIndex): PlayerIndex => (player === 0 ? 1 : 0);
const PLAYERS = [0, 1] as const;
const near = (a: Point, b: { readonly x: number; readonly y: number }): boolean =>
  Math.hypot(a.x - b.x, a.y - b.y) <= ROOM.reach;

function roll(council: Council): number {
  const drawn = draw(council.dice);
  council.dice = drawn.state;
  return drawn.value;
}
function shuffled(council: Council): number[] {
  const left = [0, 1, 2];
  const out: number[] = [];
  while (left.length > 0) out.push(...left.splice(Math.floor(roll(council) * left.length), 1));
  return out;
}

export function createCouncil(
  sheet: CouncilSheet,
  variant: Variant,
  seed: number,
  tries = 2,
): Council {
  const [a, b, c, d] = sheet.questions;
  if (a === undefined || b === undefined || c === undefined || d === undefined)
    throw new Error('audience: quatre questions');
  return {
    sheet,
    variant,
    tries,
    time: 0,
    phase: 'ouverture',
    desk: 0,
    bodies: [{ ...ROOM.desk }, { x: 3, y: 5.5 }],
    held: [null, null],
    dial: [0, 0],
    calls: [0, 0],
    agenda: [
      ...(variant === 'deux' ? [[a, b]] : [[a], [b]]),
      null,
      ...(variant === 'apartes' ? [[c, d]] : [[c], [d]]),
    ],
    open: [],
    answers: {},
    speech: null,
    opening: { done: 0, blowing: null },
    swapped: [false, false],
    vote: { seat: 0, thumbs: [null, null], results: [] },
    blocked: [0, 0],
    blockedMax: [0, 0],
    log: [],
    dice: seed,
  };
}

function note(council: Council, player: PlayerIndex | null, what: string): void {
  council.log.push({ at: council.time, player, what });
}
function say(council: Council, seat: number, text: string): void {
  council.speech = { seat, text, until: council.time + speechSeconds(text) };
}
const seatOf = (council: Council, id: string): number =>
  council.sheet.seats.findIndex((s) => s.id === id);

/** @param crossed en aparté: chacun tient le pupitre d'une question et la salle de l'autre. */
function openQuestion(council: Council, question: Question, crossed: boolean): void {
  const desk = crossed ? other(council.desk) : council.desk;
  const half = (player: PlayerIndex): OpenHalf => ({
    player,
    order: shuffled(council),
    choice: null,
    ready: false,
    touched: council.time,
    struck: null,
  });
  const halves = { line: half(desk), thing: half(other(desk)) };
  // La minute libre ne redemande que la moitié manquée; les deux, si l'on ne sait pas laquelle.
  const before = council.answers[question.id];
  if (before !== undefined && council.variant !== 'paire')
    for (const part of ['line', 'thing'] as const)
      if (before[part]) {
        halves[part].choice = 0;
        halves[part].ready = true;
      }
  council.open.push({ question, seat: seatOf(council, question.seat), halves });
  note(council, null, `ouvre ${question.id}`);
}

/** Les conseillers à qui il manque quelque chose et à qui l'on peut encore parler. */
export function retriable(council: Council): Question[] {
  const missed = council.sheet.questions.filter((q) => {
    const a = council.answers[q.id];
    return a !== undefined && !(a.line && a.thing) && a.tries < council.tries;
  });
  const apart = missed.filter((q) => q.id === council.sheet.always);
  return [...apart, ...missed.filter((q) => !apart.includes(q)).slice(0, FREE_MAX)];
}

function advance(council: Council): void {
  if (council.open.length > 0 || (council.speech?.until ?? 0) > council.time) return;
  if (council.phase === 'libre') {
    const again = retriable(council);
    for (const q of again) openQuestion(council, q, false);
    if (again.length === 0) council.phase = 'vote';
    return;
  }
  const next = council.agenda.shift();
  if (next === null) {
    council.phase = 'echange';
    return;
  }
  if (next !== undefined) {
    for (const [i, q] of next.entries())
      openQuestion(council, q, council.variant === 'apartes' && next.length > 1 && i === 1);
    return;
  }
  council.phase = 'libre';
}

function resolve(council: Council, open: OpenQuestion): void {
  const { question, halves } = open;
  if (!halves.line.ready || !halves.thing.ready) return;
  const line = halves.line.choice === 0;
  const thing = halves.thing.choice === 0;
  const { replies } = question;
  const which = line && thing ? 'both' : thing ? 'thing' : line ? 'line' : 'none';
  const named = [thing ? '' : replies.noThing, line ? '' : replies.noLine]
    .filter(Boolean)
    .join(' ');
  const reply =
    which === 'both' ? replies.both : council.variant === 'paire' ? council.sheet.mismatch : named;
  say(council, open.seat, reply);
  council.answers[question.id] = {
    line,
    thing,
    tries: (council.answers[question.id]?.tries ?? 0) + 1,
    reply,
  };
  council.open.splice(council.open.indexOf(open), 1);
  note(council, null, `${question.id}: ${which}`);
}

/** Le choix suivant dans l'ordre affiché, sans repasser par le faux écarté. */
function pickNext(half: OpenHalf, by: -1 | 1): void {
  const shown = half.order.filter((rank) => rank !== half.struck);
  const at = half.choice === null ? (by > 0 ? -1 : 0) : shown.indexOf(half.choice);
  half.choice = shown[(at + by + shown.length) % shown.length] ?? null;
}

function atDesk(council: Council, player: PlayerIndex, input: CouncilInput): void {
  if (input.turn !== 0)
    council.dial[player] =
      (council.dial[player] + input.turn + ROOM.seats.length) % ROOM.seats.length;
  // Une seule phrase à dire: les touches y vont, quel que soit le cornet écouté.
  const mine = council.open.filter((o) => o.halves.line.player === player);
  const open = mine.length === 1 ? mine[0] : mine.find((o) => o.seat === council.dial[player]);
  if (open === undefined) return;
  const half = open.halves.line;
  if (input.turn !== 0 || input.pick !== 0 || input.confirm) half.touched = council.time;
  if (input.pick !== 0) {
    half.ready = false;
    pickNext(half, input.pick);
  }
  if (input.confirm && half.choice !== null) {
    half.ready = !half.ready;
    note(council, player, `${open.question.id}: phrase ${half.ready ? 'prête' : 'reprise'}`);
    resolve(council, open);
  }
}

/** Le rang d'une chose pour une question; `null` si elle ne lui sert pas ou si elle est écartée. */
export function rankOf(open: OpenQuestion, name: string): number | null {
  const rank = open.question.things.findIndex((t) => t.name === name);
  return rank < 0 || rank === open.halves.thing.struck ? null : rank;
}

/** Les choses posées à un endroit pour ce joueur, chacune une seule fois. */
export function thingsOn(council: Council, player: PlayerIndex, from: 'table' | 'bench'): string[] {
  const names = council.open
    .filter((o) => o.question.from === from && o.halves.thing.player === player)
    .flatMap((o) =>
      o.halves.thing.order
        .filter((rank) => rank !== o.halves.thing.struck)
        .map((rank) => o.question.things[rank]?.name ?? ''),
    );
  return [...new Set(names)];
}

/** La chose devant laquelle on se tient, à la table ou sur le banc: une case par chose. */
export function thingAt(council: Council, player: PlayerIndex): string | null {
  const body = council.bodies[player];
  const from = (['table', 'bench'] as const).find((place) => near(body, ROOM[place]));
  if (from === undefined) return null;
  const all = thingsOn(council, player, from);
  const share = (body.x - ROOM[from].x + ROOM.reach) / (2 * ROOM.reach);
  return all[Math.min(all.length - 1, Math.max(0, Math.floor(share * all.length)))] ?? null;
}

function inHall(council: Council, player: PlayerIndex, input: CouncilInput): void {
  if (!input.act) return;
  const body = council.bodies[player];
  const mine = council.open.filter((o) => o.halves.thing.player === player);
  const thing = thingAt(council, player);
  if (thing !== null) {
    council.held[player] = council.held[player] === thing ? null : thing;
    for (const o of mine) if (rankOf(o, thing) !== null) o.halves.thing.touched = council.time;
    return;
  }
  const open = mine.find((o) => near(body, ROOM.seats[o.seat] ?? ROOM.desk));
  if (open === undefined) return;
  const half = open.halves.thing;
  const held = council.held[player];
  if (held === null) {
    if (!half.ready || half.choice === null) return;
    council.held[player] = open.question.things[half.choice]?.name ?? null;
    half.choice = null;
    half.ready = false;
  } else {
    // Ce qui ne lui sert pas reste en main.
    const rank = rankOf(open, held);
    if (rank === null || half.ready) return;
    half.choice = rank;
    half.ready = true;
    council.held[player] = null;
    note(council, player, `${open.question.id}: chose posée`);
  }
  half.touched = council.time;
  resolve(council, open);
}

function opening(council: Council, inputs: readonly [CouncilInput, CouncilInput]): void {
  const { desk } = council;
  const hall = other(desk);
  const last = seatOf(council, council.sheet.opening.last);
  const isLast = council.opening.done === BLOWS - 1;
  if (inputs[hall].act) {
    const seat = ROOM.seats.findIndex((s) => near(council.bodies[hall], s));
    if (seat >= 0 && (!isLast || seat === last)) council.opening.blowing = seat;
  }
  if (inputs[desk].turn !== 0)
    council.dial[desk] =
      (council.dial[desk] + inputs[desk].turn + ROOM.seats.length) % ROOM.seats.length;
  if (!inputs[desk].confirm || council.opening.blowing !== council.dial[desk]) return;
  council.opening.done += 1;
  council.opening.blowing = null;
  if (council.opening.done < BLOWS) return;
  say(council, last, council.sheet.opening.heard);
  council.phase = 'questions';
}

function exchange(council: Council, inputs: readonly [CouncilInput, CouncilInput]): void {
  const desk = other(council.desk);
  const hall = council.desk;
  if (inputs[desk].act && near(council.bodies[desk], ROOM.desk)) council.swapped[desk] = true;
  if (inputs[hall].act && near(council.bodies[hall], ROOM.table)) council.swapped[hall] = true;
  if (!council.swapped[0] || !council.swapped[1]) return;
  council.desk = desk;
  Object.assign(council.bodies[desk], ROOM.desk);
  council.phase = 'questions';
}

/** La voix d'un siège: tout ce qu'il demandait, ou contre. */
export function votes(council: Council, seat: number): boolean {
  const wants = council.sheet.seats[seat]?.wants ?? null;
  return (
    wants?.every((id) => council.answers[id]?.line === true && council.answers[id].thing) ?? false
  );
}

function vote(council: Council, inputs: readonly [CouncilInput, CouncilInput]): void {
  const { thumbs } = council.vote;
  if ((council.speech?.until ?? 0) > council.time) return;
  for (const player of PLAYERS)
    if (inputs[player].pick !== 0) thumbs[player] = inputs[player].pick < 0;
  if (thumbs[0] === null || thumbs[1] === null) return;
  const yes = votes(council, council.vote.seat);
  council.vote.results.push({ yes, guesses: [thumbs[0], thumbs[1]] });
  council.speech = {
    seat: council.vote.seat,
    text: yes ? 'Pour.' : 'Contre.',
    until: council.time + 2,
  };
  thumbs[0] = null;
  thumbs[1] = null;
  council.vote.seat += 1;
  if (council.vote.seat === council.sheet.seats.length) council.phase = 'fin';
}

/** Se déplace-t-il ? Le pupitre ne bouge pas, sauf pour changer de poste ou en aparté. */
export function walks(council: Council, player: PlayerIndex): boolean {
  return (
    council.desk !== player ||
    council.phase === 'echange' ||
    council.open.some((o) => o.halves.thing.player === player)
  );
}

export function stepCouncil(
  council: Council,
  inputs: readonly [CouncilInput, CouncilInput],
  dt: number,
): void {
  if (council.phase === 'fin') return;
  council.time += dt;
  for (const player of PLAYERS) {
    const { mx, my, call } = inputs[player];
    const size = Math.hypot(mx, my);
    if (size > 0 && walks(council, player)) {
      const body = council.bodies[player];
      const move = (ROOM.speed * dt) / Math.max(1, size);
      body.x = Math.min(ROOM.width, Math.max(0, body.x + mx * move));
      body.y = Math.min(ROOM.height, Math.max(0, body.y + my * move));
    }
    if (call) council.calls[player] = council.time + 2;
  }
  if (council.phase === 'ouverture') opening(council, inputs);
  else if (council.phase === 'echange') exchange(council, inputs);
  else if (council.phase === 'vote') vote(council, inputs);
  else {
    for (const player of PLAYERS) {
      atDesk(council, player, inputs[player]);
      if (walks(council, player)) inHall(council, player, inputs[player]);
    }
    for (const open of council.open)
      for (const half of Object.values(open.halves))
        if (!half.ready && half.struck === null && council.time - half.touched >= HELP.strike) {
          const wrong = half.order.filter((rank) => rank !== 0);
          half.struck = wrong[Math.floor(roll(council) * wrong.length)] ?? null;
          if (half.choice === half.struck) half.choice = null;
        }
    advance(council);
  }
  for (const player of PLAYERS) {
    const mine = council.open.flatMap((o) =>
      Object.values(o.halves).filter((h) => h.player === player),
    );
    const waits = council.open.length > 0 && mine.every((h) => h.ready);
    council.blocked[player] = waits ? council.blocked[player] + dt : 0;
    council.blockedMax[player] = Math.max(council.blockedMax[player], council.blocked[player]);
  }
}
