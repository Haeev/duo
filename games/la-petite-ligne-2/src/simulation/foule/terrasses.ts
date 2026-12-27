/**
 * Terrasses de café (ADR 0026): les clients assis dehors, une fonction pure de l'heure, de la
 * graine et de la carte, comme les passants (`index.ts`): même table occupée par les mêmes gens
 * chez l'hôte et l'invité, rien à transmettre ni à sauvegarder.
 *
 * Une terrasse se reconnaît à ses meubles: une table et des chaises tournées vers elle, dehors, à
 * portée de la façade d'un immeuble à boutiques, et que la foule peut rejoindre à pied. Une chaise
 * seule, un étal sans chaise ou la table d'une cour n'en sont pas. Aucune liste à écrire.
 *
 * Chaque table reçoit des tablées l'une après l'autre. Une tablée vient par un couloir de
 * `foule.json`, depuis un bout qui a sa raison (une porte, un bord), quitte son trottoir devant la
 * terrasse, s'assoit, reste, se lève et repart. Personne n'apparaît ni ne disparaît à table.
 */
import type { CrowdKey } from '../../donnees/schemas/foule';
import type { MapDef } from '../../donnees/schemas/lieu';
import { type CrowdBox, crowdGround, type CrowdGround, GROUND, groundAt } from './carte';
import {
  type CrowdPlan,
  type CrowdRect,
  type CrowdWalker,
  combine,
  densityAt,
  freshWalker,
  mixHash,
  smooth,
  textHash,
  unit,
  weyl,
} from './index';
import { TERRACE, type TerraceSettings } from './reglages';
import { buildLane, spotOf } from './trottoirs';
import { MINUTES_PER_DAY } from '../noyau/constantes';

/** Ce qu'une terrasse lit de la fiche d'un meuble (`commun/meubles/<id>.json`). */
export interface TerraceProp {
  readonly size: { readonly w: number; readonly h: number };
  readonly bricks: readonly { readonly brick: string }[];
  readonly placement?: { readonly family: string } | undefined;
}

/** Un trajet à pied: du bout d'un couloir au bord de la chaise (à l'envers pour repartir). */
export interface TerraceRoute {
  readonly corridor: number;
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  readonly cum: Float64Array;
  readonly length: number;
  /** Longueur du trajet qui longe un couloir (m); au-delà, la traversée vers la chaise. */
  readonly lane: number;
}

/** Un côté libre de la chaise par où se lever, et les trajets qui en repartent. */
export interface TerraceExit {
  readonly x: number;
  readonly y: number;
  readonly departures: readonly TerraceRoute[];
}

export interface TerraceSeat {
  /** La chaise (identifiant de l'objet de la carte): on y lit si un joueur l'a prise. */
  readonly object: string;
  readonly x: number;
  readonly y: number;
  /** Cap de qui est assis (sens de `Object3D.rotation.y`), tourné vers la table. */
  readonly yaw: number;
  /** Où l'on se tient avant de s'asseoir, à côté de la chaise. */
  readonly standX: number;
  readonly standY: number;
  readonly arrivals: readonly TerraceRoute[];
  readonly departures: readonly TerraceRoute[];
  /** Tous les côtés libres; le premier est celui de `standX`, `standY`. */
  readonly exits: readonly TerraceExit[];
}

export interface TerraceTable {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly salt: number;
  readonly seats: readonly TerraceSeat[];
  /** Trajet le plus long de ses chaises (minutes de jeu, au pas le plus lent). */
  readonly reach: number;
}

export interface TerracePlan {
  readonly tables: readonly TerraceTable[];
  readonly seatCount: number;
  /** Décalage des relèves, propre à la partie (0 à 1). */
  readonly offset: number;
  readonly secondsPerMinute: number;
  readonly settings: TerraceSettings;
  /** Heures du lieu (`terraces` de `foule.json`), sinon celles des réglages. */
  readonly hours: TerraceHours;
}

/** Heures d'une terrasse: ouverture, fermeture (minutes du jour), affluence. */
export interface TerraceHours {
  readonly opens: number;
  readonly closes: number;
  readonly keys: readonly CrowdKey[];
}

