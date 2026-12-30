/**
 * Le robot de l'histoire (outil D1 de l'Atelier): les gestes d'un vrai joueur, et rien d'autre.
 * Il marche par les commandes tenues (direction, course), passe les portes en poussant dessus,
 * vise comme la touche d'action vise, appuie, lit, choisit, achète, vend, mange, se lave, dort.
 * Aucune écriture dans l'état du monde, sauf par `cheat*`: chaque triche est datée, comptée et
 * rattachée au blocage qui l'a rendue nécessaire.
 *
 * Deux libertés, les seules: il connaît la carte (il planifie son chemin sur la grille des
 * obstacles, comme un joueur qui regarde l'écran) et il lit les données des dialogues pour
 * choisir la réplique qui mène où l'étape le demande (un joueur l'essaierait).
 */
import { countAccepted } from '../../src/simulation/regles/belle-qualite';
import type { Content, PlaceContent } from '../../src/donnees/charger';
import type { PlayerIndex } from '../../src/donnees/schemas/communs';
import type { DialogueDef, DialogueNode } from '../../src/donnees/schemas/dialogue';
import type { Effect } from '../../src/donnees/schemas/regles';
import type { Stack } from '../../src/etat/joueur';
import type { PlaceState } from '../../src/etat/lieu';
import type { WorldState } from '../../src/etat/monde';
import { postureOf } from '../../src/simulation/briques/postures';
import type { Aim } from '../../src/simulation/briques/types';
import { aimOf } from '../../src/simulation/briques/visee';
import { talkView, type TalkView } from '../../src/simulation/dialogues/conversation';
import { DIALOGUES } from '../../src/simulation/dialogues/reglages';
import { doorChain, sillsOf } from '../../src/simulation/lieux/index';
import { calendarOf } from '../../src/simulation/monde/calendrier';
import { SIM_DT, SIM_HZ } from '../../src/simulation/noyau/constantes';
import { idleInput, type Intent, type StepInput } from '../../src/simulation/noyau/entrees';
import type { GameEvent } from '../../src/simulation/noyau/evenements';
import { bodyCollides, isBlockedCell, type Blockers } from '../../src/simulation/noyau/grille';
import { currentBlockers, footprintOf } from '../../src/simulation/noyau/obstacles';
import { step, type AuthoredIntent, type Sim } from '../../src/simulation/noyau/pas';
import { HOOKS } from '../../src/simulation/quetes/crochets';
import { findQuest, passStep } from '../../src/simulation/quetes/moteur';
import { remember } from '../../src/simulation/regles/memoire';
import { sceneView } from '../../src/simulation/scenes/lecture';
import { giveItem } from '../../src/simulation/sac/actions';
import type { SlotRef } from '../../src/simulation/sac/cases';

export type P = PlayerIndex;
export const BOTH: readonly P[] = [0, 1];

export function other(player: P): P {
  return player === 0 ? 1 : 0;
}

/** Commande d'un pas: ce que le joueur tient (direction, course, touche d'action). */
export type Held = Partial<Pick<StepInput, 'moveX' | 'moveY' | 'run' | 'act'>>;

export interface Cheat {
  /** Jour et heure de jeu. */
  readonly at: string;
  /** Étape en cours (`suite.étape`). */
  readonly step: string;
  readonly kind: 'objet' | 'argent' | 'fait' | 'heure' | 'place' | 'besoin' | 'etape';
  readonly detail: string;
  /** Identifiant du blocage qui l'a rendue nécessaire. */
  readonly blocker: string;
}

export interface Blocker {
  /** `suite.étape` ou un nom de routine (`quotidien.manger`). */
  readonly id: string;
  readonly at: string;
  /** Ce que le robot a constaté, mot pour mot. */
  readonly symptom: string;
  /** Derniers refus du jeu avant l'abandon (raison et cible). */
  readonly refusals: readonly string[];
}

export interface PassedStep {
  readonly quest: string;
  readonly step: string;
  readonly day: number;
  readonly minutes: number;
  readonly at: string;
  /** Triches utilisées depuis l'étape précédente. */
  readonly cheats: number;
}

export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** Résultat d'un geste: `null` s'il a réussi, sinon ce qui l'a empêché (phrase pour le rapport). */
export type Failure = string | null;

const HEAP_INIT = 1024;

/** Tas binaire d'indices de cases, par coût croissant (A*). */
class Heap {
  private items = new Int32Array(HEAP_INIT);
  private keys = new Float32Array(HEAP_INIT);
  size = 0;

  push(item: number, key: number): void {
    if (this.size === this.items.length) {
      const items = new Int32Array(this.size * 2);
      items.set(this.items);
      this.items = items;
      const keys = new Float32Array(this.size * 2);
      keys.set(this.keys);
      this.keys = keys;
    }
    let i = this.size++;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((this.keys[parent] ?? 0) <= key) break;
      this.items[i] = this.items[parent] ?? 0;
      this.keys[i] = this.keys[parent] ?? 0;
      i = parent;
    }
    this.items[i] = item;
    this.keys[i] = key;
  }

  pop(): number {
    const top = this.items[0] ?? -1;
    const last = --this.size;
    const item = this.items[last] ?? 0;
    const key = this.keys[last] ?? 0;
    let i = 0;
    for (;;) {
      let child = i * 2 + 1;
      if (child >= last) break;
      if (child + 1 < last && (this.keys[child + 1] ?? 0) < (this.keys[child] ?? 0)) child++;
      if ((this.keys[child] ?? 0) >= key) break;
      this.items[i] = this.items[child] ?? 0;
      this.keys[i] = this.keys[child] ?? 0;
      i = child;
    }
    this.items[i] = item;
    this.keys[i] = key;
    return top;
  }
}

const DIRS: readonly (readonly [number, number, number])[] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
];

/**
 * Chemin à pied sur la grille des obstacles, de la case de (fx, fy) à une case dont le centre est
 * à `radius` au plus de (tx, ty): huit directions, sans couper les coins, les cases `avoid`
 * (portes au sol) jamais traversées. Rend les centres des cases, départ exclu; `null`: aucun chemin.
 */
