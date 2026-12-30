/**
 * Deux robots raisonnables pour le service de restaurant (Midi pile). Chacun ne lit que ce que son
 * poste voit (`serviceView`), marche vraiment (chemin dans la pièce, touches de direction), appuie
 * sur la touche d'action, et joue le geste de cuisine comme un joueur correct. Ce que les joueurs se
 * diraient à voix haute (« le 5, c'est la soupe ! ») passe par `heard`. Sans dépendance à Vitest: les
 * parcours à deux navigateurs s'en servent aussi (`tests/aides-e2e/pilote-service.ts`).
 */
import type { PlayerIndex } from '../src/donnees/schemas/communs';
import type { Post } from '../src/donnees/schemas/service';
import { aimOf } from '../src/simulation/briques/visee';
import { botAct, createMinigame, type Minigame } from '../src/simulation/cuisine/minijeu';
import { SIM_DT } from '../src/simulation/noyau/constantes';
import { idleInput, type Intent, type StepInput } from '../src/simulation/noyau/entrees';
import { bodyCollides } from '../src/simulation/noyau/grille';
import { currentBlockers } from '../src/simulation/noyau/obstacles';
import type { Sim as FullSim } from '../src/simulation/noyau/pas';
import {
  platesToTake,
  serviceOf,
  serviceView,
  ticketsToStart,
} from '../src/simulation/service/lecture';
import { offerAt, pendingOffers, type Offer } from '../src/simulation/service/offres';
import { dishGesture, gestureAim, MISE } from '../src/simulation/service/plats';

const HAUTEFONTE = 'hautefonte';
/** Ce qu'un robot lit d'une partie. */
export type Sim = Pick<FullSim, 'content' | 'world'>;

/** Ce que fait un poste d'abord: ce qui attend dehors avant ce qui attend chez soi. */
const ORDER: Readonly<Record<Post, readonly Offer['act'][]>> = {
  salle: [
    'serve',
    'serve-bell',
    'drop-dirty',
    'pick-plate',
    'take-order',
    'toss',
    'pick-bell',
    'clear',
    'set',
    'bread',
    'fold',
  ],
  cuisine: ['toss', 'garnish', 'put-plate', 'plate-dish', 'start-dish', 'wash', 'mise'],
};

export interface RobotSettings {
  /** Temps de réflexion entre deux gestes (s): lire, écouter, se décider. */
  readonly think: number;
  /** Échange de postes à la mi-service. */
  readonly swap: boolean;
  /**
   * Duo attentif: il coupe les coins au lieu de suivre les cases, court dès deux mètres, et coupe
   * des garnitures avant d'en manquer. Il se parle: la cuisine lance et la salle prend d'abord ce
   * qu'attend le client le plus près de partir. Même temps de réflexion.
   */
  readonly attentive?: boolean;
}
export const REASONABLE: RobotSettings = { think: 0.7, swap: true };
export const ATTENTIVE: RobotSettings = { think: 0.7, swap: true, attentive: true };
/** Un duo soigneux mais plus lent. */
export const SLOW: RobotSettings = { ...ATTENTIVE, think: 1.2 };
/** Un duo ordinaire: deux secondes entre deux gestes, sans rien oublier. */
export const ORDINARY: RobotSettings = { ...ATTENTIVE, think: 2 };
/** Deux débutants: lents, et ils oublient des garnitures; `HESITANT` cherche encore ses touches. */
export const BEGINNER: RobotSettings = { ...REASONABLE, think: 1.2 };
export const HESITANT: RobotSettings = { ...REASONABLE, think: 2 };

/** Un appui de flèche (s). */
const PICK_S = 0.2;

interface Robot {
  think: number;
  goal: { readonly offer: string; readonly object: string } | null;
  path: { x: number; y: number }[];
  game: { readonly key: string; readonly play: Minigame } | null;
}

