/** Ce qui passe entre les deux fenêtres, contrôlé à l'arrivée. L'hôte n'envoie qu'une vue: celle de l'invité. */
import * as v from 'valibot';
import { STILL, type CableInput } from '../../simulation/cable/moteur';

const seat = v.picklist([0, 1]);
const ratio = v.pipe(v.number(), v.minValue(0), v.maxValue(1));
const position = v.pipe(v.number(), v.finite());

const input = v.strictObject({
  move: v.picklist([-1, 0, 1]),
  hold: v.boolean(),
  pull: v.boolean(),
});

/** Stricte: un champ de plus (l'heure, le coup, la vue de l'autre) serait refusé. */
export const viewSchema = v.strictObject({
  me: seat,
  bodies: v.pipe(v.tuple([position, position]), v.readonly()),
  holder: v.nullable(seat),
  listener: v.nullable(seat),
  ambience: v.strictObject({ volet: ratio, ruisseau: ratio, vent: ratio }),
  handle: v.strictObject({ tremble: ratio, swing: position }),
  hand: v.nullable(v.strictObject({ height: ratio, tension: ratio })),
  feel: v.nullable(v.string()),
  horn: v.nullable(v.string()),
  sounding: v.boolean(),
  offer: v.nullable(v.strictObject({ task: v.picklist(['poignee', 'cornet']), progress: ratio })),
  choice: v.nullable(
    v.strictObject({ pull: v.boolean(), release: v.boolean(), pressed: v.boolean() }),
  ),
  over: v.boolean(),
});

export const messageSchema = v.variant('kind', [
  /** De l'hôte. */
  v.strictObject({ kind: v.literal('vue'), view: viewSchema }),
  /** De la fenêtre de l'invité: ses touches, et celles de l'hôte frappées pendant qu'elle a le clavier. */
  v.strictObject({
    kind: v.literal('touches'),
    ready: v.boolean(),
    inputs: v.pipe(v.tuple([input, input]), v.readonly()),
  }),
]);
export type Message = v.InferOutput<typeof messageSchema>;

export function readMessage(data: unknown): Message | null {
  const read = v.safeParse(messageSchema, data);
  return read.success ? read.output : null;
}

/** Deux sources pour un même joueur (clavier d'une fenêtre, souris de l'autre). */
export const together = (a: CableInput, b: CableInput): CableInput => ({
  move: a.move === 0 ? b.move : a.move,
  hold: a.hold || b.hold,
  pull: a.pull || b.pull,
});

export const NOBODY: readonly [CableInput, CableInput] = [STILL, STILL];