export function findPath(
  b: Blockers,
  avoid: ReadonlySet<number>,
  fx: number,
  fy: number,
  tx: number,
  ty: number,
  radius: number,
): Spot[] | null {
  const w = b.width;
  const free = (cx: number, cy: number): boolean =>
    !isBlockedCell(b, cx, cy) && !avoid.has(cy * w + cx);
  let sx = Math.floor(fx);
  let sy = Math.floor(fy);
  if (isBlockedCell(b, sx, sy)) {
    // Départ dans un obstacle (levé d'un banc, poussé par un habitant): la case libre voisine.
    let best = Number.POSITIVE_INFINITY;
    let found: [number, number] | null = null;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const cx = Math.floor(fx) + dx;
        const cy = Math.floor(fy) + dy;
        if (!free(cx, cy)) continue;
        const d = Math.hypot(cx + 0.5 - fx, cy + 0.5 - fy);
        if (d < best) {
          best = d;
          found = [cx, cy];
        }
      }
    if (found === null) return null;
    [sx, sy] = found;
  }
  const r2 = radius * radius;
  const isGoal = (cx: number, cy: number): boolean =>
    (cx + 0.5 - tx) ** 2 + (cy + 0.5 - ty) ** 2 <= r2;
  const start = sy * w + sx;
  if (isGoal(sx, sy)) return [];
  const cost = new Map<number, number>([[start, 0]]);
  const from = new Map<number, number>();
  const closed = new Set<number>();
  const heap = new Heap();
  const h = (cx: number, cy: number): number => {
    const dx = Math.abs(cx + 0.5 - tx);
    const dy = Math.abs(cy + 0.5 - ty);
    return Math.max(0, Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy) - radius);
  };
  heap.push(start, h(sx, sy));
  while (heap.size > 0) {
    const at = heap.pop();
    if (closed.has(at)) continue;
    closed.add(at);
    const cx = at % w;
    const cy = (at - cx) / w;
    if (isGoal(cx, cy)) {
      const out: Spot[] = [];
      for (let i = at; i !== start; i = from.get(i) ?? start)
        out.push({ x: (i % w) + 0.5, y: Math.floor(i / w) + 0.5 });
      return out.reverse();
    }
    const g = cost.get(at) ?? 0;
    for (const [dx, dy, d] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!free(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (!free(cx + dx, cy) || !free(cx, cy + dy))) continue;
      const next = ny * w + nx;
      if (closed.has(next)) continue;
      const ng = g + d;
      if (ng >= (cost.get(next) ?? Number.POSITIVE_INFINITY)) continue;
      cost.set(next, ng);
      from.set(next, at);
      heap.push(next, ng + h(nx, ny));
    }
  }
  return null;
}

/** Le corps passe-t-il en ligne droite de (x0, y0) à (x1, y1) ? */
function clearLine(
  b: Blockers,
  avoid: ReadonlySet<number>,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  radius: number,
): boolean {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const n = Math.max(1, Math.ceil(length / 0.2));
  for (let i = 1; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = y0 + ((y1 - y0) * i) / n;
    if (bodyCollides(b, x, y, radius + 0.08)) return false;
    if (avoid.has(Math.floor(y) * b.width + Math.floor(x))) return false;
  }
  return true;
}

type Leg =
  | { readonly kind: 'walk'; readonly x: number; readonly y: number; readonly radius: number }
  | { readonly kind: 'door'; readonly door: string };

/** Le trajet d'un joueur vers un point: portes à passer, marche entre les portes. */
class Route {
  status: 'moving' | 'arrived' | 'failed' = 'moving';
  reason = '';
  private legs: Leg[] = [];
  private path: Spot[] | null = null;
  private at = 0;
  private doorSteps = 0;
  private lastX = 0;
  private lastY = 0;
  private still = 0;
  private replans = 0;

  constructor(
    private readonly robot: Robot,
    readonly player: P,
    private readonly goal: Spot,
    private readonly radius: number,
  ) {
    this.plan();
  }

  private fail(reason: string): Held {
    this.status = 'failed';
    this.reason = reason;
    return {};
  }

  private plan(): void {
    const { robot, player, goal } = this;
    const body = robot.world.players[player].body;
    const chain = doorChain(robot.place, body.x, body.y, goal.x, goal.y);
    this.legs = [];
    this.path = null;
    if (chain === null) {
      this.fail(
        `aucune suite de portes ne mène à (${goal.x.toFixed(1)}; ${goal.y.toFixed(1)}) depuis (${body.x.toFixed(1)}; ${body.y.toFixed(1)})`,
      );
      return;
    }
    for (const hop of chain) {
      this.legs.push({ kind: 'walk', x: hop.fromX, y: hop.fromY, radius: 0.1 });
      this.legs.push({ kind: 'door', door: hop.door });
    }
    this.legs.push({ kind: 'walk', x: goal.x, y: goal.y, radius: this.radius });
  }

  /**
   * L'appui du pas qui vient: `true` quand il pousse une porte depuis une seconde sans passer (son
   * partenaire est dans l'embrasure) et que la bulle la propose (« Sortir »). Un joueur appuie.
   */
  presses(): boolean {
    const leg = this.legs[0];
    if (this.status !== 'moving' || leg?.kind !== 'door') return false;
    if (this.doorSteps === 0 || this.doorSteps % SIM_HZ !== 0) return false;
    const aim = this.robot.aim(this.player);
    const door = this.robot.place.map.doors?.[leg.door];
    return aim !== null && aim.refusal === null && aim.id === door?.object;
  }

