/**
 * Une opération résolue, appliquée à des données qui ont pu changer depuis: la même règle dans la
 * page (qui rejoue) et à l'enregistrement (`outils/atelier/enregistrement.ts`), pour que l'image
 * montre ce qui sera écrit. Lu aussi par Node tel quel: aucun import de valeur ici.
 */
import type { Quarter, SourceOperation } from './types';

type Move = Extract<SourceOperation, { op: 'deplacer' }>;
type Starting = Extract<SourceOperation, { op: 'deplacer' | 'retirer' }>;

export interface Pose {
  readonly x: number;
  readonly y: number;
  readonly rotation: number;
}

export interface Merged extends Pose {
  /** Une place, un sens plus récents que ce que montrait la page, et que l'opération remplace. */
  readonly replacesPlace: boolean;
  readonly replacesTurn: boolean;
}

/** Ce que l'opération n'a pas changé garde ce que disent les données d'aujourd'hui (`here`). */
export function mergeMove(op: Move, here: Pose): Merged {
  const { avant } = op;
  if (avant === undefined)
    return { x: op.x, y: op.y, rotation: op.rotation, replacesPlace: false, replacesTurn: false };
  const samePlace = avant.x === op.x && avant.y === op.y;
  const sameTurn = avant.rotation === op.rotation;
  return {
    x: samePlace ? here.x : op.x,
    y: samePlace ? here.y : op.y,
    rotation: sameTurn ? here.rotation : op.rotation,
    replacesPlace: !samePlace && (here.x !== avant.x || here.y !== avant.y),
    replacesTurn: !sameTurn && here.rotation !== avant.rotation,
  };
}

export const asQuarterTurn = (rotation: number): Quarter =>
  ([0, 1, 2, 3] as const).find((q) => q === rotation) ?? 0;

/**
 * Le rang d'un meuble de départ, qui n'a pas d'identifiant: celui que la page a vu s'il y est
 * encore, sinon l'unique meuble du même type à la même place (la liste a bougé), sinon, pour un
 * déplacement, le seul de son type, hier comme aujourd'hui (il a été déplacé). -1: ce n'est plus
 * lui, ou des jumeaux qu'on ne peut pas distinguer.
 */
export function startRank(list: readonly unknown[], op: Starting): number {
  if (op.prop === undefined) return op.index;
  const { prop, avant, index } = op;
  const isIt = (item: unknown, inPlace: boolean): boolean => {
    if (typeof item !== 'object' || item === null) return false;
    const { prop: type, x, y } = item as { prop?: unknown; x?: unknown; y?: unknown };
    return type === prop && (!inPlace || avant === undefined || (x === avant.x && y === avant.y));
  };
  if (isIt(list[index], true)) return index;
  const elsewhere = list.flatMap((item, rank) => (isIt(item, true) ? [rank] : []));
  if (elsewhere.length > 0) return elsewhere.length === 1 ? (elsewhere[0] ?? -1) : -1;
  const sameType = list.flatMap((item, rank) => (isIt(item, false) ? [rank] : []));
  const alone = op.jumeaux !== true && sameType.length === 1;
  return op.op === 'deplacer' && alone ? (sameType[0] ?? -1) : -1;
}
