/**
 * Système « quilles » (jeux de café de la sorte `skittles`), chez l'hôte. Conception:
 * `docs/jeux/jeu-1/refonte/quilles-du-cafe.md`.
 *
 * L'hôte fait foi: il ouvre la partie (heures, météo, tenancier, bourses, tronc), tire le pli,
 * vérifie le tour et les bornes, calcule chaque boule avec le modèle (`modele.ts`), paie et écrit
 * les records. L'invité ne calcule que pour l'affichage.
 *
 * Une partie dure moins d'une minute: elle n'est ni sauvegardée ni transmise, elle vit à côté du
 * monde (comme un air de musique) et avance sur l'horloge des pas (la pause l'arrête d'elle-même).
 * Ce qui reste (tronc du jour, records, parties ratées, coup de pouce, compteurs) est écrit en
 * faits de mémoire `quilles.<jeu>.<clé>`: ni la sauvegarde ni l'état transmis ne changent de forme.
 */
import type { Content } from '../../donnees/charger';
import type { PlayerIndex } from '../../donnees/schemas/communs';
import type { CafeGameDef } from '../../donnees/schemas/jeu-de-cafe';
import type { ReadonlyWorld, WorldState } from '../../etat/monde';
import { standUp } from '../briques/postures';
import { grantProp } from '../collections/registre';
import { SIM_DT } from '../noyau/constantes';
import { hostMoment, hostSecondsSince, type HostMoment } from '../noyau/heure-session';
import type { Intent } from '../noyau/entrees';
import type { GameEvent } from '../noyau/evenements';
import { startGesture } from '../noyau/gestes';
import type { GameSystem, Interruption, SimContext } from '../noyau/systemes';
import { bump, forget, playerFactKey, recall, remember } from '../regles/memoire';
import { earn, pay } from '../sac/argent';
import {
  closedReason,
  failStreak,
  gameKey,
  gameOf,
  helpActive,
  pinIndex,
  prizeFor,
  recordOf,
  scoreBall,
  tillOf,
} from './lecture';
import { clampThrow, laneModel, rollBall, type LaneModel } from './modele';
import type { LINE_TRIGGERS } from '../../donnees/schemas/jeu-de-cafe';
import { SKITTLES } from './reglages';

type LineTrigger = (typeof LINE_TRIGGERS)[number];

interface Match {
  readonly game: string;
  readonly place: string;
  phase: 'inviting' | 'playing';
  inviteUntil: number;
  /** Ordre des lanceurs: le premier a payé au tonneau. */
  order: [PlayerIndex, PlayerIndex | null];
  /** Qui est encore dans la partie, par joueur. */
  readonly present: [boolean, boolean];
  /** Qui n'a pas encore son écran (`skittles_wait`): la première boule l'attend. */
  readonly waiting: [boolean, boolean];
  /** Boule lâchée pendant l'attente (le temps du réseau): elle part dès que l'écran est là. */
  heldThrow: Extract<Intent, { type: 'skittles_throw' }> | null;
  /** Partie commencée à deux (le lot se partage, record de la maison). */
  pair: boolean;
  slope: number;
  help: boolean;
  honor: boolean;
  stakes: [number, number];
  ball: number;
  total: number;
  announced: number;
  aim: { aimTenths: number; spin: number; gauge: number | null };
  /** Pas à partir duquel la boule suivante peut partir (la précédente roule encore à l'écran). */
  readyTick: number;
  /**
   * Lâcher de la boule précédente et sa durée à l'écran (s): l'écran du lanceur la fait rouler
   * sur son horloge murale, l'hôte juge donc la boule suivante sur l'heure de session.
   */
  rolledAt: HostMoment;
  rollSeconds: number;
  /** Pas de la fin de partie, une fois la dernière boule jouée (`-1`: pas encore). */
  endTick: number;
  chiefs: number;
  allDowns: number;
  /** Boule pour laquelle les joueurs ont été mis à leur place (lanceur à la ligne). */
  placedFor: number;
  /** Habitants qui ont parlé au lancement (la réplique « 7 quilles » suit le pari). */
  readonly spoke: Set<string>;
}