  /** La commande du pas qui vient. */
  next(): Held {
    if (this.status !== 'moving') return {};
    const { robot, player } = this;
    const leg = this.legs[0];
    if (leg === undefined) {
      this.status = 'arrived';
      return {};
    }
    const body = robot.world.players[player].body;
    const b = robot.blockers;
    const movement = robot.content.settings.movement;
    if (leg.kind === 'door') {
      const sill = sillsOf(robot.place)[leg.door];
      if (sill === undefined) return this.fail(`porte ${leg.door} sans seuil`);
      this.doorSteps += 1;
      if (this.doorSteps > 4 * SIM_HZ) {
        const refusal = robot.lastRefusal(player);
        return this.fail(
          `porte « ${leg.door} » infranchissable en poussant dessus${refusal === null ? '' : ` (${refusal})`}`,
        );
      }
      const dx = sill.x - body.x;
      const dy = sill.y - body.y;
      // Dans l'axe du seuil, puis droit dessus (porte dans un mur: contre sa normale).
      const side = dx * sill.ny - dy * sill.nx;
      const mx = -sill.nx + sill.ny * side * 2;
      const my = -sill.ny - sill.nx * side * 2;
      const length = Math.hypot(mx, my);
      if (sill.kind === 'floor') {
        const d = Math.hypot(dx, dy);
        return d < 1e-3 ? {} : { moveX: dx / d, moveY: dy / d };
      }
      return { moveX: mx / length, moveY: my / length };
    }
    // Marche: le chemin se calcule au premier pas de l'étape.
    if (this.path === null) {
      const avoid = robot.floorDoorCells();
      // Le but est dans un obstacle (habitant derrière son comptoir, point de quête sur un
      // meuble): la case libre atteignable la plus proche, jusqu'à quelques mètres.
      let path: Spot[] | null = null;
      for (const radius of [Math.max(leg.radius, 0.71), 1.5, 2.5]) {
        path = findPath(b, avoid, body.x, body.y, leg.x, leg.y, radius);
        if (path !== null || this.legs.length > 1) break;
      }
      if (path === null)
        return this.fail(
          `aucun chemin à pied de (${body.x.toFixed(1)}; ${body.y.toFixed(1)}) à (${leg.x.toFixed(1)}; ${leg.y.toFixed(1)})`,
        );
      // Le dernier pas vise le point lui-même s'il est libre, sinon le centre de la case.
      if (!bodyCollides(b, leg.x, leg.y, movement.radius)) path.push({ x: leg.x, y: leg.y });
      this.path = path;
      this.at = 0;
      this.still = 0;
      this.lastX = body.x;
      this.lastY = body.y;
    }
    const path = this.path;
    const last = path[path.length - 1];
    const done =
      last === undefined
        ? true
        : Math.hypot(body.x - leg.x, body.y - leg.y) <= Math.max(leg.radius, 0.12) ||
          (this.at >= path.length - 1 && Math.hypot(body.x - last.x, body.y - last.y) <= 0.12);
    if (done) {
      this.legs.shift();
      this.path = null;
      this.doorSteps = 0;
      if (this.legs.length === 0) this.status = 'arrived';
      return {};
    }
    // Vise le point le plus lointain du chemin que le corps rejoint en ligne droite.
    const avoid = robot.floorDoorCells();
    for (let k = 0; k < 4 && this.at + 1 < path.length; k++) {
      const ahead = path[this.at + 1];
      if (ahead === undefined) break;
      if (!clearLine(b, avoid, body.x, body.y, ahead.x, ahead.y, movement.radius)) break;
      this.at += 1;
    }
    const target = path[this.at] ?? last;
    if (target === undefined) return {};
    const dx = target.x - body.x;
    const dy = target.y - body.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.08 && this.at < path.length - 1) {
      this.at += 1;
      return this.next();
    }
    // Sur place depuis trop longtemps: on refait le chemin (habitant en travers, lisse baissée).
    const moved = Math.hypot(body.x - this.lastX, body.y - this.lastY);
    if (moved > 0.3) {
      this.lastX = body.x;
      this.lastY = body.y;
      this.still = 0;
    } else this.still += 1;
    if (this.still > 2 * SIM_HZ) {
      this.replans += 1;
      if (this.replans > 12)
        return this.fail(
          `bloqué en chemin en (${body.x.toFixed(1)}; ${body.y.toFixed(1)}) vers (${leg.x.toFixed(1)}; ${leg.y.toFixed(1)})`,
        );
      this.path = null;
      // Un pas de côté tiré de l'état (déterministe), pour se dégager d'un habitant.
      const turn = (this.replans % 2 === 0 ? 1 : -1) * (Math.PI / 2);
      const angle = Math.atan2(dy, dx) + turn;
      return { moveX: Math.cos(angle), moveY: Math.sin(angle) };
    }
    const remaining = Math.hypot(body.x - leg.x, body.y - leg.y);
    const final = this.legs.length === 1 || leg.radius <= 0.2;
    return { moveX: dx / d, moveY: dy / d, run: !(final && remaining < 1.2) };
  }

  /** Après le pas: une porte passée fait avancer le trajet, une porte refusée l'arrête. */
  observe(events: readonly GameEvent[]): void {
    if (this.status !== 'moving') return;
    const leg = this.legs[0];
    for (const event of events) {
      if (event.type === 'door_passed' && event.player === this.player) {
        if (leg?.kind === 'door' && event.door === leg.door) {
          this.legs.shift();
          this.doorSteps = 0;
          this.path = null;
        } else {
          // Porte prise sans le vouloir (le chemin longeait un seuil): on repart d'où l'on est.
          this.replans += 1;
          if (this.replans > 12) {
            this.fail(`porte « ${event.door} » prise sans le vouloir, en boucle`);
            return;
          }
          this.plan();
        }
      } else if (
        event.type === 'refused' &&
        event.player === this.player &&
        leg?.kind === 'door' &&
        (event.reason === 'door-locked' || event.reason === 'shop-closed')
      ) {
        this.fail(`porte « ${leg.door} » refusée (${event.reason})`);
        return;
      }
    }
  }
}

/** Ce qu'il faut atteindre dans un dialogue: un nœud, ou un effet (don, fait retenu). */
export type TalkGoal =
  { readonly node: string } | { readonly effect: (effect: Effect) => boolean } | null;

export interface TalkResult {
  /** `null`: la conversation s'est ouverte. */
  readonly failure: Failure;
  readonly dialogue: string | null;
  /** Pages vues: `dialogue#nœud`. */
  readonly seen: readonly string[];
  /** Options prises, dans l'ordre. */
  readonly chosen: readonly string[];
  /** La boutique s'est ouverte au lieu d'une conversation (comptoir tenu sans réplique d'histoire). */
  readonly shop: string | null;
}

function effectsOf(node: DialogueNode): readonly Effect[] {
  return node.kind === 'effects' ? node.effects : [];
}

