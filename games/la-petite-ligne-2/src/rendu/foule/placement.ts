/**
 * Où se montre chaque passant de la vue: sa place de l'heure, retenue s'il laisse passer une rame
 * (`CrowdHold`), puis écartée des autres. Les écarts se comptent entre places montrées, jamais entre
 * places de l'heure: deux passants retenus au même bord ne se mêlent pas. Sans Three.js.
 */
import type { CrowdWalker } from '../../simulation/foule';
import { crowdSpacing, sidestep, SidestepMemory, type CrowdObstacle } from './evitement';
import { CROWD_LOOK, type CrowdLook } from './reglages';

/** Retient des passants (au bord d'une voie). Une image: `begin`, un `show` par passant, `late`. */
export interface CrowdHold {
  /**
   * Écrit dans `out` (déjà une copie de `walker`) où montrer ce passant, et rend son retard (m).
   * `stride`: longueur d'un cycle de marche (m).
   */
  show(walker: CrowdWalker, dt: number, stride: number, out: CrowdWalker): number;
  /** Ajoute à `out`, dès `count`, ceux dont l'heure est finie avant qu'ils soient arrivés. */
  late(dt: number, stride: number, out: CrowdWalker[], count: number, limit: number): number;
}

export class CrowdPlacer {
  /** Les passants montrés à cette image (les `count` premiers), réutilisés d'une image à l'autre. */
  readonly shown: CrowdWalker[] = [];
  private readonly held: number[] = [];
  private readonly order: Int32Array;
  /** Écart montré à l'image d'avant, le long de x et de y: au coin d'une rue, il tourne sans sauter. */
  private readonly memoryX: SidestepMemory;
  private readonly memoryY: SidestepMemory;
  private readonly sideX: Float64Array;
  private readonly sideY: Float64Array;

  constructor(
    private readonly capacity: number,
    private readonly look: CrowdLook['avoid'] = CROWD_LOOK.avoid,
  ) {
    this.order = new Int32Array(capacity).map((_, i) => i);
    this.memoryX = new SidestepMemory(capacity);
    this.memoryY = new SidestepMemory(capacity);
    this.sideX = new Float64Array(capacity);
    this.sideY = new Float64Array(capacity);
  }

  private readonly aim = { x: 0, y: 0 };

  /**
   * Arrêtés ensemble au bord d'une voie, ils se font de la place peu à peu: chacun s'écarte des autres,
   * joueurs compris, depuis l'endroit où il se montre déjà, et y reste. Écrit dans `aim` l'écart voulu; faux pour qui
   * n'attend pas là.
   */
  private settle(
    i: number,
    n: number,
    obstacles: readonly CrowdObstacle[],
    people: number,
  ): boolean {
    const { aim, shown, held } = this;
    const { room, most } = this.look.crowd.still;
    const w = shown[i];
    if (w === undefined || (held[i] ?? 0) <= 0 || (w.moving ?? 1) > 0.5) return false;
    const mineX = this.memoryX.previous(w.id);
    const mineY = this.memoryY.previous(w.id);
    aim.x = mineX;
    aim.y = mineY;
    for (let k = 0; k < n + people; k++) {
      const o = k < n ? shown[k] : obstacles[k - n];
      if (k === i || o === undefined) continue;
      const walker = k < n ? shown[k] : undefined;
      const [ox, oy] =
        walker === undefined
          ? [0, 0]
          : [this.memoryX.previous(walker.id), this.memoryY.previous(walker.id)];
      const dx = w.x + mineX - o.x - ox;
      const dy = w.y + mineY - o.y - oy;
      const d = Math.hypot(dx, dy);
      if (d >= room) continue;
      const share = room - d;
      aim.x +=
        d < 1e-6 ? (walker === undefined || w.id < walker.id ? share : -share) : (dx / d) * share;
      aim.y += d < 1e-6 ? 0 : (dy / d) * share;
    }
    // Jamais plus avant que le bord: devant lui, c'est la voie.
    const forward = Math.max(0, aim.x * w.fx + aim.y * w.fy);
    aim.x -= forward * w.fx;
    aim.y -= forward * w.fy;
    const size = Math.hypot(aim.x, aim.y);
    if (size > most) {
      aim.x *= most / size;
      aim.y *= most / size;
    }
    return true;
  }

  /**
   * Place les `count` passants de `walkers` aux indices `order`, écartés des `people` premières
   * personnes d'`obstacles`; rend le nombre de passants montrés.
   */
  place(
    walkers: readonly CrowdWalker[],
    order: Int32Array,
    count: number,
    obstacles: readonly CrowdObstacle[],
    people: number,
    stride: number,
    dt: number,
    hold: CrowdHold | null,
  ): number {
    const { shown, held, look } = this;
    let n = 0;
    for (let i = 0; i < count && n < this.capacity; i++) {
      const w = walkers[order[i] ?? -1];
      if (w === undefined) continue;
      const out = (shown[n] = Object.assign(shown[n] ?? {}, w));
      held[n] = hold === null ? 0 : hold.show(w, dt, stride, out);
      n++;
    }
    if (hold !== null) {
      const all = hold.late(dt, stride, shown, n, this.capacity);
      for (; n < all; n++) held[n] = 1;
    }
    for (let i = 0; i < n; i++) {
      const w = shown[i];
      if (w === undefined) continue;
      if (!this.settle(i, n, obstacles, people)) {
        // Qui attend à sa place (arrêt, vitrine) ne bouge pas: les autres s'écartent de lui.
        const spacing = (w.moving ?? 1) > 0 ? crowdSpacing(w, shown, this.order, n, i, look) : 0;
        const target = sidestep(w, obstacles, people, look, spacing);
        this.aim.x = w.nx * target;
        this.aim.y = w.ny * target;
      }
      const fromX = this.memoryX.previous(w.id);
      const fromY = this.memoryY.previous(w.id);
      const gapX = this.aim.x - fromX;
      const gapY = this.aim.y - fromY;
      const gap = Math.hypot(gapX, gapY);
      const part = gap < 1e-9 ? 0 : Math.min(1, (look.sideSpeed * dt) / gap);
      this.sideX[i] = fromX + gapX * part;
      this.sideY[i] = fromY + gapY * part;
      this.memoryX.keep(w.id, this.sideX[i] ?? 0);
      this.memoryY.keep(w.id, this.sideY[i] ?? 0);
    }
    // Les pas de côté s'appliquent ensemble, une fois tous mesurés sur les mêmes places.
    for (let i = 0; i < n; i++) {
      const w = shown[i];
      if (w === undefined) continue;
      w.x += this.sideX[i] ?? 0;
      w.y += this.sideY[i] ?? 0;
    }
    this.memoryX.swap();
    this.memoryY.swap();
    return n;
  }
}
