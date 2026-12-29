/**
 * Un passant de la foule ne traverse pas devant une rame qui roule: il s'arrête au bord de la
 * voie, laisse passer, puis rattrape son horaire en pressant le pas. Logique pure et locale à
 * l'affichage: sa place vraie reste celle de l'heure (`simulation/foule/`), le retard se résorbe.
 *
 * Pendant une scène d'histoire, l'heure est figée et les passants avec elle, mais les rames finissent
 * leur mouvement: celui que l'heure a figé dans la voie finit de traverser (une avance, soit un retard
 * négatif), et attend de l'autre côté que sa place vraie le rejoigne.
 */
import type { PlaceContent } from '../../donnees/charger';
import { pointOn, project, trackOf } from '../../simulation/monde/trains';
import type { CrowdWalker } from '../../simulation/foule';
import type { RamePose } from '../../simulation/tramway/rames';
import type { CrowdHold } from '../foule/placement';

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
  /** Derrière quelqu'un qui attend déjà: à moins de `ahead` m devant et `across` m de côté (m). */
  queue: { ahead: 0.65, across: 0.45 },
  /** Pas de côté permis quand sa place vraie a déjà tourné le coin (m). */
  room: 0.35,
  /** Vitesse à laquelle son pas s'éteint au bord et reprend (ampleur par seconde). */
  stride: 4,
  /**
   * Au-delà, il n'attend plus: il disparaîtrait de son horaire (m). Une rame entière qui démarre du
   * quai passe en moins.
   */
  maxLag: 20,
  /**
   * L'heure est figée quand sa place vraie fait moins de cette part de son pas. Il dégage alors la voie
   * à cette allure (m/s), sans aller au-delà de tant de mètres.
   */
  frozen: 0.15,
  clear: { pace: 1.6, most: 7 },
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

/** Un passant retenu: son retard, et les pas qu'il a vraiment faits depuis. */
interface Held {
  /** Mètres de retard sur sa place vraie; négatif: d'avance. */
  lag: number;
  /** Ses places vraies, de la plus ancienne à la dernière: x, y à la suite. */
  readonly trail: number[];
  /** Le dernier relevé de sa place vraie, pour finir son chemin si son heure est passée. */
  readonly last: CrowdWalker;
  /** Ampleur de son pas (0 arrêté au bord). */
  moving: number;
  /** Vu à cette image. */
  seen: boolean;
}

/** Retards affichés des passants, par identifiant. */
export class CrowdYield implements CrowdHold {
  private readonly held = new Map<number, Held>();
  private rames: readonly RamePose[] = [];
  /** Où chacun était vraiment à l'image d'avant: ce qu'il a marché dit si l'heure court. */
  private before = new Map<number, { x: number; y: number }>();
  private now = new Map<number, { x: number; y: number }>();
  private readonly spot = { x: 0, y: 0, fx: 0, fy: 1 };

  constructor(private readonly place: PlaceContent) {}

  /** À chaque image, avant les passants. */
  begin(rames: readonly RamePose[]): void {
    this.rames = rames;
    [this.before, this.now] = [this.now, this.before];
    this.now.clear();
    for (const held of this.held.values()) held.seen = false;
  }

  /**
   * Où montrer ce passant: à sa place vraie, ou en retard sur elle, le long des pas qu'il a faits
   * (un coin de rue compris). Déjà engagé quand la rame s'annonce, il finit de traverser; arrivé
   * au bord, ou derrière celui qui y attend déjà, il s'arrête. Rend le retard (m).
   */
  show(w: CrowdWalker, dt: number, stride: number, out: CrowdWalker): number {
    const known = this.held.get(w.id);
    const wanted = (w.moving ?? 1) * w.speed * dt;
    const was = this.before.get(w.id);
    const step = was === undefined ? wanted : Math.hypot(w.x - was.x, w.y - was.y);
    const frozen = wanted > 0 && step < wanted * YIELD.frozen;
    this.now.set(w.id, { x: w.x, y: w.y });
    if (known === undefined && !this.stopped(w.id, w.x, w.y, w.fx, w.fy)) return 0;
    const held = known ?? {
      lag: 0,
      trail: [w.x - w.fx * wanted, w.y - w.fy * wanted],
      last: { ...w },
      moving: w.moving ?? 1,
      seen: true,
    };
    held.seen = true;
    Object.assign(held.last, w);
    if (!frozen || known === undefined) held.trail.push(w.x, w.y);
    const lag = this.lagAfter(held, step, dt, frozen);
    if (lag === 0) {
      this.held.delete(w.id);
      return 0;
    }
    this.held.set(w.id, held);
    this.pose(held, stride, out);
    return lag;
  }

  late(dt: number, stride: number, out: CrowdWalker[], count: number, limit: number): number {
    let n = count;
    for (const [id, held] of this.held) {
      if (held.seen) continue;
      // Son heure est passée (monté, rentré), mais on le voit encore en chemin: il va au bout.
      const lag = this.lagAfter(held, 0, dt);
      if (lag <= 0 || n >= limit) {
        this.held.delete(id);
        continue;
      }
      const walker = (out[n] = Object.assign(out[n] ?? {}, held.last));
      this.pose(held, stride, walker);
      n++;
    }
    return n;
  }