/** Depuis `start`, atteint-on le but ? (parcours du graphe du dialogue, tous embranchements) */
function leadsTo(dialogue: DialogueDef, start: string | null, goal: TalkGoal): boolean {
  if (goal === null) return false;
  const seen = new Set<string>();
  const queue: (string | null)[] = [start];
  for (const id of queue) {
    if (id === null || seen.has(id)) continue;
    seen.add(id);
    const node = dialogue.nodes[id];
    if (node === undefined) continue;
    if ('node' in goal && goal.node === id) return true;
    if ('effect' in goal && effectsOf(node).some(goal.effect)) return true;
    switch (node.kind) {
      case 'line':
        queue.push(node.next);
        break;
      case 'effects':
        queue.push(node.next, node.otherwise ?? null);
        break;
      case 'branch':
        queue.push(...node.cases.map((c) => c.next), node.otherwise);
        break;
      case 'choice':
        for (const option of node.options) {
          if ('effect' in goal && option.effects.some(goal.effect)) return true;
          queue.push(option.next);
        }
        break;
    }
  }
  return false;
}

const COSTLY: ReadonlySet<Effect['type']> = new Set<Effect['type']>(['take_money', 'take_item']);

export class Robot {
  readonly cheats: Cheat[] = [];
  readonly blocked: Blocker[] = [];
  readonly passed: PassedStep[] = [];
  /** Journal lisible de la partie (une ligne par fait marquant). */
  readonly log: string[] = [];
  /** Étape en cours, pour dater les triches et les blocages. */
  context = 'depart';
  /** Pas simulés. */
  steps = 0;
  private refusals: { tick: number; player: P; reason: string; target: string | null }[] = [];
  private cheatsAtLastStep = 0;
  private floorDoors: { place: string; cells: ReadonlySet<number> } | null = null;
  /** Appelé à chaque étape de quête franchie (relevés, instantanés). */
  onStepPassed: ((step: PassedStep) => void) | null = null;
  /** Appelé au lever de chaque jour. */
  onDay: ((day: number) => void) | null = null;
  /** Venu pour acheter: à la page « boutique » d'une conversation, le robot ouvre l'étal. */
  wantShop = false;
  /** Dernière boutique ouverte (joueur, commerce, pas). */
  lastShop: { player: P; shop: string; tick: number } | null = null;
  /** Appelé quand une réplique ouvre un écran (`opens`): le joueur y fait ce qu'il faut. */
  onScreen: ((player: P, screen: string) => void) | null = null;

  constructor(readonly sim: Sim) {}

  get world(): WorldState {
    return this.sim.world;
  }

  get content(): Content {
    return this.sim.content;
  }

  get place(): PlaceContent {
    const place = this.sim.content.places[this.sim.world.common.place];
    if (place === undefined) throw new Error(`lieu ${this.sim.world.common.place} absent`);
    return place;
  }

  get state(): PlaceState {
    const state = this.sim.world.places[this.sim.world.common.place];
    if (state === undefined) throw new Error(`état du lieu ${this.sim.world.common.place} absent`);
    return state;
  }

  get blockers(): Blockers {
    const b = currentBlockers(this.sim.content, this.sim.world);
    if (b === null) throw new Error('obstacles absents');
    return b;
  }

  /** « J3 14 h 05 ». */
  clock(): string {
    const minutes = Math.floor(this.world.minutes);
    const h = Math.floor(minutes / 60) % 24;
    const m = minutes % 60;
    return `J${String(this.world.common.day)} ${String(h)} h ${String(m).padStart(2, '0')}`;
  }

  season(): string {
    return calendarOf(this.content, this.world.common.day).season;
  }

  note(text: string): void {
    this.log.push(`[${this.clock()}] ${text}`);
  }

  // ------------------------------------------------------------------ le temps

  /** Cases des portes au sol du lieu courant: on ne les traverse qu'exprès. */
  floorDoorCells(): ReadonlySet<number> {
    const place = this.world.common.place;
    if (this.floorDoors?.place === place) return this.floorDoors.cells;
    const cells = new Set<number>();
    const sills = sillsOf(this.place);
    for (const id in sills) {
      const sill = sills[id];
      if (sill?.kind !== 'floor') continue;
      cells.add(Math.floor(sill.y) * this.place.map.width + Math.floor(sill.x));
    }
    this.floorDoors = { place, cells };
    return cells;
  }

  /**
   * Un pas de jeu. `held`: ce que chaque joueur tient; `intents`: ses appuis. Le robot lit les
   * répliques de scène qui s'adressent à lui (un appui chacun) et accuse le chargement d'un lieu,
   * comme le fait la machine d'un joueur.
   */
  step(
    held: readonly [Held, Held] = [{}, {}],
    intents: readonly AuthoredIntent[] = [],
  ): GameEvent[] {
    const { sim } = this;
    const all: AuthoredIntent[] = [...intents];
    const scene = sim.world.common.story?.scene ?? null;
    if (scene !== null && (sim.world.tick - scene.since) * SIM_DT >= 0.4) {
      for (const player of BOTH) {
        const view = sceneView(sim.world, sim.content, player);
        if (view?.beat.kind === 'say' && view.beat.mine && !view.beat.read)
          all.push({ player, intent: { type: 'scene_next' } });
      }
    }
    if (sim.world.common.phase === 'travel' && sim.world.tick % SIM_HZ === 0)
      for (const player of BOTH)
        all.push({ player, intent: { type: 'place_loaded', place: sim.world.common.place } });
    const tick = sim.world.tick;
    step(
      sim,
      [
        { ...idleInput(tick), ...held[0] },
        { ...idleInput(tick), ...held[1] },
      ],
      all,
    );
    this.steps += 1;
    const events = [...sim.events];
    for (const event of events) {
      if (event.type === 'refused') {
        this.refusals.push({
          tick: sim.world.tick,
          player: event.player,
          reason: event.reason,
          target: event.target,
        });
        if (this.refusals.length > 40) this.refusals.shift();
      } else if (event.type === 'shop_opened') {
        this.lastShop = { player: event.player, shop: event.shop, tick: sim.world.tick };
      } else if (event.type === 'quest_step_done') {
        const passed: PassedStep = {
          quest: event.quest,
          step: event.step,
          day: sim.world.common.day,
          minutes: Math.floor(sim.world.minutes),
          at: this.clock(),
          cheats: this.cheats.length - this.cheatsAtLastStep,
        };
        this.cheatsAtLastStep = this.cheats.length;
        this.passed.push(passed);
        this.note(
          `étape franchie: ${event.quest}.${event.step}${passed.cheats > 0 ? ` (${String(passed.cheats)} triche(s))` : ''}`,
        );
        this.onStepPassed?.(passed);
      } else if (event.type === 'scene_started') this.note(`scène: ${event.scene}`);
      else if (event.type === 'day_started') {
        this.note(`jour ${String(event.day)}${event.slept ? ' (nuit dormie)' : ' (nuit blanche)'}`);
        this.onDay?.(event.day);
      }
    }
    return events;
  }