const matches = new WeakMap<WorldState, Match>();
const models = new WeakMap<CafeGameDef, LaneModel>();

/** Le modèle d'une fiche (gardé: il ne change jamais). */
export function modelOf(game: CafeGameDef): LaneModel {
  let model = models.get(game);
  if (model === undefined) {
    model = laneModel(game);
    models.set(game, model);
  }
  return model;
}

/** Partie en cours (lecture pour les tests et l'outillage de l'hôte). */
export function matchOf(world: WorldState): Readonly<Match> | null {
  return matches.get(world) ?? null;
}

/** Position du monde d'un point de la planche (`u` le long, `v` à droite du lanceur). */
export function laneToWorld(game: CafeGameDef, u: number, v: number): { x: number; y: number } {
  const [x0, y0] = game.place.origin;
  switch (game.place.facing) {
    case 'west':
      return { x: x0 - u, y: y0 - v };
    case 'east':
      return { x: x0 + u, y: y0 + v };
    case 'north':
      return { x: x0 + v, y: y0 - u };
    case 'south':
      return { x: x0 - v, y: y0 + u };
  }
}

/** Cap du lancer (radians, convention des corps: 0 vers l'est, PI/2 vers le sud). */
export function laneFacing(game: CafeGameDef): number {
  switch (game.place.facing) {
    case 'east':
      return 0;
    case 'south':
      return Math.PI / 2;
    case 'west':
      return Math.PI;
    case 'north':
      return -Math.PI / 2;
  }
}

/** L'objet du plan où l'on lance la partie (carte du lieu courant). */
function startObject(
  content: Content,
  world: ReadonlyWorld,
  game: CafeGameDef,
): { x: number; y: number } | null {
  const object = content.places[world.common.place]?.map.objects.find(
    (o) => o.id === game.place.start,
  );
  return object === undefined ? null : { x: object.x, y: object.y };
}

function distance(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function refuse(sim: SimContext, player: PlayerIndex, reason: string, target: string | null): void {
  sim.emit({ type: 'refused', player, reason, target });
}

function other(player: PlayerIndex): PlayerIndex {
  return player === 0 ? 1 : 0;
}

/** Celui qui lance la boule `ball`: chacun son tour à deux, celui qui reste si l'autre est parti. */
export function throwerOf(match: Pick<Match, 'order' | 'present'>, ball: number): PlayerIndex {
  const [first, second] = match.order;
  if (second === null) return first;
  if (!match.present[first]) return second;
  if (!match.present[second]) return first;
  return ball % 2 === 0 ? first : second;
}

/** Place les deux joueurs: le lanceur à la ligne, le guetteur accroupi derrière, de côté. */
function placePlayers(sim: SimContext, match: Match, game: CafeGameDef): void {
  match.placedFor = match.ball;
  const thrower = throwerOf(match, match.ball);
  const facing = laneFacing(game);
  for (const player of [0, 1] as const) {
    if (!match.present[player]) continue;
    // Invité depuis la terrasse: la chaise se libère avant d'aller sur la piste.
    standUp(sim, player);
    const spot = player === thrower ? SKITTLES.spots.thrower : SKITTLES.spots.watcher;
    const at = laneToWorld(game, spot[0], spot[1]);
    const body = sim.world.players[player].body;
    body.x = at.x;
    body.y = at.y;
    body.facing = facing;
    body.speed = 0;
  }
}

/** Une réplique pour ce moment: l'habitant s'il est près de la planche, sinon le tenancier. */
function speak(
  sim: SimContext,
  match: Match,
  game: CafeGameDef,
  triggers: readonly LineTrigger[],
): boolean {
  const place = sim.content.places[match.place];
  const lines = place?.gameLines[game.lines]?.lines ?? [];
  const villagers = sim.world.places[match.place]?.villagers ?? {};
  const center = laneToWorld(game, game.lane.length / 2, 0);
  let fallback = -1;
  for (const trigger of triggers)
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line?.on !== trigger) continue;
      if (line.speaker === game.keeper) {
        if (fallback < 0) fallback = i;
        continue;
      }
      if (trigger === 'big' && !match.spoke.has(line.speaker)) continue;
      const body = villagers[line.speaker];
      if (body === undefined) continue;
      const presence = body.life?.presence;
      if (presence === 'away' || presence === 'inside') continue;
      if (distance(body.body.x, body.body.y, center.x, center.y) > SKITTLES.lineRadius) continue;
      if (trigger === 'start' || trigger === 'start-pair' || trigger === 'start-solo')
        match.spoke.add(line.speaker);
      sim.emit({ type: 'skittles_line', game: game.id, speaker: line.speaker, line: i });
      return true;
    }
  const line = lines[fallback];
  if (line === undefined) return false;
  sim.emit({ type: 'skittles_line', game: game.id, speaker: line.speaker, line: fallback });
  return true;
}