export function objectAt(sim: Sim, id: string): { x: number; y: number; w: number; h: number } {
  const object = sim.content.places[HAUTEFONTE]?.map.objects.find((o) => o.id === id);
  const size = object === undefined ? undefined : sim.content.props[object.type]?.size;
  if (object === undefined || size === undefined) throw new Error(`meuble ${id}`);
  const turned = object.rotation % 2 === 1;
  return { x: object.x, y: object.y, w: turned ? size.h : size.w, h: turned ? size.w : size.h };
}

/** Du point au bord de l'emprise du meuble. */
export function gapTo(
  o: { x: number; y: number; w: number; h: number },
  x: number,
  y: number,
): number {
  const dx = Math.max(Math.abs(x - o.x) - o.w / 2, 0);
  const dy = Math.max(Math.abs(y - o.y) - o.h / 2, 0);
  return Math.hypot(dx, dy);
}

/** Le chemin le plus court, case par case, jusqu'à une case libre à portée du meuble. */
export function pathTo(sim: Sim, player: PlayerIndex, id: string): { x: number; y: number }[] {
  const b = currentBlockers(sim.content, sim.world);
  if (b === null) throw new Error('obstacles absents');
  const radius = sim.content.settings.movement.radius;
  const { body } = sim.world.players[player];
  const target = objectAt(sim, id);
  // On contourne les habitants (Léonce derrière son comptoir), comme un joueur.
  const people = Object.values(sim.world.places[HAUTEFONTE]?.villagers ?? {}).map((v) => v.body);
  const start = [Math.floor(body.x), Math.floor(body.y)] as const;
  const from = new Map<string, string | null>([[start.join(), null]]);
  const queue: (readonly [number, number])[] = [start];
  for (const [cx, cy] of queue) {
    if (gapTo(target, cx + 0.5, cy + 0.5) <= 0.95) {
      const out: { x: number; y: number }[] = [];
      for (let key: string | null = [cx, cy].join(); key !== null; key = from.get(key) ?? null) {
        const [x = 0, y = 0] = key.split(',').map(Number);
        out.unshift({ x: x + 0.5, y: y + 0.5 });
      }
      return out.length > 1 ? out.slice(1) : out;
    }
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const next = [cx + dx, cy + dy] as const;
      if (from.has(next.join())) continue;
      if (Math.hypot(next[0] - target.x, next[1] - target.y) > 26) continue;
      if (people.some((v) => Math.hypot(v.x - next[0] - 0.5, v.y - next[1] - 0.5) < 0.8)) continue;
      if (bodyCollides(b, next[0] + 0.5, next[1] + 0.5, radius)) continue;
      from.set(next.join(), [cx, cy].join());
      queue.push(next);
    }
  }
  throw new Error(`aucun chemin du joueur ${String(player)} vers ${id}`);
}

/** Ce joueur peut-il aller tout droit jusqu'à ce point, sans meuble ni habitant sur la route ? */
export function isStraight(
  sim: Sim,
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number } | undefined,
): boolean {
  const b = currentBlockers(sim.content, sim.world);
  if (to === undefined || b === null) return false;
  const { radius } = sim.content.settings.movement;
  const people = Object.values(sim.world.places[HAUTEFONTE]?.villagers ?? {}).map((v) => v.body);
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 0.2);
  for (let i = 1; i <= steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    if (bodyCollides(b, x, y, radius + 0.04)) return false;
    if (people.some((v) => Math.hypot(v.x - x, v.y - y) < 0.8)) return false;
  }
  return true;
}