  /** Avance de `seconds` secondes réelles sans rien tenir. */
  wait(seconds: number): GameEvent[] {
    const events: GameEvent[] = [];
    const steps = Math.max(1, Math.round(seconds * SIM_HZ));
    for (let i = 0; i < steps; i++) events.push(...this.step());
    return events;
  }

  /** Un appui (une intention) de ce joueur, en un pas. */
  send(player: P, intent: Intent): GameEvent[] {
    return this.step([{}, {}], [{ player, intent }]);
  }

  /** Attend que `done` soit vrai, au plus `maxSeconds` secondes réelles; rend s'il l'est. */
  waitUntil(done: () => boolean, maxSeconds: number): boolean {
    const steps = Math.round(maxSeconds * SIM_HZ);
    for (let i = 0; i < steps; i++) {
      if (done()) return true;
      this.step();
    }
    return done();
  }

  /** Secondes réelles jusqu'à cette heure de jeu (minutes depuis minuit), aujourd'hui ou demain. */
  secondsUntil(minute: number): number {
    const ahead = (minute - this.world.minutes + 1440) % 1440;
    return (ahead / 60) * this.content.settings.clock.secondsPerHour;
  }

  /** L'heure de jeu est-elle dans [from, to[ (la fenêtre peut passer minuit) ? */
  inHours(from: number, to: number): boolean {
    const m = this.world.minutes;
    return from <= to ? m >= from && m < to : m >= from || m < to;
  }

  /** Dernier refus du jeu adressé à ce joueur dans les deux dernières secondes, `null` sinon. */
  lastRefusal(player: P): string | null {
    for (let i = this.refusals.length - 1; i >= 0; i--) {
      const r = this.refusals[i];
      if (r === undefined || this.world.tick - r.tick > 2 * SIM_HZ) break;
      if (r.player === player) return `${r.reason}${r.target === null ? '' : ` sur ${r.target}`}`;
    }
    return null;
  }

  recentRefusals(): string[] {
    return this.refusals
      .slice(-6)
      .map((r) => `j${String(r.player)}: ${r.reason}${r.target === null ? '' : ` (${r.target})`}`);
  }

  // ------------------------------------------------------------------ marcher

  /** Debout et libre de marcher ? Sinon une direction relève (assis, couché). */
  standUp(player: P): void {
    for (let i = 0; i < SIM_HZ && postureOf(this.state, player) !== null; i++) {
      const held: [Held, Held] = [{}, {}];
      held[player] = { moveY: 1 };
      this.step(held);
    }
  }

  /**
   * Mène des joueurs à pied, chacun vers son but, en même temps. `radius`: distance au but qui
   * suffit. Rend pour chacun `null` (arrivé) ou la raison de l'échec.
   */
  walk(
    goals: Partial<Record<P, Spot & { radius?: number }>>,
    maxSeconds = 600,
  ): Record<P, Failure> {
    const result: Record<P, Failure> = { 0: null, 1: null };
    const routes: Route[] = [];
    for (const player of BOTH) {
      const goal = goals[player];
      if (goal === undefined) continue;
      const me = this.world.players[player];
      if (me.talk !== null) this.send(player, { type: 'talk_close' });
      this.standUp(player);
      // Un geste en cours finit d'abord (au plus quelques secondes).
      this.waitUntil(() => this.world.players[player].gesture === null, 8);
      routes.push(new Route(this, player, goal, goal.radius ?? 0.15));
    }
    const limit = Math.round(maxSeconds * SIM_HZ);
    for (let i = 0; i < limit && routes.some((r) => r.status === 'moving'); i++) {
      if (this.world.common.phase !== 'day') {
        this.step();
        continue;
      }
      const held: [Held, Held] = [{}, {}];
      for (const route of routes) held[route.player] = route.next();
      const intents = routes
        .filter((route) => route.presses())
        .map(({ player }): AuthoredIntent => ({ player, intent: { type: 'act' } }));
      const events = this.step(held, intents);
      for (const route of routes) route.observe(events);
    }
    for (const route of routes) {
      if (route.status === 'failed') result[route.player] = route.reason;
      else if (route.status === 'moving')
        result[route.player] = `pas arrivé en ${String(maxSeconds)} s`;
    }
    return result;
  }

  walkTo(player: P, goal: Spot, radius = 0.15): Failure {
    return this.walk({ [player]: { ...goal, radius } })[player];
  }

  /** Mène les deux joueurs autour d'un point (chacun d'un côté), à `radius` au plus. */
  walkBoth(goal: Spot, radius = 1.5): Failure {
    const result = this.walk({ 0: { ...goal, radius }, 1: { ...goal, radius } });
    return result[0] ?? result[1];
  }

  point(name: string): Spot {
    const at = this.place.map.points[name];
    if (at === undefined) throw new Error(`point ${name} absent de la carte`);
    return at;
  }

  distance(player: P, to: Spot): number {
    const body = this.world.players[player].body;
    return Math.hypot(body.x - to.x, body.y - to.y);
  }

  // ------------------------------------------------------------------ viser et agir

  aim(player: P): Aim | null {
    return aimOf(this.sim, player);
  }

  /** Où est la cible, et son emprise (habitant: un point). */
  private targetBox(id: string): { x: number; y: number; hw: number; hh: number } | null {
    const villager = this.state.villagers[id];
    if (villager !== undefined) return { x: villager.body.x, y: villager.body.y, hw: 0, hh: 0 };
    const prop =
      this.place.map.objects.find((o) => o.id === id) ?? this.state.placed.find((o) => o.id === id);
    if (prop !== undefined) {
      const def = this.content.props[prop.type];
      const size = def === undefined ? { w: 1, h: 1 } : footprintOf(def, prop.rotation);
      return { x: prop.x, y: prop.y, hw: size.w / 2, hh: size.h / 2 };
    }
    const ground = this.state.ground.find((g) => `sol-${String(g.id)}` === id);
    if (ground !== undefined) return { x: ground.x, y: ground.y, hw: 0, hh: 0 };
    return null;
  }

