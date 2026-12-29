/**
 * La circulation qui tourne: chaque véhicule a son propre temps, en retard sur l'horloge quand la
 * voie est prise. Le retard grandit tant qu'il attend, puis se résorbe: un peu plus d'allure en
 * route, un arrêt plus court. Rien n'est sauvegardé ni transmis: les deux machines décident aux
 * mêmes pas, des mêmes positions, et se rejoignent seules si l'une a manqué un pas.
 */
import {
  freshMoment,
  freshPose,
  momentAt,
  poseOf,
  type TrafficCar,
  type TrafficMoment,
  type TrafficPlan,
} from './horaire';
import type { TrafficPose } from './trace';

export interface TrafficPoint {
  readonly x: number;
  readonly y: number;
}

/** Un joueur ou un habitant. */
export interface TrafficPerson extends TrafficPoint {
  readonly player: boolean;
}

/** Ce que voit la circulation à une décision. */
export interface TrafficInput {
  /** L'horloge du jeu, en secondes réelles depuis le premier jour. */
  readonly now: number;
  /** Temps réel passé depuis la décision d'avant (s). */
  readonly dt: number;
  /** Joueurs et habitants: on ne sait pas où ils vont, on s'arrête devant eux. */
  readonly people: readonly TrafficPerson[];
  /** Les passants de la foule dans `ahead` secondes: on le sait, leur marche se calcule. */
  readonly walkers: (ahead: number) => readonly TrafficPoint[];
}

/** Un tronçon du tour que les passants traversent (m; `to` peut dépasser la longueur du tour). */
export interface TrafficCrossing {
  readonly from: number;
  readonly to: number;
}

/** Pourquoi un véhicule n'avance pas (essais, Atelier). */
export type TrafficHold = 'person' | 'crossing' | 'car' | null;

/** Distance libre (m) entre deux gabarits orientés; négative s'ils se touchent. */
export function clearance(
  p: Readonly<TrafficPose>,
  a: { readonly length: number; readonly width: number },
  q: Readonly<TrafficPose>,
  b: { readonly length: number; readonly width: number },
): number {
  const cos = Math.abs(p.ux * q.ux + p.uy * q.uy);
  const sin = Math.abs(p.ux * q.uy - p.uy * q.ux);
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  return Math.max(
    Math.abs(dx * p.ux + dy * p.uy) - (a.length + b.length * cos + b.width * sin) / 2,
    Math.abs(dx * p.uy - dy * p.ux) - (a.width + b.length * sin + b.width * cos) / 2,
    Math.abs(dx * q.ux + dy * q.uy) - (b.length + a.length * cos + a.width * sin) / 2,
    Math.abs(dx * q.uy - dy * q.ux) - (b.width + a.length * sin + a.width * cos) / 2,
  );
}

/** Une personne est-elle dans le gabarit, élargi de `side` devant et sur les côtés ? */
export function touches(
  pose: Readonly<TrafficPose>,
  size: { readonly length: number; readonly width: number },
  point: TrafficPoint,
  side: number,
): boolean {
  const dx = point.x - pose.x;
  const dy = point.y - pose.y;
  const along = dx * pose.ux + dy * pose.uy;
  const across = Math.abs(dx * pose.uy - dy * pose.ux);
  return (
    along > -size.length / 2 && along < size.length / 2 + side && across < size.width / 2 + side
  );
}

/** Devant le milieu du véhicule ? S'arrêter pour qui passe derrière le mettrait en travers de lui. */
function inFront(pose: Readonly<TrafficPose>, point: TrafficPoint): boolean {
  return (point.x - pose.x) * pose.ux + (point.y - pose.y) * pose.uy > 0;
}

/** Où les cheminements `footpaths` (points serrés) coupent le tour d'un véhicule. */
export function crossingsOf(
  car: TrafficCar,
  footpaths: readonly TrafficPoint[],
  settings: TrafficPlan['settings'],
): TrafficCrossing[] {
  const { path } = car.tour;
  const n = Math.max(1, Math.floor(path.length / 0.5));
  const cell = path.length / n;
  const pose = freshPose();
  const moment = freshMoment();
  const hit = Array.from({ length: n }, (_, i) => {
    moment.s = (i + 0.5) * cell;
    moment.aside = 0;
    moment.slope = 0;
    poseOf(car, moment, pose);
    const slice = { length: cell, width: car.tour.car.width };
    return footpaths.some((p) => touches(pose, slice, p, settings.crossing.side));
  });
  const first = hit.indexOf(false);
  if (first < 0) throw new Error(`${car.id}: des passants tout le long du tour`);
  const spans: TrafficCrossing[] = [];
  const join = Math.ceil(settings.crossing.join / cell);
  let from = -1;
  let last = -1;
  // On part d'un endroit libre et l'on fait le tour: un passage à cheval sur l'origine reste entier.
  for (let k = first; k <= first + n; k++) {
    if (k < first + n && hit[k % n] === true) {
      if (from < 0) from = k;
      last = k;
    } else if (from >= 0 && (k - last > join || k === first + n)) {
      const base = Math.floor(from / n) * path.length;
      spans.push({ from: from * cell - base, to: (last + 1) * cell - base });
      from = -1;
    }
  }
  return spans;
}

