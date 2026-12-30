/**
 * Deux robots pour le conseil. Chacun ne lit que sa vue; ce qui se dit à voix haute passe par
 * `Talk`. Lire et parler prennent le temps d'un humain (vitesses supposées, par caractère). Un robot
 * qui a l'indice choisit juste, sauf maladresse; sans l'indice, il tire au sort: ils mesurent qui
 * attend et qui parle, jamais si les textes se devinent.
 */
import type { PlayerIndex } from '../../../donnees/schemas/communs';
import type { CouncilView } from '../../../simulation/audience/lecture';
import { STILL, type CouncilInput } from '../../../simulation/audience/moteur';
import { ROOM } from '../../../simulation/audience/reglages';

export interface Player {
  /** Caractères lus et dits par seconde. */
  readonly read: number;
  readonly speak: number;
  /** Se décider (s). */
  readonly think: number;
  /** Part des choix ratés malgré l'indice. */
  readonly slip: number;
}
export const LIVELY: Player = { read: 18, speak: 16, think: 1, slip: 0.05 };
export const ORDINARY: Player = { read: 14, speak: 14, think: 2, slip: 0.12 };
export const SLOW: Player = { read: 6, speak: 8, think: 8, slip: 0.2 };

/** `entraide`: chacun dit son indice, chacun décide sa moitié; `dicte`: le joueur 0 décide tout. */
export type Style = 'entraide' | 'dicte' | 'muet';
export type Doing = 'marche' | 'lit' | 'parle' | 'réfléchit' | 'patiente' | 'attend';

export interface Said {
  readonly player: PlayerIndex;
  readonly question: string;
  readonly kind: 'cornet' | 'feuille' | 'choix lus' | 'ordre';
  readonly seconds: number;
}
/** Ce qui a été entendu: par question, l'indice de chaque moitié, et ce que l'autre ordonne. */
export interface Talk {
  readonly clue: Set<string>;
  readonly order: Map<string, number>;
  readonly said: Said[];
  readonly last: [string, string];
  /** Par moitié (`un.phrase`): quand on a fini de lire ses choix, quand l'indice de l'autre arrive. */
  readonly marks: Map<string, { seen?: number; clue?: number }>;
}
export const quiet = (): Talk => ({
  clue: new Set(),
  order: new Map(),
  said: [],
  last: ['', ''],
  marks: new Map(),
});

export interface Robot {
  decide(view: CouncilView, dt: number): CouncilInput;
  doing: Doing;
}

interface Task {
  readonly doing: Doing;
  left: number;
  readonly then: () => void;
}
function queue(): { push(task: Task): void; tick(dt: number): Doing | null } {
  const tasks: Task[] = [];
  return {
    push: (task) => tasks.push(task),
    tick(dt) {
      const [now] = tasks;
      if (now === undefined) return null;
      now.left -= dt;
      if (now.left <= 0) {
        tasks.shift();
        now.then();
      }
      return now.doing;
    },
  };
}

