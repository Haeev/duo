/**
 * Pilote d'un service de restaurant dans deux vrais navigateurs: les robots de la simulation
 * (`tests/robots-service.ts`) décident d'après le monde de l'hôte, ici tout passe par des touches
 * (marcher, Espace, X). Aucune téléportation, aucune intention envoyée à la main.
 */
import { loadContent, type Content } from '../../src/donnees/charger';
import type { PlayerIndex } from '../../src/donnees/schemas/communs';
import type { WorldState } from '../../src/etat/monde';
import { aimOf } from '../../src/simulation/briques/visee';
import { serviceOf, type ReadonlyService } from '../../src/simulation/service/lecture';
import { gameDataFiles } from '../aides';
import { ATTENTIVE, createRobots, gapTo, isStraight, objectAt, pathTo } from '../robots-service';
import type { Duo, Side } from './duo';
import { changeKeys, type Seat } from './prologue';

const PILOT = {
  /** Vers un point du chemin, puis devant le meuble (m). */
  near: 0.4,
  close: 0.3,
  /** On court au-delà (m): une image lente fait dépasser le but en courant. */
  run: 1.6,
  /** Petite poussée pour se tourner vers le meuble (ms). */
  nudge: 70,
  /** Temps de lire et de se décider entre deux gestes (ms). */
  think: 250,
  /**
   * Durée d'un appui, et attente de sa réponse (ms). En rendu logiciel (sept images par seconde),
   * l'appui de l'invité met près d'une seconde à revenir de l'hôte: plus court, on appuyait deux fois.
   */
  press: 180,
  answer: 2_000,
} as const;

/** Le contenu du jeu, lieu monté compris: ce que lisent les robots. */
export function pilotContent(): Content {
  return loadContent(gameDataFiles());
}

/** Touches (caméra plein nord) qui mènent dans cette direction, sur huit. */
function keysFor(dx: number, dy: number): string[] {
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  const x = Math.round(Math.cos(angle) * 10);
  const y = Math.round(Math.sin(angle) * 10);
  return [...(x > 1 ? ['d'] : x < -1 ? ['a'] : []), ...(y > 1 ? ['s'] : y < -1 ? ['w'] : [])];
}

/** Ce que l'appui de ce joueur peut changer: son travail, ses mains, l'échange, un ticket relancé. */
function signature(state: ReadonlyService, player: PlayerIndex): string {
  return JSON.stringify([
    state.work[player],
    state.carry[player],
    state.swap,
    state.posts,
    state.tickets.filter((t) => t.rushed).length,
    state.tickets.length,
  ]);
}

/** Joue le service ouvert jusqu'à sa fermeture; rend les gestes faits par chaque joueur. */
export async function playServiceByKeys(
  duo: Duo,
  content: Content,
  seats: readonly [Seat, Seat],
  log: (text: string) => void,
): Promise<readonly [string[], string[]]> {
  const done: [string[], string[]] = [[], []];
  const missed: [number, number] = [0, 0];
  const robots = createRobots(ATTENTIVE);
  const look = async (): Promise<{ content: Content; world: WorldState } | null> => {
    const world = (await duo.host.world()) as unknown as WorldState | null;
    return world === null ? null : { content, world };
  };

  async function drive(seat: Seat): Promise<void> {
    const side: Side = seat.side;
    const player = (seat.index === 0 ? 0 : 1) satisfies PlayerIndex;
    let held: string[] = [];
    const hold = async (keys: string[]): Promise<void> => {
      const up = held.filter((k) => !keys.includes(k));
      const down = keys.filter((k) => !held.includes(k));
      held = keys;
      if (up.length + down.length > 0) await changeKeys(side, up, down);
    };
    // Un appui entre deux images longues se perd: tenu, puis on attend que l'hôte réponde.
    const act = async (code: string, name: string, state: ReadonlyService): Promise<void> => {
      const before = signature(state, player);
      await side.press(code, PILOT.press);
      const until = Date.now() + PILOT.answer;
      let answered = false;
      while (!answered && Date.now() < until) {
        const now = await look();
        const after = now === null ? null : serviceOf(now);
        answered = after === null || signature(after.state, player) !== before;
      }
      if (answered) done[player].push(name);
      else missed[player] += 1;
    };
    let goal = '';
    let path: { x: number; y: number }[] = [];
    await side.game().evaluate(() => {
      window.focus();
      document.body.focus();
    });
    for (;;) {
      const sim = await look();
      const found = sim === null ? null : serviceOf(sim);
      if (sim === null || found?.state.phase !== 'open') break;
      const { state } = found;
      const work = state.work[player];
      if (work !== null) {
        await hold([]);
        goal = '';
        // Le mini-jeu se joue à Espace; un autre travail se laisse finir.
        if (work.kind === 'gesture') await side.press('Space', 160);
        else await side.page.waitForTimeout(80);
        continue;
      }
      const carry = state.carry[player];
      if (state.posts[player] === 'salle' && carry?.what === 'plate')
        if (robots.heard(sim, carry.ticket) === null) {
          await hold([]);
          await act('KeyX', 'drop', state);
          continue;
        }
      const wanted = robots.choose(sim, player);
      if (wanted === null) {
        await hold([]);
        await side.page.waitForTimeout(120);
        continue;
      }
      const key = `${wanted.offer}:${wanted.object}`;
      if (goal !== key) {
        goal = key;
        path = pathTo(sim, player, wanted.object);
      }
      const { body } = sim.world.players[player];
      while (path.length > 1 && isStraight(sim, body, path[1])) path.shift();
      const next = path[0];
      const last = path.length <= 1;
      const distance = next === undefined ? 0 : Math.hypot(next.x - body.x, next.y - body.y);
      const target = objectAt(sim, wanted.object);
      const aimed = aimOf(sim, player)?.id === wanted.object;
      if (aimed && (last || gapTo(target, body.x, body.y) < 1)) {
        await hold([]);
        if (wanted.offer === 'swap' && state.swap?.by === player) {
          await side.page.waitForTimeout(150);
          continue;
        }
        await act('Space', wanted.offer, state);
        goal = '';
        await side.page.waitForTimeout(PILOT.think);
        continue;
      }
      if (next !== undefined && distance > (last ? PILOT.close : PILOT.near)) {
        await hold([
          ...keysFor(next.x - body.x, next.y - body.y),
          ...(distance > PILOT.run ? ['Shift'] : []),
        ]);
        await side.page.waitForTimeout(25);
        continue;
      }
      if (!last) {
        path.shift();
        continue;
      }
      // Devant le meuble: une petite poussée vers lui, puis on regarde ce que la touche vise.
      await hold(keysFor(target.x - body.x, target.y - body.y));
      await side.page.waitForTimeout(PILOT.nudge);
      await hold([]);
      await side.page.waitForTimeout(120);
      goal = '';
    }
    await hold([]);
    log(
      `joueur ${String(player)}: ${done[player].join(' ')} (appuis perdus: ${String(missed[player])})`,
    );
  }

  await Promise.all(seats.map(drive));
  return done;
}
