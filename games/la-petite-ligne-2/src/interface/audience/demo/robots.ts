/**
 * Deux robots pour l'audience. Chacun ne lit que la vue de son poste, marche, et met à lire et à
 * parler le temps d'un humain (vitesses par caractère): c'est ce que l'essai mesure. Ce qu'ils se
 * disent à voix haute passe par `Talk`. Ils ne disent pas si c'est drôle: seulement qui attend.
 */
import type { BarreView, DossierView } from '../../../simulation/audience/lecture';
import type { HearingSheet } from '../../../simulation/audience/fiche';
import { IDLE, type PostInput } from '../../../simulation/audience/moteur';
import { ROOM } from '../../../simulation/audience/reglages';

export interface Player {
  /** Caractères lus et dits par seconde. */
  readonly read: number;
  readonly speak: number;
  /** Se décider, à chaque choix (s). */
  readonly think: number;
  /** Part des choix où il se contente d'un seul des deux indices. */
  readonly slip: number;
}
export const LIVELY: Player = { read: 18, speak: 16, think: 0.6, slip: 0.05 };
export const ORDINARY: Player = { read: 14, speak: 14, think: 1.2, slip: 0.15 };
export const SLOW: Player = { read: 9, speak: 11, think: 2, slip: 0.25 };

export type Doing = 'marche' | 'lit' | 'parle' | 'réfléchit' | 'attend';
/** Ce qui se dit dans la pièce: les questions entendues, et pour qui est le papier du guichet. */
export interface Talk {
  /** Question de chaque siège, une fois dite au dossier. */
  readonly asks: (string | null)[];
  /** Pour quel siège est le papier qui passe. */
  passed: number | null;
  /** Dernière phrase dite, pour l'écran. */
  readonly said: { barre: string; dossier: string };
}
/** Un duo muet: un papier passe, sans dire pour qui. */
const NOBODY = -1;

export const quiet = (): Talk => ({
  asks: [null, null],
  passed: null,
  said: { barre: '', dossier: '' },
});

export interface Robot<V> {
  decide(view: V, dt: number): PostInput;
  doing: Doing;
}

/** Un robot occupé (lire, parler, réfléchir) ne fait rien d'autre jusqu'à la fin. */
function busy(): {
  start(doing: Doing, seconds: number, then: () => void): void;
  tick(dt: number): Doing | null;
} {
  const queue: { doing: Doing; left: number; then: () => void }[] = [];
  return {
    start(doing, seconds, then) {
      queue.push({ doing, left: seconds, then });
    },
    tick(dt) {
      const now = queue[0];
      if (now === undefined) return null;
      now.left -= dt;
      if (now.left <= 0) {
        queue.shift();
        now.then();
      }
      return now.doing;
    },
  };
}

function walk(x: number, to: number): -1 | 0 | 1 {
  return Math.abs(x - to) < 0.12 ? 0 : x < to ? 1 : -1;
}

/** @param speaks il dit les questions au dossier; sinon l'essai mesure un duo muet. */
export function barreRobot(who: Player, talk: Talk, speaks = true): Robot<BarreView> {
  const hands = busy();
  const heard: (string | null)[] = [null, null];
  let target: number | null = null;
  /** La ligne qu'un siège vient de refuser. */
  let refused: string | null = null;
  const robot: Robot<BarreView> = {
    doing: 'attend',
    decide(view, dt) {
      for (const [i, seat] of view.seats.entries()) {
        if (seat.ask === heard[i]) continue;
        heard[i] = seat.ask;
        talk.asks[i] = null;
        const { ask } = seat;
        if (ask === null) continue;
        hands.start('lit', ask.length / who.read, () => undefined);
        if (!speaks) continue;
        hands.start('parle', (ask.length + seat.name.length) / who.speak, () => {
          talk.asks[i] = ask;
          talk.said.barre = `${seat.name} : ${ask}`;
        });
      }
      const doing = hands.tick(dt);
      if (doing !== null) {
        robot.doing = doing;
        return IDLE;
      }
      const go = (x: number): PostInput => {
        const move = walk(view.body.x, x);
        robot.doing = 'marche';
        return { ...IDLE, move, act: move === 0 };
      };
      const waiting = view.seats.flatMap((s, i) => (s.ask === null ? [] : [i]));
      if (view.held !== null && refused === null) {
        if (target === null || !waiting.includes(target)) target = waiting[0] ?? null;
        const seat = target === null ? undefined : view.seats[target];
        if (target === null || seat === undefined) {
          robot.doing = 'attend';
          return { ...IDLE, move: walk(view.body.x, ROOM.wicket) };
        }
        const x = ROOM.seats[target] ?? 0;
        if (walk(view.body.x, x) !== 0) return go(x);
        // Il vient de répondre à ce papier, et ce n'était pas le bon: on le rend au dossier.
        if (seat.speech?.quote === view.held.line) {
          const { ask } = seat;
          const i = target;
          hands.start('lit', seat.speech.text.length / who.read, () => undefined);
          refused = view.held.line;
          talk.said.barre = 'Non, pas celui-là.';
          if (speaks && ask !== null)
            hands.start('parle', (18 + ask.length) / who.speak, () => {
              talk.asks[i] = ask;
              talk.said.barre = `Pas celui-là. ${seat.name} : ${ask}`;
            });
          return IDLE;
        }
        if (seat.speech === null) return go(x);
        robot.doing = 'attend';
        return IDLE;
      }
      // Au guichet: il rend ce qui a été refusé, il prend ce qu'on lui passe.
      if (refused !== null || (view.wicket !== null && talk.passed !== null)) {
        const input = go(ROOM.wicket);
        if (input.act) {
          refused = null;
          target = talk.passed;
          talk.passed = null;
        }
        return input;
      }
      // Rien à porter: il va tenir compagnie au siège qui se lasse.
      const weary = view.seats.findIndex((s) => s.pose === 'lasse' && s.speech === null);
      if (weary >= 0) return go(ROOM.seats[weary] ?? 0);
      robot.doing = 'attend';
      return { ...IDLE, move: walk(view.body.x, ROOM.wicket) };
    },
  };
  return robot;
}