/** Deux instants à moins de tant (s) sont le même. */
const SAME = 1e-6;

/** Les véhicules d'un lieu, décision après décision. */
export class Traffic {
  /** Le temps de chaque véhicule (s), et où il est. Lus par le rendu et les obstacles. */
  readonly times: Float64Array;
  readonly poses: readonly TrafficPose[];
  readonly moments: readonly TrafficMoment[];
  readonly holds: TrafficHold[];
  /** Depuis combien de temps chacun attend une personne (s). */
  private readonly waits: Float64Array;
  private readonly crossings: readonly (readonly TrafficCrossing[])[];
  private now = Number.NaN;
  private readonly nextMoment = freshMoment();
  private readonly nextPose = freshPose();

  constructor(
    readonly plan: TrafficPlan,
    footpaths: readonly TrafficPoint[] = [],
  ) {
    const byTour = new Map<unknown, TrafficCrossing[]>();
    this.times = new Float64Array(plan.cars.length);
    this.poses = plan.cars.map(freshPose);
    this.moments = plan.cars.map(freshMoment);
    this.holds = plan.cars.map(() => null);
    this.waits = new Float64Array(plan.cars.length);
    this.crossings = plan.cars.map((car) => {
      const known = byTour.get(car.tour);
      if (known !== undefined) return known;
      const spans = crossingsOf(car, footpaths, plan.settings);
      byTour.set(car.tour, spans);
      return spans;
    });
  }

  step(input: TrafficInput): void {
    const { plan } = this;
    if (!(Math.abs(input.now - this.now) <= plan.settings.jump)) {
      this.now = input.now;
      this.replace(input);
      return;
    }
    this.now = input.now;
    plan.cars.forEach((car, i) => {
      this.advance(car, i, input);
    });
  }

  /** Retard de chaque véhicule sur l'horloge (s). */
  late(i: number): number {
    return this.now - (this.times[i] ?? 0);
  }

  /**
   * Chacun à sa place prévue, ou en arrière si quelqu'un s'y trouve. Quelqu'un planté sur la route
   * qu'il vient de faire l'a sans doute retenu: qui arrive en cours de partie le voit donc arrêté.
   */
  private replace(input: TrafficInput): void {
    const { cars, cycle } = this.plan;
    cars.forEach((car, i) => {
      // Reculé de plus d'un intervalle, il passerait derrière le suivant de son tour: en dernier lieu.
      const interval = cycle / car.tour.def.rests.length - car.tour.car.length / car.tour.car.speed;
      const search = (from: number, to: number): number | null => {
        for (let back = from; back < to; back += 0.5)
          if (this.free(car, i, input.now - back, input, i)) return back;
        return null;
      };
      const held = this.heldSince(car, input);
      const back = search(held, interval) ?? search(0, interval) ?? search(interval, cycle) ?? 0;
      this.set(car, i, input.now - back);
      this.holds[i] = null;
    });
  }

  /** Depuis combien de temps (s) serait-il retenu par la personne la plus loin derrière lui ? */
  private heldSince(car: TrafficCar, input: TrafficInput): number {
    const { settings } = this.plan;
    let held = 0;
    if (input.people.length === 0) return held;
    for (let back = 0; back <= settings.guess; back += 0.5) {
      momentAt(this.plan, car, input.now - back, this.nextMoment);
      if (!this.nextMoment.moving) break;
      poseOf(car, this.nextMoment, this.nextPose);
      if (input.people.some((p) => touches(this.nextPose, car.tour.car, p, settings.person.side)))
        held = back + settings.person.ahead / car.tour.car.speed;
    }
    return held;
  }