export function createRobot(
  who: Player,
  style: Style,
  talk: Talk,
  random: () => number,
  /** Part des moitiés qu'un lecteur seul devine; un tiers, au sort, si l'on ne sait pas. */
  guess: ReadonlyMap<string, number> = new Map(),
): Robot {
  /** Les yeux et la tête d'un côté, la voix de l'autre: on parle en marchant, pas en lisant. */
  const head = queue();
  const voice = queue();
  const did = new Set<string>();
  const wanted = new Map<string, number>();
  const once = (key: string, run: () => void): boolean => {
    if (did.has(key)) return false;
    did.add(key);
    run();
    return true;
  };
  const read = (key: string, text: string): boolean =>
    once(`lu ${key}`, () => {
      const doing = key.startsWith('ailleurs') ? 'patiente' : 'lit';
      head.push({ doing, left: text.length / who.read, then: () => undefined });
    });
  const speak = (
    me: PlayerIndex,
    question: string,
    kind: Said['kind'],
    text: string,
    then: () => void,
  ): void => {
    const seconds = text.length / who.speak;
    voice.push({
      doing: 'parle',
      left: seconds,
      then: () => {
        talk.said.push({ player: me, question, kind, seconds });
        talk.last[me] = text;
        then();
      },
    });
  };
  const mark = (key: string, time: number): void => {
    const marks = talk.marks.get(key) ?? {};
    talk.marks.set(key, marks);
    marks.seen ??= time;
    if (talk.clue.has(key)) marks.clue ??= time;
  };
  /** Ses propres choix que le conseiller a refusés, par moitié. */
  const refused = new Map<string, Set<number>>();
  /**
   * Choisir parmi ce qu'on voit: avec l'indice, juste sauf maladresse; sans, à vue de nez. À la
   * reprise, on ne refait pas l'erreur que le conseiller a nommée; s'il ne l'a pas nommée, on retire
   * au sort.
   */
  const choose = (
    key: string,
    ranks: readonly number[],
    informed: boolean,
    { attempt, missed }: { readonly attempt: number; readonly missed: boolean },
  ): void => {
    const now = `${key}#${String(attempt)}`;
    once(`choix ${now}`, () => {
      const wrongs = refused.get(key) ?? new Set<number>();
      refused.set(key, wrongs);
      const before = wanted.get(`${key}#${String(attempt - 1)}`);
      if (missed && before !== undefined) wrongs.add(before);
      head.push({
        doing: 'réfléchit',
        left: who.think,
        then: () => {
          const left = ranks.filter((r) => !wrongs.has(r));
          const bad = left.filter((r) => r !== 0);
          const alone = attempt === 0 ? (guess.get(key) ?? 1 / 3) : 1 / Math.max(1, left.length);
          // Le conseiller a nommé ce qu'il attendait: l'indice, l'autre n'a plus à le dire.
          const miss = informed || missed ? Math.min(who.slip, 1 - alone) : 1 - alone;
          const from = bad.length > 0 && random() < miss ? bad : [0];
          wanted.set(now, from[Math.floor(random() * from.length)] ?? 0);
        },
      });
    });
  };

  const robot: Robot = {
    doing: 'attend',
    decide(view, dt) {
      const { me } = view;
      const body = view.bodies[me];
      const thinking = head.tick(dt);
      const talking = thinking === null ? voice.tick(dt) : null;
      robot.doing = thinking ?? talking ?? 'attend';
      if (thinking !== null) return STILL;
      /** Marcher jusque-là; `null` une fois arrivé. */
      const reach = (to: { x: number; y: number }, close = 0.3): CouncilInput | null => {
        const [dx, dy] = [to.x - body.x, to.y - body.y];
        const far = Math.hypot(dx, dy);
        if (far <= close) return null;
        robot.doing = 'marche';
        // Le dernier pas se raccourcit: sans cela on dépasse une case étroite, et l'on revient.
        const pace = Math.min(1, far / (ROOM.speed * dt));
        return { ...STILL, mx: (dx / far) * pace, my: (dy / far) * pace };
      };
      const tune = (seat: number): CouncilInput | null => {
        if (view.dial === seat) return null;
        if (robot.doing === 'attend') robot.doing = 'marche';
        return clock(view.time) ? { ...STILL, turn: view.dial < seat ? 1 : -1 } : STILL;
      };
      const seatAt = (i: number): { x: number; y: number } => ROOM.seats[i] ?? ROOM.desk;

      if (view.speech !== null)
        read(`réplique ${view.speech.text}${String(view.vote.seat)}`, view.speech.text);
      if (view.phase === 'ouverture') {
        const { done, mustBlow } = view.opening;
        if (!view.atDesk) {
          const seat = mustBlow ?? [4, 1][done] ?? 0;
          const move = reach(seatAt(seat), 0.5);
          if (move !== null) return move;
          return did.has(`souffle ${String(done)}`)
            ? STILL
            : (once(`souffle ${String(done)}`, () => undefined), { ...STILL, act: true });
        }
        if (view.horn?.startsWith('F') === true) {
          if (talking !== null || !clock(view.time)) return STILL;
          return { ...STILL, confirm: true };
        }
        robot.doing = 'marche';
        return clock(view.time) ? { ...STILL, turn: 1 } : STILL;
      }
      if (view.phase === 'echange') {
        if (view.swapped) return STILL;
        return reach(view.atDesk ? ROOM.table : ROOM.desk, 0.5) ?? { ...STILL, act: true };
      }
      if (view.phase === 'vote') {
        if (view.vote.mine !== null || view.speech !== null) return STILL;
        const key = `pouce ${String(view.vote.seat)}`;
        once(key, () => {
          head.push({ doing: 'réfléchit', left: who.think, then: () => undefined });
        });
        return { ...STILL, pick: random() < 0.6 ? -1 : 1 };
      }

      const boss = style === 'dicte' && me === 0;
      const servant = style === 'dicte' && me === 1;
      for (const q of view.loud) if (read(`${q.id} haut`, q.text)) return STILL;

      for (const half of view.lines) {
        if (half.ready) continue;
        const key = `${half.id}.phrase`;
        const again = `#${String(half.attempt)}`;
        if (!did.has(`lu ${half.id} cornet`)) {
          const turn = tune(half.seat);
          if (turn !== null) return turn;
          read(`${half.id} cornet`, view.horn ?? '');
          return STILL;
        }
        if (style !== 'muet')
          once(`dit ${half.id} cornet${again}`, () => {
            const heard = `Il veut : ${view.horn ?? ''}`;
            speak(me, half.id, 'cornet', heard, () => talk.clue.add(`${half.id}.chose`));
          });
        const texts = half.choices.map((c) => c.text).join(' ');
        if (read(`${half.id} phrases`, texts)) return STILL;
        if (servant)
          once(`dit ${half.id} phrases${again}`, () => {
            speak(me, half.id, 'choix lus', texts, () => talk.clue.add(`${half.id}.lu`));
          });
        mark(key, view.time);
        const ranks = half.choices.map((c) => c.rank);
        const order = talk.order.get(key + again);
        if (servant) {
          if (order === undefined) continue;
          wanted.set(key + again, order);
        } else if (style === 'muet') choose(key, ranks, false, half);
        else if (talk.clue.has(key)) choose(key, ranks, true, half);
        const want = wanted.get(key + again);
        if (want === undefined) continue;
        // Le conseiller vient d'écarter ce qu'il allait choisir.
        if (!ranks.includes(want)) wanted.set(key + again, 0);
        const turn = tune(half.seat);
        if (turn !== null) return turn;
        if (!clock(view.time)) return STILL;
        return half.choice === want ? { ...STILL, confirm: true } : { ...STILL, pick: 1 };
      }

      for (const half of view.things) {
        const key = `${half.id}.chose`;
        const again = `#${String(half.attempt)}`;
        // Celui qui dicte choisit aussi la phrase de l'autre, dès qu'on la lui a lue.
        if (
          boss &&
          !did.has(`ordre ${half.id}${again}`) &&
          talk.clue.has(`${half.id}.lu`) &&
          (did.has(`lu ${half.id} feuille`) || view.phase === 'libre')
        ) {
          choose(`${half.id}.phrase`, [0, 1, 2], true, half);
          const line = wanted.get(`${half.id}.phrase${again}`);
          if (line === undefined) return STILL;
          once(`ordre ${half.id}${again}`, () => {
            speak(me, half.id, 'ordre', 'Dis la deuxième.', () =>
              talk.order.set(`${half.id}.phrase${again}`, line),
            );
          });
        }
        if (half.ready) continue;
        if (!did.has(`lu ${half.id} feuille`)) {
          const move = reach(seatAt(half.seat), 0.6);
          if (move !== null) return move;
          read(`${half.id} feuille`, view.note?.text ?? '');
          return STILL;
        }
        if (style !== 'muet')
          once(`dit ${half.id} feuille${again}`, () => {
            // Le texte exact est parti avec la lecture; à voix haute, on le redit en entier.
            speak(me, half.id, 'feuille', `Sur sa feuille : ${view.note?.text ?? ''}`, () =>
              talk.clue.add(`${half.id}.phrase`),
            );
          });
        const inHand = view.held?.ranks[half.id];
        if (view.held !== null && inHand !== undefined && inHand === wanted.get(key + again)) {
          if (read(`${half.id} ${view.held.text}`, view.held.read)) return STILL;
          const move = reach(seatAt(half.seat), 0.5);
          return move ?? { ...STILL, act: true };
        }
        const move = reach(ROOM[half.from], 0.7);
        if (move !== null && !did.has(`lu ${half.id} choses`)) return move;
        const all = view.offered.flatMap((o) => {
          const rank = o.ranks[half.id];
          return rank === undefined ? [] : [{ text: o.text, rank }];
        });
        const names = all.map((o) => o.text).join(', ');
        if (all.length > 0 && read(`${half.id} choses`, names)) return STILL;
        if (servant)
          once(`dit ${half.id} choses${again}`, () => {
            speak(me, half.id, 'choix lus', names, () => talk.clue.add(`${half.id}.lu`));
          });
        if (did.has(`lu ${half.id} choses`)) mark(key, view.time);
        if (servant) {
          const order = talk.order.get(key + again);
          if (order === undefined) continue;
          wanted.set(key + again, order);
        } else if (style === 'muet')
          choose(key, all.length > 0 ? all.map((o) => o.rank) : [0, 1, 2], false, half);
        else if (talk.clue.has(key))
          choose(key, all.length > 0 ? all.map((o) => o.rank) : [0, 1, 2], true, half);
        const want = wanted.get(key + again);
        if (want === undefined) continue;
        if (all.length > 0 && !all.some((o) => o.rank === want)) {
          wanted.set(key + again, 0);
          return STILL;
        }
        if (move !== null) return move;
        if (view.offered.some((o) => o.ranks[half.id] === want && o.here))
          return { ...STILL, act: true };
        // Devant la table: on glisse d'une chose à la voisine.
        const at = view.offered.findIndex((o) => o.ranks[half.id] === want);
        const x =
          ROOM[half.from].x - ROOM.reach + ((at + 0.5) * 2 * ROOM.reach) / view.offered.length;
        return reach({ x, y: ROOM[half.from].y }, 0.04) ?? STILL;
      }
      // Celui qui dicte au pupitre ordonne aussi la chose à prendre.
      if (boss)
        for (const half of view.lines) {
          const again = `#${String(half.attempt)}`;
          if (talk.clue.has(`${half.id}.lu`) && !did.has(`ordre ${half.id}${again}`)) {
            choose(`${half.id}.chose`, [0, 1, 2], true, half);
            const thing = wanted.get(`${half.id}.chose${again}`);
            if (thing === undefined) return STILL;
            once(`ordre ${half.id}${again}`, () => {
              speak(me, half.id, 'ordre', 'Prends le deuxième.', () =>
                talk.order.set(`${half.id}.chose${again}`, thing),
              );
            });
          }
        }

      // Rien à faire: écouter un autre cornet, ou aller lire une autre feuille.
      if (robot.doing !== 'attend' || view.loud.length === 0) return STILL;
      const elsewhere = ROOM.seats.findIndex(
        (_, i) => !view.loud.some((q) => q.seat === i) && !did.has(`lu ailleurs ${String(i)}`),
      );
      if (elsewhere < 0) return STILL;
      robot.doing = 'patiente';
      if (view.lines.length > 0) {
        if (view.dial !== elsewhere) return clock(view.time) ? { ...STILL, turn: 1 } : STILL;
        read(`ailleurs ${String(elsewhere)}`, view.horn ?? '');
        return STILL;
      }
      const move = reach(seatAt(elsewhere), 0.6);
      if (move === null) read(`ailleurs ${String(elsewhere)}`, view.note?.text ?? '');
      robot.doing = 'patiente';
      return move ?? STILL;
    },
  };
  /** Quatre appuis par seconde au plus. */
  let pressed = -1;
  function clock(time: number): boolean {
    if (time - pressed < 0.25) return false;
    pressed = time;
    return true;
  }
  return robot;
}