/** Un client délogé: quand, d'où, et par où il s'en va. */
interface Leaver {
  readonly since: number;
  /** En chemin vers une chaise déjà prise, il fait demi-tour sur son trajet d'arrivée. */
  readonly back: boolean;
  /** Il n'y avait déjà plus personne quand on est arrivé: rien à montrer. */
  readonly gone: boolean;
  readonly x: number;
  readonly y: number;
  readonly yaw: number;
  readonly sitting: number;
  readonly along: number;
  readonly exit: TerraceExit | null;
}

/**
 * Les chaises prises par un joueur ou un habitant. La simulation ne lit pas la foule (ADR 0026):
 * rien ne refuse une chaise occupée. Le client la cède: il s'écarte du côté opposé à qui vient
 * s'asseoir, à la même cadence que lui, puis repart par le trottoir. L'appelant écrit `taken` à
 * chaque image, dans l'ordre des chaises du plan, depuis l'état partagé (la place tenue sur le
 * meuble): l'hôte et l'invité voient partir le même client.
 */
export class SeatYields {
  /** 1 si la chaise est prise; d'où vient celui qui la prend. */
  readonly taken: Uint8Array;
  readonly fromX: Float64Array;
  readonly fromY: Float64Array;
  readonly leavers = new Map<number, Leaver>();

  constructor(seats: number) {
    this.taken = new Uint8Array(seats);
    this.fromX = new Float64Array(seats);
    this.fromY = new Float64Array(seats);
  }

  /** Oublie les clients d'un autre moment (nuit sautée, vieille visite). */
  prune(time: number, minutes: number): void {
    for (const [id, leaver] of this.leavers)
      if (Math.abs(time - leaver.since) > minutes) this.leavers.delete(id);
  }
}

/** Avant d'un meuble selon son quart de tour: 0 au sud, 1 à l'est, 2 au nord, 3 à l'ouest. */
const FRONT = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

/** Une table et ses chaises, avant tout calcul de trajet. */
export interface TerraceSpot {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly chairs: readonly {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly fx: number;
    readonly fy: number;
  }[];
}

/** Distance (m) d'un point à l'immeuble à boutiques le plus proche. */
function shopGap(map: MapDef, x: number, y: number): number {
  let best = Infinity;
  for (const { rect, form } of Object.values(map.buildings ?? {})) {
    // Un immeuble à étages (`levels`) sans rez-de-chaussée déclaré est à commerces.
    if (form === undefined || !('levels' in form)) continue;
    if ((form.ground ?? 'commerces') !== 'commerces') continue;
    const dx = Math.max(rect.x - x, 0, x - rect.x - rect.w);
    const dy = Math.max(rect.y - y, 0, y - rect.y - rect.h);
    best = Math.min(best, Math.hypot(dx, dy));
  }
  return best;
}

/** Les tables de terrasse d'une carte, lues de ses meubles. */
export function terraceSpots(
  map: MapDef,
  props: Readonly<Record<string, TerraceProp>>,
  settings: TerraceSettings = TERRACE,
): TerraceSpot[] {
  const chairs = map.objects.filter((o) => {
    const prop = props[o.type];
    return (
      o.when === undefined &&
      prop?.placement?.family === 'siege' &&
      prop.bricks.some((brick) => brick.brick === 'sit')
    );
  });
  const taken = new Set<string>();
  const out: TerraceSpot[] = [];
  for (const table of map.objects) {
    const prop = props[table.type];
    if (table.when !== undefined || prop?.placement?.family !== 'table') continue;
    // Dehors seulement: les pièces d'un lieu sont rangées à côté, sur la même carte.
    const o = map.outdoor;
    if (o !== undefined && (table.x > o.x + o.w || table.y > o.y + o.h)) continue;
    if (shopGap(map, table.x, table.y) > settings.shopReach) continue;
    const turned = table.rotation % 2 === 1;
    const hw = (turned ? prop.size.h : prop.size.w) / 2;
    const hh = (turned ? prop.size.w : prop.size.h) / 2;
    const own = chairs.flatMap((chair) => {
      const [fx, fy] = FRONT[chair.rotation % 4] ?? FRONT[0];
      // Un pas devant la chaise, on est sur la table: elle lui fait face.
      const px = chair.x + fx * settings.chairReach;
      const py = chair.y + fy * settings.chairReach;
      if (Math.abs(px - table.x) > hw + 1e-6 || Math.abs(py - table.y) > hh + 1e-6) return [];
      if (taken.has(chair.id)) return [];
      taken.add(chair.id);
      return [{ id: chair.id, x: chair.x, y: chair.y, fx, fy }];
    });
    if (own.length > 0) out.push({ id: table.id, x: table.x, y: table.y, chairs: own });
  }
  return out;
}