/** Tirage du cran du pli selon les poids de la fiche (-3 à +3). */
function drawSlope(sim: SimContext, game: CafeGameDef): number {
  const weights = game.slope.weights;
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) return 0;
  let pick = sim.random.int(0, sum);
  for (let i = 0; i < weights.length; i++) {
    pick -= weights[i] ?? 0;
    if (pick < 0) return i - 3;
  }
  return 0;
}

/**
 * Les mises: à deux, la moitié chacun (sinon le premier paie tout); seul, la mise entière. Tronc
 * vide: pour l'honneur, rien. Rend les mises de chacun, ou `null` si personne ne peut payer.
 */
function collectStakes(
  sim: SimContext,
  game: CafeGameDef,
  match: Match,
  honor: boolean,
): [number, number] | null {
  const stakes: [number, number] = [0, 0];
  if (honor || game.stakes.entryCents === 0) return stakes;
  const entry = game.stakes.entryCents;
  const [first, second] = match.order;
  const money = (p: PlayerIndex): number => sim.world.players[p].money;
  const half = Math.floor(entry / 2);
  if (
    second !== null &&
    game.stakes.splitPair &&
    money(first) >= entry - half &&
    money(second) >= half
  ) {
    stakes[first] = entry - half;
    stakes[second] = half;
  } else if (money(first) >= entry) stakes[first] = entry;
  else return null;
  for (const p of [0, 1] as const) if (stakes[p] > 0) pay(sim, p, stakes[p]);
  return stakes;
}

function writeTill(sim: SimContext, game: CafeGameDef, cents: number): void {
  remember(sim, gameKey(game.id, SKITTLES.memory.till), cents, 'duo');
}

function stakeKey(game: CafeGameDef, player: PlayerIndex): string {
  return playerFactKey(gameKey(game.id, SKITTLES.memory.stake), player);
}

function forgetStakes(sim: SimContext, game: CafeGameDef): void {
  for (const p of [0, 1] as const) forget(sim, stakeKey(game, p));
}

/**
 * Règle des coupures: la partie ne se sauvegarde pas. À la reprise, la mise d'une partie qui n'avait
 * pas lancé sa première boule revient à qui l'a payée. Une pause, elle, ne fait que suspendre.
 */
function interrupt(sim: SimContext, player: PlayerIndex, why: Interruption): void {
  if (why !== 'reload') return;
  for (const place of Object.values(sim.content.places))
    for (const game of Object.values(place.games)) {
      const stake = recall(sim.world, stakeKey(game, player))?.v;
      if (typeof stake !== 'number') continue;
      forget(sim, stakeKey(game, player));
      earn(sim, player, stake);
      writeTill(sim, game, Math.max(0, tillOf(sim.world, game) - stake));
    }
}

