/**
 * Pilote d'un service de restaurant dans deux vrais navigateurs: les robots de la simulation
 * (`tests/robots-service.ts`) décident d'après le monde de l'hôte, ici tout passe par des touches
 * (marcher, Espace, X). Aucune téléportation, aucune intention envoyée à la main.
 *
 * Deux navigateurs en rendu logiciel tournent à dix images par seconde: une touche de l'invité met
 * de 0,6 à 1,1 s à se voir chez l'hôte (51 ms à soixante images par seconde, mesuré le 2026-12-29).
 * Un joueur voit son personnage répondre tout de suite; le pilote, lui, ne lit que l'hôte. Il mesure
 * donc ce retard, se voit là où ses touches l'auront mené, et n'appuie qu'une fois arrêté chez l'hôte comme sur
 * son écran, quand celui-ci montre la cible et le bon geste: le jeu refuse exprès un appui donné sur une autre bulle.
 */
import { loadContent, type Content } from '../../src/donnees/charger';
import type { PlayerIndex } from '../../src/donnees/schemas/communs';
import type { WorldState } from '../../src/etat/monde';
import { offerKey } from '../../src/simulation/briques/types';
import { aimOf } from '../../src/simulation/briques/visee';
import { SIM_HZ } from '../../src/simulation/noyau/constantes';
import { serviceOf, type ReadonlyService } from '../../src/simulation/service/lecture';
import { gameDataFiles } from '../aides';
import { ATTENTIVE, createRobots, gapTo, isStraight, objectAt, pathTo } from '../robots-service';
import type { Duo, Side } from './duo';
import type { Refusal, SentPress, Spot, Traffic } from './trafic';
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
  answer: 3_500,
  /** Arrêté devant la bonne cible, son écran doit la montrer dans ce délai (ms): sinon, un défaut. */
  shown: 3_000,
  /** Arrêté: la même place depuis ce temps (ms), le moins qu'un œil demande. */
  glance: 150,
  /** Retard supposé entre une touche et son effet chez l'hôte, puis bornes de ce qu'on mesure (ms). */
  lag: [300, 900],
  lagRange: [100, 1_500],
  /** Part d'une nouvelle mesure du retard dans l'estimation. */
  lagShare: 0.4,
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

function whyLost(
  from: { content: Content; world: WorldState },
  to: { content: Content; world: WorldState },
  player: PlayerIndex,
): LostPress['why'] {
  const [a, b] = [from.world.players[player].body, to.world.players[player].body];
  if (Math.hypot(a.x - b.x, a.y - b.y) > 0.02 || Math.abs(a.facing - b.facing) > 0.02)
    return 'moving';
  const aimed = aimOf(from, player)?.id;
  // Décidé sur une lecture d'avant: le temps d'appuyer, il avait fini de glisser hors de portée.
  if (aimed === undefined) return 'moving';
  return aimOf(to, player)?.id === aimed ? 'ignored' : 'gone';
}

/** Le meuble que vise ce joueur chez l'hôte, et ce qu'il y propose. */
function offerOf(
  look: { content: Content; world: WorldState } | null,
  player: PlayerIndex,
): { readonly id: string; readonly key: string } | null {
  const aim = look === null ? null : aimOf(look, player);
  return aim === null ? null : { id: aim.id, key: offerKey(aim) };
}

interface Point {
  readonly x: number;
  readonly y: number;
}

/** Direction de ces touches (caméra plein nord), de longueur 1 ou 0. */
function heading(keys: readonly string[]): Point {
  const x = (keys.includes('d') ? 1 : 0) - (keys.includes('a') ? 1 : 0);
  const y = (keys.includes('s') ? 1 : 0) - (keys.includes('w') ? 1 : 0);
  const length = Math.hypot(x, y);
  return length === 0 ? { x: 0, y: 0 } : { x: x / length, y: y / length };
}