/** Un corps tient-il là, hors des murs, des meubles et (sauf `road`) de la chaussée ? */
function clear(ground: CrowdGround, x: number, y: number, road: boolean, body: number): boolean {
  const bad = GROUND.wall | GROUND.solid | GROUND.ballast | (road ? 0 : GROUND.road);
  for (const [ox, oy] of [
    [0, 0],
    [body, 0],
    [-body, 0],
    [0, body],
    [0, -body],
  ] as const)
    if ((groundAt(ground, x + ox, y + oy) & bad) !== 0) return false;
  return true;
}

function clearLine(
  ground: CrowdGround,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  road: boolean,
  body: number,
): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.2));
  for (let i = 0; i <= n; i++)
    if (!clear(ground, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, road, body))
      return false;
  return true;
}

function routeOf(
  corridor: number,
  points: readonly (readonly [number, number])[],
  lane: number,
): TerraceRoute {
  const n = points.length;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const cum = new Float64Array(n);
  points.forEach(([x, y], i) => {
    xs[i] = x;
    ys[i] = y;
    if (i > 0) cum[i] = (cum[i - 1] ?? 0) + Math.hypot(x - (xs[i - 1] ?? 0), y - (ys[i - 1] ?? 0));
  });
  return { corridor, xs, ys, cum, length: cum[n - 1] ?? 0, lane };
}

/**
 * Les trajets d'une chaise par les couloirs de la foule: pour chaque bout sans arrêt (on n'attend
 * pas un tram pour aller au café), le tracé d'un passant jusqu'au point d'où la chaise se rejoint
 * en ligne libre. `leaving`: le trajet du retour, rangé lui aussi du bout du couloir à la chaise,
 * mais tracé sur la file de qui marche dans l'autre sens.
 */