/** La partie commence: mises, tronc, pli, premier lanceur à la ligne. */
function begin(sim: SimContext, match: Match, game: CafeGameDef): void {
  const till = tillOf(sim.world, game);
  const honor = till <= 0;
  const stakes = collectStakes(sim, game, match, honor);
  if (stakes === null) {
    // Rien n'a commencé: pas de `skittles_ended`, sa carte de fin prendrait le clavier.
    matches.delete(sim.world);
    refuse(sim, match.order[0], 'not-enough-money', game.place.start);
    if (match.order[1] !== null) refuse(sim, match.order[1], 'not-enough-money', game.place.start);
    return;
  }
  const paid = stakes[0] + stakes[1];
  if (paid > 0) writeTill(sim, game, till + paid);
  // Retenues jusqu'à la première boule: Duo quitté d'ici là, la reprise les rend (`interrupt`).
  for (const p of [0, 1] as const)
    if (stakes[p] > 0) remember(sim, stakeKey(game, p), stakes[p], p);
  match.phase = 'playing';
  match.stakes = stakes;
  match.honor = honor;
  match.pair = match.order[1] !== null;
  match.help = helpActive(sim.world, game);
  match.slope = drawSlope(sim, game);
  match.readyTick = sim.world.tick;
  placePlayers(sim, match, game);
  sim.emit({
    type: 'skittles_started',
    game: game.id,
    players: match.order,
    slope: match.slope,
    help: match.help,
    till: till + paid,
    stakes,
    honor,
  });
  speak(sim, match, game, match.pair ? ['start', 'start-pair'] : ['start', 'start-solo']);
}

/** Celui qui invite est parti ailleurs ou s'est mis à discuter: on ne le rappelle pas de force. */
function inviterGone(sim: SimContext, match: Match, game: CafeGameDef): boolean {
  const inviter = sim.world.players[match.order[0]];
  const start = startObject(sim.content, sim.world, game);
  return (
    start === null ||
    inviter.talk !== null ||
    distance(inviter.body.x, inviter.body.y, start.x, start.y) > SKITTLES.invite.radius
  );
}

/**
 * L'invitation tombe avant toute partie: aucune mise à rendre, et pas de `skittles_ended`, dont la
 * carte de fin prendrait le clavier de l'inviteur en pleine marche ou conversation. L'invité, lui,
 * lit « plus là » et son invitation se ferme (`table.ts`).
 */
function cancelInvite(sim: SimContext, match: Match, game: CafeGameDef): void {
  matches.delete(sim.world);
  refuse(sim, other(match.order[0]), 'gone', game.place.start);
}

/** Lancer une partie à ce jeu (brique du tonneau, ou intention). */
export function startSkittles(
  sim: SimContext,
  player: PlayerIndex,
  gameId: string,
  pair: boolean,
): void {
  const game = gameOf(sim.content, sim.world, gameId);
  if (game === null) {
    refuse(sim, player, 'gone', null);
    return;
  }
  const current = matches.get(sim.world);
  if (current !== undefined) {
    if (current.phase === 'inviting' && current.game === gameId && current.order[0] !== player)
      join(sim, player);
    else if (!current.present[player]) refuse(sim, player, 'skittles-busy', game.place.start);
    return;
  }
  if (sim.world.players[player].talk !== null) {
    refuse(sim, player, 'busy', game.place.start);
    return;
  }
  const closed = closedReason(sim.content, sim.world, game);
  if (closed !== null) {
    refuse(sim, player, closed, game.place.start);
    return;
  }
  const start = startObject(sim.content, sim.world, game);
  const body = sim.world.players[player].body;
  if (start === null || distance(body.x, body.y, start.x, start.y) > SKITTLES.reach) {
    refuse(sim, player, 'too-far', game.place.start);
    return;
  }
  const mate = other(player);
  const mateBody = sim.world.players[mate].body;
  const near = distance(mateBody.x, mateBody.y, start.x, start.y) <= SKITTLES.invite.radius;
  const match: Match = {
    game: gameId,
    place: sim.world.common.place,
    phase: 'inviting',
    inviteUntil: sim.world.tick + Math.round(SKITTLES.invite.seconds / SIM_DT),
    order: [player, null],
    present: [player === 0, player === 1],
    waiting: [false, false],
    heldThrow: null,
    pair: false,
    slope: 0,
    help: false,
    honor: false,
    stakes: [0, 0],
    ball: 0,
    total: 0,
    announced: -1,
    aim: { aimTenths: 0, spin: 0, gauge: null },
    readyTick: 0,
    rolledAt: { tick: 0, atMs: null },
    rollSeconds: 0,
    endTick: -1,
    chiefs: 0,
    allDowns: 0,
    placedFor: -1,
    spoke: new Set(),
  };
  matches.set(sim.world, match);
  if (pair && near && sim.world.players[mate].talk === null) {
    sim.emit({
      type: 'skittles_invited',
      game: gameId,
      by: player,
      seconds: SKITTLES.invite.seconds,
    });
    return;
  }
  begin(sim, match, game);
}