/** Le client assis à cette table, `null`: personne, ou un autre meuble. */
function clientAt(
  look: { content: Content; world: WorldState } | null,
  object: string,
): number | null {
  const found = look === null ? null : serviceOf(look);
  const table = found?.def.room.tables.findIndex((t) => t.table === object) ?? -1;
  const seated = found?.state.clients.find((c) => c.table === table + 1 && c.state !== 'gone');
  return table < 0 ? null : (seated?.id ?? null);
}

/**
 * Ce que ce geste-là peut changer: son travail, ses mains, l'échange. Les tickets ne comptent que pour
 * les deux gestes qui ne touchent qu'eux: un ticket qui bouge ailleurs n'est pas une réponse.
 */
function signature(state: ReadonlyService, player: PlayerIndex, offer: string): string {
  return JSON.stringify([
    state.work[player],
    state.carry[player],
    offer === 'swap' ? [state.swap, state.posts] : null,
    offer === 'rush' ? state.tickets.filter((t) => t.rushed).length : null,
    offer === 'toss' ? state.tickets.map((t) => t.id) : null,
  ]);
}

/**
 * Un appui resté sans effet, et pourquoi. `moving`: il glissait encore chez l'hôte quand l'appui y
 * est arrivé; `gone`: ce qu'il visait n'était plus à faire (le client est parti); `changed`: arrêté
 * devant le bon meuble, qui proposait déjà autre chose quand l'appui est arrivé (plier, puis une
 * assiette posée au passe-plat): le jeu refuse exprès et la bulle clignote (`judgePress`);
 * `ignored`: arrêté devant la bonne cible, et rien, ou son écran qui ne la montre pas. Ce dernier cas
 * n'a aucune excuse.
 */
export interface LostPress {
  readonly offer: string;
  readonly why: 'moving' | 'gone' | 'changed' | 'ignored';
}

/** Ce que chaque joueur a fait, dans l'ordre, et ses appuis perdus. */
export interface Played {
  readonly acts: readonly string[];
  readonly lost: readonly LostPress[];
}

/** Un appui donné dès que l'écran du joueur le montre arrêté, et ce que l'hôte en a fait. */
export interface SwiftPress {
  readonly offer: string;
  readonly object: string;
  /** Depuis l'arrêt sur son écran, et depuis les touches lâchées (ms). */
  readonly sinceStop: number;
  readonly sinceRelease: number;
  /** Sa place à l'appui, sur son écran puis chez l'hôte. */
  readonly own: Spot;
  readonly host: Spot;
  readonly sent: SentPress | null;
  /** L'état a changé dans le délai; `refusal`: l'hôte a refusé, donc perdu quoi qu'il en soit. */
  readonly answered: boolean;
  readonly refusal: Refusal | null;
  /**
   * Sa place chez l'hôte au pas où l'appui est jugé (celui du refus, sinon le premier où l'hôte a joué
   * la commande de l'appui: un refus peut être muet), et la distance au meuble au-delà de la portée
   * (m; négative: à portée).
   */
  readonly judgedAt: Spot | null;
  readonly beyond: number | null;
}

/**
 * L'invité appuie dès l'arrêt à l'écran, comme un vrai joueur: rien n'est lu chez l'hôte avant
 * l'appui. Sert à mesurer, pas à garder: `pressed` se remplit, et ces appuis ne vont pas dans `lost`.
 */
export interface Swift {
  readonly pressed: SwiftPress[];
}

