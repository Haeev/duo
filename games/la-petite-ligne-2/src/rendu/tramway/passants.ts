/**
 * Un passant de la foule ne traverse pas devant une rame qui roule: il s'arrête au bord de la
 * voie, laisse passer, puis rattrape son horaire en pressant le pas. Logique pure et locale à
 * l'affichage: sa place vraie reste celle de l'heure (`simulation/foule/`), le retard se résorbe.
 */
import type { PlaceContent } from '../../donnees/charger';
import { pointOn, project, trackOf } from '../../simulation/monde/trains';
import type { CrowdWalker } from '../../simulation/foule';
import type { RamePose } from '../../simulation/tramway/rames';
import type { CrowdHold, ShownWalker } from '../foule/couche';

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
  /** Vitesse à laquelle son pas s'éteint au bord et reprend (ampleur par seconde). */
  stride: 4,
  /**
   * Au-delà, il n'attend plus: il disparaîtrait de son horaire (m). Une rame entière qui démarre du
   * quai passe en moins.
   */
  maxLag: 20,
} as const;

const at = { x: 0, y: 0 };

/**
 * Ce point est-il sur le passage d'une rame qui roule (ou va l'être d'ici `YIELD.seconds`) ? Une
 * rame à quai qui ferme ses portes compte: on ne s'engage pas devant elle.
 */
export function inRamePath(
  place: PlaceContent,
  rames: readonly RamePose[],
  x: number,
  y: number,
): boolean {
  for (const rame of rames) {
    const starting = !rame.moving && rame.leavesIn < YIELD.seconds;
    if (!rame.moving && !starting) continue;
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
    // Encore à quai, sa portée s'arrête à elle: devant elle, le côté où elle va partir.
    const outward = rame.quay.leavesTo === 'end' ? 1 : -1;
    const reachFrom = starting && outward < 0 ? low - ahead : rame.reachFrom;
    const reachTo = starting && outward > 0 ? high + ahead : rame.reachTo;
    const from = Math.max(reachFrom, low - ahead) - YIELD.behind;
    const to = Math.min(reachTo, high + ahead) + YIELD.behind;
    if (s > from && s < to) return true;
  }
  return false;
}

/** Un passant retenu: son retard, les pas qu'il a vraiment faits depuis, l'ampleur de sa marche. */
interface Held {
  lag: number;
  /** Ses places vraies, de la plus ancienne à la dernière: x, y à la suite. */
  readonly trail: number[];
  stride: number;
}

/** Retards affichés des passants, par identifiant. */
export class CrowdYield implements CrowdHold {
  private held = new Map<number, Held>();
  private rames: readonly RamePose[] = [];
  private readonly spot = { x: 0, y: 0, yaw: 0 };

  constructor(private readonly place: PlaceContent) {}

  /** À chaque image, avant les passants. */
  begin(rames: readonly RamePose[]): void {
    this.rames = rames;
  }

  /**
   * Où montrer ce passant: à sa place vraie, ou en retard sur elle, le long des pas qu'il a faits
   * (un coin de rue compris). Déjà engagé quand la rame s'annonce, il finit de traverser; arrivé
   * au bord, il attend. Rend le retard (m).
   */
  show(w: CrowdWalker, dt: number, out: ShownWalker): number {
    const moving = w.moving ?? 1;
    out.x = w.x;
    out.y = w.y;
    out.yaw = w.yaw;
    out.moving = moving;
    const known = this.held.get(w.id);
    if (known === undefined && !inRamePath(this.place, this.rames, w.x, w.y)) return 0;
    const step = moving * w.speed * dt;
    const held = known ?? { lag: 0, trail: [w.x - w.fx * step, w.y - w.fy * step], stride: moving };
    held.trail.push(w.x, w.y);
    const before = held.lag;
    const blocked = (lag: number): boolean => {
      this.behind(held.trail, lag, w);
      return inRamePath(this.place, this.rames, this.spot.x, this.spot.y);
    };
    let lag = Math.max(0, before - YIELD.catchUp * dt);
    if (blocked(lag)) {
      // Où il était à l'image d'avant: au bord, il y reste; dans la voie, il en sort.
      const still = before + step;
      if (blocked(still)) lag = before;
      else {
        lag = still;
        // Au plus près du bord, sans saut.
        while (lag - YIELD.probe > 0 && !blocked(lag - YIELD.probe)) lag -= YIELD.probe;
        lag = Math.min(still, Math.max(lag, before));
      }
    }
    lag = Math.min(lag, YIELD.maxLag);
    held.lag = lag;
    if (lag <= 0) {
      this.held.delete(w.id);
      return 0;
    }
    this.held.set(w.id, held);
    const oldest = this.behind(held.trail, lag, w);
    if (oldest > 0) held.trail.splice(0, oldest * 2);
    out.x = this.spot.x;
    out.y = this.spot.y;
    out.yaw = this.spot.yaw;
    // Retenu sur place, il ne marche pas: le pas s'éteint et reprend sans à-coup.
    const advance = step + before - lag;
    const goal = advance > 1e-3 ? 1 : 0;
    const change = YIELD.stride * dt;
    held.stride += Math.max(-change, Math.min(change, goal - held.stride));
    out.moving = held.stride;
    return lag;
  }

  /**
   * Pose `spot` à `lag` mètres derrière la fin du tracé; avant son premier point, tout droit. Rend
   * le rang du plus ancien point encore utile.
   */
  private behind(trail: readonly number[], lag: number, w: CrowdWalker): number {
    let left = lag;
    const { spot } = this;
    spot.x = w.x;
    spot.y = w.y;
    spot.yaw = w.yaw;
    for (let i = trail.length / 2 - 1; i > 0; i--) {
      const ax = trail[2 * i - 2] ?? spot.x;
      const ay = trail[2 * i - 1] ?? spot.y;
      const bx = trail[2 * i] ?? ax;
      const by = trail[2 * i + 1] ?? ay;
      const span = Math.hypot(bx - ax, by - ay);
      if (span === 0) continue;
      if (left > 0) spot.yaw = Math.atan2(bx - ax, by - ay);
      if (left <= span) {
        spot.x = bx + ((ax - bx) * left) / span;
        spot.y = by + ((ay - by) * left) / span;
        return i - 1;
      }
      left -= span;
      spot.x = ax;
      spot.y = ay;
    }
    spot.x -= Math.sin(spot.yaw) * left;
    spot.y -= Math.cos(spot.yaw) * left;
    return 0;
  }

  /** Oublie ceux qui sont rentrés chez eux avec leur retard. */
  prune(limit = 256): void {
    if (this.held.size > limit) this.held = new Map();
  }
}