export function dossierRobot(
  who: Player,
  talk: Talk,
  sheet: HearingSheet,
  random: () => number,
  silent = false,
): Robot<DossierView> {
  const hands = busy();
  const known = new Set<number>();
  const tried = new Set<string>();
  /** La question en cours: d'abord la feuille, puis la ligne choisie. */
  let job: { seat: number; ask: string | null; note: string | null; want: string | null } | null =
    null;
  const paperOf = (ref: string): number =>
    sheet.papers.findIndex((p) => p.id === ref.slice(0, ref.indexOf('.')));
  const choose = (seat: number, ask: string | null, note: string): string | null => {
    const id = sheet.seats[seat]?.id;
    const q = sheet.questions.find(
      (one) => one.seat === id && one.note === note && (ask === null || one.ask === ask),
    );
    if (q === undefined) return null;
    const left = q.fitsNote.filter((ref) => !tried.has(q.id + ref));
    const slips = ask === null || random() < who.slip;
    const want = slips ? (left[Math.floor(random() * left.length)] ?? q.answer) : q.answer;
    tried.add(q.id + want);
    return want;
  };
  const robot: Robot<DossierView> = {
    doing: 'attend',
    decide(view, dt) {
      const doing = hands.tick(dt);
      if (doing !== null) {
        robot.doing = doing;
        return IDLE;
      }
      const go = (x: number, more: Partial<PostInput> = {}): PostInput => {
        const move = walk(view.body.x, x);
        robot.doing = 'marche';
        return { ...IDLE, move, ...(move === 0 ? { act: true, ...more } : {}) };
      };
      if (job === null) {
        // Muet, il va voir lui-même si l'un des deux a écrit quelque chose.
        const seat = talk.asks.findIndex((a) => a !== null);
        if (seat < 0 && !silent) {
          robot.doing = 'attend';
          return IDLE;
        }
        job = {
          seat: seat < 0 ? look : seat,
          ask: talk.asks[seat] ?? null,
          note: null,
          want: null,
        };
        look = 1 - look;
      }
      const now = job;
      if (now.want === null) {
        const x = ROOM.seats[now.seat] ?? 0;
        if (walk(view.body.x, x) !== 0) return { ...go(x), act: false };
        const text = view.note?.text ?? '';
        if (text === '') {
          job = null;
          return IDLE;
        }
        hands.start('lit', text.length / who.read, () => undefined);
        hands.start('réfléchit', who.think, () => {
          now.want = choose(now.seat, now.ask, text);
          if (now.want === null) job = null;
        });
        return IDLE;
      }
      const paper = paperOf(now.want);
      if (view.held === null) {
        // Il ne sait pas encore ce que disent les papiers: il en ouvre d'autres en chemin.
        const next = known.has(paper) ? paper : firstUnread(view, paper);
        if (view.papers[next]?.here === false) {
          // Le bon papier est de l'autre côté, ou au guichet: il le reprend quand il revient.
          if (view.wicket === sheet.papers[next]?.name) return go(ROOM.wicket);
          robot.doing = 'attend';
          return IDLE;
        }
        return go(ROOM.papers[next] ?? 0);
      }
      const { held } = view;
      if (!known.has(held.paper)) {
        known.add(held.paper);
        hands.start('lit', held.lines.join('').length / who.read, () => undefined);
        return IDLE;
      }
      if (held.paper !== paper) return go(ROOM.papers[held.paper] ?? 0);
      const line =
        sheet.papers[paper]?.lines.findIndex(
          (l) => `${sheet.papers[paper]?.id ?? ''}.${l.id}` === now.want,
        ) ?? 0;
      if (held.line !== line) {
        hands.start('réfléchit', 0.25, () => undefined);
        return { ...IDLE, line: 1 };
      }
      if (view.wicket !== null && talk.passed !== null) {
        // Le guichet est pris par un bon papier: il attend qu'on le débarrasse.
        robot.doing = 'attend';
        return { ...IDLE, move: walk(view.body.x, ROOM.wicket) };
      }
      const input = go(ROOM.wicket);
      if (input.act) {
        const { seat } = now;
        const words = silent ? '' : `Pour ${sheet.seats[seat]?.name ?? ''} : ${held.name}.`;
        job = null;
        talk.asks[seat] = null;
        hands.start('parle', words.length / who.speak, () => {
          talk.passed = silent ? NOBODY : seat;
          talk.said.dossier = words;
        });
      }
      return input;
    },
  };
  let look = 0;
  function firstUnread(view: DossierView, paper: number): number {
    const plausible = view.papers.findIndex((p, i) => p.here && !known.has(i) && i !== paper);
    return plausible >= 0 && random() < 0.5 ? plausible : paper;
  }
  return robot;
}