  /** Peut-il être là sans toucher ni personne, ni passage, ni les véhicules déjà placés ? */
  private free(
    car: TrafficCar,
    self: number,
    t: number,
    input: TrafficInput,
    placed: number,
  ): boolean {
    const { settings } = this.plan;
    momentAt(this.plan, car, t, this.nextMoment);
    poseOf(car, this.nextMoment, this.nextPose);
    if (this.nextMoment.left === Number.POSITIVE_INFINITY) return true;
    const size = car.tour.car;
    if (input.people.some((p) => touches(this.nextPose, size, p, settings.person.side)))
      return false;
    if (this.onCrossing(car, self, this.nextMoment.s)) return false;
    return !this.hitsCar(car, self, this.nextPose, settings.clear, placed);
  }

  /** Son gabarit mord-il sur un passage de piétons (recul compris) ? */
  private onCrossing(car: TrafficCar, i: number, s: number): boolean {
    const length = car.tour.car.length + 2 * this.plan.settings.crossing.back;
    return (this.crossings[i] ?? []).some(
      (span) => this.ahead(car, s - length / 2, span.to) < span.to - span.from + length,
    );
  }

  /** Mètres de `from` à `to` dans le sens de la marche. */
  private ahead(car: TrafficCar, from: number, to: number): number {
    const { length } = car.tour.path;
    return (((to - from) % length) + length) % length;
  }

  private set(car: TrafficCar, i: number, t: number): void {
    const moment = this.moments[i];
    const pose = this.poses[i];
    if (moment === undefined || pose === undefined) return;
    this.times[i] = t;
    momentAt(this.plan, car, t, moment);
    poseOf(car, moment, pose);
  }

  private advance(car: TrafficCar, i: number, input: TrafficInput): void {
    const { settings, cycle } = this.plan;
    const moment = this.moments[i];
    if (moment === undefined) return;
    const t = this.times[i] ?? 0;
    const late = input.now - t;
    this.holds[i] = null;
    if (!moment.moving) {
      if (late <= SAME) return;
      // À l'arrêt: il attend son heure; en retard, il écourte. Hors service, il attend le tour suivant.
      if (moment.left === Number.POSITIVE_INFINITY) {
        momentAt(this.plan, car, input.now, this.nextMoment);
        if (this.nextMoment.left === Number.POSITIVE_INFINITY) this.set(car, i, input.now);
        else this.leaveRest(car, i, input);
        return;
      }
      const rushed = moment.since >= settings.shortestStop;
      const next = t + Math.min(late, rushed ? Math.max(moment.left, input.dt) : input.dt);
      momentAt(this.plan, car, next, this.nextMoment);
      if (!this.nextMoment.moving) {
        this.set(car, i, next);
        return;
      }
      this.go(car, i, next, input);
      return;
    }
    // Un tour entier de retard: il est de nouveau à l'heure, là où il est.
    if (late >= cycle) {
      momentAt(this.plan, car, t + cycle, this.nextMoment);
      if (this.nextMoment.moving && Math.abs(this.nextMoment.aside - moment.aside) < 0.05) {
        this.set(car, i, t + cycle);
        return;
      }
    }
    // Il ne s'arrête jamais en pleine rue parce que l'heure s'est figée: il va jusqu'à son arrêt.
    // Sur un passage, il garde l'allure qui lui a fait juger la trouée assez longue.
    const pace = this.onCrossing(car, i, moment.s) ? 1 : settings.catchUp;
    const next = Math.max(t + input.dt, Math.min(input.now, t + input.dt * pace));
    // À l'heure, il s'y cale exactement: les arrondis ne s'accumulent pas.
    this.go(car, i, Math.abs(next - input.now) < SAME ? input.now : next, input);
  }

  /** Son service a commencé: il part de sa place au passage prévu, quitte à être en retard. */
  private leaveRest(car: TrafficCar, i: number, input: TrafficInput): void {
    const { cycle } = this.plan;
    const u = (((input.now + car.phase - car.restAt) % cycle) + cycle) % cycle;
    const start = Math.max(this.times[i] ?? 0, input.now - u);
    this.go(car, i, start + input.dt, input);
  }

  /** Avance jusqu'à son temps `next` si la voie est libre. */
  private go(car: TrafficCar, i: number, next: number, input: TrafficInput): void {
    const hold = this.blocked(car, i, next, input);
    this.holds[i] = hold;
    this.waits[i] = hold === 'person' ? (this.waits[i] ?? 0) + input.dt : 0;
    if (hold === null) this.set(car, i, next);
  }

