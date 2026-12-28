/**
 * Un passant de la foule ne traverse pas devant une rame qui roule: il s'arrête au bord de la
 * voie, laisse passer, puis rattrape son horaire en pressant le pas. Logique pure et locale à
 * l'affichage: sa place vraie reste celle de l'heure (`simulation/foule/`), le retard se résorbe.
 */
import type { PlaceContent } from '../../donnees/charger';
import { pointOn, project, trackOf } from '../../simulation/monde/trains';
import type { RamePose } from '../../simulation/tramway/rames';

export const YIELD = {
  /** Écart à l'axe de la voie où il s'arrête (m): la caisse (1,15) et l'épaisseur d'un passant. */
  side: 1.75,
  /** Il ne s'engage plus quand la rame arrive dans moins de tant de secondes, ni à moins de `gap` m. */
  seconds: 4.6,
  gap: 4,
  /** Il attend encore derrière la queue de la rame (m). */
  behind: 0.6,
  /** Vitesse à laquelle il rattrape son retard (m/s), et pas de recherche du bord (m). */
  catchUp: 0.9,
  probe: 0.1,
  /** Au-delà, il n'attend plus: il disparaîtrait de son horaire (m). */
  maxLag: 12,
} as const;

const at = { x: 0, y: 0 };

/** Ce point est-il sur le passage d'une rame qui roule (ou va l'être d'ici `YIELD.seconds`) ? */
export function inRamePath(
  place: PlaceContent,
  rames: readonly RamePose[],
  x: number,
  y: number,
): boolean {
  for (const rame of rames) {
    if (!rame.moving) continue;
    const track = trackOf(place, rame.track);
    if (track === null) continue;
    const s = project(track, x, y);
    pointOn(track, s, at);
    if (Math.hypot(at.x - x, at.y - y) >= YIELD.side) continue;
    let length = 0;
    for (const car of rame.vehicles) length += car.front + car.back;
    const facing = rame.quay.comesFrom === 'start' ? 1 : -1;
    const tail = rame.head - facing * length;
    // Le bout de la portée où elle va, au-delà d'elle: vers `reachTo` ou `reachFrom`.
    const low = Math.min(rame.head, tail);
    const high = Math.max(rame.head, tail);
    const ahead = rame.speed * YIELD.seconds + YIELD.gap;
    const from = Math.max(rame.reachFrom, low - ahead) - YIELD.behind;
    const to = Math.min(rame.reachTo, high + ahead) + YIELD.behind;
    if (s > from && s < to) return true;
  }
  return false;
}

/** Retards affichés des passants, par identifiant. */
export class CrowdYield {
  private lags = new Map<number, number>();
  private rames: readonly RamePose[] = [];

  constructor(private readonly place: PlaceContent) {}

  /** À chaque image, avant les passants. */
  begin(rames: readonly RamePose[]): void {
    this.rames = rames;
  }

  /**
   * De combien (m) reculer ce passant le long de sa marche. Déjà engagé quand la rame s'annonce,
   * il finit de traverser; arrivé au bord, il attend.
   */
  lagOf(
    id: number,
    x: number,
    y: number,
    fx: number,
    fy: number,
    speed: number,
    dt: number,
  ): number {
    const before = this.lags.get(id);
    const blocked = (lag: number): boolean =>
      inRamePath(this.place, this.rames, x - fx * lag, y - fy * lag);
    let lag = Math.max(0, (before ?? 0) - YIELD.catchUp * dt);
    if (blocked(lag)) {
      // Où il était à l'image d'avant: au bord, il y reste; dans la voie, il en sort.
      const still = (before ?? 0) + speed * dt;
      if (blocked(still)) lag = before ?? 0;
      else {
        lag = still;
        // Au plus près du bord, sans saut.
        while (lag - YIELD.probe > 0 && !blocked(lag - YIELD.probe)) lag -= YIELD.probe;
        lag = Math.min(still, Math.max(lag, before ?? 0));
      }
    }
    lag = Math.min(lag, YIELD.maxLag);
    if (lag <= 0) this.lags.delete(id);
    else this.lags.set(id, lag);
    return lag;
  }

  /** Oublie ceux qui sont rentrés chez eux avec leur retard. */
  prune(limit = 256): void {
    if (this.lags.size > limit) this.lags = new Map();
  }
}