/** Joue le service ouvert jusqu'à sa fermeture. */
export async function playServiceByKeys(
  duo: Duo,
  content: Content,
  seats: readonly [Seat, Seat],
  log: (text: string) => void,
  /** Ce que l'invité envoie et reçoit: la date et la raison d'un refus s'y lisent. */
  traffic: Traffic,
  swift?: Swift,
): Promise<readonly [Played, Played]> {
  const done: [string[], string[]] = [[], []];
  /** Les mêmes gestes, chacun à sa seconde de service, pour le journal. */
  const told: [string[], string[]] = [[], []];
  const lost: [LostPress[], LostPress[]] = [[], []];
  const robots = createRobots(ATTENTIVE);
  const { walkSpeed: walk, runSpeed: run } = content.settings.movement;
  const speeds = { walk, run };
  const look = async (): Promise<{ content: Content; world: WorldState } | null> => {
    const world = (await duo.host.world()) as unknown as WorldState | null;
    return world === null ? null : { content, world };
  };

  async function drive(seat: Seat): Promise<void> {
    const side: Side = seat.side;
    const player = (seat.index === 0 ? 0 : 1) satisfies PlayerIndex;
    let held: string[] = [];
    let lag: number = PILOT.lag[player];
    /** Touches tenues, et depuis quand: ce que l'hôte n'a pas encore joué. */
    let orders: { readonly at: number; readonly keys: readonly string[] }[] = [{ at: 0, keys: [] }];
    /** Départ dont on attend l'effet chez l'hôte. */
    let start: { readonly at: number; readonly x: number; readonly y: number } | null = null;
    const hold = async (keys: string[], from?: Point): Promise<void> => {
      const up = held.filter((k) => !keys.includes(k));
      const down = keys.filter((k) => !held.includes(k));
      if (up.length + down.length === 0) return;
      const at = Date.now();
      start = held.length === 0 && from !== undefined && settled() ? { at, ...from } : null;
      held = keys;
      orders.push({ at, keys });
      await changeKeys(side, up, down);
    };
    /** Lâché depuis assez longtemps pour que l'hôte l'ait arrêté. */
    const settled = (): boolean =>
      held.length === 0 && Date.now() - (orders.at(-1)?.at ?? 0) > lag * 1.2;
    /** Mesure le retard au premier mouvement qui suit un départ. */
    const learn = (body: Point): void => {
      if (start === null || Math.hypot(body.x - start.x, body.y - start.y) < 0.02) return;
      const [least, most] = PILOT.lagRange;
      const seen = Math.max(least, Math.min(most, Date.now() - start.at));
      lag += (seen - lag) * PILOT.lagShare;
      start = null;
    };
    /** Où ses touches l'auront mené, une fois jouées par l'hôte. */
    const ahead = (body: Point, speeds: { readonly walk: number; readonly run: number }): Point => {
      const now = Date.now();
      const since = now - lag;
      const last = orders.findLastIndex((o) => o.at <= since);
      orders = orders.slice(Math.max(0, last));
      const out = { x: body.x, y: body.y };
      orders.forEach((order, i) => {
        const from = Math.max(since, order.at);
        const seconds = ((orders[i + 1]?.at ?? now) - from) / 1000;
        const { x, y } = heading(order.keys);
        const speed = order.keys.includes('Shift') ? speeds.run : speeds.walk;
        if (seconds > 0) {
          out.x += x * speed * seconds;
          out.y += y * speed * seconds;
        }
      });
      return out;
    };
    // Un appui entre deux images longues se perd: tenu, puis on attend que l'hôte réponde.
    const act = async (code: string, name: string, state: ReadonlyService): Promise<boolean> => {
      const before = signature(state, player, name);
      const [from, shownFrom] = await Promise.all([look(), side.aim(player)]);
      const pressedAt = Date.now();
      await side.press(code, PILOT.press);
      const until = Date.now() + PILOT.answer;
      let answered = false;
      const offered = offerOf(from, player);
      /** Autre proposition du même meuble, vue pendant que l'appui faisait route vers l'hôte. */
      let instead: string | null = null;
      const arrived = Date.now() + lag;
      /** Son écran a-t-il joué l'appui (la bulle s'efface pendant le geste prédit) ? */
      let played = false;
      while (!answered && Date.now() < until) {
        const [now, own] = await Promise.all([look(), side.aim(player)]);
        played ||= own === null;
        const after = now === null ? null : serviceOf(now);
        answered = after === null || signature(after.state, player, name) !== before;
        const offer = offerOf(now, player);
        // L'appui de l'invité est jugé quand l'hôte le refuse, pas à une heure devinée.
        const refusal = refusalSince(pressedAt);
        const judged = refusal !== null ? refusal.reason === 'late' : Date.now() < arrived;
        if (judged && offer?.id === offered?.id && offer?.key !== offered?.key)
          instead ??= offer?.key ?? null;
      }
      // Refusé, donc perdu, quoi qu'il ait changé d'autre au même moment.
      if (refusalSince(pressedAt) !== null) answered = false;
      if (answered) {
        done[player].push(name);
        const world = (await look())?.world;
        const second = world === undefined ? '?' : ((world.tick - state.start) / SIM_HZ).toFixed(0);
        told[player].push(`${name}@${second}`);
      } else {
        const [to, shownTo] = await Promise.all([look(), side.aim(player)]);
        const seen = from === null || to === null ? 'gone' : whyLost(from, to, player);
        // Son client s'est levé avant que l'hôte ne joue l'appui; un autre a pu s'asseoir depuis.
        const client = offered === null ? null : clientAt(from, offered.id);
        const judged = judgedSince(pressedAt)?.tick ?? null;
        const left = client === null ? null : (traffic.left.get(client) ?? null);
        const deserted = left !== null && judged !== null && left <= judged;
        const why =
          seen !== 'ignored' ? seen : instead !== null ? 'changed' : deserted ? 'gone' : 'ignored';
        lost[player].push({ offer: name, why });
        const at = (w: typeof from, shown: typeof shownFrom): string =>
          w === null
            ? '?'
            : `${w.world.players[player].body.x.toFixed(2)},${w.world.players[player].body.y.toFixed(2)} vise ${aimOf(w, player)?.id ?? 'rien'} (son écran: ${shown?.id ?? 'rien'}) travail ${serviceOf(w)?.state.work[player]?.kind ?? 'aucun'}`;
        log(
          `joueur ${String(player)}, appui perdu: ${name} (${why}), ${at(from, shownFrom)}, puis ${at(to, shownTo)}; proposé ${offered?.key ?? 'rien'}, à l'arrivée ${instead ?? 'pareil'}, enfin ${offerOf(to, player)?.key ?? 'rien'}; son écran proposait ${shownFrom?.verb ?? 'rien'} et ${played ? 'a' : "n'a pas"} joué l'appui; ${String((to?.world.tick ?? 0) - (from?.world.tick ?? 0))} pas chez l'hôte; client ${String(client ?? 'aucun')} parti au pas ${String(left ?? 'jamais')}, appui jugé au pas ${String(judged ?? 'inconnu')}`,
        );
      }
      return answered;
    };
    /** Le premier refus reçu par l'invité depuis cet instant. */
    const refusalSince = (at: number): Refusal | null =>
      side === duo.guest ? (traffic.refusals.find((q) => q.at >= at) ?? null) : null;
    /**
     * Le pas où l'hôte a jugé l'appui de l'invité parti depuis cet instant, et sa place à ce pas:
     * celui du refus, sinon le premier où l'hôte a joué la commande de l'appui (un refus peut être muet).
     */
    const judgedSince = (at: number): { tick: number; spot: Spot | null } | null => {
      if (side !== duo.guest) return null;
      const { presses, seen } = traffic;
      const refusal = refusalSince(at);
      if (refusal !== null) return { tick: refusal.tick, spot: seen.get(refusal.tick) ?? null };
      const sent = presses.find((p) => p.at >= at);
      if (sent === undefined) return null;
      for (const [tick, spot] of seen) if (spot.ack >= sent.seq) return { tick, spot };
      return null;
    };
    /** Son écran: où il s'y voit, ce que sa bulle propose. */
    const screen = async (): Promise<{ body: Spot; aim: { id: string; key: string } | null }> =>
      await side.game().evaluate((p) => {
        const probe = (
          window as unknown as {
            __lplSonde: {
              body(q: number): { x: number; y: number; facing: number };
              aim(q: number): { id: string; key?: string; verb: string } | null;
            };
          }
        ).__lplSonde;
        const aim = probe.aim(p);
        return {
          body: probe.body(p),
          aim: aim === null ? null : { id: aim.id, key: aim.key ?? aim.verb },
        };
      }, player);
    let ownStill = { x: Number.NaN, y: Number.NaN, facing: 0, since: 0 };
    /** L'appui dès l'arrêt à l'écran. Faux: son écran ne montre pas encore ce qu'il veut. */
    const pressAtOnce = async (
      measured: Swift,
      wanted: { readonly offer: string; readonly object: string },
      state: ReadonlyService,
    ): Promise<boolean> => {
      const { body, aim } = await screen();
      if (body.x !== ownStill.x || body.y !== ownStill.y || body.facing !== ownStill.facing)
        ownStill = { ...body, since: Date.now() };
      const right =
        aim?.id === wanted.object && new RegExp(`^service-${wanted.offer}(-\\d+)*$`).test(aim.key);
      if (!right) return false;
      if (held.length > 0) {
        await hold([]);
        ownStill = { ...body, since: Date.now() };
        return true;
      }
      if (Date.now() - ownStill.since < PILOT.glance) {
        await side.page.waitForTimeout(20);
        return true;
      }
      const at = Date.now();
      const host = (await look())?.world.players[player].body;
      const before = lost[player].length;
      const answered = await act('Space', wanted.offer, state);
      lost[player].length = before;
      const sent = traffic.presses.find((p) => p.at >= at) ?? null;
      const refusal = refusalSince(at);
      const judgedAt = judgedSince(at)?.spot ?? null;
      const sim = await look();
      const gap =
        sim === null || judgedAt === null
          ? null
          : gapTo(objectAt(sim, wanted.object), judgedAt.x, judgedAt.y);
      const press: SwiftPress = {
        offer: wanted.offer,
        object: wanted.object,
        sinceStop: at - ownStill.since,
        sinceRelease: at - (orders.at(-1)?.at ?? at),
        own: body,
        host: { x: host?.x ?? NaN, y: host?.y ?? NaN, facing: host?.facing ?? NaN },
        sent,
        answered,
        refusal,
        judgedAt,
        beyond: gap === null ? null : gap - content.settings.reach.action,
      };
      measured.pressed.push(press);
      log(`appui dès l'arrêt: ${JSON.stringify(press)}`);
      return true;
    };
    await side.game().evaluate(() => {
      const w = window as unknown as { __images: number };
      w.__images = 0;
      const count = (): void => {
        w.__images += 1;
        requestAnimationFrame(count);
      };
      requestAnimationFrame(count);
    });
    const opened = Date.now();
    let goal = '';
    /** Depuis quand il attend, arrêté, que son écran montre ce que l'hôte vise déjà. */
    let blind: number | null = null;
    /** Bulle au bon meuble mais au geste d'avant: depuis quand, et le pire vu (ms). */
    let staleSince: number | null = null;
    let stalest = 0;
    /** Sa place chez l'hôte à la dernière lecture, et depuis quand elle n'a plus bougé. */
    let still = { x: Number.NaN, y: Number.NaN, facing: 0, since: 0 };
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
        blind = null;
        path = pathTo(sim, player, wanted.object);
      }
      const seen = sim.world.players[player].body;
      learn(seen);
      if (seen.x !== still.x || seen.y !== still.y || seen.facing !== still.facing)
        still = { x: seen.x, y: seen.y, facing: seen.facing, since: Date.now() };
      const body = ahead(seen, speeds);
      while (path.length > 1 && isStraight(sim, body, path[1])) path.shift();
      const next = path[0];
      const last = path.length <= 1;
      const distance = next === undefined ? 0 : Math.hypot(next.x - body.x, next.y - body.y);
      const target = objectAt(sim, wanted.object);
      const offered = aimOf(sim, player);
      const aimed = offered?.id === wanted.object;
      if (swift !== undefined && side === duo.guest) {
        if (wanted.offer === 'swap' && state.swap?.by === player) {
          await side.page.waitForTimeout(150);
          continue;
        }
        if (await pressAtOnce(swift, wanted, state)) {
          if (held.length === 0 && Date.now() - ownStill.since >= PILOT.glance) goal = '';
          continue;
        }
      }
      // Il remarche, ou l'hôte ne vise plus: l'attente devant la bulle repart de zéro.
      if (!aimed || held.length > 0) blind = null;
      // Touches lâchées, l'hôte peut encore le mener de deux pas (commandes devinées, `file-commandes`):
      // arrêté veut dire que l'hôte ne le bouge plus et que son écran le montre à la même place (il ne
      // lui reste donc aucun pas en route).
      if (aimed && held.length === 0) {
        const own = (await screen()).body;
        const together =
          Math.hypot(own.x - seen.x, own.y - seen.y) < 0.01 &&
          Math.abs(Math.sin((own.facing - seen.facing) / 2)) < 0.01;
        if (!settled() || !together || Date.now() - still.since < PILOT.glance) {
          await side.page.waitForTimeout(25);
          continue;
        }
      }
      if (aimed && held.length === 0 && (last || gapTo(target, body.x, body.y) < 1)) {
        if (wanted.offer === 'swap' && state.swap?.by === player) {
          await side.page.waitForTimeout(150);
          continue;
        }
        const shown = await side.aim(player);
        // Un joueur lit sa bulle: le bon meuble ne suffit pas, il faut aussi le bon geste.
        if (shown?.id === wanted.object) {
          if (shown.verb !== offered.verb) staleSince ??= Date.now();
          if (staleSince !== null) stalest = Math.max(stalest, Date.now() - staleSince);
          if (shown.verb === offered.verb) staleSince = null;
        } else staleSince = null;
        if (shown?.id !== wanted.object || shown.verb !== offered.verb) {
          blind ??= Date.now();
          if (Date.now() - blind > PILOT.shown) {
            blind = null;
            lost[player].push({ offer: wanted.offer, why: 'ignored' });
            const own = (await side.world()) as unknown as WorldState | null;
            const spot = (w: WorldState | null): string => {
              const at = w?.players[player].body;
              return at === undefined
                ? '?'
                : `${at.x.toFixed(3)},${at.y.toFixed(3)} cap ${at.facing.toFixed(2)} pas ${String(w?.tick)} vise ${w === null ? '?' : (aimOf({ content, world: w }, player)?.id ?? 'rien')}`;
            };
            log(
              `joueur ${String(player)}, arrêté devant ${wanted.object} (${wanted.offer}): son écran montre toujours ${shown?.id ?? 'rien'} (${shown?.verb ?? 'rien'} au lieu de ${offered.verb}); chez l'hôte ${spot(sim.world)}; reçu chez lui ${spot(own)}`,
            );
          }
          await side.page.waitForTimeout(40);
          continue;
        }
        blind = null;
        await act('Space', wanted.offer, state);
        goal = '';
        await side.page.waitForTimeout(PILOT.think);
        continue;
      }
      if (next !== undefined && distance > (last ? PILOT.close : PILOT.near)) {
        await hold(
          [
            ...keysFor(next.x - body.x, next.y - body.y),
            ...(distance > PILOT.run ? ['Shift'] : []),
          ],
          seen,
        );
        await side.page.waitForTimeout(25);
        continue;
      }
      if (!last) {
        path.shift();
        continue;
      }
      // Devant le meuble: arrêté, une petite poussée vers lui, puis on regarde ce que la touche vise.
      if (!settled()) {
        await hold([]);
        await side.page.waitForTimeout(40);
        continue;
      }
      blind = null;
      await hold(keysFor(target.x - body.x, target.y - body.y));
      await side.page.waitForTimeout(PILOT.nudge);
      await hold([]);
      goal = '';
    }
    await hold([]);
    const changed = lost[player].filter((l) => l.why === 'changed').length;
    const images = await side
      .game()
      .evaluate(() => (window as unknown as { __images: number }).__images);
    const pace = ((images * 1000) / (Date.now() - opened)).toFixed(1);
    log(
      `joueur ${String(player)}: ${told[player].join(' ')} (appuis perdus: ${lost[player].map((l) => `${l.offer} ${l.why}`).join(', ') || 'aucun'}; proposition changée sous le doigt: ${String(changed)}; bulle au geste d'avant: ${String(stalest)} ms au pire; ${pace} images par seconde, retard ${lag.toFixed(0)} ms)`,
    );
  }

  await Promise.all(seats.map(drive));
  return [
    { acts: done[0], lost: lost[0] },
    { acts: done[1], lost: lost[1] },
  ];
}
