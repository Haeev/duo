/**
 * Une manche d'audience, à deux postes séparés par une cloison percée d'un guichet. À la barre, on
 * entend les questions; au dossier, on a les papiers et l'on voit la feuille des sièges de dos.
 * PROTOTYPE: l'état ne vit pas encore dans le monde; rien ici n'est sauvegardé ni transmis.
 */
import type { GameSystem } from '../noyau/systemes';
import type { HearingSheet, Question } from './fiche';
import { ATTENTION, ROOM, type HearingRules } from './reglages';

export { parseHearing, validateHearing } from './fiche';

/** Branché plus tard sur les pas du jeu; le prototype appelle `stepHearing` lui-même. */
export const system: GameSystem | undefined = undefined;

export const POSTS = ['barre', 'dossier'] as const;
export type Post = (typeof POSTS)[number];

export interface HeldPaper {
  readonly paper: number;
  /** La ligne que l'on montre du doigt. */
  line: number;
}
export interface OpenQuestion {
  readonly question: Question;
  readonly seat: number;
  readonly since: number;
  /** Secondes d'attention restantes; `null`: il attend sans se lasser. */
  attention: number | null;
  talks: number;
}
export interface Speech {
  readonly text: string;
  /** La ligne qu'il relit à voix haute avant de répondre. */
  readonly quote: string | null;
  until: number;
}
export interface Body {
  x: number;
  facing: -1 | 1;
}
export interface Hearing {
  readonly sheet: HearingSheet;
  readonly rules: HearingRules;
  time: number;
  readonly waiting: Question[];
  nextAt: number;
  readonly open: OpenQuestion[];
  readonly closed: { readonly id: string; readonly seat: number; readonly won: boolean }[];
  readonly speech: (Speech | null)[];
  readonly bodies: Record<Post, Body>;
  readonly held: Record<Post, HeldPaper | null>;
  wicket: HeldPaper | null;
  /** Papiers tendus en vain. */
  wrongs: number;
  done: boolean;
}

export interface PostInput {
  readonly move: -1 | 0 | 1;
  /** Appui sur la touche d'action, une fois. */
  readonly act: boolean;
  /** Monter ou descendre d'une ligne, une fois (au dossier, un papier en main). */
  readonly line: -1 | 0 | 1;
}
export const IDLE: PostInput = { move: 0, act: false, line: 0 };

/** Un tirage sans remise, reproductible: la même graine donne la même manche chez les deux. */
function draw<T>(items: readonly T[], count: number, seed: number): T[] {
  const left = [...items];
  const out: T[] = [];
  let state = seed >>> 0;
  while (out.length < count && left.length > 0) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    out.push(...left.splice(Math.floor((state / 2 ** 32) * left.length), 1));
  }
  return out;
}

export function createHearing(sheet: HearingSheet, rules: HearingRules, seed: number): Hearing {
  return {
    sheet,
    rules,
    time: 0,
    waiting: draw(sheet.questions, rules.count, seed),
    nextAt: 2,
    open: [],
    closed: [],
    speech: [null, null],
    bodies: {
      barre: { x: ROOM.wicket, facing: 1 },
      dossier: { x: ROOM.wicket, facing: 1 },
    },
    held: { barre: null, dossier: null },
    wicket: null,
    wrongs: 0,
    done: false,
  };
}

const near = (x: number, spot: number): boolean => Math.abs(x - spot) <= ROOM.reach;

export type Spot =
  | { readonly kind: 'wicket' }
  | { readonly kind: 'seat'; readonly seat: number }
  | { readonly kind: 'paper'; readonly paper: number };

/** Devant quoi se tient un poste: le même endroit de la salle n'est pas le même des deux côtés. */
export function spotOf(hearing: Hearing, post: Post): Spot | null {
  const { x } = hearing.bodies[post];
  if (near(x, ROOM.wicket)) return { kind: 'wicket' };
  const seat = ROOM.seats.findIndex((s) => near(x, s));
  if (seat >= 0) return { kind: 'seat', seat };
  const paper = post === 'dossier' ? ROOM.papers.findIndex((s) => near(x, s)) : -1;
  return paper >= 0 ? { kind: 'paper', paper } : null;
}

/** Le papier est-il encore sur la table ? */
export function onTable(hearing: Hearing, paper: number): boolean {
  return ![hearing.wicket, hearing.held.barre, hearing.held.dossier].some(
    (held) => held?.paper === paper,
  );
}

function say(hearing: Hearing, seat: number, text: string, quote: string | null = null): void {
  hearing.speech[seat] = { text, quote, until: hearing.time + ATTENTION.speaking };
}