  /**
   * Places d'où la touche d'action de ce joueur viserait `id`: essayées « de tête » (le corps posé
   * un instant puis remis, rien ne tourne), de la plus proche à la plus lointaine.
   */
  private aimSpots(player: P, id: string, from: Spot): (Spot & { facing: number })[] {
    const box = this.targetBox(id);
    if (box === null) return [];
    const b = this.blockers;
    const radius = this.content.settings.movement.radius;
    const body = this.world.players[player].body;
    const saved = { ...body };
    const out: (Spot & { facing: number; d: number })[] = [];
    for (const gap of [0.55, 0.75, 0.95, 1.1])
      for (let k = 0; k < 24; k++) {
        const a = (k * Math.PI) / 12;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const reach = Math.min(
          Math.abs(cos) < 1e-6 ? Number.POSITIVE_INFINITY : box.hw / Math.abs(cos),
          Math.abs(sin) < 1e-6 ? Number.POSITIVE_INFINITY : box.hh / Math.abs(sin),
        );
        const edge = Number.isFinite(reach) ? reach : 0;
        const x = box.x + cos * (edge + gap);
        const y = box.y + sin * (edge + gap);
        if (bodyCollides(b, x, y, radius)) continue;
        const facing = Math.atan2(box.y - y, box.x - x);
        body.x = x;
        body.y = y;
        body.facing = facing;
        if (aimOf(this.sim, player)?.id === id)
          out.push({ x, y, facing, d: Math.hypot(x - from.x, y - from.y) });
      }
    Object.assign(body, saved);
    return out.sort((p, q) => p.d - q.d);
  }

  /** Tourne le joueur vers un point: une direction donnée le temps d'un pas (il avance d'un cm). */
  face(player: P, to: Spot): void {
    const body = this.world.players[player].body;
    const dx = to.x - body.x;
    const dy = to.y - body.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return;
    const held: [Held, Held] = [{}, {}];
    held[player] = { moveX: dx / d, moveY: dy / d };
    this.step(held);
    this.step();
  }

  /**
   * Mène ce joueur à une place d'où sa touche d'action vise `id` (meuble, habitant, objet au sol),
   * par les portes, et le tourne vers la cible. `null`: il la vise.
   */
  reach(player: P, id: string): Failure {
    let failure: Failure = `cible ${id} absente du lieu`;
    for (let round = 0; round < 6; round++) {
      if (this.aim(player)?.id === id) return null;
      const box = this.targetBox(id);
      if (box === null) return `cible ${id} absente du lieu`;
      const body = this.world.players[player].body;
      const chain = doorChain(this.place, body.x, body.y, box.x, box.y);
      const last = chain?.[chain.length - 1];
      const from = last === undefined ? body : { x: last.toX, y: last.toY };
      const spots = this.aimSpots(player, id, from);
      if (spots.length === 0) {
        // Pas encore dans la pièce (ou cible derrière un meuble): on s'approche d'abord.
        const near = this.walkTo(player, box, 2.5);
        if (near !== null) return near;
        if (this.aimSpots(player, id, this.world.players[player].body).length === 0)
          return `aucune place d'où la touche d'action vise ${id} en (${box.x.toFixed(1)}; ${box.y.toFixed(1)})`;
        continue;
      }
      let moved = false;
      for (const spot of spots.slice(0, 5)) {
        const walked = this.walkTo(player, spot, 0.1);
        if (walked !== null) {
          failure = walked;
          continue;
        }
        moved = true;
        // La cible a pu bouger pendant la marche (habitant): on vise où elle est maintenant.
        this.face(player, this.targetBox(id) ?? box);
        if (this.aim(player)?.id === id) return null;
        failure = `à portée de ${id} mais la touche d'action vise ${this.aim(player)?.id ?? 'rien'}`;
        break;
      }
      if (!moved) return failure;
    }
    return failure;
  }

  /** Appuie sur la touche d'action (un appui: l'intention, et la touche tenue ce pas). */
  press(player: P): GameEvent[] {
    const held: [Held, Held] = [{}, {}];
    held[player] = { act: true };
    return this.step(held, [{ player, intent: { type: 'act' } }]);
  }

  /** Attend la fin du geste en cours de ce joueur; rend les événements nés. */
  finishGesture(player: P, maxSeconds = 10): GameEvent[] {
    const events: GameEvent[] = [];
    const limit = Math.round(maxSeconds * SIM_HZ);
    for (let i = 0; i < limit && this.world.players[player].gesture !== null; i++)
      events.push(...this.step());
    return events;
  }

  /**
   * Va à l'objet et appuie: le geste se joue jusqu'au bout. `null`: l'action s'est faite; sinon la
   * raison (inatteignable, ou le refus que dit la bulle).
   */
  use(player: P, id: string): { failure: Failure; events: GameEvent[] } {
    const reached = this.reach(player, id);
    if (reached !== null) return { failure: reached, events: [] };
    const aim = this.aim(player);
    if (aim?.refusal !== null && aim?.refusal !== undefined)
      return { failure: `« ${aim.verb} » refusé sur ${id}: ${aim.refusal}`, events: [] };
    const events = this.press(player);
    events.push(...this.finishGesture(player));
    const refused = events.find((e) => e.type === 'refused' && e.player === player);
    if (refused?.type === 'refused')
      return { failure: `refus sur ${id}: ${refused.reason}`, events };
    return { failure: null, events };
  }

  // ------------------------------------------------------------------ le sac

  slots(player: P): { ref: SlotRef; stack: Stack | null }[] {
    const me = this.world.players[player];
    const out: { ref: SlotRef; stack: Stack | null }[] = [];
    me.toolbar.forEach((stack, index) => out.push({ ref: { area: 'toolbar', index }, stack }));
    me.bag?.slots.forEach((stack, index) => out.push({ ref: { area: 'bag', index }, stack }));
    return out;
  }

  count(player: P, item: string): number {
    // Ce que l'histoire accepte: une belle récolte compte (`regles/belle-qualite.ts`).
    return countAccepted(this.content, this.world.players[player], item);
  }

