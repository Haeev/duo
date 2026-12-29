/** Ce que crie le patron: les cris rares ne se font pas couper par ceux qui reviennent sans cesse. */
import type { ServiceLines } from '../../donnees/schemas/service';

type Moment = keyof ServiceLines;

/** Durée d'un cri, et part de cette durée où un cri rare tient l'écran (s). */
export const SHOUT = { seconds: 3.5, held: 2.5 } as const;

/** Une commande, un plat prêt ou un client parti: il y en a dix par service. */
const ROUTINE: ReadonlySet<Moment> = new Set<Moment>(['order', 'ready', 'lost']);

/** `next` attend-il son tour, donc se tait, tant que `shown` vient d'être crié ? `left`: ce qu'il lui reste (s). */
export function isDrowned(next: Moment, shown: Moment | null, left: number): boolean {
  if (shown === null || !ROUTINE.has(next) || ROUTINE.has(shown)) return false;
  return left > SHOUT.seconds - SHOUT.held;
}
