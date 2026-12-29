/**
 * Les vrais passages d'un tram à un arrêt de la foule (`stops[].tram` de `foule.json`): quand les
 * portes sont ouvertes, et où. Qui monte marche jusqu'à une portière puis disparaît dans la rame;
 * qui descend en sort. Le tramway les donne (`tramway/foule.ts`); sans lui, le rythme écrit dans la
 * fiche (`every`, `phase`) sert de repli.
 */
import { MINUTES_PER_DAY } from '../noyau/constantes';

export interface CrowdDoor {
  readonly x: number;
  readonly y: number;
}

/** Portes ouvertes à un arrêt, en minutes du jour (`opens` avant `closes`). */
export interface StopPassage {
  readonly opens: number;
  readonly closes: number;
  readonly doors: readonly CrowdDoor[];
  /** On peut y monter (elle repart en ligne); on en descend (elle arrive chargée). */
  readonly boards: boolean;
  readonly alights: boolean;
}

/** Les passages de cette ligne à cet arrêt, dans l'ordre du jour. */
export type PassagesOf = (stop: string, line: string) => readonly StopPassage[];

/** Où ce passant monte ou descend, et quand (minutes depuis le début de la partie). */
export interface Boarding {
  at: number;
  door: CrowdDoor;
  /** De sa place à la portière (m). */
  walk: number;
}

function nearestDoor(passage: StopPassage, x: number, y: number): CrowdDoor | null {
  let best: CrowdDoor | null = null;
  let gap = Infinity;
  for (const door of passage.doors) {
    const d = Math.hypot(door.x - x, door.y - y);
    if (d >= gap) continue;
    gap = d;
    best = door;
  }
  return best;
}

/**
 * Le passage que prend à `time` ou après celui qui se tient en (x, y): sa portière, et l'heure où il
 * quitte sa place (`boards`) ou la portière (`alights`), étalée de `spread` minutes selon `share`
 * (0 à 1). Faux: aucun dans les `patience` minutes, il ne vient pas.
 */
export function boardingAfter(
  passages: readonly StopPassage[],
  way: 'boards' | 'alights',
  time: number,
  x: number,
  y: number,
  /** Mètres par minute de jeu. */
  pace: number,
  spread: number,
  share: number,
  patience: number,
  out: Boarding,
): boolean {
  const day = Math.floor(time / MINUTES_PER_DAY) * MINUTES_PER_DAY;
  for (const passage of passages) {
    if (!passage[way]) continue;
    const opens = day + passage.opens;
    if (opens > time + patience) return false;
    // En montant, il lui faut le temps d'aller à la portière avant qu'elle ne se ferme.
    const door = nearestDoor(passage, x, y);
    if (door === null) continue;
    const walk = Math.hypot(door.x - x, door.y - y);
    const last = day + passage.closes - (way === 'boards' ? walk / pace : 0);
    if (last < opens || (way === 'boards' ? time > last : time > opens)) continue;
    out.door = door;
    out.walk = walk;
    out.at = Math.max(time, opens + Math.min(spread, last - opens) * share);
    return true;
  }
  return false;
}
