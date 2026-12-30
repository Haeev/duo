/**
 * Ce que chaque joueur a le droit de voir: c'est tout ce que l'hôte envoie à l'invité, et tout ce que
 * lisent l'écran et les robots. Le cornet n'arrive qu'au pupitre, la feuille et les choses qu'à la salle.
 */
import type { PlayerIndex } from '../../donnees/schemas/communs';
import { thingAt, walks, type Council, type Held, type Phase, type Point } from './moteur';
import { HELP, ROOM } from './reglages';

export interface Choice {
  readonly rank: number;
  readonly text: string;
}
export interface CouncilView {
  readonly me: PlayerIndex;
  readonly time: number;
  readonly phase: Phase;
  readonly atDesk: boolean;
  readonly walks: boolean;
  readonly bodies: readonly [Point, Point];
  readonly calledByOther: boolean;
  readonly speech: { readonly seat: number; readonly text: string } | null;
  /** Questions ouvertes, telles que dites tout haut. */
  readonly loud: readonly { readonly id: string; readonly seat: number; readonly text: string }[];
  readonly dial: number;
  /** Ce qu'on entend dans le cornet choisi; `null` si l'on n'est pas à un pupitre. */
  readonly horn: string | null;
  /** Mes moitiés « phrase »; s'il y en a deux, la molette dit laquelle répond aux touches. */
  readonly lines: readonly {
    readonly id: string;
    readonly seat: number;
    readonly choices: readonly Choice[];
    readonly choice: number | null;
    readonly ready: boolean;
    readonly otherReady: boolean;
  }[];
  /** Mes moitiés « chose ». */
  readonly things: readonly {
    readonly id: string;
    readonly seat: number;
    readonly from: 'table' | 'bench';
    readonly ready: boolean;
    readonly otherReady: boolean;
  }[];
  /** La feuille du siège le plus proche, si je suis dans la salle et tout près. */
  readonly note: { readonly seat: number; readonly text: string } | null;
  /** Les choses de la table ou du banc devant moi. */
  readonly offered: readonly (Choice & { readonly id: string; readonly here: boolean })[];
  readonly held: (Held & { readonly text: string }) | null;
  /** Ouverture: tours faits, et si le cornet que j'écoute souffle. */
  readonly opening: { readonly done: number; readonly mustBlow: number | null };
  readonly swapped: boolean;
  readonly vote: {
    readonly seat: number;
    readonly mine: boolean | null;
    readonly results: Council['vote']['results'];
  };
}

export function viewOf(council: Council, me: PlayerIndex): CouncilView {
  const { sheet, phase, time } = council;
  const mate: PlayerIndex = me === 0 ? 1 : 0;
  const atDesk = council.desk === me;
  const body = council.bodies[me];
  const again = (touched: number): 0 | 1 => (time - touched >= HELP.again ? 1 : 0);
  const mine = council.open.filter((o) => o.halves.line.player === me);
  const hears = (atDesk && phase !== 'echange') || mine.length > 0;
  const dial = council.dial[me];
  const tuned = mine.find((o) => o.seat === dial);
  let horn: string | null = null;
  if (hears) {
    if (phase === 'ouverture')
      horn = council.opening.blowing === dial ? 'Ffff... ffff...' : '(rien)';
    else if (tuned !== undefined) horn = tuned.question.horn[again(tuned.halves.line.touched)];
    else horn = sheet.seats[dial]?.idleHorn ?? '';
  }
  const moves = walks(council, me);
  const seat = moves
    ? ROOM.seats.findIndex((s) => Math.hypot(s.x - body.x, s.y - body.y) <= ROOM.reach)
    : -1;
  const asked = council.open.find((o) => o.seat === seat && o.halves.thing.player === me);
  const place = (['table', 'bench'] as const).find(
    (p) => moves && Math.hypot(ROOM[p].x - body.x, ROOM[p].y - body.y) <= ROOM.reach,
  );
  const front = thingAt(council, me);
  const held = council.held[me];
  const last = sheet.seats.findIndex((s) => s.id === sheet.opening.last);
  return {
    me,
    time,
    phase,
    atDesk,
    walks: moves,
    bodies: council.bodies,
    calledByOther: council.calls[mate] > time,
    speech:
      council.speech !== null && council.speech.until > time
        ? { seat: council.speech.seat, text: council.speech.text }
        : null,
    loud: council.open.map((o) => ({ id: o.question.id, seat: o.seat, text: o.question.loud })),
    dial,
    horn,
    lines: mine.map((o) => ({
      id: o.question.id,
      seat: o.seat,
      choices: o.halves.line.order
        .filter((rank) => rank !== o.halves.line.struck)
        .map((rank) => ({ rank, text: o.question.lines[rank] ?? '' })),
      choice: o.halves.line.choice,
      ready: o.halves.line.ready,
      otherReady: o.halves.thing.ready,
    })),
    things: council.open
      .filter((o) => o.halves.thing.player === me)
      .map((o) => ({
        id: o.question.id,
        seat: o.seat,
        from: o.question.from,
        ready: o.halves.thing.ready,
        otherReady: o.halves.line.ready,
      })),
    note:
      seat < 0 || phase === 'ouverture'
        ? null
        : {
            seat,
            text:
              asked?.question.note[again(asked.halves.thing.touched)] ??
              sheet.seats[seat]?.idleNote ??
              '',
          },
    offered:
      place === undefined
        ? []
        : council.open
            .filter((o) => o.question.from === place && o.halves.thing.player === me)
            .flatMap((o) =>
              o.halves.thing.order
                .filter((rank) => rank !== o.halves.thing.struck)
                .map((rank) => ({
                  id: o.question.id,
                  rank,
                  text: o.question.things[rank] ?? '',
                  here: front?.question === o.question.id && front.thing === rank,
                })),
            ),
    held:
      held === null
        ? null
        : {
            ...held,
            text: sheet.questions.find((q) => q.id === held.question)?.things[held.thing] ?? '',
          },
    opening: {
      done: council.opening.done,
      mustBlow: !atDesk && council.opening.done === 2 ? last : null,
    },
    swapped: council.swapped[me],
    vote: {
      seat: council.vote.seat,
      mine: council.vote.thumbs[me],
      results: council.vote.results,
    },
  };
}