function join(sim: SimContext, player: PlayerIndex): void {
  const match = matches.get(sim.world);
  // Invitation déjà annulée: l'acceptation arrive trop tard.
  if (match === undefined) {
    refuse(sim, player, 'gone', null);
    return;
  }
  if (match.phase !== 'inviting' || match.order[0] === player) return;
  const game = gameOf(sim.content, sim.world, match.game);
  if (game === null) return;
  if (inviterGone(sim, match, game)) {
    cancelInvite(sim, match, game);
    return;
  }
  const start = startObject(sim.content, sim.world, game);
  const body = sim.world.players[player].body;
  if (start === null || distance(body.x, body.y, start.x, start.y) > SKITTLES.invite.radius) {
    refuse(sim, player, 'too-far', game.place.start);
    return;
  }
  match.order = [match.order[0], player];
  match.present[player] = true;
  begin(sim, match, game);
}

function aim(
  sim: SimContext,
  player: PlayerIndex,
  intent: Extract<Intent, { type: 'skittles_aim' }>,
): void {
  const match = matches.get(sim.world);
  const game = match === undefined ? null : gameOf(sim.content, sim.world, match.game);
  if (match?.phase !== 'playing' || game === null || match.endTick >= 0) return;
  if (throwerOf(match, match.ball) !== player) return;
  const bounded = clampThrow(modelOf(game), {
    aimTenths: intent.aimTenths,
    spin: intent.spin,
    forceMilli: intent.gauge ?? 0,
  });
  const gauge = intent.gauge === null ? null : bounded.forceMilli;
  const same = match.aim;
  if (bounded.aimTenths === same.aimTenths && bounded.spin === same.spin && gauge === same.gauge)
    return;
  match.aim = { aimTenths: bounded.aimTenths, spin: bounded.spin, gauge };
  sim.emit({
    type: 'skittles_aimed',
    player,
    aimTenths: bounded.aimTenths,
    spin: bounded.spin,
    gauge,
  });
}

/** Qui annonce: le guetteur à deux, le lanceur seul (ou si l'autre est parti). */
function announcer(match: Match): PlayerIndex {
  const thrower = throwerOf(match, match.ball);
  const mate = other(thrower);
  return match.present[mate] ? mate : thrower;
}

function announce(sim: SimContext, player: PlayerIndex, pin: string | null): void {
  const match = matches.get(sim.world);
  const game = match === undefined ? null : gameOf(sim.content, sim.world, match.game);
  if (match?.phase !== 'playing' || game === null || match.endTick >= 0) return;
  if (announcer(match) !== player) return;
  if (pin !== null && !game.scoring.announceable.includes(pin)) return;
  const index = pinIndex(game, pin);
  if (pin !== null && index < 0) return;
  match.announced = index;
  sim.emit({ type: 'skittles_announced', player, pin });
}

/** Durée d'affichage d'une boule (roulement, chute, relevoir), en pas de simulation. */
function displayTicks(model: LaneModel, steps: number): number {
  const seconds = steps * model.dt + SKITTLES.settleSeconds + SKITTLES.resetSeconds;
  return Math.ceil(seconds / SIM_DT);
}

/** Un écran de quilles manque, ou vient d'arriver: la première boule l'attend. */
function awaitScreen(sim: SimContext, player: PlayerIndex, on: boolean): void {
  const match = matches.get(sim.world);
  if (match?.phase !== 'playing' || !match.present[player]) return;
  if (match.waiting[player] === on) return;
  match.waiting[player] = on;
  sim.emit({ type: 'skittles_waiting', player, on });
  if (match.waiting.some(Boolean)) return;
  // On a pu marcher en attendant: chacun revient à sa place, dans le cadre.
  const game = gameOf(sim.content, sim.world, match.game);
  if (game !== null && match.endTick < 0 && sim.world.tick >= match.readyTick)
    placePlayers(sim, match, game);
  const { heldThrow } = match;
  if (heldThrow === null) return;
  match.heldThrow = null;
  throwBall(sim, throwerOf(match, 0), heldThrow);
}