function routesTo(
  plan: CrowdPlan,
  ground: CrowdGround,
  x: number,
  y: number,
  pick: number,
  leaving: boolean,
  settings: TerraceSettings,
): TerraceRoute[] {
  const walk = plan.settings.walk;
  const found: { route: TerraceRoute; aside: number }[] = [];
  const u = 0.2 + 0.6 * unit(mixHash(pick));
  for (const corridor of plan.corridors) {
    const lanes = corridor.lanes;
    if (lanes === null) continue;
    const reach = settings.laneReach;
    if (
      x < corridor.minX - reach ||
      x > corridor.maxX + reach ||
      y < corridor.minY - reach ||
      y > corridor.maxY + reach
    )
      continue;
    for (let end = 0; end < 2; end++) {
      if (lanes.stops[end === 0 ? 0 : 1] !== null) continue;
      // Sens de marche sur l'axe: en venant du premier nœud, ou en y retournant.
      const dir = (end === 0) !== leaving ? 0 : 1;
      if ((corridor.flows & (dir + 1)) === 0) continue;
      let best: { route: TerraceRoute; aside: number } | null = null;
      for (const mine of [1, -1]) {
        const count = buildLane(
          lanes,
          corridor.xs,
          corridor.ys,
          mine,
          u,
          dir,
          walk.ramp,
          walk.doorstep,
          spotOf(lanes.ends[0], pick),
          spotOf(lanes.ends[1], pick),
        );
        // Du bout choisi vers l'autre: on s'arrête au meilleur point de la file.
        const at = (i: number): readonly [number, number] => {
          const k = end === 0 ? i : count - 1 - i;
          return [lanes.vx[k] ?? 0, lanes.vy[k] ?? 0];
        };
        let walked = 0;
        for (let i = 1; i < count; i++) {
          const [ax, ay] = at(i - 1);
          const [bx, by] = at(i);
          const piece = Math.hypot(bx - ax, by - ay);
          const steps = Math.max(1, Math.ceil(piece / 0.5));
          for (let k = 0; k < steps; k++) {
            const px = ax + ((bx - ax) * k) / steps;
            const py = ay + ((by - ay) * k) / steps;
            const aside = Math.hypot(px - x, py - y);
            if (aside > reach || (best !== null && aside >= best.aside)) continue;
            const free = (road: boolean): boolean =>
              clearLine(ground, px, py, x, y, road, settings.body);
            // La chaussée ne se traverse que si la terrasse est de l'autre côté.
            const cost = free(false) ? aside : free(true) ? aside + settings.roadCost : Infinity;
            if (best !== null && cost >= best.aside) continue;
            if (cost === Infinity) continue;
            const points = Array.from({ length: i }, (_, n) => at(n));
            points.push([px, py], [x, y]);
            const lane = walked + (piece * k) / steps;
            const route = routeOf(corridor.index, points, lane);
            if (route.length <= settings.longest) best = { route, aside: cost };
          }
          walked += piece;
        }
      }
      if (best !== null) found.push(best);
    }
  }
  found.sort((a, b) => a.aside - b.aside || a.route.length - b.route.length);
  const near = (found[0]?.aside ?? 0) + settings.detour;
  return found.filter((f) => f.aside <= near).map((f) => f.route);
}

/**
 * Prépare les terrasses d'un lieu pour sa foule (`prepareCrowd`): tables, chaises, trajets. Une
 * chaise que nul couloir ne rejoint reste vide; une table sans chaise joignable n'est pas une
 * terrasse. Rien ne s'alloue ensuite.
 */
export function prepareTerraces(
  plan: CrowdPlan,
  map: MapDef,
  solids: readonly CrowdBox[],
  props: Readonly<Record<string, TerraceProp>>,
  settings: TerraceSettings = TERRACE,
  hours: Partial<TerraceHours> = {},
): TerracePlan {
  const tables: TerraceTable[] = [];
  let seatCount = 0;
  const spots = map.terrain === undefined ? [] : terraceSpots(map, props, settings);
  const ground = spots.length === 0 ? null : crowdGround(map, solids);
  for (const spot of ground === null ? [] : spots) {
    if (ground === null) break;
    const salt = combine(combine(plan.seed, textHash(plan.place)), textHash(spot.id));
    const seats: TerraceSeat[] = [];
    let longest = 0;
    spot.chairs.forEach((chair, i) => {
      const { x, y, fx, fy } = chair;
      const s = settings.stand;
      const pick = combine(salt, i + 1) >>> 8;
      // À côté de la chaise, à défaut derrière: les places où un corps tient.
      let arrivals: readonly TerraceRoute[] = [];
      const exits: TerraceExit[] = [];
      for (const [px, py] of [
        [x - fy * s, y + fx * s],
        [x + fy * s, y - fx * s],
        [x - fx * s, y - fy * s],
      ] as const) {
        if (!clear(ground, px, py, true, settings.body)) continue;
        const departures = routesTo(plan, ground, px, py, pick + 7, true, settings);
        if (departures.length === 0) continue;
        if (exits.length === 0) {
          arrivals = routesTo(plan, ground, px, py, pick, false, settings);
          if (arrivals.length === 0) continue;
        }
        exits.push({ x: px, y: py, departures });
        for (const route of [...arrivals, ...departures]) longest = Math.max(longest, route.length);
      }
      const stand = exits[0];
      if (stand === undefined) return;
      seats.push({
        object: chair.id,
        x: x - fx * settings.back,
        y: y - fy * settings.back,
        yaw: Math.atan2(fx, fy),
        standX: stand.x,
        standY: stand.y,
        arrivals,
        departures: stand.departures,
        exits,
      });
    });
    if (seats.length === 0) continue;
    seatCount += seats.length;
    const reach = longest / (settings.speed.min * plan.secondsPerMinute);
    tables.push({ id: spot.id, x: spot.x, y: spot.y, salt, seats, reach });
  }
  const offset = unit(combine(plan.seed, textHash(plan.place)));
  return {
    tables,
    seatCount,
    offset,
    secondsPerMinute: plan.secondsPerMinute,
    settings,
    hours: {
      opens: hours.opens ?? settings.opens,
      closes: hours.closes ?? settings.closes,
      keys: hours.keys ?? settings.keys,
    },
  };
}