  private blocked(car: TrafficCar, i: number, next: number, input: TrafficInput): TrafficHold {
    const { settings } = this.plan;
    const size = car.tour.car;
    const probe = this.nextMoment;
    const pose = this.nextPose;
    if (this.wouldPass(car, i)) return 'car';
    const look = Math.max(settings.person.ahead, settings.car.ahead) / size.speed;
    for (let q = 0; q <= look + 1e-9; q += 0.2) {
      momentAt(this.plan, car, next + q, probe);
      poseOf(car, probe, pose);
      const reach = q * size.speed;
      if (reach <= settings.person.ahead)
        for (const p of input.people)
          if (touches(pose, size, p, settings.person.side)) return 'person';
      // Un joueur a pu le retenir au milieu d'un passage: il regarde encore qui traverse.
      if (reach <= settings.crossing.look)
        for (const p of input.walkers(q))
          if (touches(pose, size, p, 0.1) && inFront(pose, p)) return 'crossing';
      if (reach <= settings.car.ahead && this.hitsCar(car, i, pose, settings.car.side))
        return 'car';
    }
    return this.crossingTaken(car, i, next, input);
  }

  /**
   * Dépasserait-il un véhicule de son tour rangé à un arrêt ? L'ordre changé, l'un des deux ne
   * retrouverait jamais son heure: il attend derrière. `after`: la route à faire avant d'en juger.
   */
  private wouldPass(car: TrafficCar, i: number, after = 0): boolean {
    const s = this.moments[i]?.s ?? 0;
    const room = car.tour.car.length + this.plan.settings.car.ahead + after;
    return this.plan.cars.some((other, k) => {
      const at = this.moments[k];
      if (k === i || at === undefined || other.tour !== car.tour) return false;
      if (at.left === Number.POSITIVE_INFINITY) return false;
      const gap = this.ahead(car, s, at.s);
      return gap > 0 && gap < room;
    });
  }

  /**
   * Au bord d'un passage, il ne s'engage que s'il peut le franchir d'un trait: personne en travers,
   * ni sur sa route jusqu'à la sortie, ni assez près pour s'y mettre pendant qu'il passe.
   */
  private crossingTaken(
    car: TrafficCar,
    i: number,
    next: number,
    input: TrafficInput,
  ): TrafficHold {
    const { settings } = this.plan;
    const size = car.tour.car;
    // Une marge derrière aussi: personne ne frôle l'arrière.
    const wide = { length: size.length + settings.crossing.back, width: size.width };
    const probe = this.nextMoment;
    const pose = this.nextPose;
    const nose = (this.moments[i]?.s ?? 0) + size.length / 2 + settings.crossing.back;
    momentAt(this.plan, car, next, probe);
    const advance = this.ahead(car, this.moments[i]?.s ?? 0, probe.s);
    for (const span of this.crossings[i] ?? []) {
      const gap = this.ahead(car, nose, span.from);
      if (gap >= advance) continue;
      const clear = gap + settings.crossing.back + size.length + (span.to - span.from);
      // Il faut aussi la place de finir de l'autre côté, derrière celui qui y serait arrêté.
      if (this.wouldPass(car, i, clear)) return 'car';
      for (let q = 0; q * size.speed <= clear; q += 0.4) {
        momentAt(this.plan, car, next + q, probe);
        poseOf(car, probe, pose);
        for (const p of input.walkers(q))
          if (touches(pose, wide, p, settings.crossing.side)) return 'crossing';
        for (const p of input.people) {
          // Un joueur peut changer d'avis: on lui laisse de la place, mais pas toute la journée.
          const near = p.player && (this.waits[i] ?? 0) < settings.crossing.patience;
          const side = near ? settings.crossing.player : settings.crossing.standing;
          if (touches(pose, wide, p, side)) return 'person';
        }
        if (this.hitsCar(car, i, pose, settings.car.side)) return 'car';
      }
    }
    return null;
  }

  /** Touche-t-il, à `margin` près, un autre véhicule (les `count` premiers seulement) ? */
  private hitsCar(
    car: TrafficCar,
    self: number,
    pose: Readonly<TrafficPose>,
    margin: number,
    count = this.plan.cars.length,
  ): boolean {
    const reach = car.tour.car.length + 8;
    for (let k = 0; k < count; k++) {
      const other = this.plan.cars[k];
      const at = this.poses[k];
      if (k === self || other === undefined || at === undefined) continue;
      if (Math.abs(at.x - pose.x) > reach || Math.abs(at.y - pose.y) > reach) continue;
      // Deux files qui se rejoignent et s'attendent l'une l'autre: on passe au plus juste.
      const stuck = this.holds[k] === 'car' && other.tour !== car.tour;
      const least = stuck ? Math.min(margin, this.plan.settings.car.squeeze) : margin;
      if (clearance(pose, car.tour.car, at, other.tour.car) < least) return true;
    }
    return false;
  }
}