/** Les deux postes, et leurs robots: rend la commande et les intentions du pas de chacun. */
export function createRobots(settings: RobotSettings = REASONABLE): {
  drive(sim: Sim, player: PlayerIndex): { input: StepInput; intents: Intent[] };
  /** Ce que ce robot ferait maintenant, et devant quel meuble; `null`: rien. */
  choose(sim: Sim, player: PlayerIndex): { offer: string; object: string } | null;
  /** La table qui attend ce ticket, `null`: personne. */
  heard(sim: Sim, ticket: number): string | null;
} {
  const robots: [Robot, Robot] = [
    { think: 0, goal: null, path: [], game: null },
    { think: 0, goal: null, path: [], game: null },
  ];

  /** Ce que la cuisine a crié: la table à qui va ce ticket (le ticket et la vignette se répondent). */
  function heard(sim: Sim, ticket: number): string | null {
    const found = serviceOf(sim);
    const t = found?.state.tickets.find((x) => x.id === ticket);
    const waiting = found?.state.clients.find(
      (c) =>
        c.state === 'waiting' &&
        (c.id === t?.client || (c.dish === t?.dish && c.plain === t.plain)),
    );
    return waiting?.table === undefined || waiting.table === null
      ? null
      : (found?.def.room.tables[waiting.table - 1]?.table ?? null);
  }

  /** Ce qu'un duo qui se parle ferait partir d'abord: le ticket du client le plus près de s'en aller. */
  function urgent(sim: Sim, ids: readonly number[]): number | null {
    const state = serviceOf(sim)?.state;
    const until = (id: number): number => {
      const client = state?.tickets.find((t) => t.id === id)?.client;
      return (
        state?.clients.find((c) => c.id === client && c.state === 'waiting')?.until ?? Infinity
      );
    };
    return ids.length === 0 ? null : ids.reduce((a, b) => (until(b) < until(a) ? b : a));
  }

  /** L'appui des flèches qu'il faut avant d'agir, `null`: le bon ticket est déjà choisi. */
  function arrows(
    sim: Sim,
    player: PlayerIndex,
    wanted: { offer: string; object: string },
  ): Intent | null {
    const found = serviceOf(sim);
    if (settings.attentive !== true || found === null) return null;
    const { state, def } = found;
    const ids =
      wanted.offer === 'pick-plate'
        ? platesToTake(state).filter((id) => heard(sim, id) !== null)
        : wanted.offer === 'start-dish'
          ? ticketsToStart(
              sim.content,
              state,
              def.room.prep.includes(wanted.object) ? 'prep' : 'cook',
            )
          : [];
    const best = urgent(sim, ids);
    if (best === null || offerAt(sim, player, wanted.object)?.ticket === best) return null;
    return { type: 'service_pick', step: 1 };
  }

  function choose(sim: Sim, player: PlayerIndex): { offer: string; object: string } | null {
    const found = serviceOf(sim);
    const view = serviceView(sim, player);
    if (found === null || view === null) return null;
    if (settings.swap && view.swapDue && view.carry === null)
      return { offer: 'swap', object: found.def.room.hooks[view.post] };
    const offers = pendingOffers(sim, player).filter((o) => {
      if (o.act === 'garnish' && view.post === 'cuisine') {
        const mine = view.tickets.find((t) => t.number === view.carry?.ticket);
        return mine !== undefined && !mine.text.includes(', sans ');
      }
      if (o.act === 'serve' && view.post === 'salle' && view.carry?.what === 'plate')
        return heard(sim, view.carry.ticket) === o.object;
      return true;
    });
    // Il relance la cuisine pour qui s'impatiente, s'il a les mains vides et n'a rien à porter.
    if (settings.attentive === true && view.post === 'salle' && view.carry === null) {
      const first = offers.some((o) => o.act === 'pick-plate');
      const cross = view.tables.find(
        (t) =>
          t.client?.state === 'waiting' &&
          t.client.mood !== 'calm' &&
          offerAt(sim, player, t.object)?.act === 'rush',
      );
      if (!first && cross !== undefined) return { offer: 'rush', object: cross.object };
    }
    // Une garniture d'avance avant de dresser: sinon l'assiette part sans.
    const short =
      settings.attentive === true &&
      view.post === 'cuisine' &&
      view.garnishes === 0 &&
      view.carry === null &&
      view.tickets.some((t) => !t.text.includes(', sans '));
    const mise = short ? offers.find((o) => o.act === 'mise') : undefined;
    if (mise !== undefined) return { offer: 'mise', object: mise.object };
    for (const act of ORDER[view.post]) {
      const same = offers.filter((o) => o.act === act);
      if (same.length === 0) continue;
      const { body } = sim.world.players[player];
      const near = same.reduce((a, b) =>
        gapTo(objectAt(sim, a.object), body.x, body.y) <=
        gapTo(objectAt(sim, b.object), body.x, body.y)
          ? a
          : b,
      );
      return { offer: act, object: near.object };
    }
    return null;
  }

  return {
    choose,
    heard,
    drive(sim, player) {
      const robot = robots[player];
      const input = idleInput(sim.world.tick);
      const intents: Intent[] = [];
      const found = serviceOf(sim);
      if (found?.state.phase !== 'open') return { input, intents };
      const work = found.state.work[player];
      if (work?.kind === 'gesture') {
        // Le mini-jeu naît de l'état, comme à l'écran: même graine, même geste.
        const key = `${String(work.ticket)}:${String(work.since)}`;
        if (robot.game?.key !== key) {
          const ticket = found.state.tickets.find((t) => t.id === work.ticket);
          const recipe = ticket === undefined ? undefined : sim.content.recipes[ticket.dish];
          const steps = [
            recipe === undefined
              ? MISE
              : dishGesture(recipe, gestureAim(found.def, found.state.stars)),
          ];
          robot.game = {
            key,
            play: createMinigame({ steps, seed: work.seed, windowScale: 1 }),
          };
        }
        botAct(robot.game.play);
        const grade = robot.game.play.update(SIM_DT);
        if (grade !== null) intents.push({ type: 'service_gesture', grade });
        robot.goal = null;
        return { input, intents };
      }
      if (work !== null) {
        robot.goal = null;
        return { input, intents };
      }
      if (robot.think > 0) {
        robot.think -= SIM_DT;
        return { input, intents };
      }
      const view = serviceView(sim, player);
      if (view?.post === 'salle' && view.carry?.what === 'plate') {
        // Personne ne l'attend plus: il pose l'assiette (touche X).
        if (heard(sim, view.carry.ticket) === null) {
          intents.push({ type: 'service_drop' });
          robot.think = settings.think;
          return { input, intents };
        }
      }
      const wanted = choose(sim, player);
      if (wanted === null) {
        robot.goal = null;
        return { input, intents };
      }
      if (robot.goal?.object !== wanted.object || robot.goal.offer !== wanted.offer) {
        robot.goal = wanted;
        robot.path = pathTo(sim, player, wanted.object);
      }
      const { body } = sim.world.players[player];
      const target = objectAt(sim, wanted.object);
      if (settings.attentive === true)
        while (robot.path.length > 1 && isStraight(sim, body, robot.path[1])) robot.path.shift();
      const next = robot.path[0];
      if (next !== undefined && Math.hypot(next.x - body.x, next.y - body.y) > 0.12) {
        const d = Math.hypot(next.x - body.x, next.y - body.y);
        input.moveX = (next.x - body.x) / d;
        input.moveY = (next.y - body.y) / d;
        // Il court les longs trajets, comme on court en salle; il marche les courts.
        input.run =
          robot.path.length > 3 ||
          (settings.attentive === true && gapTo(target, body.x, body.y) > 2);
        return { input, intents };
      }
      if (next !== undefined && robot.path.length > 1) {
        robot.path.shift();
        return { input, intents };
      }
      if (aimOf(sim, player)?.id === wanted.object) {
        const swapping = found.state.swap;
        // Au crochet, il attend que l'autre y soit aussi avant de lever sa casquette.
        if (wanted.offer === 'swap') {
          const mate = robots[player === 0 ? 1 : 0];
          if (swapping?.by === player || mate.goal?.offer !== 'swap' || mate.path.length > 1)
            return { input, intents };
        }
        const pick = arrows(sim, player, wanted);
        if (pick !== null) {
          intents.push(pick);
          robot.think = PICK_S;
          return { input, intents };
        }
        intents.push({ type: 'act' });
        robot.goal = null;
        robot.think = settings.think;
        return { input, intents };
      }
      // Se tourne vers le meuble: une petite poussée dans sa direction.
      const d = Math.hypot(target.x - body.x, target.y - body.y);
      input.moveX = (0.3 * (target.x - body.x)) / d;
      input.moveY = (0.3 * (target.y - body.y)) / d;
      return { input, intents };
    },
  };
}