/** Place et cap à `along` m sur un trajet, écrits dans `out`; `back`: parcouru à l'envers. */
function follow(route: TerraceRoute, along: number, back: boolean, out: CrowdWalker): void {
  const { xs, ys, cum } = route;
  const last = cum.length - 1;
  const at = Math.min(route.length, Math.max(0, back ? route.length - along : along));
  let k = 0;
  while (k < last - 1 && (cum[k + 1] ?? 0) <= at) k++;
  const span = Math.max(1e-6, (cum[k + 1] ?? 0) - (cum[k] ?? 0));
  const tx = ((xs[k + 1] ?? 0) - (xs[k] ?? 0)) / span;
  const ty = ((ys[k + 1] ?? 0) - (ys[k] ?? 0)) / span;
  const into = at - (cum[k] ?? 0);
  out.x = (xs[k] ?? 0) + tx * into;
  out.y = (ys[k] ?? 0) + ty * into;
  // Le regard tourne de part et d'autre d'un sommet, comme celui des passants.
  let fx = tx;
  let fy = ty;
  const turn = (other: number, gap: number): void => {
    const length = Math.max(1e-6, (cum[other + 1] ?? 0) - (cum[other] ?? 0));
    const window = Math.min(0.9, span / 2, length / 2);
    if (gap >= window) return;
    const mix = 0.5 * (1 - smooth(gap / window));
    fx += (((xs[other + 1] ?? 0) - (xs[other] ?? 0)) / length - tx) * mix;
    fy += (((ys[other + 1] ?? 0) - (ys[other] ?? 0)) / length - ty) * mix;
  };
  if (k > 0) turn(k - 1, into);
  if (k < last - 1) turn(k + 1, span - into);
  const norm = (Math.hypot(fx, fy) || 1) * (back ? -1 : 1);
  out.fx = fx / norm;
  out.fy = fy / norm;
  out.nx = -out.fy;
  out.ny = out.fx;
  out.yaw = Math.atan2(out.fx, out.fy);
}

function inRect(w: Readonly<CrowdWalker>, r: CrowdRect): boolean {
  return w.x >= r.minX && w.x <= r.maxX && w.y >= r.minY && w.y <= r.maxY;
}

/** Écart d'angle le plus court (radians). */
function angleGap(from: number, to: number): number {
  const d = (to - from) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
}

/** Le côté de la chaise le plus loin de qui vient s'y asseoir. */
function farExit(seat: TerraceSeat, fromX: number, fromY: number): TerraceExit | null {
  let best: TerraceExit | null = null;
  let gap = -Infinity;
  for (const exit of seat.exits) {
    const d = Math.hypot(exit.x - fromX, exit.y - fromY);
    if (d > gap + 1e-6) {
      gap = d;
      best = exit;
    }
  }
  return best;
}

/**
 * Pose d'un client délogé, écrite dans `w`; faux quand il est parti. Il s'écarte comme un
 * personnage se pose (même demi-vie, `yieldHalfLife`), du côté opposé: les deux corps ne se
 * rencontrent pas; puis il s'éloigne à pied.
 */