function throwBall(
  sim: SimContext,
  player: PlayerIndex,
  intent: Extract<Intent, { type: 'skittles_throw' }>,
): void {
  const match = matches.get(sim.world);
  const game = match === undefined ? null : gameOf(sim.content, sim.world, match.game);
  if (match?.phase !== 'playing' || game === null || match.endTick >= 0) return;
  // Tolérance: la machine du lanceur compte la fin de la boule précédente depuis son lâcher, qui
  // précède de la latence celui qu'a vu l'hôte. Le temps se lit sur l'heure de session: les pas
  // de l'hôte retardent quand sa machine rame, l'écran du lanceur non.
  const slack = Math.round(SKITTLES.earlyThrowSeconds / SIM_DT);
  const ready =
    sim.world.tick >= match.readyTick - slack ||
    hostSecondsSince(sim.world, match.rolledAt) + SKITTLES.earlyThrowSeconds >= match.rollSeconds;
  if (throwerOf(match, match.ball) !== player || !ready) return;
  if (match.ball === 0 && match.waiting.some(Boolean)) {
    match.heldThrow = intent;
    return;
  }
  if (match.placedFor !== match.ball) placePlayers(sim, match, game);
  const model = modelOf(game);
  const t = clampThrow(model, intent);
  const roll = rollBall(model, t, match.slope, match.help ? game.help.slopeFactor : 1);
  const { points, special } = scoreBall(game, roll, match.announced);
  match.total += points;
  if (special.includes('chief')) match.chiefs += 1;
  if (special.includes('all-down')) match.allDowns += 1;
  const announced = match.announced < 0 ? null : (game.pins.layout[match.announced]?.id ?? null);
  sim.emit({
    type: 'skittles_rolled',
    game: game.id,
    ball: match.ball,
    thrower: player,
    aimTenths: t.aimTenths,
    spin: t.spin,
    forceMilli: t.forceMilli,
    announced,
    fallenMask: roll.fallenMask,
    first: roll.first < 0 ? null : (game.pins.layout[roll.first]?.id ?? null),
    points,
    total: match.total,
    special,
  });
  startGesture(sim, player, {
    clip: SKITTLES.throwClip,
    target: game.place.start,
    until: sim.world.tick + Math.round(SKITTLES.throwSeconds / SIM_DT),
    long: false,
  });
  // Une réplique au plus par boule, sur ce qu'elle a fait de plus marquant.
  const order: [string, LineTrigger][] = [
    ['chief', 'chief'],
    ['jump', 'jump'],
    ['gutter', 'gutter'],
    ['butt', 'butt'],
    ['big', 'big'],
  ];
  for (const [mark, trigger] of order)
    if (special.includes(mark as (typeof special)[number]) && speak(sim, match, game, [trigger]))
      break;
  if (match.ball === 0) forgetStakes(sim, game);
  match.ball += 1;
  match.announced = -1;
  match.readyTick = sim.world.tick + displayTicks(model, roll.steps);
  match.rolledAt = hostMoment(sim.world);
  match.rollSeconds = (match.readyTick - sim.world.tick) * SIM_DT;
  if (match.ball >= game.balls) match.endTick = match.readyTick;
}

function endEvent(
  match: Match,
  game: CafeGameDef,
  rest: {
    prize: number;
    shares: [number, number];
    record: 'pair' | 'solo' | null;
    recordScore: number;
    till: number;
    refund: boolean;
    offerHelp: boolean;
    reward: string | null;
  },
): Extract<GameEvent, { type: 'skittles_ended' }> {
  return {
    type: 'skittles_ended',
    game: game.id,
    players: match.order,
    total: match.total,
    balls: match.ball,
    honor: match.honor,
    ...rest,
  };
}