function close(hearing: Hearing, open: OpenQuestion, won: boolean): void {
  hearing.open.splice(hearing.open.indexOf(open), 1);
  hearing.closed.push({ id: open.question.id, seat: open.seat, won });
  if (hearing.open.length === 0)
    hearing.nextAt = Math.min(hearing.nextAt, hearing.time + hearing.rules.breath);
}

const pick = (lines: readonly string[], n: number): string => lines[n % lines.length] ?? '';

/** À la barre, devant un siège: tendre le papier que l'on tient, ou meubler. */
function atSeat(hearing: Hearing, seat: number): void {
  const open = hearing.open.find((q) => q.seat === seat);
  const who = hearing.sheet.seats[seat];
  if (open === undefined || who === undefined || hearing.speech[seat] !== null) return;
  const held = hearing.held.barre;
  if (held === null) {
    const gain = ATTENTION.talk[Math.min(open.talks, ATTENTION.talk.length - 1)] ?? 0;
    say(hearing, seat, pick(who.talk, open.talks));
    open.talks += 1;
    if (open.attention !== null && hearing.rules.patience !== null)
      open.attention = Math.min(hearing.rules.patience, open.attention + gain);
    return;
  }
  const paper = hearing.sheet.papers[held.paper];
  const line = paper?.lines[held.line];
  if (paper === undefined || line === undefined) return;
  if (`${paper.id}.${line.id}` === open.question.answer) {
    say(hearing, seat, open.question.thanks, line.text);
    hearing.held.barre = null;
    close(hearing, open, true);
    return;
  }
  say(hearing, seat, pick(who.wrong, hearing.wrongs), line.text);
  hearing.wrongs += 1;
  if (open.attention !== null) open.attention -= ATTENTION.wrong;
}

function act(hearing: Hearing, post: Post): void {
  const spot = spotOf(hearing, post);
  const held = hearing.held[post];
  if (spot?.kind === 'wicket') {
    // Un seul papier passe à la fois: celui de la main contre celui du guichet.
    hearing.held[post] = hearing.wicket;
    hearing.wicket = held;
  } else if (spot?.kind === 'seat' && post === 'barre') atSeat(hearing, spot.seat);
  else if (spot?.kind === 'paper') {
    if (held?.paper === spot.paper) hearing.held[post] = null;
    else if (onTable(hearing, spot.paper)) hearing.held[post] = { paper: spot.paper, line: 0 };
  }
}

function openNext(hearing: Hearing): void {
  if (hearing.time < hearing.nextAt || hearing.open.length >= hearing.rules.openAtOnce) return;
  const free = (q: Question): boolean => {
    const seat = hearing.sheet.seats.findIndex((s) => s.id === q.seat);
    return hearing.speech[seat] === null && !hearing.open.some((o) => o.seat === seat);
  };
  const index = hearing.waiting.findIndex(free);
  const [question] = index < 0 ? [] : hearing.waiting.splice(index, 1);
  if (question === undefined) return;
  const seat = hearing.sheet.seats.findIndex((s) => s.id === question.seat);
  hearing.open.push({
    question,
    seat,
    since: hearing.time,
    attention: hearing.rules.patience,
    talks: 0,
  });
  say(hearing, seat, question.ask);
  hearing.nextAt = hearing.time + hearing.rules.every;
}

export function stepHearing(
  hearing: Hearing,
  inputs: Readonly<Record<Post, PostInput>>,
  dt: number,
): void {
  if (hearing.done) return;
  hearing.time += dt;
  for (const [seat, speech] of hearing.speech.entries())
    if (speech !== null && speech.until <= hearing.time) hearing.speech[seat] = null;
  for (const post of POSTS) {
    const input = inputs[post];
    const body = hearing.bodies[post];
    if (input.move !== 0) body.facing = input.move;
    body.x = Math.min(ROOM.width, Math.max(0, body.x + input.move * ROOM.speed * dt));
    const held = hearing.held[post];
    if (post === 'dossier' && held !== null && input.line !== 0) {
      const count = hearing.sheet.papers[held.paper]?.lines.length ?? 1;
      held.line = (held.line + input.line + count) % count;
    }
    if (input.act) act(hearing, post);
  }
  for (const open of [...hearing.open]) {
    if (open.attention === null) continue;
    if (hearing.speech[open.seat] === null) open.attention -= dt;
    if (open.attention > 0) continue;
    say(hearing, open.seat, hearing.sheet.seats[open.seat]?.lost ?? '');
    close(hearing, open, false);
  }
  openNext(hearing);
  hearing.done =
    hearing.waiting.length === 0 &&
    hearing.open.length === 0 &&
    hearing.speech.every((s) => s === null);
}