function leaverPose(
  leaver: Leaver,
  come: TerraceRoute,
  pick: number,
  v: number,
  time: number,
  plan: TerracePlan,
  w: CrowdWalker,
): boolean {
  if (leaver.gone || time < leaver.since) return false;
  const s = plan.settings;
  const since = time - leaver.since;
  const turning = smooth(since / s.settle);
  if (leaver.back) {
    const walked = leaver.along - since * v;
    if (walked <= 0) return false;
    follow(come, come.length - walked, true, w);
    w.yaw = leaver.yaw + angleGap(leaver.yaw, w.yaw) * turning;
    w.moving = 1;
    w.sitting = 0;
    w.along = walked;
    w.length = come.length;
    w.corridor = come.corridor;
    return true;
  }
  const exit = leaver.exit;
  const go = exit?.departures[pick % exit.departures.length];
  if (exit === null || go === undefined) return false;
  const hop = s.yieldSeconds / plan.secondsPerMinute;
  const walked = Math.max(0, (since - hop) * v);
  if (walked >= go.length) return false;
  follow(go, walked, true, w);
  w.yaw = leaver.yaw + angleGap(leaver.yaw, w.yaw) * turning;
  w.sitting = 0;
  w.moving = since < hop ? 0 : 0.25 + 0.75 * smooth(walked / s.ease);
  if (since < hop) {
    const left = 2 ** ((-since * plan.secondsPerMinute) / s.yieldHalfLife);
    w.x = exit.x + (leaver.x - exit.x) * left;
    w.y = exit.y + (leaver.y - exit.y) * left;
    w.sitting = leaver.sitting * left;
  }
  w.along = walked;
  w.length = go.length;
  w.corridor = go.corridor;
  return true;
}

/**
 * Les clients des terrasses à `time` (minutes depuis le début de la partie) dans `rect`, écrits
 * dans `out` à partir de `first` (à la suite des passants); rend le nouveau compte. `sitting` dit
 * où en est chacun: 0 debout ou en marche, 1 assis.
 */