  /** Le retard de cette image (écrit dans `held`), quand sa place vraie a avancé de `step` mètres. */
  private lagAfter(held: Held, step: number, dt: number, frozen = false): number {
    const before = held.lag;
    if (before < 0 || (frozen && before === 0)) return this.leadAfter(held, step, dt, frozen);
    const { id, speed } = held.last;
    const blocked = (lag: number): boolean => {
      this.behind(held.trail, lag, held.last);
      const { x, y, fx, fy } = this.spot;
      return this.stopped(id, x, y, fx, fy);
    };
    // Sa place vraie marche: il presse le pas. Elle attend: il la rejoint à son allure.
    const gain = step > 0 ? YIELD.catchUp : Math.max(YIELD.catchUp, speed);
    let lag = Math.max(0, before - gain * dt);
    if (blocked(lag)) {
      // Où il était à l'image d'avant: au bord ou dans la file, il y reste; dans la voie, il en sort.
      const still = before + step;
      this.behind(held.trail, still, held.last);
      if (inRamePath(this.place, this.rames, this.spot.x, this.spot.y))
        lag = Math.max(0, before - (step > 0 ? 0 : gain * dt));
      else {
        lag = still;
        // Au plus près du bord, sans saut.
        while (lag - YIELD.probe > 0 && !blocked(lag - YIELD.probe)) lag -= YIELD.probe;
        lag = Math.min(still, Math.max(lag, before));
      }
    }
    held.lag = Math.min(lag, YIELD.maxLag);
    // Retenu sur place, il ne marche pas: le pas s'éteint et reprend sans à-coup.
    const goal = step + before - held.lag > 1e-3 ? 1 : 0;
    const change = YIELD.stride * dt;
    held.moving += Math.max(-change, Math.min(change, goal - held.moving));
    return held.lag;
  }

  /**
   * L'avance de cette image (retard négatif): l'heure figée, il marche tant qu'il est sur le passage
   * d'une rame; l'heure repartie, il attend que sa place vraie le rejoigne.
   */
  private leadAfter(held: Held, step: number, dt: number, frozen: boolean): number {
    const before = held.lag;
    let lag = frozen ? before : Math.min(0, before + step);
    if (frozen) {
      this.behind(held.trail, before, held.last);
      if (inRamePath(this.place, this.rames, this.spot.x, this.spot.y))
        lag = Math.max(-YIELD.clear.most, before - YIELD.clear.pace * dt);
    }
    held.lag = lag;
    const goal = step + before - lag > 1e-3 ? 1 : 0;
    const change = YIELD.stride * dt;
    held.moving += Math.max(-change, Math.min(change, goal - held.moving));
    return lag;
  }

  private pose(held: Held, stride: number, out: CrowdWalker): void {
    const { lag, last, trail } = held;
    const oldest = this.behind(trail, lag, last);
    if (oldest > 0) trail.splice(0, oldest * 2);
    const { x, y, fx, fy } = this.spot;
    out.x = x;
    out.y = y;
    // Le pas de côté se prend d'équerre à sa marche d'ici, pas à celle de sa place vraie.
    const right = last.nx * -last.fy + last.ny * last.fx >= 0 ? 1 : -1;
    if (fx * last.fx + fy * last.fy < 0.95) {
      out.low = -YIELD.room;
      out.high = YIELD.room;
    }
    out.fx = fx;
    out.fy = fy;
    out.nx = right * -fy;
    out.ny = right * fx;
    out.yaw = Math.atan2(fx, fy);
    out.moving = held.moving;
    // Il est `lag` mètres plus tôt sur son chemin: ses jambes aussi.
    const cycle = last.cycle - lag / stride;
    out.cycle = cycle - Math.floor(cycle);
  }

  /** Doit-il s'arrêter là: une rame qui passe, ou quelqu'un de son sens déjà arrêté devant lui ? */
  private stopped(id: number, x: number, y: number, fx: number, fy: number): boolean {
    if (inRamePath(this.place, this.rames, x, y)) return true;
    const { ahead, across } = YIELD.queue;
    for (const [other, held] of this.held) {
      if (other === id || held.moving > 0.5) continue;
      const at = this.shownOf(held);
      const dx = at.x - x;
      const dy = at.y - y;
      const along = dx * fx + dy * fy;
      if (along <= 0 || along > ahead || Math.abs(dy * fx - dx * fy) > across) continue;
      if (at.fx * fx + at.fy * fy > 0.5) return true;
    }
    return false;
  }

  private readonly other = { x: 0, y: 0, fx: 0, fy: 1 };

  private shownOf(held: Held): Readonly<{ x: number; y: number; fx: number; fy: number }> {
    const { x, y, fx, fy } = this.spot;
    this.behind(held.trail, held.lag, held.last);
    Object.assign(this.other, this.spot);
    Object.assign(this.spot, { x, y, fx, fy });
    return this.other;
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
    spot.fx = w.fx;
    spot.fy = w.fy;
    for (let i = trail.length / 2 - 1; i > 0; i--) {
      const ax = trail[2 * i - 2] ?? spot.x;
      const ay = trail[2 * i - 1] ?? spot.y;
      const bx = trail[2 * i] ?? ax;
      const by = trail[2 * i + 1] ?? ay;
      const span = Math.hypot(bx - ax, by - ay);
      if (span < 1e-6) continue;
      if (left > 0) {
        spot.fx = (bx - ax) / span;
        spot.fy = (by - ay) / span;
      }
      if (left <= span) {
        spot.x = bx + ((ax - bx) * left) / span;
        spot.y = by + ((ay - by) * left) / span;
        return i - 1;
      }
      left -= span;
      spot.x = ax;
      spot.y = ay;
    }
    spot.x -= spot.fx * left;
    spot.y -= spot.fy * left;
    return 0;
  }
}