/** Fin de partie: lot (le tronc paie ce qu'il a), records, compteurs, coup de pouce. */
function finish(sim: SimContext, match: Match, game: CafeGameDef): void {
  matches.delete(sim.world);
  const m = SKITTLES.memory;
  const key = (k: string): string => gameKey(game.id, k);
  let till = tillOf(sim.world, game);
  const earned = prizeFor(game, match.total);
  const prize = match.honor ? 0 : Math.min(earned, till);
  const shares: [number, number] = [0, 0];
  const [first, second] = match.order;
  if (second !== null && match.pair) {
    const half = Math.floor(prize / 2);
    shares[first] = prize - half;
    shares[second] = half;
  } else shares[first] = prize;
  for (const p of [0, 1] as const) if (shares[p] > 0) earn(sim, p, shares[p]);
  if (prize > 0) {
    till -= prize;
    writeTill(sim, game, till);
  }
  const which = match.pair ? 'pair' : 'solo';
  const record = recordOf(sim.world, game, which);
  let beaten: 'pair' | 'solo' | null = null;
  let reward: string | null = null;
  if (match.total > record.score) {
    beaten = which;
    const names = match.order
      .filter((p): p is PlayerIndex => p !== null)
      .map((p) => sim.world.players[p].name)
      .join(' et ');
    remember(sim, key(which === 'pair' ? m.pairRecord : m.soloRecord), match.total, 'duo');
    remember(
      sim,
      key(which === 'pair' ? m.pairNames : m.soloNames),
      names.slice(0, m.namesMax),
      'duo',
    );
    const prop = game.reward.firstHouseRecord;
    if (
      which === 'pair' &&
      prop !== null &&
      sim.world.progress.memory[key(m.reward)] === undefined
    ) {
      if (grantProp(sim, prop)) {
        remember(sim, key(m.reward), true, 'duo');
        reward = prop;
      }
    }
  }
  // Partie à lot (au moins le premier palier): le coup de pouce s'arrête; sinon une ratée de plus.
  let offerHelp = false;
  if (earned > 0) {
    remember(sim, key(m.failed), 0, 'duo');
    if (helpActive(sim.world, game)) remember(sim, key(m.help), false, 'duo');
  } else if (match.ball > 0) {
    const failed = failStreak(sim.world, game) + 1;
    remember(sim, key(m.failed), failed, 'duo');
    offerHelp = failed >= game.help.failStreak && !helpActive(sim.world, game);
  }
  bump(sim, key(m.played), 'duo');
  if (match.chiefs > 0) bump(sim, key(m.chief), 'duo', match.chiefs);
  if (match.allDowns > 0) bump(sim, key(m.allDown), 'duo', match.allDowns);
  if (beaten === 'pair') speak(sim, match, game, ['record']);
  else if (match.pair && match.total < recordOf(sim.world, game, 'pair').score)
    speak(sim, match, game, ['end-under-record']);
  sim.emit(
    endEvent(match, game, {
      prize,
      shares,
      record: beaten,
      recordScore: Math.max(match.total, record.score),
      till,
      refund: false,
      offerHelp,
      reward,
    }),
  );
}

/** Rend les mises (partie quittée avant la première boule, ou interrompue avant). */
function refund(sim: SimContext, match: Match, game: CafeGameDef): void {
  matches.delete(sim.world);
  forgetStakes(sim, game);
  let till = tillOf(sim.world, game);
  const back = match.stakes[0] + match.stakes[1];
  for (const p of [0, 1] as const) if (match.stakes[p] > 0) earn(sim, p, match.stakes[p]);
  if (back > 0) {
    till = Math.max(0, till - back);
    writeTill(sim, game, till);
  }
  sim.emit(
    endEvent(match, game, {
      prize: 0,
      shares: [0, 0],
      record: null,
      recordScore: 0,
      till,
      refund: true,
      offerHelp: false,
      reward: null,
    }),
  );
}