export function terraceGuests(
  plan: TerracePlan,
  time: number,
  rect: CrowdRect,
  out: CrowdWalker[],
  first = 0,
  limit = Infinity,
  yields: SeatYields | null = null,
): number {
  const s = plan.settings;
  const { opens, closes, keys } = plan.hours;
  let count = first;
  let seatBase = 0;
  let rank = 0;
  for (const table of plan.tables) {
    const base = seatBase;
    seatBase += table.seats.length;
    // Suite du nombre d'or d'une table à la suivante: deux voisines ne changent pas de clients en
    // même temps, la terrasse ne se vide jamais d'un coup aux heures de presse.
    const phase = weyl(rank++, plan.offset);
    const from = Math.floor((time - table.reach - s.stay.max - s.slack) / s.cycle - phase);
    const to = Math.ceil((time + table.reach + s.slack) / s.cycle - phase);
    for (let n = from; n <= to; n++) {
      const own = combine(table.salt, n);
      const start = (n + phase) * s.cycle + unit(own) * s.jitter;
      const minute = ((start % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
      // Les derniers venus restent moins: tout le monde est levé à la fermeture.
      const stay = Math.min(
        s.stay.min + unit(mixHash(own + 1)) * (s.stay.max - s.stay.min),
        closes - s.slack - minute,
      );
      const density = densityAt(keys, minute);
      if (minute < opens || stay < s.stay.least) continue;
      if (unit(mixHash(own + 2)) >= density) continue;
      // Une à toutes les places: les heures de presse remplissent les tables.
      const places = table.seats.length;
      const crowded = 0.55 + 0.45 * density;
      const party = Math.max(
        1,
        Math.min(places, Math.round((0.35 + 0.65 * unit(mixHash(own + 3))) * places * crowded)),
      );
      const turn = mixHash(own + 4) % places;
      for (let i = 0; i < party; i++) {
        // Un pas impair fait asseoir les suivants en face plutôt qu'à côté quand la table le permet.
        const seatIndex = (turn + i * (places === 4 ? 3 : 1)) % places;
        const seat = table.seats[seatIndex];
        if (seat === undefined) continue;
        const guest = mixHash(own + 16 + i);
        const speed = s.speed.min + unit(own) * (s.speed.max - s.speed.min);
        const v = speed * plan.secondsPerMinute;
        const sit = start + i * s.follow;
        const rise = start + stay + i * s.follow;
        // Une tablée arrive ensemble et repart ensemble: le même choix pour tous.
        const come = seat.arrivals[mixHash(own + 5) % seat.arrivals.length];
        const go = seat.departures[mixHash(own + 6) % seat.departures.length];
        if (come === undefined || go === undefined) continue;
        // Négatif: jamais l'identifiant d'un passant de couloir.
        const id = -2 - (n * plan.seatCount + base + seatIndex);
        const left = yields?.leavers.get(id);
        if (
          left === undefined &&
          (time < sit - come.length / v || time > rise + s.settle + go.length / v)
        )
          continue;
        if (count >= limit) return count;
        const w = (out[count] ??= freshWalker());
        w.id = id;
        w.dir = 0;
        w.lateral = 0;
        w.speed = speed;
        w.look = mixHash(guest + 5);
        if (left !== undefined) {
          if (!leaverPose(left, come, mixHash(own + 6), v, time, plan, w)) continue;
          w.low = 0;
          w.high = 0;
          const stride = w.along / s.stride + unit(guest);
          w.cycle = stride - Math.floor(stride);
          if (inRect(w, rect)) count++;
          continue;
        }
        let sitting = 0;
        let walked: number;
        let route = come;
        if (time < sit) {
          walked = come.length - (sit - time) * v;
          follow(come, walked, false, w);
          w.moving = 0.25 + 0.75 * smooth((come.length - walked) / s.ease);
        } else if (time > rise + s.settle) {
          route = go;
          walked = (time - rise - s.settle) * v;
          follow(go, walked, true, w);
          w.moving = 0.25 + 0.75 * smooth(walked / s.ease);
        } else {
          // De côté jusqu'à la chaise, puis on s'assoit; l'inverse pour se lever.
          const leaving = time > rise;
          const t = leaving ? 1 - (time - rise) / s.settle : Math.min(1, (time - sit) / s.settle);
          route = leaving ? go : come;
          follow(route, leaving ? 0 : route.length, leaving, w);
          const slide = smooth(t / 0.6);
          w.x = seat.standX + (seat.x - seat.standX) * slide;
          w.y = seat.standY + (seat.y - seat.standY) * slide;
          w.yaw += angleGap(w.yaw, seat.yaw) * smooth(t / 0.5);
          w.fx = Math.sin(w.yaw);
          w.fy = Math.cos(w.yaw);
          w.moving = 0;
          sitting = smooth((t - 0.4) / 0.6);
          walked = route.length;
        }
        const flat = base + seatIndex;
        if (yields !== null && yields.taken[flat] === 1 && time <= rise + s.settle) {
          // Sa chaise est prise: à partir d'ici, son départ ne dépend plus que de cet instant.
          const fromX = yields.fromX[flat] ?? seat.x;
          const fromY = yields.fromY[flat] ?? seat.y;
          yields.leavers.set(id, {
            since: time,
            back: time < sit,
            // Déjà assis dessus quand on arrive dans le lieu: le client est parti depuis longtemps.
            gone: time >= sit && Math.hypot(fromX - seat.x, fromY - seat.y) < s.body,
            x: w.x,
            y: w.y,
            yaw: w.yaw,
            sitting,
            along: walked,
            exit: farExit(seat, fromX, fromY),
          });
          if (time >= sit && Math.hypot(fromX - seat.x, fromY - seat.y) < s.body) continue;
        }
        const onLane = (time < sit ? walked : route.length - walked) < route.lane;
        const side = onLane && sitting === 0 && w.moving === 1 ? s.room : 0;
        w.low = -side;
        w.high = side;
        w.corridor = route.corridor;
        w.along = walked;
        w.length = route.length;
        const stride =
          sitting > 0 ? time / s.gesture + unit(guest) : walked / s.stride + unit(guest);
        w.cycle = stride - Math.floor(stride);
        w.sitting = sitting;
        if (inRect(w, rect)) count++;
      }
    }
  }
  return count;
}
