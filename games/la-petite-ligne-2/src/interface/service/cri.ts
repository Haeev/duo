/** Ce que crie le patron: les cris rares ne se font pas couper par ceux qui reviennent sans cesse. */
import type { ServiceLines } from '../../donnees/schemas/service';

type Moment = keyof ServiceLines;

/** Durée d'un cri au moins, lettres lues par seconde d'un cri plus long, et part de cette durée où un cri rare tient l'écran (s). */
export const SHOUT = { seconds: 3.5, letters: 18, held: 2.5 } as const;

/** Le temps de lire ce cri (s): le soir, l'ouverture dit le créneau puis le niveau. */
export function shoutSeconds(text: string): number {
  return Math.max(SHOUT.seconds, text.length / SHOUT.letters);
}

/** Une commande, un plat prêt ou un client parti: il y en a dix par service. */
const ROUTINE: ReadonlySet<Moment> = new Set<Moment>(['order', 'ready', 'lost']);

/** `next` attend-il son tour, donc se tait, tant que `shown` vient d'être crié ? `left`: ce qu'il lui reste (s). */
export function isDrowned(next: Moment, shown: Moment | null, left: number): boolean {
  if (shown === null || !ROUTINE.has(next) || ROUTINE.has(shown)) return false;
  return left > SHOUT.seconds - SHOUT.held;
}