  countBoth(item: string): number {
    return this.count(0, item) + this.count(1, item);
  }

  freeSlots(player: P): number {
    return this.slots(player).filter((s) => s.stack === null).length;
  }

  /** Met en main l'objet (touche de sa case); s'il est dans le sac, il passe d'abord à la barre. */
  hold(player: P, item: string): Failure {
    const me = this.world.players[player];
    let index = me.toolbar.findIndex((s) => s?.item === item);
    if (index < 0) {
      const inBag = me.bag?.slots.findIndex((s) => s?.item === item) ?? -1;
      if (inBag < 0) return `${item} n'est ni dans la barre ni dans le sac`;
      // Comme à la souris: vers une case libre de la barre, sinon échange avec la dernière case.
      const free = me.toolbar.findIndex((s) => s === null);
      index = free >= 0 ? free : me.toolbar.length - 1;
      this.send(player, {
        type: 'move_stack',
        from: { area: 'bag', index: inBag },
        to: { area: 'toolbar', index },
      });
      if (me.toolbar[index]?.item !== item) return `${item} ne passe pas du sac à la barre`;
    }
    if (me.selected !== index) this.send(player, { type: 'select_slot', slot: index });
    return me.selected === index ? null : `${item} ne vient pas en main`;
  }

  emptyHands(player: P): void {
    if (this.world.players[player].selected !== null)
      this.send(player, { type: 'select_slot', slot: null });
  }

  /** Mange un objet du sac (carnet, case, Entrée): rend faux s'il n'en a pas. */
  eat(player: P, item: string): boolean {
    const slot = this.slots(player).find((s) => s.stack?.item === item);
    if (slot === undefined) return false;
    const events = this.send(player, { type: 'eat', from: slot.ref });
    this.finishGesture(player);
    return events.some((e) => e.type === 'ate' && e.player === player);
  }

  // ------------------------------------------------------------------ parler

  talking(player: P): boolean {
    return this.world.players[player].talk !== null;
  }

  /** Les comptoirs tenus par cet habitant (meubles à brique `shop` de son commerce). */
  countersOf(villager: string): { id: string; shop: string }[] {
    const out: { id: string; shop: string }[] = [];
    const shops = this.place.shops;
    for (const object of [...this.place.map.objects, ...this.state.placed]) {
      const def = this.content.props[object.type];
      for (const brick of def?.bricks ?? [])
        if (brick.brick === 'shop' && shops[brick.shop]?.keeper === villager)
          out.push({ id: object.id, shop: brick.shop });
    }
    return out;
  }

  /**
   * Va parler à un habitant et suit la conversation. En face de lui s'il se laisse viser; sinon
   * par-dessus son comptoir (la touche d'action lui parle s'il a une réplique d'histoire, sinon
   * la boutique s'ouvre et le robot prend « Parler »). `goal`: le nœud ou l'effet à atteindre,
   * qui décide des choix; sans but, la première option qui ne coûte rien.
   */
  talk(player: P, villager: string, goal: TalkGoal = null, viaShopTalk = true): TalkResult {
    const none = (failure: Failure, shop: string | null = null): TalkResult => ({
      failure,
      dialogue: null,
      seen: [],
      chosen: [],
      shop,
    });
    if (this.state.villagers[villager] === undefined)
      return none(`${villager} n'est pas dans le lieu`);
    if (this.world.players[player].talk !== null) this.send(player, { type: 'talk_close' });
    let direct = this.reach(player, villager);
    let shop: string | null = null;
    if (direct !== null) {
      // Arrêté en chemin, mais peut-être déjà à portée de voix (une foule de fête): on se tourne
      // vers lui et on tente, comme un joueur.
      this.face(player, this.state.villagers[villager].body);
      const aim = this.aim(player);
      if (aim?.id === villager && aim.refusal === null) {
        this.press(player);
        if (this.talking(player)) direct = null;
      }
    }
    if (direct !== null) {
      for (const counter of this.countersOf(villager)) {
        const reached = this.reach(player, counter.id);
        if (reached !== null) continue;
        const aim = this.aim(player);
        if (aim?.refusal !== null && aim?.refusal !== undefined) {
          direct = `comptoir ${counter.id}: ${aim.refusal}`;
          continue;
        }
        const events = this.press(player);
        if (this.talking(player)) {
          direct = null;
          break;
        }
        if (events.some((e) => e.type === 'shop_opened' && e.player === player)) {
          shop = counter.shop;
          if (!viaShopTalk) return none(null, shop);
          // L'écran de boutique: bouton « Parler ».
          const said = this.send(player, { type: 'shop_talk', shop: counter.shop });
          if (this.talking(player)) {
            direct = null;
            break;
          }
          const refused = said.find((e) => e.type === 'refused' && e.player === player);
          direct = `« Parler » de la boutique refusé (${refused?.type === 'refused' ? refused.reason : 'sans raison dite'})`;
        }
      }
      if (direct !== null) return none(direct, shop);
    } else {
      const aim = this.aim(player);
      if (aim?.refusal !== null && aim?.refusal !== undefined)
        return none(`« Parler » refusé à ${villager}: ${aim.refusal}`);
      const events = this.press(player);
      if (this.world.players[player].talk === null) {
        const refused = events.find((e) => e.type === 'refused' && e.player === player);
        return none(
          `${villager} ne répond pas (${refused?.type === 'refused' ? refused.reason : 'aucune conversation'})`,
        );
      }
    }
    return { ...this.converse(player, goal), shop };
  }