/** Un joueur quitte: avant la première boule, tout est rendu; après, l'autre finit seul. */
export function quitSkittles(sim: SimContext, player: PlayerIndex): void {
  const match = matches.get(sim.world);
  if (match?.present[player] !== true) return;
  const game = sim.content.places[match.place]?.games[match.game] ?? null;
  if (game === null) {
    matches.delete(sim.world);
    return;
  }
  if (match.phase === 'inviting') {
    cancelInvite(sim, match, game);
    return;
  }
  if (match.ball === 0) {
    refund(sim, match, game);
    return;
  }
  // Son annonce part avec lui; celle de qui reste tient, pour la boule qu'il va lancer.
  if (announcer(match) === player) match.announced = -1;
  match.present[player] = false;
  match.waiting[player] = false;
  const mate = other(player);
  if (match.present[mate]) {
    sim.emit({ type: 'skittles_left', game: game.id, player });
    // Plus de guetteur: celui qui reste lance, à la ligne.
    if (sim.world.tick >= match.readyTick && match.endTick < 0) placePlayers(sim, match, game);
    return;
  }
  finish(sim, match, game);
}

function help(sim: SimContext, accept: boolean): void {
  const place = sim.content.places[sim.world.common.place];
  if (place === undefined) return;
  // La proposition vaut pour le jeu dont la série de parties ratées l'a fait naître.
  for (const game of Object.values(place.games)) {
    if (failStreak(sim.world, game) < game.help.failStreak || helpActive(sim.world, game)) continue;
    if (accept) remember(sim, gameKey(game.id, SKITTLES.memory.help), true, 'duo');
    else remember(sim, gameKey(game.id, SKITTLES.memory.failed), 0, 'duo');
  }
}

function onIntent(sim: SimContext, player: PlayerIndex, intent: Intent): void {
  if (intent.type === 'skittles_start') startSkittles(sim, player, intent.game, intent.pair);
  else if (intent.type === 'skittles_join') join(sim, player);
  else if (intent.type === 'skittles_aim') aim(sim, player, intent);
  else if (intent.type === 'skittles_announce') announce(sim, player, intent.pin);
  else if (intent.type === 'skittles_throw') throwBall(sim, player, intent);
  else if (intent.type === 'skittles_help') help(sim, intent.accept);
  else if (intent.type === 'skittles_wait') awaitScreen(sim, player, intent.on);
  else if (intent.type === 'skittles_quit') quitSkittles(sim, player);
}

function step(sim: SimContext): void {
  const match = matches.get(sim.world);
  if (match === undefined) return;
  const game = sim.content.places[match.place]?.games[match.game] ?? null;
  if (
    game === null ||
    match.place !== sim.world.common.place ||
    sim.world.common.phase === 'travel'
  ) {
    if (game !== null && match.phase === 'inviting') cancelInvite(sim, match, game);
    else if (game !== null && match.ball === 0) refund(sim, match, game);
    else if (game !== null) finish(sim, match, game);
    else matches.delete(sim.world);
    return;
  }
  if (match.phase === 'inviting') {
    if (inviterGone(sim, match, game)) {
      cancelInvite(sim, match, game);
      return;
    }
    // Délai de grâce: une acceptation reçue pendant ce temps reste prise comme normale (join).
    const grace = Math.round(SKITTLES.inviteGraceSeconds / SIM_DT);
    if (sim.world.tick >= match.inviteUntil + grace) begin(sim, match, game);
    return;
  }
  // S'éloigner de la planche quitte la partie.
  const center = laneToWorld(game, game.lane.length / 2, 0);
  for (const p of [0, 1] as const) {
    if (!match.present[p]) continue;
    const body = sim.world.players[p].body;
    if (distance(body.x, body.y, center.x, center.y) > SKITTLES.leaveRadius) quitSkittles(sim, p);
  }
  if (matches.get(sim.world) !== match) return;
  if (match.endTick >= 0) {
    if (sim.world.tick >= match.endTick) finish(sim, match, game);
    return;
  }
  // La boule précédente a fini de rouler: chacun à sa place pour la suivante.
  if (match.placedFor !== match.ball && sim.world.tick >= match.readyTick)
    placePlayers(sim, match, game);
}

export const skittlesSystem: GameSystem = { id: 'quilles', intent: onIntent, step, interrupt };