  /** Suit la conversation ouverte jusqu'à sa fin. */
  converse(player: P, goal: TalkGoal = null): TalkResult {
    const seen: string[] = [];
    const chosen: string[] = [];
    const me = this.world.players[player];
    const first = me.talk?.dialogue ?? null;
    for (let page = 0; page < 80 && me.talk !== null; page++) {
      const talk = me.talk;
      seen.push(`${talk.dialogue}#${talk.node}`);
      // Le temps de lire (les étapes de quête se vérifient tous les quelques pas).
      this.wait(0.3);
      if (!this.talking(player)) break;
      const view = talkView(this.content, this.world, player);
      if (view === null) {
        this.send(player, { type: 'talk_close' });
        break;
      }
      if (view.options.length === 0) {
        // La réplique ouvre un écran (éditeur de personnage): le joueur le valide.
        if (view.opens !== null) this.onScreen?.(player, view.opens);
        this.send(player, { type: 'talk_next' });
        continue;
      }
      const option = this.pickOption(player, view, goal);
      chosen.push(option);
      const before = `${me.talk.dialogue}#${me.talk.node}`;
      this.send(player, { type: 'talk_choose', option });
      const now = me.talk as typeof me.talk | null;
      // Le choix est resté (échange refusé: poches pleines, pas assez d'argent, trop sale).
      if (now !== null && `${now.dialogue}#${now.node}` === before) {
        this.note(
          `j${String(player)}: option « ${option} » refusée (${this.lastRefusal(player) ?? 'sans raison dite'})`,
        );
        this.send(player, { type: 'talk_close' });
        break;
      }
    }
    if (me.talk !== null) this.send(player, { type: 'talk_close' });
    this.wait(0.3);
    return { failure: null, dialogue: first, seen, chosen, shop: null };
  }

  private pickOption(player: P, view: TalkView, goal: TalkGoal): string {
    const talk = this.world.players[player].talk;
    const dialogue = this.place.dialogues.find((d) => d.id === talk?.dialogue);
    const node = talk === null ? undefined : dialogue?.nodes[talk.node];
    // Page réservée « boutique » en fin de conversation: on l'ouvre si on est venu pour ça.
    if (talk?.node === DIALOGUES.shopOffer.node)
      return this.wantShop ? DIALOGUES.shopOffer.open : DIALOGUES.shopOffer.leave;
    const usable = view.options.filter((o) => o.blocked === null && o.fails === null);
    const pool = usable.length > 0 ? usable : view.options;
    if (dialogue !== undefined && node?.kind === 'choice') {
      for (const visible of pool) {
        const option = node.options.find((o) => o.id === visible.id);
        if (option === undefined) continue;
        if (goal !== null && 'effect' in goal && option.effects.some(goal.effect))
          return visible.id;
        if (leadsTo(dialogue, option.next, goal)) return visible.id;
      }
      // Sans but (ou but hors d'atteinte): la première option qui ne prend rien au joueur.
      for (const visible of pool) {
        const option = node.options.find((o) => o.id === visible.id);
        if (option !== undefined && !option.effects.some((e) => COSTLY.has(e.type)))
          return visible.id;
      }
    }
    // Pages réservées (boutique, commande): la seconde option referme.
    return (pool[pool.length - 1] ?? view.options[0])?.id ?? '';
  }

  // ------------------------------------------------------------------ triches (comptées)

  private cheat(kind: Cheat['kind'], detail: string, blocker: string): void {
    this.cheats.push({ at: this.clock(), step: this.context, kind, detail, blocker });
    this.note(`TRICHE (${kind}): ${detail} [blocage ${blocker}]`);
  }

  cheatItem(player: P, item: string, count: number, blocker: string): void {
    const given = giveItem(this.context_(), player, item, count);
    if (given === 0) {
      this.note(
        `triche sans effet: ${item} ne tient pas dans les poches du joueur ${String(player)} (pleines)`,
      );
      return;
    }
    this.cheat('objet', `${String(given)} × ${item} donné(s) au joueur ${String(player)}`, blocker);
  }

  cheatMoney(player: P, cents: number, blocker: string): void {
    this.world.players[player].money += cents;
    this.sim.revisions.players += 1;
    this.cheat('argent', `${String(cents)} centimes donnés au joueur ${String(player)}`, blocker);
  }

  cheatFact(key: string, value: string | number | boolean, blocker: string): void {
    remember(this.context_(), key, value, 'duo');
    this.cheat('fait', `fait « ${key} » = ${JSON.stringify(value)}`, blocker);
  }

  cheatNeed(player: P, need: 'hunger' | 'sleep' | 'hygiene', value: number, blocker: string): void {
    this.world.players[player].needs[need] = value;
    this.cheat('besoin', `${need} du joueur ${String(player)} mis à ${String(value)}`, blocker);
  }

  cheatPlace(player: P, at: Spot, blocker: string): void {
    const body = this.world.players[player].body;
    body.x = at.x;
    body.y = at.y;
    body.speed = 0;
    this.cheat(
      'place',
      `joueur ${String(player)} posé en (${at.x.toFixed(1)}; ${at.y.toFixed(1)})`,
      blocker,
    );
  }

  cheatClock(minute: number, blocker: string): void {
    this.world.minutes = minute;
    this.cheat(
      'heure',
      `horloge mise à ${String(Math.floor(minute / 60))} h ${String(minute % 60)}`,
      blocker,
    );
  }

  /** Franchit l'étape de force (dernier recours: la partie continue, le blocage reste consigné). */
  cheatPass(quest: string, stepId: string, blocker: string): void {
    const line = findQuest(this.content, quest)?.line;
    const step = line?.chapters.flatMap((c) => c.steps).find((s) => s.id === stepId);
    if (line === undefined || step === undefined)
      throw new Error(`étape ${quest}.${stepId} absente`);
    passStep(this.context_(), line, step, 0, HOOKS);
    this.cheat('etape', `étape ${quest}.${stepId} franchie de force`, blocker);
  }

  /** Places d'où la touche d'action viserait `id`, de la plus proche à la plus lointaine. */
  spotsFor(player: P, id: string): Spot[] {
    return this.aimSpots(player, id, this.world.players[player].body);
  }

  /** Consigne un blocage (une fois par identifiant). */
  block(id: string, symptom: string): void {
    if (this.blocked.some((b) => b.id === id)) return;
    this.blocked.push({ id, at: this.clock(), symptom, refusals: this.recentRefusals() });
    this.note(`BLOCAGE ${id}: ${symptom}`);
  }

  /** Contexte de système hors d'un pas, pour les seules triches. */
  private context_(): Parameters<typeof remember>[0] {
    const { sim } = this;
    return {
      world: sim.world,
      content: sim.content,
      dt: SIM_DT,
      random: sim.random,
      inputs: [idleInput(0), idleInput(0)],
      emit: (event) => {
        sim.events.push(event);
      },
      touch: (slice) => {
        sim.revisions[slice] += 1;
      },
    };
  }
}
